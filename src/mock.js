// Données factices utilisées UNIQUEMENT quand l'app est ouverte dans un
// navigateur classique (sans Tauri), pour travailler sur l'UI rapidement.

const KEY = "mze-mock-settings";

function at(dayOffset, h, m = 0) {
  const d = new Date();
  const monday = new Date(d);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  monday.setDate(monday.getDate() + dayOffset);
  monday.setHours(h, m, 0, 0);
  return monday.toISOString();
}

function sampleCourses() {
  const today = (new Date().getDay() + 6) % 7;
  const now = new Date();
  const list = [
    [0, 8, 0, 10, 0, "R1.01 Initiation au développement", "CM", "Amphi A", ["DUPONT Jean"]],
    [0, 10, 15, 12, 15, "R1.03 Architecture des ordinateurs", "TD", "Salle 204", ["G1-TD1", "MARTIN Claire"]],
    [1, 9, 0, 12, 0, "SAÉ 1.01 Implémentation d'un besoin", "TP", "Labo info 3", ["G1-TP1a"]],
    [2, 13, 30, 15, 30, "Anglais", "TD", "Salle 112", ["SMITH Anna"]],
    [3, 8, 0, 10, 0, "R1.06 Mathématiques discrètes", "CM", "Amphi B", ["BERNARD Luc"]],
    [3, 9, 0, 11, 0, "R1.10 Introduction à la gestion des systèmes d'information et des organisations", "TD", "Bâtiment Sciences et Technologies — Salle polyvalente 3.14 (rez-de-chaussée)", ["G1-TD1", "LONGUENOM-DEPARTEMENTAL Marie-Christine"]],
    [4, 14, 0, 17, 0, "R1.04 Systèmes d'exploitation", "TP", "Labo info 1", ["G1-TP1a", "PETIT Marc"]],
  ];
  // Aujourd'hui : une journée type sans chevauchement, avec un cours « en cours »
  // pour visualiser l'indicateur temps réel.
  for (let i = list.length - 1; i >= 0; i--) if (list[i][0] === today) list.splice(i, 1);
  const h = now.getHours();
  if (h >= 3) list.push([today, Math.max(0, h - 3), 0, Math.max(1, h - 1), 0, "R1.06 Mathématiques discrètes", "CM", "Amphi B", ["BERNARD Luc"]]);
  list.push([today, Math.max(0, h - 1), 0, Math.min(23, h + 1), 0, "R1.01 Initiation au développement", "TD", "Salle 210", ["G1-TD1", "DUPONT Jean"]]);
  list.push([today, Math.min(22, h + 2), 0, Math.min(23, h + 3), 30, "Communication professionnelle", null, "Salle 015", []]);
  return list.map(([d, sh, sm, eh, em, subject, courseType, location, details], i) => ({
    uid: `mock-${i}`, subject, courseType, location, details,
    start: at(d, sh, sm), end: at(d, eh, em), allDay: false,
  }));
}

export async function mockInvoke(cmd, args = {}) {
  await new Promise((r) => setTimeout(r, 300));
  const settings = JSON.parse(localStorage.getItem(KEY) ?? '{"icsUrl":null,"theme":"dark"}');
  switch (cmd) {
    case "load_settings": return settings;
    case "save_settings": {
      if (args.url != null) settings.icsUrl = args.url.trim();
      if (args.theme != null) settings.theme = args.theme;
      localStorage.setItem(KEY, JSON.stringify(settings));
      return settings;
    }
    case "load_cached_schedule":
    case "fetch_schedule":
      if (cmd === "fetch_schedule" && !/^(https?|webcal):\/\//i.test(args.url?.trim() ?? "")) {
        throw "Lien invalide : ce n'est pas une adresse web.";
      }
      return { fetchedAt: new Date().toISOString(), sourceUrl: args.url ?? "", courses: sampleCourses() };
    default: throw `Commande inconnue : ${cmd}`;
  }
}
