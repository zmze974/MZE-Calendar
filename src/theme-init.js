// Chargé de façon synchrone dans <head> : évite un flash de mauvais thème.
// settings.json (Rust) reste la source de vérité ; localStorage n'est qu'un miroir.
try {
  // Animations : choix de l'utilisateur s'il existe, sinon réglage du système.
  const m = localStorage.getItem("mze-motion");
  document.documentElement.classList.toggle("no-motion", m ? m === "off" : matchMedia("(prefers-reduced-motion: reduce)").matches);
  const t = localStorage.getItem("mze-theme");
  if (t === "light" || t === "dark") {
    document.querySelector('meta[name="color-scheme"]').content = t;
  }
} catch {}
