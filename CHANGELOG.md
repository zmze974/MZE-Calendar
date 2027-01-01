# Changelog

Toutes les évolutions notables de Meridian (anciennement MZE Calendar) sont listées ici.
Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versions selon [SemVer](https://semver.org/lang/fr/).

## À venir

### Ajouté
- Campus : les événements, les actualités et les dons du sang sur les campus sont relevés tout seuls tous les deux jours sur les sites de l'université, de l'IUT et de l'EFS.
- Campus : un événement terminé est grisé le lendemain, puis disparaît le jour suivant. Une actualité reste un mois.
- Après une suppression, une barre montre le temps restant pour toucher « Annuler ».
- Réglages : « Signaler un problème » ouvre la page de signalement sur GitHub.
- Questions : les seuils d'absence de 5 % et 10 % sont présentés comme ceux de l'IUT de La Réunion.
- Version web : un lien d'agenda bloqué par l'établissement (CORS) peut passer par un relais sans journal ni stockage, à déployer sur Cloudflare (`proxy/`). Sans relais, ou s'il est en panne, l'import d'un fichier `.ics` reste proposé. Android et Windows restent directs.

### Corrigé
- Version web : la nouvelle version s'installe toute seule. Un onglet resté ouvert ne bloque plus la mise à jour, et l'application se recharge quand rien n'est en cours.
- Version web : si le stockage du navigateur ne répond plus, « Importer » ne tourne plus sans fin. L'application se reconnecte, puis affiche une erreur lisible si l'échec persiste.
- Après l'import d'une sauvegarde, un seul message s'affiche : l'échec de la mise à jour en ligne n'apparaît plus par-dessus « Données importées ».
- L'état de la synchronisation s'affiche en bas de l'écran et ne recouvre plus le mois ni les boutons du haut.
- Version web : « Importer un fichier .ics » est proposé sur tout écran sans cours, quelle que soit la raison (lien expiré, serveur trop lent, hors ligne, agenda venu d'un fichier).
- Version web : après une réinitialisation, l'avertissement « cours de ta sauvegarde » réapparaît même s'il avait été fermé avant.

## 1.0.2

### Corrigé
- Passer de l'application Android ou Windows à la version web ne donne plus un emploi du temps vide. La sauvegarde `.json`, manuelle ou automatique, contient maintenant les derniers cours de chaque agenda : ils s'affichent dès l'import, même hors ligne ou si l'établissement bloque les sites web.
- Version web : quand la mise à jour directe est bloquée, les cours restent affichés avec un bandeau discret et la date des données.
- Version web : sans aucun cours enregistré, le message explique que les liens directs ADE marchent dans les applications Android et Windows, et propose d'importer un fichier `.ics` sans passer par les réglages.

Les anciennes sauvegardes restent importables. Pour emporter tes cours, refais un export avec cette version.

## 1.0.1

Mise à jour conseillée à tout le monde : elle corrige des pertes de données possibles.

### Données protégées
- Une lecture ratée au démarrage n'affiche plus une liste vide, qui effaçait devoirs et absences au prochain ajout. L'application réessaie, puis demande quoi faire. La sauvegarde auto n'est plus remplacée dans ce cas.
- Windows : si un fichier de MZE Calendar est bloqué au premier lancement, rien n'est laissé de côté et la reprise recommence. Les devoirs et absences oubliés par la 1.0.0 sont repris.
- Version web : deux onglets ouverts gardent les changements de l'un et de l'autre.
- Import d'une sauvegarde web : deux agendas venant de fichiers du même nom ne sont plus mélangés.
- Les absences restent rattachées à leurs cours quand l'appareil change de fuseau horaire.

### Vie privée
- Le lien d'agenda n'est plus transmis au serveur vers lequel ton établissement redirige, et une redirection non chiffrée est refusée.

### Corrigé
- Une date mal écrite dans un agenda ne ferme plus l'application.
- L'emploi du temps passe au jour suivant après minuit.
- Ajout rapide : « vendredi 15 janv » et « vendredi 15 » sont compris, « exo 3/4 » et « pages 10/12 » ne sont plus pris pour des dates.
- Réseau lent : un téléchargement qui avance n'est plus coupé après 20 secondes.
- Les fichiers `.ics` qui commencent par une marque UTF-8 sont acceptés sur Windows et Android.
- « Corriger les horaires » ne se fie plus aux descriptions qui parlent d'un cours déplacé ou reporté.
- Export `.ics` : un devoir sur une journée entière ne déborde plus sur le lendemain.
- Les confirmations s'affichent devant la fenêtre ouverte, et la réception de devoirs n'annonce le QR code que sur Android.
- Clavier : les jours et les cours sont accessibles avec Tab, et la position n'est plus perdue quand l'écran se redessine.
- Contrastes du thème clair, petits écrans et résumés de l'onglet Campus.

### Publication
- Windows : un seul installeur, le `.msi`.
- Une version n'est visible qu'une fois tous ses fichiers prêts. La clé Android est isolée de la compilation, et les outils de publication sont figés.

## 1.0.0

Première version stable. **MZE Calendar s'appelle maintenant Meridian**, comme les méridiens qui fixent les fuseaux horaires.

### Changé
- Nouveau nom dans l'application, le site et les fichiers. Nouvel identifiant : `io.github.zmze974.meridian`.
- Windows : le `.msi` remplace MZE Calendar, et les agendas, devoirs, absences et réglages sont repris au premier lancement.
- Android : Meridian s'installe à côté de MZE Calendar. Pour garder ses données : exporter depuis l'ancienne application, puis importer dans Meridian.
- Sauvegardes : `meridian-auto-backup.json` et `meridian-AAAA-MM-JJ.json`. Les anciens fichiers `mze-calendar-*.json` restent importables.
- Partage de devoirs : liens `meridian://`. Les anciens liens `mzecal://` fonctionnent toujours.

### Publication
- Android : `.aab` pour Google Play en plus de l'`.apk`, compatible avec les pages mémoire de 16 Ko. Une version ne peut plus être publiée sans la clé de signature définitive.

## 0.9.0-beta.3 (non publiée)

### Nouveau
- Absences : seuils calculés par semestre (Semestre 1, Semestre 2 ou période personnalisée), avec les heures restantes. Le volume annuel saisi dans la beta.2 n'est pas repris.
- Ajout d'absence : bouton « Toute la journée » avec la durée réelle des cours ; la plage couverte par l'agenda est indiquée quand un jour est vide.
- Agendas : scan du QR code d'ADE avec l'appareil photo ou depuis une image, entièrement sur l'appareil. Android : permission `CAMERA`, demandée seulement au moment du scan.
- Sauvegarde automatique des données dans `mze-calendar-auto-backup.json` (Téléchargements sur Android, Documents sur PC), sans nouvelle permission.
- Bouton Retour d'Android et de l'application web : ferme la fenêtre ouverte, puis revient à l'emploi du temps, puis quitte au troisième appui.
- Ajout d'absence : passage automatique en saisie libre quand le jour choisi n'a aucun cours.
- Version web : bandeau d'installation, étapes illustrées sur iPhone et iPad, aperçus dans la fenêtre d'installation de Chrome et Edge.
- Tuto animé « Comment récupérer mon lien ou QR code ? » à l'accueil et dans la FAQ.

### Modifié
- Deux cours manqués en même temps comptent une seule fois dans les cumuls.

## 0.9.0-beta.2

### Nouveau
- Suppression d'un devoir ou d'une absence annulable pendant 5 secondes.
- Devoirs : partage de plusieurs devoirs dans un seul QR code ou code texte (100 au plus), avec le nombre de doublons à la réception.
- Absences : bouton « Ajouter une absence » (cours du jour à cocher, ou date et durée libres), et seuils 5 % / 10 % calculés sur le volume horaire annuel, ajustable à la main.
- Mobile : l'onglet retiré de la barre du bas passe en haut à droite de l'emploi du temps.
- Réglages : section « Aide & FAQ ». « Cours » s'appelle maintenant « Affichage ».

### Corrigé
- Android : la sauvegarde `.json` et l'export `.ics` pouvaient faire 0 octet si Android fermait l'application pendant le choix du dossier. Le fichier est maintenant écrit directement dans Téléchargements, sans permission, et sa taille est vérifiée avant d'annoncer la réussite.
- L'import d'un fichier vide l'explique clairement.

### Interface
- Réglages refaits : sections courtes, une action par ligne, deux colonnes sur PC.
- Thème sombre quasi noir en couches, bordures fines, chiffres alignés, liseré de 3 px par matière, bouton principal en pilule. Plus de halos, de dégradés ni d'étiquettes en majuscules.
- Campus : date de l'événement à la place des bannières décoratives.
- Indicateur de progression pendant les exports et les imports.
- Anciens appareils : couleurs et positions de repli, message clair si le navigateur est trop ancien. Animations coupées : plus de flou. Aucun rafraîchissement en arrière-plan.

### Restauré
- Interface de la 0.9.0-beta.1 (vue Semaine, multi-agendas, recherche, devoirs, Campus, export .ics, mode bas débit, animations), extraite de l'APK de test car les sources n'avaient pas été poussées.
- Backend Rust réécrit pour cette interface, avec migration des réglages et du cache des versions 0.0.x.

### Sécurité
- Le lien .ics n'apparaît plus dans les messages d'erreur réseau ; seuls les liens `https://` peuvent être ouverts.
- `.gitignore` couvre les fichiers `.env`, `.ics`, clés de signature et binaires ; lien ADE retiré des tests.

### Ajouté
- Rapports d'erreur anonymes (Sentry), absents sans `SENTRY_DSN` et désactivables dans Réglages ; bouton « Copier le rapport de diagnostic ».
- Sécurité : HTML filtré par liste blanche, CSP sans `unsafe-inline`, sauvegarde automatique de Google désactivée sur Android.
- Version web installable (PWA) pour iPhone et navigateur : hors ligne, données gardées sur l'appareil, tutoriel d'installation.
- Version web : import d'un fichier `.ics` quand l'établissement bloque la lecture depuis un navigateur.
- Page « Politique de confidentialité et mentions légales » (`privacy.html`).
- Devoirs : barre d'ajout rapide (« R315 vendredi TP Wireshark ») qui reconnaît la matière et la date, avec aperçu modifiable.
- Partage de devoirs par QR code dessiné dans l'application, code texte ou lien `mzecal://`, avec aperçu et détection des doublons à la réception. Aucune permission caméra.
- Sauvegarde et import `.json` (agendas, devoirs, absences, réglages) par fusion, y compris depuis l'écran d'accueil.
- Compilation automatique du `.msi` par GitHub Actions à chaque envoi.
- Suivi des absences, 100 % local : marquage d'un cours commencé ou passé (présent, absent non justifié, absent justifié avec motif), vue « Absences » avec cumul d'heures, détail par matière, historique et filtres.
- Mobile : barre du bas personnalisable (4 onglets au plus) et bouton d'accès permanent aux absences. PC : onglet dans la barre latérale.
- Réglages → Affichage : « Corriger les horaires » applique les plages écrites dans la description (« 10h à 11h50 et 13h20 à 14h15 »), découpe la séance et fait apparaître la pause. Désactivé par défaut ; en cas de doute, l'horaire de l'agenda est conservé.
- Réglages → Affichage : choix du fuseau, La Réunion (UTC+4) ou heure locale de l'appareil (par défaut).
- Visuels de présentation dans le README (thèmes clair et sombre, aperçu des fonctionnalités) ; captures de la version actuelle repliées sous l'aperçu.
- Logo officiel : paille-en-queue blanc sur dégradé bleu (clin d'œil à La Réunion), décliné en icônes Windows et Android, dans l'onboarding et l'écran de lancement.
- Icône adaptative Android plein cadre (fond bleu, oiseau dans la zone sûre) : plus de coins blancs selon le masque du lanceur.
- Charte graphique `docs/BRAND.md` (palette, règles d'usage du logo, typographie).

### Modifié
- README refait (vitrine, captures, téléchargements) ; feuille de route renumérotée : la v0.0.3 est sautée, keystore / antivirus / RGPD en v0.0.5, accessibilité en v0.0.6.

## [0.0.4] — 2026-12-18

### Ajouté
- Écran de lancement animé avec le logo pendant le chargement du cache local (animation désactivée si le système demande moins de mouvements).
- Bouton « Comment trouver mon lien ? » sur l'écran d'accueil, avec une fiche pas à pas (exemple ADE, autres logiciels).

### Modifié
- Le bouton « Aujourd'hui » devient une pastille rouge centrée sous l'en-tête, visible uniquement hors de la date du jour.

### Documentation
- Section « Confidentialité & RGPD » dans le README.
- Convention de versions et feuille de route complète jusqu'à la v1.0.0 (19 janvier 2027).
- Ajout de ce CHANGELOG.

## [0.0.2] — 2026-12-18

### Corrigé
- Connexion impossible aux serveurs ADE dont la chaîne de certificats TLS est incomplète (ex. Université de La Réunion) : l'erreur s'affichait à tort comme « vérifiez votre connexion internet ». Les certificats intermédiaires GÉANT TLS (HARICA) sont désormais embarqués.
- Messages d'erreur réseau plus précis (certificat, serveur introuvable, délai dépassé, pas de réseau) avec une ligne de détail technique.

### Modifié
- Délai réseau porté de 10 à 20 secondes pour les serveurs lents.
- Le build Android vérifie la présence de la permission `INTERNET`.

## [0.0.1] — 2026-12-18

### Ajouté
- Première version : Windows (`.msi`) et Android (`.apk`).
- Onboarding par lien `.ics` (ADE, Celcat, Hyperplanning…).
- Cache local et mode hors-ligne : le cache n'est jamais écrasé en cas d'échec réseau.
- Rafraîchissement manuel (bouton, tirer vers le bas) et automatique au-delà de 30 minutes.
- Barre de semaine, vue jour en cartes, cours en cours mis en évidence, chevauchements signalés, couleur stable par matière.
- Réglages : changement de lien, thème sombre ou clair, date de dernière synchronisation.
- Zones de sécurité Android (poinçon caméra, barre gestuelle).

[Non publié]: https://github.com/zmze974/MZE-Calendar/compare/v0.0.4...HEAD
[0.0.4]: https://github.com/zmze974/MZE-Calendar/compare/v0.0.2...v0.0.4
[0.0.2]: https://github.com/zmze974/MZE-Calendar/compare/v0.0.1...v0.0.2
[0.0.1]: https://github.com/zmze974/MZE-Calendar/releases/tag/v0.0.1
