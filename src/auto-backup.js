// Sauvegarde automatique : regroupe les changements rapprochés et n'écrit qu'un fichier à la fois.
// Sans accès au DOM (testé avec `npm test`).

export const AUTO_BACKUP_DELAY = 1500;

/** `write` écrit l'état du moment. Un changement pendant une écriture en déclenche une autre ensuite. */
export function createAutoBackup({ write, delay = AUTO_BACKUP_DELAY, timers = globalThis }) {
  let timer = 0, running = null, dirty = false;
  async function drain() {
    while (dirty) { dirty = false; await write(); }
    running = null;
  }
  function flush() {
    timers.clearTimeout(timer);
    if (dirty && !running) running = drain();
    return running ?? Promise.resolve();
  }
  function schedule() {
    dirty = true;
    timers.clearTimeout(timer);
    timer = timers.setTimeout(flush, delay);
  }
  function cancel() { timers.clearTimeout(timer); dirty = false; }
  return { schedule, flush, cancel };
}
