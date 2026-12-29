//! Rapports d'erreur anonymes, envoyés à Sentry seulement si l'application est
//! compilée avec `SENTRY_DSN` et si l'utilisateur n'a pas coupé l'option.
//!
//! L'interface construit et filtre le rapport (`diagnostics.js`). On contrôle ici
//! une seconde fois qu'il ne contient aucun lien avant de l'envoyer.

use serde_json::{json, Value};
use tauri::AppHandle;

use crate::{data_file, http_client, load_settings, lock_store, read_json, write_json, CRASH_FILE};

const MAX_REPORT_BYTES: usize = 16 * 1024;
/// Seuls champs acceptés à la racine d'un rapport.
const FIELDS: [&str; 7] = ["event_id", "timestamp", "platform", "level", "release", "tags", "exception"];

/// « https://cle@hote/42 » → adresse d'envoi.
fn endpoint(dsn: Option<&str>) -> Option<String> {
    let url = reqwest::Url::parse(dsn?).ok()?;
    let project = url.path().trim_start_matches('/');
    let key = url.username();
    let valid = url.scheme() == "https"
        && key.len() >= 16
        && key.bytes().all(|b| b.is_ascii_hexdigit())
        && !project.is_empty()
        && project.bytes().all(|b| b.is_ascii_digit());
    valid.then(|| format!("https://{}/api/{project}/envelope/?sentry_key={key}&sentry_version=7", url.host_str().unwrap_or_default()))
}

fn target() -> Option<String> {
    endpoint(option_env!("MERIDIAN_SENTRY_DSN"))
}

fn check(event: &Value) -> Result<String, String> {
    let refused = || "Rapport refusé.".to_string();
    let object = event.as_object().ok_or_else(refused)?;
    let text = event.to_string();
    let low = text.to_lowercase();
    let safe = object.keys().all(|k| FIELDS.contains(&k.as_str()))
        && text.len() <= MAX_REPORT_BYTES
        && !["://", ".ics", "webcal", "mzecal"].iter().any(|k| low.contains(k));
    let id = object.get("event_id").and_then(Value::as_str).unwrap_or_default();
    if !safe || id.len() != 32 || !id.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err(refused());
    }
    let mut full = event.clone();
    // `infer_ip` : demande à Sentry de ne pas enregistrer l'adresse IP.
    full["sdk"] = json!({ "name": "meridian", "version": "1", "settings": { "infer_ip": "never" } });
    Ok(format!("{}\n{{\"type\":\"event\"}}\n{full}\n", json!({ "event_id": id })))
}

#[tauri::command]
pub fn crash_reports_available() -> bool {
    target().is_some()
}

#[tauri::command]
pub async fn send_report(app: AppHandle, event: Value) -> Result<(), String> {
    let Some(url) = target() else { return Ok(()) };
    if !load_settings(app).is_ok_and(|s| s.crash_reports) {
        return Ok(());
    }
    let body = check(&event)?;
    let sent = http_client()?.post(url).header("content-type", "application/x-sentry-envelope").body(body).send().await;
    sent.map(|_| ()).map_err(|_| "Envoi impossible.".into())
}

/// Garde l'endroit d'un arrêt brutal (fichier et ligne du code, jamais le message,
/// qui pourrait citer des données) pour le signaler à la prochaine ouverture.
pub fn watch_panics(app: &AppHandle) {
    let Ok(path) = data_file(app, CRASH_FILE) else { return };
    let default = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        if let Some(at) = info.location() {
            let file = at.file().rsplit(['/', '\\']).next().unwrap_or("?");
            let _ = std::fs::write(&path, json!(format!("{file} ligne {}", at.line())).to_string());
        }
        default(info);
    }));
}

#[tauri::command]
pub fn take_crash(app: AppHandle) -> Option<String> {
    let _guard = lock_store();
    let location: Option<String> = read_json::<Option<String>>(&app, CRASH_FILE).ok().flatten().flatten();
    if location.is_some() {
        let _ = write_json(&app, CRASH_FILE, &Option::<String>::None);
    }
    location
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dsn_is_optional_and_checked() {
        assert_eq!(endpoint(None), None);
        for bad in ["", "abc", "http://0123456789abcdef@s.io/1", "https://s.io/1", "https://0123456789abcdef@s.io/x"] {
            assert_eq!(endpoint(Some(bad)), None, "{bad}");
        }
        assert_eq!(
            endpoint(Some("https://0123456789abcdef@o1.ingest.de.sentry.io/42")).as_deref(),
            Some("https://o1.ingest.de.sentry.io/api/42/envelope/?sentry_key=0123456789abcdef&sentry_version=7")
        );
    }

    #[test]
    fn refuses_links_and_unknown_fields() {
        let event = |value: &str| json!({ "event_id": "0".repeat(32), "exception": { "values": [{ "type": "TypeError", "value": value }] } });
        assert!(check(&event("x is undefined")).unwrap().contains("infer_ip"));
        assert!(check(&event("https://ade.fr/x")).is_err());
        assert!(check(&event("agenda.ICS")).is_err());
        assert!(check(&event(&"a".repeat(20_000))).is_err());
        let mut extra = event("x");
        extra["user"] = json!({ "id": 1 });
        assert!(check(&extra).is_err());
    }
}
