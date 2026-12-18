<div align="center">

<img src="docs/logo.png" width="128" alt="Logo MZE Calendar : un paille-en-queue blanc sur fond bleu">

# MZE Calendar

**Ton emploi du temps universitaire (.ics / ADE), rapide, minimaliste et disponible hors-ligne.**

[![Rust](https://img.shields.io/badge/Rust-stable-0A84FF?logo=rust&logoColor=white)](https://www.rust-lang.org)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-0A84FF?logo=tauri&logoColor=white)](https://v2.tauri.app)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-0A84FF)](LICENSE)
[![Windows | Android](https://img.shields.io/badge/plateformes-Windows%20%7C%20Android-0A84FF)](#télécharger)
[![Release](https://img.shields.io/github/v/release/zmze974/MZE-Calendar?color=0A84FF&label=release)](https://github.com/zmze974/MZE-Calendar/releases/latest)

<a id="télécharger"></a>
[![Télécharger pour Android (.apk)](https://img.shields.io/badge/Android-.apk-0A84FF?style=for-the-badge&logo=android&logoColor=white)](https://github.com/zmze974/MZE-Calendar/releases/latest)
[![Télécharger pour Windows (.exe)](https://img.shields.io/badge/Windows-.exe-004CE1?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/zmze974/MZE-Calendar/releases/latest)
[![Télécharger pour Windows (.msi)](https://img.shields.io/badge/Windows-.msi-004CE1?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/zmze974/MZE-Calendar/releases/latest)

[Aperçu](#aperçu) · [Fonctionnalités](#fonctionnalités) · [Feuille de route](#feuille-de-route) · [Confidentialité & RGPD](#confidentialité--rgpd) · [Charte graphique](docs/BRAND.md) · [Releases](https://github.com/zmze974/MZE-Calendar/releases)

</div>

---

## Aperçu

<p align="center">
  <img src="docs/promo/apercu-clair.webp" width="300" alt="MZE Calendar en thème clair : vue du jour avec le cours en cours et sa progression">
  &nbsp;
  <img src="docs/promo/apercu-sombre.webp" width="300" alt="MZE Calendar en thème sombre : vue du jour, pastille Aujourd'hui et devoir à faire">
</p>

<p align="center">
  <img src="docs/promo/fonctionnalites.webp" width="100%" alt="Fonctionnalités : cours du jour, multi-agendas, devoirs, recherche instantanée, tuto, hors-ligne, suivi en temps réel, données locales">
</p>

<sub>Visuels de présentation : certaines fonctionnalités montrées (multi-agendas, devoirs, recherche) arrivent dans les prochaines versions, voir la <a href="#feuille-de-route">feuille de route</a>.</sub>

<details>
<summary><b>Captures de la version actuelle</b></summary>
<br>

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/onboarding.jpg" width="260" alt="Écran d'accueil : coller son lien .ics"><br><sub><b>Onboarding</b></sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/day-dark.jpg" width="260" alt="Vue jour en thème sombre, avec le cours en cours mis en évidence"><br><sub><b>Vue jour — sombre</b></sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/day-light.jpg" width="260" alt="Vue jour en thème clair"><br><sub><b>Vue jour — clair</b></sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/settings.jpg" width="260" alt="Réglages : lien .ics, thème et dernière synchronisation"><br><sub><b>Réglages</b></sub></td>
  </tr>
</table>

<sub>Captures réalisées avec des cours de démonstration.</sub>

</details>

## Pourquoi MZE Calendar ?

| | |
|---|---|
| ⚡ **Instantané** | L'emploi du temps s'affiche depuis le cache local, avant même le réseau |
| 📴 **Hors-ligne** | Pas de réseau ? Les derniers cours restent visibles, jamais effacés |
| 🔒 **Privé** | Aucun compte, aucun serveur, aucun traçage : tout reste sur ton appareil |
| 🎓 **Universel** | Tout lien `.ics` : ADE, Celcat, Hyperplanning… |
| 🪶 **Léger** | Application native Tauri : installeur Windows d'environ 2 Mo |
| 🎨 **Épuré** | Design minimaliste inspiré d'iOS, thèmes sombre et clair |

## Fonctionnalités

- **Onboarding en un lien** : colle ton lien `.ics`, avec une aide pas à pas « Comment trouver mon lien ? ».
- **Vue semaine et vue jour** : cartes claires avec horaires, matière, type (CM / TD / TP), salle et enseignant.
- **Cours en cours** mis en évidence avec sa progression, pauses et chevauchements signalés.
- **Couleur par matière**, toujours la même d'une semaine à l'autre.
- **Synchronisation** : bouton, geste « tirer pour actualiser », et automatique au-delà de 30 minutes.
- **Hors-ligne** : en cas d'échec réseau, indicateur discret « Hors ligne — dernière maj : HH:MM ».
- **Pastille « Aujourd'hui »** pour revenir au jour même, gestes de balayage pour changer de jour.
- **Thème sombre ou clair**, écran de lancement animé, prise en charge du poinçon caméra et de la barre gestuelle Android.

## Confidentialité & RGPD

MZE Calendar est conçu pour ne collecter **aucune donnée personnelle**.

| | |
|---|---|
| **Aucun serveur MZE** | L'application fonctionne entièrement en local : pas de compte, pas de mesure d'audience, pas de publicité |
| **Données locales uniquement** | `settings.json` (ton lien `.ics` et ton thème), `schedule_cache.json` (dernier emploi du temps), `homework.json` (devoirs, à partir de la v0.2.0) |
| **Une seule connexion** | Une requête HTTPS directe vers le serveur de ton établissement (celui de ton lien `.ics`). Comme pour toute connexion, ce serveur voit ton adresse IP et l'identifiant `MZE-Calendar/<version>` |
| **Effacement** | Remplace ton lien dans les réglages ou désinstalle l'application pour tout supprimer. Un bouton « Réinitialiser mes données » arrive en v0.0.5 |

Les fichiers d'installation sont distribués via GitHub Releases, soumis à la [politique de confidentialité de GitHub](https://docs.github.com/fr/site-policy/privacy-policies/github-general-privacy-statement).

## Feuille de route

Priorité : une version très propre et utilisable au quotidien, puis les fonctionnalités une par une.

| Version | Contenu |
|---|---|
| **v0.0.1 → v0.0.4** ✅ | Base Windows + Android, cache hors-ligne, correctif TLS des serveurs ADE, pastille « Aujourd'hui », écran de lancement, aide pour trouver son lien |
| **v0.0.5** | Keystore Android définitif (mises à jour sans désinstaller), vérification antivirus / faux positifs, encart **Confidentialité & RGPD** dans les réglages, logo officiel, pastille en rouge accessible |
| **v0.0.6** | **Accessibilité complète** : TalkBack, VoiceOver, annonces `aria-live`, focus clavier, `prefers-reduced-motion` |
| **v0.1.0** | **Multi-agendas** (nom et couleur par personne, afficher / masquer) + options : masquer les cours terminés, afficher sam / dim, appui long pour copier / partager un cours |
| **v0.2.0** | Espace **Devoirs** : onglet en bas, to-do liée aux matières, date du prochain cours calculée automatiquement |
| **v0.3.0** | **Skeleton screens**, barre de progression avec étapes réelles, *optimistic UI*, mode **bas débit / Wi-Fi prioritaire** |
| **v0.4.0** | **Recherche instantanée** (ex. `R3.10` → prochains cours sur 1 à 3 mois) + recherches récentes |
| **v0.5.0** | **Coefficients & matières** selon l'année / le parcours |
| **v0.9.x** | Bêta avec 5 à 10 testeurs, vérifications finales |
| **v1.0.0 — 19 janvier 2027** | 🚀 Sortie officielle publique (Windows + Android) |
| **Après la v1.0.0** | Widgets d'accueil et d'écran verrouillé, activités en direct (Dynamic Island / HyperOS), support iOS (`.ipa`) |

La v0.0.3 a été sautée : Android refuse d'installer un numéro de version inférieur par-dessus un numéro supérieur. Détail des versions dans le [CHANGELOG](CHANGELOG.md).

## Limites connues

- Les événements récurrents (`RRULE`) ne sont pas encore développés : ADE et la plupart des exports universitaires n'en utilisent pas.
- Les liens `http://` (non chiffrés) sont bloqués par Android : utilise un lien `https://`.
- Tant que le keystore définitif n'est pas en place (v0.0.5), chaque nouvelle version Android demande de désinstaller la précédente.

<details>
<summary><b>Développement</b></summary>

### Stack

Tauri v2 · Rust (`reqwest` + `rustls`, `ical`, `chrono`) · HTML / CSS / JS sans bundler.

```
MZE-Calendar/
├── src/                  # interface (HTML, CSS, JS)
├── src-tauri/
│   ├── src/lib.rs        # commandes Tauri, cache, réseau
│   ├── src/ics_parser.rs # lecture .ics + fuseaux horaires
│   ├── certs/            # certificats intermédiaires GÉANT embarqués
│   └── icons/            # icônes Windows et Android
├── docs/                 # charte graphique, logo, captures
└── .github/workflows/    # compilation des releases
```

### Lancer en local

Prérequis : [Rust](https://rustup.rs), Node.js 20+ et WebView2 (inclus dans Windows 11).

```powershell
npm install
npm run dev
cargo test --manifest-path src-tauri/Cargo.toml
```

Pour travailler uniquement l'interface, sers le dossier `src/` avec un serveur statique : `mock.js` fournit des cours de démonstration.
Sous Windows, si la compilation échoue avec `LNK1104`, le chemin du projet est trop long : clone le dépôt dans un dossier court (ex. `C:\dev\MZE-Calendar`).

### Android

Prérequis : Android Studio (SDK + NDK), Java 17, variables `ANDROID_HOME` et `NDK_HOME`.

```powershell
rustup target add aarch64-linux-android armv7-linux-androideabi
npm run android:init
npm run android:dev
```

Les icônes Android du dépôt (`src-tauri/icons/android/`) utilisent un premier plan plein cadre : ne pas les régénérer avec `tauri icon` sans repasser le fond en bleu.

### Versions et publication

Versionnage sémantique jusqu'à la v1.0.0 : `0.0.x` pour les corrections, `0.x.0` pour chaque nouvelle fonctionnalité.
À chaque version : numéro mis à jour dans `package.json`, `src-tauri/Cargo.toml` et `src-tauri/tauri.conf.json`, entrée dans le [CHANGELOG](CHANGELOG.md), puis :

```powershell
git tag v0.0.5
git push origin v0.0.5
```

Le workflow compile l'installeur Windows et l'APK Android et les publie dans Releases.
Pour des APK signés avec une clé stable, ajouter les secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` et `ANDROID_KEY_ALIAS`.

</details>

## Licence

Distribué sous licence **MIT** — voir [LICENSE](LICENSE).

<div align="center">
<sub>Fait à La Réunion 🇷🇪 pour les étudiants.</sub>
</div>
