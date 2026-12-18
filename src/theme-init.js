// Chargé de façon synchrone dans <head> : évite un flash de mauvais thème.
// settings.json (Rust) reste la source de vérité ; localStorage n'est qu'un miroir.
try {
  const t = localStorage.getItem("mze-theme");
  if (t === "light" || t === "dark") {
    document.querySelector('meta[name="color-scheme"]').content = t;
  }
} catch {}
