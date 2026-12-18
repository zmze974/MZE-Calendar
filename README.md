# MZE Calendar

> Un client d'emploi du temps universitaire open source (`.ics` / ADE), ultra-rapide, minimaliste et hors-ligne, pensé par et pour les étudiants.

**V0.0.2** · Windows (`.exe` / `.msi`) et Android (`.apk`) · Licence MIT

## Fonctionnalités

- Colle ton lien `.ics` (ADE, Celcat, Hyperplanning…) une seule fois.
- Affichage instantané depuis le cache local, même sans réseau.
- Rafraîchissement manuel (bouton ou tirer vers le bas) et automatique si le cache a plus de 30 min.
- Si le réseau échoue, le cache n'est jamais écrasé : indicateur « Hors ligne — dernière maj : HH:MM ».
- Barre de semaine, vue jour en cartes, cours en cours mis en évidence, couleur stable par matière.
- Thème sombre (par défaut) ou clair.

## Arborescence

```
MZE-Calendar/
├── app-icon.png                 # source des icônes (npm run icons)
├── package.json                 # CLI Tauri uniquement, aucun bundler
├── src/                         # frontend HTML/CSS/JS pur
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   ├── theme-init.js            # applique le thème avant le premier rendu
│   └── mock.js                  # fausses données hors Tauri (aperçu navigateur)
├── src-tauri/
│   ├── Cargo.toml
│   ├── build.rs
│   ├── tauri.conf.json
│   ├── capabilities/default.json
│   ├── icons/
│   └── src/
│       ├── main.rs
│       ├── lib.rs               # commandes Tauri, cache, réseau
│       └── ics_parser.rs        # parsing RFC 5545 + fuseaux horaires
└── .github/workflows/release.yml
```

## Développement

Prérequis : [Rust](https://rustup.rs), Node.js 20+, et sous Windows WebView2 (déjà présent sur Windows 11).

```powershell
npm install
npm run dev
cargo test --manifest-path src-tauri/Cargo.toml
```

Pour travailler seulement l'interface, sers le dossier `src/` avec n'importe quel serveur statique : `mock.js` fournit des cours factices.

### Android

Prérequis : Android Studio (SDK + NDK), Java 17, variables `ANDROID_HOME` et `NDK_HOME`.

```powershell
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
npm run android:init
npm run icons
npm run android:dev
```

## Publier une version

```powershell
git tag v0.0.1
git push origin v0.0.1
```

Le workflow `release.yml` compile l'installeur Windows et l'APK Android puis les attache à la Release GitHub.
Pour des APK signés de façon stable (mises à jour sans désinstaller), ajoute ces secrets au dépôt :
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`.
Sans eux, le workflow signe avec une clé jetable : l'APK s'installe, mais chaque nouvelle version demandera de désinstaller l'ancienne.

## Données stockées

Dans le dossier de données de l'application (`app_data_dir`) :
- `settings.json` : lien `.ics` et thème ;
- `schedule_cache.json` : dernier emploi du temps téléchargé avec succès.

## Limites connues (V0.0.x)

- Les événements récurrents (`RRULE`) ne sont pas développés : ADE et la plupart des exports universitaires n'en utilisent pas.
- Les liens `http://` (non chiffrés) sont bloqués par Android ; utilise un lien `https://`.
- Sous Windows, si la compilation échoue avec `LNK1104`, le chemin du projet dépasse la limite de 260 caractères : clone le dépôt dans un dossier court (ex. `C:\dev\MZE-Calendar`).

## Feuille de route / Roadmap

La série V0.0.x reste volontairement simple et légère : Windows (`.exe` / `.msi`) et Android (`.apk`). Les évolutions ci-dessous sont prévues pour les versions suivantes, sans ordre de priorité figé.

### Accessibilité (a11y)
Prise en charge complète de **TalkBack** (Android), **VoiceOver** (iOS) et de la **navigation clavier** sur PC.
Le socle est déjà en place depuis la V0.0.1 : boutons nommés pour les lecteurs d'écran, jours de la semaine annoncés avec leur date complète, panneau de réglages en `<dialog>` natif (focus et touche Échap gérés), contour de focus visible, raccourcis clavier `←` / `→` (jour précédent / suivant) et `T` (aujourd'hui), animations réduites si le système le demande.

### Widgets d'accueil et d'écran verrouillé
Afficher le **prochain cours** ou la **journée** en un coup d'œil, sans ouvrir l'application, sur Android puis iOS.

### Activités en direct (Live Activities)
Suivre le **cours en cours en temps réel** : *Dynamic Island* et écran verrouillé sur iPhone, et fonctionnalités équivalentes sous Android / HyperOS (Xiaomi).

### Support iOS (`.ipa`)
Envisagé plus tard, une fois la base Android / Windows stabilisée.
