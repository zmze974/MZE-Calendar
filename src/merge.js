// Version web : deux onglets ouverts enregistrent dans le même stockage.
// Chacun n'applique que ce qu'il a changé, au lieu de remplacer le travail de l'autre.
// Sans accès au DOM (testé avec `npm test`).

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const byId = (list) => new Map(list.map((x) => [x.id, x]));

/**
 * @param base liste d'où part cet onglet ; @param mine sa nouvelle liste ;
 * @param stored liste enregistrée, peut-être changée depuis par un autre onglet.
 */
export function mergeList(base, mine, stored) {
  if (same(base, stored)) return mine;
  const before = byId(base), here = byId(mine), there = byId(stored);
  const changedHere = (x) => !same(before.get(x.id), x);
  const out = [];
  for (const x of stored) {
    const own = here.get(x.id);
    if (own) out.push(changedHere(own) ? own : x);
    else if (!before.has(x.id)) out.push(x); // ajouté ailleurs ; sinon supprimé ici
  }
  // Ajouté ici, ou supprimé ailleurs mais modifié ici : dans le doute, on garde.
  for (const x of mine) if (!there.has(x.id) && changedHere(x)) out.push(x);
  return out;
}

/** Réglage par réglage ; les agendas un par un. */
export function mergeSettings(base, mine, stored) {
  const out = { ...stored };
  for (const key of Object.keys(mine)) {
    if (key === "calendars") out.calendars = mergeList(base.calendars ?? [], mine.calendars, stored.calendars ?? []);
    else if (!same(base[key], mine[key]) || !(key in stored)) out[key] = mine[key];
  }
  return out;
}
