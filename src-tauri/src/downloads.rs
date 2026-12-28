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
    run(app, name, mime, content, false)
}

/// Comme `save`, mais remplace la copie précédente au lieu d'en ajouter une.
pub fn replace(app: &AppHandle, name: &str, mime: &str, content: &str) -> Result<bool, String> {
    run(app, name, mime, content, true)
}

fn run(app: &AppHandle, name: &str, mime: &str, content: &str, replace: bool) -> Result<bool, String> {
    let window = app.get_webview_window("main").ok_or("fenêtre introuvable")?;
    let (tx, rx) = mpsc::channel();
    let (name, mime, content) = (name.to_owned(), mime.to_owned(), content.to_owned());
    window
        .with_webview(move |webview| {
            webview.jni_handle().exec(move |env, activity, _| {
                let result = write(env, activity, &name, &mime, content.as_bytes(), replace);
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

fn write(env: &mut JNIEnv, activity: &JObject, name: &str, mime: &str, bytes: &[u8], replace: bool) -> Jni<Result<bool, String>> {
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

    // La copie précédente n'est supprimée qu'une fois la nouvelle écrite et vérifiée.
    let result = fill(env, &resolver, &uri, bytes).and_then(|size| {
        if size == bytes.len() as i64 {
            if replace {
                delete_previous(env, activity, &resolver, &folder, &uri, name)?;
            }
            publish(env, &resolver, &uri, &values, name)?;
        }
        Ok(size)
    });
    match result {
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

/// Écrit le contenu et renvoie la taille réelle du fichier.
fn fill(env: &mut JNIEnv, resolver: &JObject, uri: &JObject, bytes: &[u8]) -> Jni<i64> {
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
    Ok(size)
}

/// Supprime les anciennes copies de cette application, y compris « nom (1).json » : Android ajoute
/// ce numéro si une installation précédente a laissé un fichier du même nom, qu'on ne peut pas toucher.
fn delete_previous(env: &mut JNIEnv, activity: &JObject, resolver: &JObject, folder: &JObject, uri: &JObject, name: &str) -> Jni<()> {
    let id = env
        .call_static_method("android/content/ContentUris", "parseId", "(Landroid/net/Uri;)J", &[uri.into()])?
        .j()?;
    let package = env.call_method(activity, "getPackageName", "()Ljava/lang/String;", &[])?.l()?;
    let selection = env.new_string("_display_name LIKE ? AND owner_package_name = ? AND _id != ?")?;
    let (stem, extension) = name.rsplit_once('.').unwrap_or((name, ""));
    let pattern = env.new_string(format!("{stem}%.{extension}"))?;
    let id = env.new_string(id.to_string())?;
    let args = env.new_object_array(3, "java/lang/String", &pattern)?;
    env.set_object_array_element(&args, 1, &package)?;
    env.set_object_array_element(&args, 2, &id)?;
    env.call_method(
        resolver,
        "delete",
        "(Landroid/net/Uri;Ljava/lang/String;[Ljava/lang/String;)I",
        &[folder.into(), (&selection).into(), (&args).into()],
    )?;
    Ok(())
}

/// Rend le fichier visible, sous son nom définitif.
fn publish(env: &mut JNIEnv, resolver: &JObject, uri: &JObject, values: &JObject, name: &str) -> Jni<()> {
    env.call_method(values, "clear", "()V", &[])?;
    set_pending(env, values, 0)?;
    let (key, value) = (env.new_string("_display_name")?, env.new_string(name)?);
    env.call_method(values, "put", "(Ljava/lang/String;Ljava/lang/String;)V", &[(&key).into(), (&value).into()])?;
    let none = JObject::null();
    env.call_method(
        resolver,
        "update",
        "(Landroid/net/Uri;Landroid/content/ContentValues;Ljava/lang/String;[Ljava/lang/String;)I",
        &[uri.into(), values.into(), (&none).into(), (&none).into()],
    )?;
    Ok(())
}

fn set_pending(env: &mut JNIEnv, values: &JObject, pending: i32) -> Jni<()> {
    let key = env.new_string("is_pending")?;
    let value = env
        .call_static_method("java/lang/Integer", "valueOf", "(I)Ljava/lang/Integer;", &[JValue::Int(pending)])?
        .l()?;
    env.call_method(values, "put", "(Ljava/lang/String;Ljava/lang/Integer;)V", &[(&key).into(), (&value).into()])?;
    Ok(())
}
