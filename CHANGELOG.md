# Changelog

Toutes les évolutions notables de MZE Calendar sont listées ici.
Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versions selon [SemVer](https://semver.org/lang/fr/).

## [Non publié]

### Documentation
- Section « Confidentialité & RGPD » dans le README.
- Convention de versions jusqu'à la V1.0.0 (19 janvier 2027) et feuille de route mise à jour.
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
- Première version : Windows (`.exe` / `.msi`) et Android (`.apk`).
- Onboarding par lien `.ics` (ADE, Celcat, Hyperplanning…).
- Cache local et mode hors-ligne : le cache n'est jamais écrasé en cas d'échec réseau.
- Rafraîchissement manuel (bouton, tirer vers le bas) et automatique au-delà de 30 minutes.
- Barre de semaine, vue jour en cartes, cours en cours mis en évidence, chevauchements signalés, couleur stable par matière.
- Réglages : changement de lien, thème sombre ou clair, date de dernière synchronisation.
- Zones de sécurité Android (poinçon caméra, barre gestuelle).

[Non publié]: https://github.com/zmze974/MZE-Calendar/compare/v0.0.2...HEAD
[0.0.2]: https://github.com/zmze974/MZE-Calendar/compare/v0.0.1...v0.0.2
[0.0.1]: https://github.com/zmze974/MZE-Calendar/releases/tag/v0.0.1
