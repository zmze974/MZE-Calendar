<div align="center">

<img src="docs/logo.png" width="128" alt="Logo Meridian : un paille-en-queue blanc sur fond bleu">

# Meridian

**Ton emploi du temps universitaire (.ics / ADE), rapide, minimaliste et disponible hors-ligne.**

[![Rust](https://img.shields.io/badge/Rust-stable-0A84FF?logo=rust&logoColor=white)](https://www.rust-lang.org)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-0A84FF?logo=tauri&logoColor=white)](https://v2.tauri.app)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-0A84FF)](LICENSE)
[![Windows | Android](https://img.shields.io/badge/plateformes-Windows%20%7C%20Android-0A84FF)](#télécharger)
[![Release](https://img.shields.io/github/v/release/zmze974/Meridian?color=0A84FF&label=release)](https://github.com/zmze974/Meridian/releases/latest)

<a id="télécharger"></a>
[![Télécharger pour Android (.apk)](https://img.shields.io/badge/Android-.apk-0A84FF?style=for-the-badge&logo=android&logoColor=white)](https://github.com/zmze974/Meridian/releases/latest)
[![Télécharger pour Windows (.msi)](https://img.shields.io/badge/Windows-.msi-004CE1?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/zmze974/Meridian/releases/latest)

[Aperçu](#aperçu) · [Fonctionnalités](#fonctionnalités) · [iPhone et web](https://zmze974.github.io/Meridian/) · [Confidentialité & RGPD](#confidentialité--rgpd) · [Charte graphique](docs/BRAND.md) · [Releases](https://github.com/zmze974/Meridian/releases)

</div>

---

## Aperçu

<p align="center">
  <img src="web/assets/screenshots/jour.png" width="260" alt="Emploi du temps du jour, en thème sombre">
  &nbsp;
  <img src="web/assets/screenshots/absences.png" width="260" alt="Suivi des absences par semestre, avec les seuils de 5 % et 10 %">
</p>
<p align="center">
  <img src="web/assets/screenshots/semaine.png" width="100%" alt="Semaine complète sur ordinateur">
</p>

<sub>Captures réalisées avec des cours de démonstration.</sub>

## Le nom

Un **méridien** relie les deux pôles et sert de repère aux fuseaux horaires. Meridian est né à La Réunion (UTC+4), avec une idée simple : te donner la bonne heure de cours, sur ton campus comme en voyage. L'application s'appelait MZE Calendar avant la v1.0.0.

## Pourquoi Meridian ?

| | |
|---|---|
| ⚡ **Instantané** | L'emploi du temps s'affiche depuis le cache local, avant même le réseau |
| 📴 **Hors-ligne** | Pas de réseau ? Les derniers cours restent visibles, jamais effacés |
| 🔒 **Privé** | Aucun compte, aucun traçage : tout reste sur ton appareil |
| 🎓 **Universel** | Tout lien `.ics` : ADE, Celcat, Hyperplanning… |
| 🪶 **Léger** | Application native Tauri : installeur Windows d'environ 2 Mo |
| 🎨 **Épuré** | Design minimaliste inspiré d'iOS, thèmes sombre et clair |

## Fonctionnalités

- **Emploi du temps** jour et semaine, plusieurs agendas, recherche instantanée, export `.ics`.
- **Ajout par lien ou QR code** ADE, lu entièrement sur l'appareil.
- **Horaires corrigés** à partir de la description des cours, heure de La Réunion ou heure locale.
- **Devoirs** : ajout en une phrase (« R315 vendredi TP Wireshark »), partage par QR code ou code texte.
- **Absences** : cumul par semestre et par matière, seuils de 5 % et 10 %.
- **Sauvegarde** `.json` automatique (Windows, Android 10 et plus) ou manuelle.
- **Hors ligne**, thèmes sombre et clair, animations désactivables.

## Confidentialité & RGPD

Meridian est conçu pour ne collecter **aucune donnée personnelle**.

| | |
|---|---|
| **Aucun compte** | L'application fonctionne entièrement en local : pas de compte, pas de mesure d'audience, pas de publicité |
| **Données locales uniquement** | Agendas, réglages, cours, devoirs et absences restent sur ton appareil |
| **Connexion à ton agenda** | Une requête HTTPS directe vers le serveur de ton établissement (celui de ton lien `.ics`). Comme pour toute connexion, ce serveur voit ton adresse IP et l'identifiant `Meridian/<version>` |
| **Version web** | Si l'établissement bloque les sites web (CORS), le lien passe par un [relais sans journal ni stockage](proxy/README.md), hébergé par Cloudflare. Les applications Android et Windows restent 100 % directes |
| **Rapports d'erreur** | Anonymes (Sentry), sans lien, cours, devoir ni absence. À couper dans Réglages |
| **Effacement** | **Réglages → Réinitialiser mes données**. Les fichiers de sauvegarde que tu as gardés sont à supprimer à part |

Détails : [politique de confidentialité](https://zmze974.github.io/Meridian/privacy.html). Les fichiers d'installation sont distribués via GitHub Releases, soumis à la [politique de confidentialité de GitHub](https://docs.github.com/fr/site-policy/privacy-policies/github-general-privacy-statement).

## Limites connues

- Les événements récurrents (`RRULE`) ne sont pas encore développés : ADE et la plupart des exports universitaires n'en utilisent pas.
- Les liens `http://` (non chiffrés) sont bloqués par Android : utilise un lien `https://`.
- Android : une version installée depuis Google Play et une version `.apk` de GitHub ne peuvent pas se mettre à jour l'une l'autre.

<details>
<summary><b>Développement</b></summary>

### Stack

Tauri v2 · Rust (`reqwest` + `rustls`, `ical`, `chrono`) · HTML / CSS / JS sans bundler.

```
Meridian/
├── src/                  # interface (HTML, CSS, JS)
├── src-tauri/
│   ├── src/lib.rs        # commandes Tauri, cache, réseau
│   ├── src/ics_parser.rs # lecture .ics + fuseaux horaires
│   ├── certs/            # certificats intermédiaires GÉANT embarqués
│   └── icons/            # icônes Windows et Android
├── proxy/                # relais CORS de la version web (Cloudflare Worker)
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
Sous Windows, si la compilation échoue avec `LNK1104`, le chemin du projet est trop long : clone le dépôt dans un dossier court (ex. `C:\dev\Meridian`).

### Android

Prérequis : Android Studio (SDK + NDK), Java 17, variables `ANDROID_HOME` et `NDK_HOME`.

```powershell
rustup target add aarch64-linux-android armv7-linux-androideabi
npm run android:init
npm run android:dev
```

Les icônes Android du dépôt (`src-tauri/icons/android/`) utilisent un premier plan plein cadre : ne pas les régénérer avec `tauri icon` sans repasser le fond en bleu.

### Versions et publication

Versionnage sémantique : `1.0.x` pour les corrections, `1.x.0` pour les nouveautés.
À chaque version : numéro mis à jour dans `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src/app.js` et `src/index.html`, entrée dans le [CHANGELOG](CHANGELOG.md), puis fusion dans `main`.
Ensuite, sur GitHub : **Actions → Release → Run workflow**, depuis `main`.

Le workflow compile le `.msi`, l'APK et l'AAB, les ajoute à un brouillon, puis crée le tag et publie la version quand tout est prêt.
Il s'arrête sans rien publier si un build échoue, si la version existe déjà, ou si les secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` et `ANDROID_KEY_ALIAS` manquent.

</details>

## Licence

Distribué sous licence **MIT** — voir [LICENSE](LICENSE).

<div align="center">
<sub>Fait à La Réunion 🇷🇪 pour les étudiants.</sub>
</div>
