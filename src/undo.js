// Suppression annulable, sans accès au DOM (testé avec `npm test`).

/** Durée du bandeau « Annuler ». */
export const UNDO_MS = 5000;

/** Retire un élément. `undo(liste)` le remet à sa place dans la liste du moment, sans jamais le doubler. */
export function takeOut(list, id) {
  const index = list.findIndex((x) => x.id === id);
  if (index < 0) return null;
  const item = list[index];
  return {
    item,
    rest: list.filter((x) => x.id !== id),
    undo: (current) => (current.some((x) => x.id === id) ? current : [...current.slice(0, index), item, ...current.slice(index)]),
  };
}
