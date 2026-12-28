// Bouton Retour. Sans accès au DOM : tout est fourni par l'appelant (testé avec `npm test`).

export const EXIT_PRESSES = 3;
export const EXIT_DELAY = 2000;

/**
 * Un appui ferme la fenêtre du dessus, sinon ramène à l'emploi du temps, sinon compte vers la sortie.
 * Renvoie « handled », « warn » ou « quit ». `onExpire` : le délai est passé, le compteur repart à zéro.
 */
export function createBack({ closeTop, goHome, warn, quit, onExpire = () => {}, presses = EXIT_PRESSES, delay = EXIT_DELAY, timers = globalThis }) {
  let count = 0, timer = 0;
  const reset = () => { timers.clearTimeout(timer); count = 0; };
  return function press() {
    timers.clearTimeout(timer);
    if (closeTop() || goHome()) { reset(); return "handled"; }
    count++;
    if (count >= presses) { reset(); quit(); return "quit"; }
    warn(presses - count);
    timer = timers.setTimeout(() => { reset(); onExpire(); }, delay);
    return "warn";
  };
}

/**
 * Navigateur : seul l'historique permet de voir un Retour. `depth` entrées sont ajoutées une seule fois ;
 * ensuite on ne fait que s'y déplacer, donc l'historique ne grandit pas et ne tourne pas en boucle.
 * Une fois à la première entrée, le Retour suivant quitte la page normalement.
 */
export function watchHistory(win, depth, handlers) {
  const { history } = win;
  let at = history.state?.back;
  if (at !== depth) {
    history.replaceState({ back: 0 }, "");
    for (let i = 1; i <= depth; i++) history.pushState({ back: i }, "");
    at = depth;
  }
  const restore = () => { if (at < depth) history.go(depth - at); };
  const press = createBack({ ...handlers, presses: depth + 1, onExpire: restore });
  win.addEventListener("popstate", (e) => {
    const to = e.state?.back;
    if (!Number.isInteger(to)) return;
    const back = to < at;
    at = to;
    if (back && press() === "handled") restore();
  });
  // Page retrouvée après l'avoir quittée.
  win.addEventListener("pageshow", (e) => { if (e.persisted) restore(); });
}
