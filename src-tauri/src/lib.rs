//! Meridian — backend Tauri.
//!
//! Commandes exposées au frontend :
//! - `load_settings()` / `save_settings(settings)`
//! - `load_cached_schedule()` / `sync_calendar(id, url)` (événement `sync-progress`)
//! - `load_homework()` / `save_homework(items)`
//! - `load_absences()` / `save_absences(items)`
//! - `crash_reports_available()`, `take_crash()`, `send_report(event)` (voir `crash.rs`)
//! - `export_ics(content)`, `export_backup(content)`, `open_link(url)`, `reset_data()`
//!
//! Règle d'or : le cache d'un agenda n'est écrit qu'après un téléchargement ET un parsing
//! réussis. Une erreur réseau ne touche jamais au cache existant.

mod crash;
#[cfg(target_os = "android")]
mod downloads;
mod ics_parser;

use std::{
    collections::BTreeMap,
    fs,
    io::Write,
    path::PathBuf,
    sync::{Mutex, MutexGuard},
    time::Duration,
};

use chrono::{DateTime, FixedOffset, Local, NaiveDate};
use ics_parser::Course;
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FsExt, OpenOptions};
use tauri_plugin_opener::OpenerExt;

const SETTINGS_FILE: &str = "settings.json";
const CACHE_FILE: &str = "schedule_cache.json";
const HOMEWORK_FILE: &str = "homework.json";
const ABSENCES_FILE: &str = "absences.json";
const CRASH_FILE: &str = "crash.json";
/// Onglets déplaçables de la barre du bas (mobile) : 2 au plus, entre Emploi du temps et Réglages.
const OPTIONAL_TABS: [&str; 3] = ["homework", "absences", "campus"];
const MAX_OPTIONAL_TABS: usize = 2;
const AUTO_BACKUP_FILE: &str = "meridian-auto-backup.json";
#[cfg(not(target_os = "android"))]
const AUTO_BACKUP_OLD_FILE: &str = "meridian-auto-backup-ancien.json";
#[cfg(desktop)]
const OLD_IDENTIFIER: &str = "fr.mze.calendar";
const MAX_PERIOD_HOURS: u32 = 3000;
/// Identifiant de l'agenda créé à l'onboarding (et lors de la migration v0.0.x).
const MAIN_ID: &str = "main";
const DEFAULT_COLOR: &str = "#0A84FF";
/// Garde-fou : un semestre complet pèse quelques centaines de Ko.
const MAX_ICS_BYTES: usize = 20 * 1024 * 1024;
/// Les serveurs ADE peuvent être lents à générer plusieurs mois de cours.
const HTTP_TIMEOUT: Duration = Duration::from_secs(20);
const USER_AGENT: &str = concat!("Meridian/", env!("CARGO_PKG_VERSION"));

/// Certificats intermédiaires GÉANT (HARICA) utilisés par la plupart des
/// universités françaises. Beaucoup de serveurs ADE oublient de les envoyer
/// (chaîne TLS incomplète) : les navigateurs les retrouvent seuls, pas rustls.
/// On les ajoute donc aux racines Mozilla (webpki-roots) déjà embarquées.
const EXTRA_CA_PEMS: [&[u8]; 2] = [
    include_bytes!("../certs/geant-tls-ecc-1.pem"),
    include_bytes!("../certs/geant-tls-rsa-1.pem"),
];

/// Une seule écriture à la fois : le cache est relu, modifié puis réécrit.
static STORE_LOCK: Mutex<()> = Mutex::new(());

fn lock_store() -> MutexGuard<'static, ()> {
    STORE_LOCK.lock().unwrap_or_else(|e| e.into_inner())
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Calendar {
    pub id: String,
    pub name: String,
    pub color: String,
    pub url: String,
    #[serde(default = "default_true")]
    pub visible: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub calendars: Vec<Calendar>,
    pub theme: String,
    pub hide_past: bool,
    pub show_weekend: bool,
    pub low_data: bool,
    /// Applique les horaires écrits dans la description des cours.
    pub fix_times: bool,
    /// « local » (appareil) ou « reunion » (UTC+4).
    pub timezone: String,
    pub mobile_tabs: Vec<String>,
    /// Sans effet si l'application est compilée sans DSN.
    pub crash_reports: bool,
    /// Copie automatique dans Téléchargements (Android) ou Documents.
    pub auto_backup: bool,
    /// Volumes horaires saisis à la main, par semestre (« 2026-1 ») ou « custom ».
    pub period_hours: BTreeMap<String, u32>,
    /// Période personnalisée pour les seuils d'absence.
    pub custom_period: Option<Period>,
    /// `None` = suivre le réglage du système.
    pub animations: Option<bool>,
    /// Lien unique des versions 0.0.x, converti en agenda par `migrate`.
    #[serde(skip_serializing)]
    ics_url: Option<String>,
}

/// Jours compris, au format `AAAA-MM-JJ`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Period {
    pub from: NaiveDate,
    pub to: NaiveDate,
}

fn default_true() -> bool {
    true
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            calendars: Vec::new(),
            theme: "dark".into(),
            hide_past: false,
            show_weekend: false,
            low_data: false,
            fix_times: false,
            timezone: "local".into(),
            mobile_tabs: vec!["homework".into(), "campus".into()],
            crash_reports: true,
            auto_backup: true,
            period_hours: BTreeMap::new(),
            custom_period: None,
            animations: None,
            ics_url: None,
        }
    }
}

impl Settings {
    fn migrate(mut self) -> Self {
        if let Some(url) = self.ics_url.take() {
            if self.calendars.is_empty() {
                self.calendars.push(Calendar {
                    id: MAIN_ID.into(),
                    name: "Mon emploi du temps".into(),
                    color: DEFAULT_COLOR.into(),
                    url,
                    visible: true,
                });
            }
        }
        self
    }

    /// Valide ce qui vient de l'interface avant de l'enregistrer.
    fn sanitize(mut self) -> Result<Self, String> {
        self.ics_url = None;
        if self.theme != "light" {
            self.theme = "dark".into();
        }
        if self.timezone != "reunion" {
            self.timezone = "local".into();
        }
        self.period_hours
            .retain(|k, h| k.len() <= 10 && (1..=MAX_PERIOD_HOURS).contains(h));
        self.custom_period = self.custom_period.filter(|p| p.from <= p.to);
        self.mobile_tabs = OPTIONAL_TABS
            .iter()
            .filter(|t| self.mobile_tabs.iter().any(|x| x == *t))
            .take(MAX_OPTIONAL_TABS)
            .map(|t| t.to_string())
            .collect();
        for cal in &mut self.calendars {
            if cal.id.trim().is_empty() {
                return Err("Agenda sans identifiant.".into());
            }
            cal.url = normalize_url(&cal.url)?;
            if !is_hex_color(&cal.color) {
                cal.color = DEFAULT_COLOR.into();
            }
        }
        Ok(self)
    }
}

/// La couleur est insérée dans un attribut `style` : format `#RRGGBB` uniquement.
fn is_hex_color(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s[1..].bytes().all(|b| b.is_ascii_hexdigit())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarCache {
    pub fetched_at: DateTime<FixedOffset>,
    pub source_url: String,
    pub courses: Vec<Course>,
}

#[derive(Debug, Default, Serialize, Deserialize)]
pub struct ScheduleCache {
    #[serde(default)]
    pub calendars: BTreeMap<String, CalendarCache>,
}

/// Cache actuel, ou cache à agenda unique des versions 0.0.x.
#[derive(Deserialize)]
#[serde(untagged)]
enum StoredCache {
    Current { calendars: BTreeMap<String, CalendarCache> },
    Legacy(CalendarCache),
}

impl From<StoredCache> for ScheduleCache {
    fn from(stored: StoredCache) -> Self {
        let calendars = match stored {
            StoredCache::Current { calendars } => calendars,
            StoredCache::Legacy(cache) => BTreeMap::from([(MAIN_ID.to_string(), cache)]),
        };
        Self { calendars }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Homework {
    pub id: String,
    pub subject: String,
    pub text: String,
    #[serde(default)]
    pub done: bool,
    #[serde(default)]
    pub calendar_id: Option<String>,
    /// Le devoir porte sur le premier cours de la matière après cette date.
    pub after: String,
    /// Autres champs de l'interface, conservés tels quels.
    #[serde(flatten)]
    pub extra: serde_json::Map<String, serde_json::Value>,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AbsenceStatus {
    Present,
    Unjustified,
    Justified,
}

/// Présence ou absence à un cours, avec une copie du cours : l'agenda de
/// l'université peut retirer les cours passés.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Absence {
    pub id: String,
    pub calendar_id: String,
    pub subject: String,
    #[serde(default)]
    pub course_type: Option<String>,
    #[serde(default)]
    pub location: Option<String>,
    pub start: DateTime<FixedOffset>,
    pub end: DateTime<FixedOffset>,
    pub status: AbsenceStatus,
    #[serde(default)]
    pub reason: String,
    pub updated_at: DateTime<FixedOffset>,
}

#[derive(Clone, Serialize)]
struct Progress<'a> {
    id: &'a str,
    step: &'a str,
    received: usize,
    total: Option<u64>,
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
    let path = data_file(app, name).ok()?;
    let bytes = fs::read(&path).ok()?;
    match serde_json::from_slice(&bytes) {
        Ok(value) => Some(value),
        Err(_) => {
            // Fichier illisible : on le met de côté plutôt que de l'écraser.
            let _ = fs::rename(&path, path.with_extension("json.corrompu"));
            None
        }
    }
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
    // Le lien est personnel : il ne doit pas apparaître dans les messages d'erreur.
    let e = e.without_url();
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

async fn download_ics(url: &str, on_progress: impl Fn(usize, Option<u64>)) -> Result<String, String> {
    let client = http_client()?;
    let mut response = client.get(url).send().await.map_err(network_error)?;
    let code = response.status().as_u16();
    if code != 200 {
        return Err(match code {
            401 | 403 => format!("Accès refusé ({code}) : le lien a peut-être expiré."),
            404 => "Lien introuvable (404) : vérifiez l'URL ou régénérez-la.".into(),
            500..=599 => format!("Serveur de l'établissement indisponible ({code})."),
            _ => format!("Réponse inattendue du serveur ({code})."),
        });
    }

    let total = response.content_length();
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(network_error)? {
        bytes.extend_from_slice(&chunk);
        if bytes.len() > MAX_ICS_BYTES {
            return Err("Calendrier trop volumineux.".into());
        }
        on_progress(bytes.len(), total);
    }
    let body = decode_text(bytes);
    if !body.contains("BEGIN:VCALENDAR") {
        return Err("Lien invalide : cette adresse ne renvoie pas un calendrier .ics.".into());
    }
    Ok(body)
}

/// UTF-8 (norme iCalendar), sinon Latin-1 pour les vieux serveurs.
fn decode_text(bytes: Vec<u8>) -> String {
    String::from_utf8(bytes).unwrap_or_else(|e| e.into_bytes().iter().map(|&b| b as char).collect())
}

// ---------------------------------------------------------------------------
// Commandes
// ---------------------------------------------------------------------------

#[tauri::command]
fn load_settings(app: AppHandle) -> Settings {
    let _guard = lock_store();
    read_json::<Settings>(&app, SETTINGS_FILE).unwrap_or_default().migrate()
}

fn read_cache(app: &AppHandle) -> ScheduleCache {
    read_json::<StoredCache>(app, CACHE_FILE).map(Into::into).unwrap_or_default()
}

#[tauri::command]
fn save_settings(app: AppHandle, settings: Settings) -> Result<Settings, String> {
    let settings = settings.sanitize()?;
    let _guard = lock_store();
    write_json(&app, SETTINGS_FILE, &settings)?;
    // Agenda supprimé : son cache est effacé aussi.
    let mut cache = read_cache(&app);
    let before = cache.calendars.len();
    cache.calendars.retain(|id, _| settings.calendars.iter().any(|c| c.id == *id));
    if cache.calendars.len() != before {
        write_json(&app, CACHE_FILE, &cache)?;
    }
    Ok(settings)
}

#[tauri::command]
fn load_cached_schedule(app: AppHandle) -> ScheduleCache {
    let _guard = lock_store();
    read_cache(&app)
}

#[tauri::command]
async fn sync_calendar(app: AppHandle, id: String, url: String) -> Result<CalendarCache, String> {
    if id.trim().is_empty() {
        return Err("Agenda sans identifiant.".into());
    }
    let progress = |step: &str, received: usize, total: Option<u64>| {
        let _ = app.emit("sync-progress", Progress { id: &id, step, received, total });
    };
    progress("connect", 0, None);
    let url = normalize_url(&url)?;
    let body = download_ics(&url, |received, total| progress("download", received, total)).await?;
    progress("parse", 0, None);
    let courses = ics_parser::parse_calendar(&body)?;
    if courses.is_empty() {
        return Err("Aucun cours trouvé dans ce calendrier.".into());
    }
    progress("save", 0, None);
    let entry = CalendarCache { fetched_at: Local::now().fixed_offset(), source_url: url, courses };
    let _guard = lock_store();
    let mut cache = read_cache(&app);
    cache.calendars.insert(id.clone(), entry.clone());
    write_json(&app, CACHE_FILE, &cache)?;
    Ok(entry)
}

#[tauri::command]
fn load_homework(app: AppHandle) -> Vec<Homework> {
    let _guard = lock_store();
    read_json(&app, HOMEWORK_FILE).unwrap_or_default()
}

#[tauri::command]
fn save_homework(app: AppHandle, items: Vec<Homework>) -> Result<(), String> {
    let _guard = lock_store();
    write_json(&app, HOMEWORK_FILE, &items)
}

#[tauri::command]
fn load_absences(app: AppHandle) -> Vec<Absence> {
    let _guard = lock_store();
    read_json(&app, ABSENCES_FILE).unwrap_or_default()
}

#[tauri::command]
fn save_absences(app: AppHandle, items: Vec<Absence>) -> Result<(), String> {
    let _guard = lock_store();
    write_json(&app, ABSENCES_FILE, &items)
}

#[tauri::command]
async fn export_ics(app: AppHandle, content: String) -> Result<Option<&'static str>, String> {
    save_as(&app, "meridian.ics", "Calendrier", "ics", &content)
}

#[tauri::command]
async fn export_backup(app: AppHandle, content: String) -> Result<Option<&'static str>, String> {
    let name = format!("meridian-{}.json", Local::now().format("%Y-%m-%d"));
    save_as(&app, &name, "Sauvegarde", "json", &content)
}

/// Copie automatique : un seul fichier, toujours le même, remplacé d'un bloc et sans fenêtre.
/// `first` : cette installation n'en a encore jamais écrit. `None` : Android trop ancien.
#[tauri::command]
async fn auto_backup(app: AppHandle, content: String, first: bool) -> Result<Option<&'static str>, String> {
    #[cfg(target_os = "android")]
    {
        let _ = first; // Android ne montre pas les fichiers d'une installation précédente : ils sont à l'abri
        Ok(downloads::replace(&app, AUTO_BACKUP_FILE, "application/json", &content)?.then_some("Téléchargements"))
    }
    #[cfg(not(target_os = "android"))]
    {
        let _guard = lock_store();
        let dir = app.path().document_dir().map_err(|e| format!("dossier Documents introuvable ({e})"))?;
        replace_backup(&dir, &content, first)?;
        Ok(Some("Documents"))
    }
}

/// Une nouvelle installation met de côté la copie trouvée : elle contient peut-être des données perdues ici.
#[cfg(not(target_os = "android"))]
fn replace_backup(dir: &std::path::Path, content: &str, first: bool) -> Result<(), String> {
    let failed = |e: std::io::Error| format!("écriture impossible ({e})");
    fs::create_dir_all(dir).map_err(failed)?;
    let path = dir.join(AUTO_BACKUP_FILE);
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, content).map_err(failed)?;
    if first && path.exists() {
        fs::rename(&path, dir.join(AUTO_BACKUP_OLD_FILE)).map_err(failed)?;
    }
    fs::rename(&tmp, &path).map_err(failed)
}

/// L'application s'appelait « MZE Calendar » : au premier lancement, reprend ses données.
/// Déplacées et non copiées, pour que « Réinitialiser mes données » efface vraiment tout.
#[cfg(desktop)]
fn adopt_old_data(old: &std::path::Path, new: &std::path::Path) {
    let _guard = lock_store();
    if new.join(SETTINGS_FILE).exists() || !old.join(SETTINGS_FILE).exists() || fs::create_dir_all(new).is_err() {
        return;
    }
    // Les réglages en dernier : après une coupure, la reprise recommence.
    for name in [CACHE_FILE, HOMEWORK_FILE, ABSENCES_FILE, SETTINGS_FILE] {
        if old.join(name).exists() && fs::rename(old.join(name), new.join(name)).is_err() {
            return;
        }
    }
}

/// Troisième appui sur Retour : met l'application en arrière-plan, comme Android le fait lui-même.
#[tauri::command]
fn leave_app(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "android")]
    if let Some(window) = app.get_webview_window("main") {
        window
            .with_webview(|webview| {
                webview.jni_handle().exec(|env, activity, _| {
                    let _ = env.call_method(activity, "moveTaskToBack", "(Z)Z", &[jni::objects::JValue::Bool(1)]);
                    let _ = env.exception_clear();
                });
            })
            .map_err(|e| e.to_string())?;
    }
    let _ = app;
    Ok(())
}

/// Enregistre un fichier et retourne l'endroit, ou `None` si l'utilisateur annule.
/// Android 10 et plus : directement dans Téléchargements. Ailleurs : « Enregistrer sous ».
fn save_as(app: &AppHandle, name: &str, kind: &str, extension: &str, content: &str) -> Result<Option<&'static str>, String> {
    #[cfg(target_os = "android")]
    {
        let mime = if extension == "ics" { "text/calendar" } else { "application/json" };
        if downloads::save(app, name, mime, content)? {
            return Ok(Some("Téléchargements"));
        }
    }
    let Some(path) = app
        .dialog()
        .file()
        .set_file_name(name)
        .add_filter(kind, &[extension])
        .blocking_save_file()
    else {
        return Ok(None);
    };
    // Passe par le plugin fs : sur Android, le chemin est une adresse `content://`.
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    let failed = |e: std::io::Error| format!("écriture impossible ({e})");
    let mut file = app.fs().open(path.clone(), options).map_err(failed)?;
    file.write_all(content.as_bytes()).map_err(failed)?;
    file.flush().map_err(failed)?;
    let _ = file.sync_all(); // refusé par certains stockages en ligne : la relecture ci-dessous tranche
    drop(file);

    // Relecture : ne jamais annoncer une sauvegarde réussie si le fichier est vide ou coupé.
    match app.fs().read_to_string(path) {
        Ok(saved) if saved == content => Ok(Some("le dossier choisi")),
        Ok(saved) => Err(format!("fichier incomplet ({} octets sur {})", saved.len(), content.len())),
        Err(e) => Err(format!("fichier illisible après l'écriture ({e})")),
    }
}

fn check_link(url: &str) -> Result<String, String> {
    match reqwest::Url::parse(url) {
        Ok(u) if u.scheme() == "https" => Ok(u.to_string()),
        _ => Err("Lien invalide.".into()),
    }
}

#[tauri::command]
fn open_link(app: AppHandle, url: String) -> Result<(), String> {
    app.opener().open_url(check_link(&url)?, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
fn reset_data(app: AppHandle) -> Result<(), String> {
    let _guard = lock_store();
    for name in [SETTINGS_FILE, CACHE_FILE, HOMEWORK_FILE, ABSENCES_FILE, CRASH_FILE] {
        let path = data_file(&app, name)?;
        for file in [path.with_extension("json.corrompu"), path.with_extension("json.tmp"), path] {
            match fs::remove_file(&file) {
                Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
                    return Err(format!("suppression impossible ({e})"))
                }
                _ => {}
            }
        }
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // Doit être le premier module : il transmet le lien à la fenêtre déjà ouverte.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }));
    builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            crash::watch_panics(app.handle());
            #[cfg(desktop)]
            if let Ok(dir) = app.path().app_data_dir() {
                adopt_old_data(&dir.with_file_name(OLD_IDENTIFIER), &dir);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_settings,
            save_settings,
            load_cached_schedule,
            sync_calendar,
            load_homework,
            save_homework,
            load_absences,
            save_absences,
            export_ics,
            export_backup,
            auto_backup,
            leave_app,
            open_link,
            crash::crash_reports_available,
            crash::take_crash,
            crash::send_report,
            reset_data
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de Meridian");
}

#[cfg(test)]
mod tests {
    use super::*;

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

    #[test]
    fn migrates_v0_settings() {
        let old = r#"{"icsUrl":"https://ade.univ.fr/cal.ics","theme":"light"}"#;
        let s = serde_json::from_str::<Settings>(old).unwrap().migrate();
        assert_eq!(s.theme, "light");
        assert_eq!((s.calendars[0].id.as_str(), s.calendars[0].visible), (MAIN_ID, true));
        assert_eq!(s.calendars[0].url, "https://ade.univ.fr/cal.ics");
        assert!(!serde_json::to_string(&s).unwrap().contains("icsUrl"));
    }

    #[test]
    fn reads_old_and_new_caches() {
        let entry = r#"{"fetchedAt":"2026-12-18T10:00:00+04:00","sourceUrl":"https://x.fr/a","courses":[]}"#;
        let old: ScheduleCache = serde_json::from_str::<StoredCache>(entry).unwrap().into();
        assert!(old.calendars.contains_key(MAIN_ID));
        let new = format!(r#"{{"calendars":{{"ami":{entry}}}}}"#);
        let new: ScheduleCache = serde_json::from_str::<StoredCache>(&new).unwrap().into();
        assert!(new.calendars.contains_key("ami"));
    }

    #[test]
    fn sanitizes_settings() {
        let raw = r##"{"calendars":[{"id":"a","name":"A","color":"red;x:y","url":"webcal://x.fr/a"}],"theme":"??","periodHours":{"2026-1":9000,"2026-2":400},"customPeriod":{"from":"2026-09-01","to":"2026-08-01"}}"##;
        let s = serde_json::from_str::<Settings>(raw).unwrap().sanitize().unwrap();
        assert_eq!((s.theme.as_str(), s.calendars[0].color.as_str()), ("dark", DEFAULT_COLOR));
        assert_eq!(s.period_hours, BTreeMap::from([("2026-2".to_string(), 400)]));
        assert!(s.custom_period.is_none());
        assert_eq!(s.calendars[0].url, "https://x.fr/a");
        let bad = r##"{"calendars":[{"id":" ","name":"A","color":"#0A84FF","url":"https://x.fr"}]}"##;
        assert!(serde_json::from_str::<Settings>(bad).unwrap().sanitize().is_err());
    }

    #[test]
    fn auto_backup_keeps_one_file_and_the_previous_install() {
        let dir = std::env::temp_dir().join(format!("meridian-auto-backup-{}", std::process::id()));
        let read = |name: &str| fs::read_to_string(dir.join(name)).ok();
        replace_backup(&dir, "ancien", true).unwrap();
        replace_backup(&dir, "nouveau", true).unwrap(); // réinstallation
        replace_backup(&dir, "suite", false).unwrap();
        assert_eq!(read(AUTO_BACKUP_FILE).as_deref(), Some("suite"));
        assert_eq!(read(AUTO_BACKUP_OLD_FILE).as_deref(), Some("ancien"));
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 2);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn adopts_data_from_the_old_name_once() {
        let root = std::env::temp_dir().join(format!("meridian-adopt-{}", std::process::id()));
        let (old, new) = (root.join(OLD_IDENTIFIER), root.join("io.github.zmze974.meridian"));
        fs::create_dir_all(&old).unwrap();
        fs::write(old.join(SETTINGS_FILE), "reglages").unwrap();
        fs::write(old.join(ABSENCES_FILE), "absences").unwrap();
        adopt_old_data(&old, &new);
        assert_eq!(fs::read_to_string(new.join(SETTINGS_FILE)).unwrap(), "reglages");
        assert_eq!(fs::read_to_string(new.join(ABSENCES_FILE)).unwrap(), "absences");
        assert_eq!(fs::read_dir(&old).unwrap().count(), 0);
        fs::write(old.join(SETTINGS_FILE), "autre").unwrap(); // Meridian a déjà ses données : on n'y touche pas
        adopt_old_data(&old, &new);
        assert_eq!(fs::read_to_string(new.join(SETTINGS_FILE)).unwrap(), "reglages");
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn homework_round_trips() {
        let raw = r#"{"id":"1","subject":"R1.01","text":"TP","done":false,"calendarId":"main","after":"2026-12-18T10:00:00.000Z","createdAt":"c","updatedAt":"u"}"#;
        let h: Homework = serde_json::from_str(raw).unwrap();
        let back = serde_json::to_value(&h).unwrap();
        assert_eq!(back, serde_json::from_str::<serde_json::Value>(raw).unwrap());
    }

    #[test]
    fn absence_round_trips() {
        let raw = r#"[{"id":"main|u|s","calendarId":"main","subject":"R1.01","courseType":null,"location":"A","start":"2026-12-18T04:00:00.000Z","end":"2026-12-18T06:00:00.000Z","status":"justified","reason":"Médecin","updatedAt":"2026-12-18T10:00:00.000Z"}]"#;
        let items: Vec<Absence> = serde_json::from_str(raw).unwrap();
        assert_eq!(items[0].status, AbsenceStatus::Justified);
        let again: Vec<Absence> = serde_json::from_slice(&serde_json::to_vec(&items).unwrap()).unwrap();
        assert_eq!(items, again);
        assert!(serde_json::from_str::<Vec<Absence>>(&raw.replace("justified", "autre")).is_err());
    }

    #[test]
    fn limits_mobile_tabs() {
        let tabs = |raw: &str| serde_json::from_str::<Settings>(raw).unwrap().sanitize().unwrap().mobile_tabs;
        assert_eq!(tabs("{}"), ["homework", "campus"]);
        assert_eq!(tabs(r#"{"mobileTabs":["campus","absences","homework","x"]}"#), ["homework", "absences"]);
        assert!(tabs(r#"{"mobileTabs":[]}"#).is_empty());
    }

    #[test]
    fn only_opens_https_links() {
        assert!(check_link("https://www.univ-reunion.fr/").is_ok());
        for bad in ["http://x.fr", "javascript:alert(1)", "file:///etc/passwd", "x"] {
            assert!(check_link(bad).is_err());
        }
    }

    #[test]
    fn decodes_latin1() {
        assert_eq!(decode_text(b"R\xe9seaux".to_vec()), "Réseaux");
        assert_eq!(decode_text("Réseaux".as_bytes().to_vec()), "Réseaux");
    }

    /// Un serveur local suffit : téléchargement, progression et absence du lien dans les erreurs.
    #[tokio::test]
    async fn downloads_with_progress_and_hides_link() {
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", server.local_addr().unwrap());
        std::thread::spawn(move || {
            use std::io::Read;
            let (mut c, _) = server.accept().unwrap();
            let _ = c.read(&mut [0; 2048]);
            let body = "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n";
            write!(c, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).unwrap();
        });
        let seen = std::cell::Cell::new(0);
        let body = download_ics(&format!("{base}/secret"), |n, _| seen.set(n)).await.unwrap();
        assert_eq!(seen.get(), body.len());
        let err = download_ics("http://127.0.0.1:1/secret", |_, _| {}).await.unwrap_err();
        assert!(!err.contains("secret"), "{err}");
    }
}

#[cfg(test)]
mod network_tests {
    /// Test réseau réel : `MERIDIAN_TEST_ICS_URL=https://… cargo test -- --ignored`
    /// (aucun lien personnel dans le dépôt)
    #[tokio::test]
    #[ignore]
    async fn downloads_univ_reunion_ade() {
        let url = std::env::var("MERIDIAN_TEST_ICS_URL").expect("définir MERIDIAN_TEST_ICS_URL");
        let body = super::download_ics(&url, |_, _| {}).await.expect("téléchargement");
        let courses = super::ics_parser::parse_calendar(&body).expect("parsing");
        println!("{} cours ; premier : {:?}", courses.len(), courses.first().map(|c| (&c.subject, &c.location, &c.details, c.start)));
        assert!(!courses.is_empty());
    }
}
