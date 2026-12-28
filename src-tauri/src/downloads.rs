//! Android : enregistrement direct dans le dossier Téléchargements, sans permission.
//!
//! La fenêtre « Enregistrer sous » crée le fichier avant que l'application l'écrive. Si Android
//! ferme l'application pendant ce temps, pour libérer de la mémoire, il reste un fichier de
//! 0 octet sans aucun message. Ici, le fichier est écrit d'un coup, puis sa taille est vérifiée.

use std::{sync::mpsc, time::Duration};

use jni::{
    errors::Result as Jni,
    objects::{JObject, JValue},
    JNIEnv,
};
use tauri::{AppHandle, Manager};

const MEDIA_STORE_MIN_API: i32 = 29;

/// `Ok(false)` : Android trop ancien (< 10), il faut passer par « Enregistrer sous ».
pub fn save(app: &AppHandle, name: &str, mime: &str, content: &str) -> Result<bool, String> {
    let window = app.get_webview_window("main").ok_or("fenêtre introuvable")?;
    let (tx, rx) = mpsc::channel();
    let (name, mime, content) = (name.to_owned(), mime.to_owned(), content.to_owned());
    window
        .with_webview(move |webview| {
            webview.jni_handle().exec(move |env, activity, _| {
                let result = write(env, activity, &name, &mime, content.as_bytes());
                let _ = env.exception_clear(); // une exception Java en attente fermerait l'application
                let _ = tx.send(result);
            });
        })
        .map_err(|e| e.to_string())?;
    match rx.recv_timeout(Duration::from_secs(30)) {
        Ok(Ok(done)) => done,
        Ok(Err(e)) => Err(format!("écriture impossible ({e})")),
        Err(_) => Err("Android n'a pas répondu".into()),
    }
}

fn write(env: &mut JNIEnv, activity: &JObject, name: &str, mime: &str, bytes: &[u8]) -> Jni<Result<bool, String>> {
    if env.get_static_field("android/os/Build$VERSION", "SDK_INT", "I")?.i()? < MEDIA_STORE_MIN_API {
        return Ok(Ok(false));
    }
    let resolver = env
        .call_method(activity, "getContentResolver", "()Landroid/content/ContentResolver;", &[])?
        .l()?;
    let values = env.new_object("android/content/ContentValues", "()V", &[])?;
    for (key, value) in [("_display_name", name), ("mime_type", mime), ("relative_path", "Download/")] {
        let (key, value) = (env.new_string(key)?, env.new_string(value)?);
        env.call_method(&values, "put", "(Ljava/lang/String;Ljava/lang/String;)V", &[(&key).into(), (&value).into()])?;
    }
    set_pending(env, &values, 1)?; // invisible tant qu'il n'est pas complet

    let folder = env
        .get_static_field("android/provider/MediaStore$Downloads", "EXTERNAL_CONTENT_URI", "Landroid/net/Uri;")?
        .l()?;
    let uri = env
        .call_method(
            &resolver,
            "insert",
            "(Landroid/net/Uri;Landroid/content/ContentValues;)Landroid/net/Uri;",
            &[(&folder).into(), (&values).into()],
        )?
        .l()?;
    if uri.is_null() {
        return Ok(Err("Android a refusé de créer le fichier".into()));
    }

    match fill(env, &resolver, &uri, &values, bytes) {
        Ok(size) if size == bytes.len() as i64 => Ok(Ok(true)),
        other => {
            let _ = env.exception_clear();
            let none = JObject::null();
            let _ = env.call_method(
                &resolver,
                "delete",
                "(Landroid/net/Uri;Ljava/lang/String;[Ljava/lang/String;)I",
                &[(&uri).into(), (&none).into(), (&none).into()],
            );
            other.map(|size| Err(format!("fichier incomplet ({size} octets sur {})", bytes.len())))
        }
    }
}

/// Écrit le contenu, publie le fichier et renvoie sa taille réelle.
fn fill(env: &mut JNIEnv, resolver: &JObject, uri: &JObject, values: &JObject, bytes: &[u8]) -> Jni<i64> {
    let stream = env
        .call_method(resolver, "openOutputStream", "(Landroid/net/Uri;)Ljava/io/OutputStream;", &[uri.into()])?
        .l()?;
    let data = env.byte_array_from_slice(bytes)?;
    env.call_method(&stream, "write", "([B)V", &[(&data).into()])?;
    env.call_method(&stream, "close", "()V", &[])?;

    let mode = env.new_string("r")?;
    let file = env
        .call_method(
            resolver,
            "openFileDescriptor",
            "(Landroid/net/Uri;Ljava/lang/String;)Landroid/os/ParcelFileDescriptor;",
            &[uri.into(), (&mode).into()],
        )?
        .l()?;
    let size = env.call_method(&file, "getStatSize", "()J", &[])?.j()?;
    env.call_method(&file, "close", "()V", &[])?;

    env.call_method(values, "clear", "()V", &[])?;
    set_pending(env, values, 0)?;
    let none = JObject::null();
    env.call_method(
        resolver,
        "update",
        "(Landroid/net/Uri;Landroid/content/ContentValues;Ljava/lang/String;[Ljava/lang/String;)I",
        &[uri.into(), values.into(), (&none).into(), (&none).into()],
    )?;
    Ok(size)
}

fn set_pending(env: &mut JNIEnv, values: &JObject, pending: i32) -> Jni<()> {
    let key = env.new_string("is_pending")?;
    let value = env
        .call_static_method("java/lang/Integer", "valueOf", "(I)Ljava/lang/Integer;", &[JValue::Int(pending)])?
        .l()?;
    env.call_method(values, "put", "(Ljava/lang/String;Ljava/lang/Integer;)V", &[(&key).into(), (&value).into()])?;
    Ok(())
}
