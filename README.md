# MZE Calendar

> Un client d'emploi du temps universitaire open source (`.ics` / ADE), ultra-rapide, minimaliste et hors-ligne, pensé par et pour les étudiants.

**V0.0.4** · Windows (`.exe` / `.msi`) et Android (`.apk`) · Licence MIT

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

## Versions

Le projet suit le [versionnage sémantique](https://semver.org/lang/fr/) jusqu'à la sortie officielle :

| Version | Usage |
|---|---|
| `0.0.x` | Corrections de bugs et petits ajustements de la base initiale |
| `0.1.0`, `0.2.0`, `0.3.0`… | Une nouvelle fonctionnalité par version mineure |
| `0.x.1`, `0.x.2`… | Corrections entre deux versions mineures |
| `1.0.0` | Version stable officielle, prévue le **19 janvier 2027** |

À chaque version : numéro mis à jour dans `package.json`, `src-tauri/Cargo.toml` et `src-tauri/tauri.conf.json`, entrée ajoutée au [CHANGELOG.md](CHANGELOG.md), puis tag `vX.Y.Z`.

## Publier une version

```powershell
git tag v0.1.0
git push origin v0.1.0
```

Le workflow `release.yml` compile l'installeur Windows et l'APK Android puis les attache à la Release GitHub.
Pour des APK signés de façon stable (mises à jour sans désinstaller), ajoute ces secrets au dépôt :
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`.
Sans eux, le workflow signe avec une clé jetable : l'APK s'installe, mais chaque nouvelle version demandera de désinstaller l'ancienne.

## Confidentialité & RGPD

MZE Calendar est conçu pour ne collecter aucune donnée personnelle.

- **Aucune donnée envoyée à nos serveurs.** L'application fonctionne entièrement en local sur l'appareil : pas de serveur MZE Calendar, pas de compte, pas de mesure d'audience, pas de publicité.
- **Données stockées uniquement sur l'appareil**, dans le dossier de données de l'application :
  - `settings.json` : ton lien `.ics` et le thème choisi ;
  - `schedule_cache.json` : le dernier emploi du temps téléchargé ;
  - `homework.json` : tes devoirs (à partir de la v0.2.0).
- **Une seule communication réseau** : une requête HTTPS directe vers le serveur de ton établissement (celui du lien `.ics` que tu as fourni), pour récupérer tes cours. Comme pour toute connexion, ce serveur voit ton adresse IP et l'identifiant `MZE-Calendar/<version>` de l'application.
- **Effacement à tout moment** : tu peux remplacer ton lien `.ics` dans les réglages ou désinstaller l'application, ce qui supprime toutes ses données. Un encart Confidentialité avec un bouton « Réinitialiser mes données » est prévu dans les réglages (v0.0.3).

Les binaires sont distribués via GitHub Releases ; le téléchargement depuis GitHub est soumis à la [politique de confidentialité de GitHub](https://docs.github.com/fr/site-policy/privacy-policies/github-general-privacy-statement).

## Limites connues (V0.0.x)

- Les événements récurrents (`RRULE`) ne sont pas développés : ADE et la plupart des exports universitaires n'en utilisent pas.
- Les liens `http://` (non chiffrés) sont bloqués par Android ; utilise un lien `https://`.
- Sous Windows, si la compilation échoue avec `LNK1104`, le chemin du projet dépasse la limite de 260 caractères : clone le dépôt dans un dossier court (ex. `C:\dev\MZE-Calendar`).

## Feuille de route / Roadmap

Le projet avance par petites versions régulières, validées et corrigées une par une. Les dates sont des objectifs, pas des promesses.

### Jusqu'à la V1.0.0

Priorité : une version très propre et utilisable au quotidien, puis les fonctionnalités une par une.

| Version | Contenu prévu |
|---|---|
| **v0.0.3** | Keystore Android définitif (mises à jour installées par-dessus les précédentes), vérification antivirus / faux positifs, encart **Confidentialité & RGPD** dans les réglages |
| **v0.0.4** | Bouton **Aujourd'hui** rouge centré en haut, **écran de lancement** animé, tuto **« Comment trouver mon lien ? »** sur l'onboarding |
| **v0.0.5** | **Accessibilité complète** : TalkBack, VoiceOver, annonces `aria-live`, focus clavier, `prefers-reduced-motion` |
| **v0.1.0** | **Multi-agendas** (nom personnalisé, couleur par personne, case pour afficher/masquer chaque agenda) + options : masquer les cours terminés, afficher sam/dim, appui long pour copier/partager un cours |
| **v0.2.0** | Espace **Devoirs** : onglet en bas façon iOS, to-do liée aux matières, date du prochain cours calculée depuis le `.ics`, stockage local `homework.json` |
| **v0.3.0** | **Skeleton screens**, barre de progression avec étapes réelles, **optimistic UI**, mode **bas débit / Wi-Fi prioritaire** |
| **v0.4.0** | **Recherche instantanée** (ex. `R3.10` → prochains cours sur 1 à 3 mois) + 3 à 5 recherches récentes |
| **v0.5.0** | **Coefficients & matières** selon l'année / le parcours choisi dans les réglages |
| **v0.9.x** | Retours de 5 à 10 bêta-testeurs, **logo définitif** (clin d'œil à La Réunion), vérifications finales |
| **v1.0.0 — 19 janvier 2027** | Sortie officielle publique (Windows + Android) |

### Après la V1.0.0

- **Widgets d'accueil et d'écran verrouillé** : le prochain cours ou la journée en un coup d'œil.
- **Activités en direct** : le cours en cours en temps réel dans la *Dynamic Island* (iPhone) et ses équivalents Android / HyperOS (Xiaomi).
- **Support iOS (`.ipa`)**, une fois la base Android / Windows stabilisée.
