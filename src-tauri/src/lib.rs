//! MZE Calendar — backend Tauri.
//!
//! Commandes exposées au frontend :
//! - `load_settings()` / `save_settings(url, theme)`
//! - `load_cached_schedule()`
//! - `fetch_schedule(url)`
//!
//! Règle d'or : le cache n'est écrit qu'après un téléchargement ET un parsing
//! réussis. Une erreur réseau ne touche jamais au cache existant.

mod ics_parser;

use std::{fs, path::PathBuf, time::Duration};

use chrono::{DateTime, FixedOffset, Local};
use ics_parser::Course;
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use tauri::{AppHandle, Manager};

const SETTINGS_FILE: &str = "settings.json";
const CACHE_FILE: &str = "schedule_cache.json";
/// Les serveurs ADE peuvent être lents à générer plusieurs mois de cours.
const HTTP_TIMEOUT: Duration = Duration::from_secs(20);
const USER_AGENT: &str = concat!("MZE-Calendar/", env!("CARGO_PKG_VERSION"));

/// Certificats intermédiaires GÉANT (HARICA) utilisés par la plupart des
/// universités françaises. Beaucoup de serveurs ADE oublient de les envoyer
/// (chaîne TLS incomplète) : les navigateurs les retrouvent seuls, pas rustls.
/// On les ajoute donc aux racines Mozilla (webpki-roots) déjà embarquées.
const EXTRA_CA_PEMS: [&[u8]; 2] = [
    include_bytes!("../certs/geant-tls-ecc-1.pem"),
    include_bytes!("../certs/geant-tls-rsa-1.pem"),
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    #[serde(default)]
    pub ics_url: Option<String>,
    #[serde(default = "default_theme")]
    pub theme: String,
}

fn default_theme() -> String {
    "dark".into()
}

impl Default for Settings {
    fn default() -> Self {
        Self { ics_url: None, theme: default_theme() }
    }
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleCache {
    pub fetched_at: DateTime<FixedOffset>,
    pub source_url: String,
    pub courses: Vec<Course>,
}

// ---------------------------------------------------------------------------
// Stockage JSON dans app_data_dir
// ---------------------------------------------------------------------------

fn data_file(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Dossier de données introuvable : {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Impossible de créer le dossier de données : {e}"))?;
    Ok(dir.join(name))
}

fn read_json<T: DeserializeOwned>(app: &AppHandle, name: &str) -> Option<T> {
    let bytes = fs::read(data_file(app, name).ok()?).ok()?;
    serde_json::from_slice(&bytes).ok()
}

/// Écriture atomique : fichier temporaire puis renommage, pour ne jamais
/// laisser un cache à moitié écrit si l'app est tuée pendant l'écriture.
fn write_json<T: Serialize>(app: &AppHandle, name: &str, value: &T) -> Result<(), String> {
    let path = data_file(app, name)?;
    let tmp = path.with_extension("json.tmp");
    let bytes = serde_json::to_vec(value).map_err(|e| format!("Sérialisation impossible : {e}"))?;
    fs::write(&tmp, bytes).map_err(|e| format!("Écriture impossible : {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("Écriture impossible : {e}"))
}

// ---------------------------------------------------------------------------
// Réseau
// ---------------------------------------------------------------------------

fn normalize_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Lien invalide : le champ est vide.".into());
    }
    // Les liens d'abonnement sont souvent donnés en webcal://
    let candidate = match trimmed.split_once("://") {
        Some((scheme, rest)) if scheme.eq_ignore_ascii_case("webcal") => format!("https://{rest}"),
        _ => trimmed.to_string(),
    };
    let url = reqwest::Url::parse(&candidate)
        .map_err(|_| "Lien invalide : ce n'est pas une adresse web.".to_string())?;
    match url.scheme() {
        "http" | "https" => Ok(url.to_string()),
        _ => Err("Lien invalide : l'adresse doit commencer par https://".into()),
    }
}

/// Chaîne complète des causes (« error sending request » ne dit rien seul).
fn error_chain(e: &dyn std::error::Error) -> String {
    let mut parts = vec![e.to_string()];
    let mut source = e.source();
    while let Some(cause) = source {
        let text = cause.to_string();
        if !parts.iter().any(|p| p.contains(&text)) {
            parts.push(text);
        }
        source = cause.source();
    }
    parts.join(" → ")
}

fn network_error(e: reqwest::Error) -> String {
    let detail = error_chain(&e);
    let low = detail.to_lowercase();
    let message = if e.is_timeout() {
        format!("Serveur trop lent : pas de réponse après {} secondes.", HTTP_TIMEOUT.as_secs())
    } else if ["certificate", "unknownissuer", "tls", "handshake", "invalidcert"].iter().any(|k| low.contains(k)) {
        "Connexion sécurisée impossible : certificat du serveur non reconnu.".to_string()
    } else if low.contains("dns") || low.contains("resolve") || low.contains("no such host") {
        "Serveur introuvable : vérifiez votre connexion internet ou l'adresse.".to_string()
    } else if e.is_connect() {
        "Serveur inaccessible : vérifiez votre connexion internet.".to_string()
    } else if e.is_builder() {
        "Lien invalide.".to_string()
    } else {
        "Erreur réseau : téléchargement du calendrier impossible.".to_string()
    };
    format!("{message}\nDétail technique : {detail}")
}

fn http_client() -> Result<reqwest::Client, String> {
    let mut builder = reqwest::Client::builder().timeout(HTTP_TIMEOUT).user_agent(USER_AGENT);
    for pem in EXTRA_CA_PEMS {
        let cert = reqwest::Certificate::from_pem(pem)
            .map_err(|e| format!("Certificat embarqué invalide : {e}"))?;
        builder = builder.add_root_certificate(cert);
    }
    builder
        .build()
        .map_err(|e| format!("Impossible d'initialiser le client réseau : {}", error_chain(&e)))
}

async fn download_ics(url: &str) -> Result<String, String> {
    let client = http_client()?;
    let response = client.get(url).send().await.map_err(network_error)?;
    let code = response.status().as_u16();
    if code != 200 {
        return Err(match code {
            401 | 403 => format!("Accès refusé ({code}) : le lien a peut-être expiré."),
            404 => "Lien introuvable (404) : vérifiez l'URL ou régénérez-la.".into(),
            500..=599 => format!("Serveur de l'établissement indisponible ({code})."),
            _ => format!("Réponse inattendue du serveur ({code})."),
        });
    }

    let body = response.text().await.map_err(network_error)?;
    if !body.contains("BEGIN:VCALENDAR") {
        return Err("Lien invalide : cette adresse ne renvoie pas un calendrier .ics.".into());
    }
    Ok(body)
}

// ---------------------------------------------------------------------------
// Commandes
// ---------------------------------------------------------------------------

#[tauri::command]
fn load_settings(app: AppHandle) -> Settings {
    read_json(&app, SETTINGS_FILE).unwrap_or_default()
}

/// `None` = conserver la valeur actuelle.
#[tauri::command]
fn save_settings(app: AppHandle, url: Option<String>, theme: Option<String>) -> Result<Settings, String> {
    let mut settings: Settings = read_json(&app, SETTINGS_FILE).unwrap_or_default();
    if let Some(url) = url {
        settings.ics_url = Some(normalize_url(&url)?);
    }
    if let Some(theme) = theme {
        settings.theme = if theme == "light" { "light".into() } else { "dark".into() };
    }
    write_json(&app, SETTINGS_FILE, &settings)?;
    Ok(settings)
}

#[tauri::command]
fn load_cached_schedule(app: AppHandle) -> Option<ScheduleCache> {
    read_json(&app, CACHE_FILE)
}

#[tauri::command]
async fn fetch_schedule(app: AppHandle, url: String) -> Result<ScheduleCache, String> {
    let url = normalize_url(&url)?;
    let body = download_ics(&url).await?;
    let courses = ics_parser::parse_calendar(&body)?;
    if courses.is_empty() {
        return Err("Aucun cours trouvé dans ce calendrier.".into());
    }
    let cache = ScheduleCache { fetched_at: Local::now().fixed_offset(), source_url: url, courses };
    write_json(&app, CACHE_FILE, &cache)?;
    Ok(cache)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            load_settings,
            save_settings,
            load_cached_schedule,
            fetch_schedule
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de MZE Calendar");
}

#[cfg(test)]
mod tests {
    use super::{http_client, normalize_url};

    #[test]
    fn bundled_certificates_load() {
        assert!(http_client().is_ok());
    }

    #[test]
    fn normalizes_webcal() {
        assert_eq!(normalize_url(" webcal://ade.univ.fr/cal.ics ").unwrap(), "https://ade.univ.fr/cal.ics");
        assert!(normalize_url("ftp://x").is_err());
        assert!(normalize_url("").is_err());
    }
}

#[cfg(test)]
mod network_tests {
    /// Test réseau réel (ignoré par défaut) : `cargo test -- --ignored`
    #[tokio::test]
    #[ignore]
    async fn downloads_univ_reunion_ade() {
        let url = "https://emploidutemps.univ-reunion.fr/jsp/custom/modules/plannings/anonymous_cal.jsp?resources=12294&projectId=0&calType=ical&nbWeeks=26";
        let body = super::download_ics(url).await.expect("téléchargement");
        let courses = super::ics_parser::parse_calendar(&body).expect("parsing");
        println!("{} cours ; premier : {:?}", courses.len(), courses.first().map(|c| (&c.subject, &c.location, &c.details, c.start)));
        assert!(!courses.is_empty());
    }
}
