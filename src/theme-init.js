// Chargé de façon synchrone dans <head> : évite un flash de mauvais thème.
// settings.json (Rust) reste la source de vérité ; localStorage n'est qu'un miroir.
// Écrit en JavaScript ancien exprès : ce fichier doit tourner partout, même là où app.js ne se charge pas.
(function () {
  var root = document.documentElement;
  try {
    // Animations : choix de l'utilisateur s'il existe, sinon réglage du système.
    var motion = localStorage.getItem("mze-motion");
    if (motion ? motion === "off" : matchMedia("(prefers-reduced-motion: reduce)").matches) root.classList.add("no-motion");
    var theme = localStorage.getItem("mze-theme");
    if (theme === "light" || theme === "dark") {
      document.querySelector('meta[name="color-scheme"]').content = theme;
      if (theme === "light") root.classList.add("light");
    }
  } catch (e) {}

  // Petites fonctions absentes des navigateurs d'avant 2022.
  function define(target, name, value) {
    if (!target[name]) Object.defineProperty(target, name, { value: value, configurable: true, writable: true });
  }
  function at(i) { i = Math.trunc(i) || 0; return this[i < 0 ? this.length + i : i]; }
  define(Array.prototype, "at", at);
  define(String.prototype, "at", at);
  define(Object, "hasOwn", function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); });
  define(window, "structuredClone", function (v) { return JSON.parse(JSON.stringify(v)); }); // réglages : JSON uniquement

  // Trop ancien pour l'application : un message clair plutôt qu'un écran bloqué.
  function tooOld() {
    var splash = document.getElementById("splash");
    if (!splash || root.classList.contains("ready") || document.getElementById("tooOld")) return;
    var text = document.createElement("p");
    text.id = "tooOld";
    text.className = "splash-error";
    text.textContent = "L'application n'a pas pu démarrer. Mets à jour ton navigateur, ou « Android System WebView » dans le Play Store, puis rouvre-la.";
    splash.appendChild(text);
  }
  window.addEventListener("error", function (e) {
    if (e.target === window || (e.target && e.target.tagName === "SCRIPT")) tooOld(); // pas pour une image manquante
  }, true);
  document.addEventListener("DOMContentLoaded", function () {
    if (!("noModule" in document.createElement("script")) || !window.HTMLDialogElement) tooOld();
  });
})();
