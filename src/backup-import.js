// Enregistrement d'une sauvegarde importée. Aucun accès au réseau : la synchronisation vient après.
// Sans accès au DOM (testé avec `npm test`).

/**
 * Tout ou rien : si une écriture échoue, celles d'avant sont annulées puis l'erreur est relancée.
 * @param merged résultat de `mergeBackup` ; @param previous données présentes avant l'import.
 * @returns réglages enregistrés, et `cacheError` si seuls les cours n'ont pas pu être gardés.
 */
export async function storeBackup(invoke, previous, merged) {
  const undo = [];
  let settings;
  try {
    for (const name of ["homework", "absences"]) {
      await invoke(`save_${name}`, { items: merged[name], base: previous[name] });
      undo.push(() => invoke(`save_${name}`, { items: previous[name], base: merged[name] }));
    }
    settings = await invoke("save_settings", { settings: merged.settings, base: previous.settings });
  } catch (err) {
    await Promise.allSettled(undo.map((back) => back()));
    throw err;
  }
  // Après les réglages : leur enregistrement efface les cours des agendas inconnus.
  let cacheError = null;
  if (Object.keys(merged.restored).length) {
    try { await invoke("restore_cache", { entries: merged.restored }); } catch (err) { cacheError = err; }
  }
  return { settings, cacheError };
}
