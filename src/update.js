// Version web : passe toute seule à la nouvelle version, sans interrompre ce que l'utilisateur fait.

const START_MS = 15_000; // juste après l'ouverture, recharger ne dérange personne
const CHECK_MS = 60 * 60_000;

/** Recharger maintenant ne ferait rien perdre et ne surprendrait personne ? (testé avec `npm test`) */
export const canReload = ({ dialog, typed, message, picking, touched, hidden, age }) =>
  !dialog && !typed && !message && !picking && (hidden || (!touched && age < START_MS));

export function keepUpdated(container) {
  let touched = false, picking = false, ready = false, checked = Date.now();
  const reload = () => {
    const state = {
      dialog: !!document.querySelector("dialog[open]"),
      typed: [...document.querySelectorAll('input:is([type="url"], [type="text"], [type="search"], :not([type])), textarea')].some((el) => el.value.trim()),
      message: !!document.querySelector(".toast.show"), // « Annuler » encore possible, ou enregistrement tout juste fait
      picking, touched, hidden: document.hidden, age: performance.now(),
    };
    if (ready && canReload(state)) { ready = false; location.reload(); }
  };
  for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => { touched = true; }, { capture: true, passive: true });
  // Choisir un fichier met la page en arrière-plan : ce n'est pas le moment.
  const isFile = (e) => e.target?.type === "file";
  addEventListener("click", (e) => { if (isFile(e)) picking = true; }, true);
  for (const type of ["change", "cancel"]) addEventListener(type, (e) => { if (isFile(e)) picking = false; }, true);

  // Sans version précédente, c'est la première visite : la page est déjà à jour.
  let known = !!container.controller;
  container.addEventListener("controllerchange", () => {
    if (!known) { known = true; return; }
    ready = true;
    reload();
  });
  const registered = container.register("sw.js", { scope: "./", updateViaCache: "none" });
  registered.catch(() => {});
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { setTimeout(reload, 1000); return; } // laisse finir les enregistrements
    // Une application installée peut rester ouverte des jours.
    if (Date.now() - checked < CHECK_MS) return;
    checked = Date.now();
    registered.then((r) => r.update()).catch(() => {});
  });
}
