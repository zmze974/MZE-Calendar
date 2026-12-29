// Seul endroit du projet où du HTML est transformé en éléments.
// Le texte est analysé dans un document inerte (rien ne s'exécute, rien ne se
// charge), puis tout ce qui n'est pas dans les listes ci-dessous est supprimé.
// C'est une seconde barrière : les données externes passent d'abord par `esc`.

const TAGS = new Set(["article", "b", "br", "button", "circle", "code", "dd", "div", "dl", "dt", "ellipse", "fieldset", "g", "h2", "h3",
  "i", "input", "label", "legend", "li", "line", "ol", "option", "p", "path", "polygon", "polyline", "rect", "section", "small", "span", "strong", "svg", "ul"]);

const ATTRS = new Set(["checked", "class", "cx", "cy", "d", "disabled", "fill", "for", "height", "hidden", "id", "name", "points", "r", "role", "rx", "ry",
  "selected", "tabindex", "title", "type", "value", "viewbox", "width", "x", "x1", "x2", "y", "y1", "y2", "transform", "opacity"]);
const allowed = (name) => ATTRS.has(name) || /^(aria|data)-[a-z-]+$/.test(name);

/** `data-css="--c:#fff;top:10%"` : la CSP interdit les attributs `style`. */
function applyCss(el) {
  for (const rule of el.dataset.css.split(";")) {
    const at = rule.indexOf(":");
    if (at > 0) el.style.setProperty(rule.slice(0, at).trim(), rule.slice(at + 1).trim());
  }
  el.removeAttribute("data-css");
}

/** Sélecteur du même élément après un nouveau dessin, d'après son `id` ou ses `data-…`. */
function selectorOf(el) {
  const keys = [...el.attributes].filter((a) => a.name === "id" || a.name.startsWith("data-"));
  return keys.length ? el.localName + keys.map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join("") : "";
}

export function setHtml(target, html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  for (const el of [...template.content.querySelectorAll("*")]) {
    if (!TAGS.has(el.localName)) { el.remove(); continue; }
    for (const { name } of [...el.attributes]) if (!allowed(name.toLowerCase())) el.removeAttribute(name);
    if (el.hasAttribute("data-css")) applyCss(el);
  }
  // Redessiner ne doit pas faire perdre sa place à quelqu'un qui navigue au clavier.
  const focused = target.contains(document.activeElement) ? selectorOf(document.activeElement) : "";
  target.replaceChildren(template.content);
  if (focused) target.querySelector(focused)?.focus({ preventScroll: true });
}
