use std::{env, fs};

/// DSN Sentry : variable d'environnement (GitHub Actions) ou fichier `.env`. Jamais dans le code.
fn sentry_dsn() -> Option<String> {
    let from_file = || {
        let text = fs::read_to_string("../.env").ok()?;
        let value = text.lines().find_map(|l| l.strip_prefix("SENTRY_DSN="))?;
        Some(value.trim().trim_matches(['"', '\'']).to_string())
    };
    env::var("SENTRY_DSN").ok().filter(|v| !v.trim().is_empty()).or_else(from_file).filter(|v| !v.is_empty())
}

fn main() {
    println!("cargo:rerun-if-changed=../.env");
    println!("cargo:rerun-if-env-changed=SENTRY_DSN");
    if let Some(dsn) = sentry_dsn() {
        println!("cargo:rustc-env=MERIDIAN_SENTRY_DSN={}", dsn.trim());
    }
    // Google Play exige des bibliothèques compatibles avec les pages mémoire de 16 Ko.
    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        println!("cargo:rustc-link-arg=-Wl,-z,max-page-size=16384");
    }
    tauri_build::build()
}
