<div align="center">
  <img src="logo.png" width="120" alt="Logo MZE Calendar">

# Charte graphique

**MZE Calendar** — un paille-en-queue blanc sur dégradé bleu, clin d'œil à La Réunion.
</div>

## Palette

| | Couleur | Usage |
|---|---|---|
| ![](https://img.shields.io/badge/-%20%20%20%20-0A84FF?style=flat-square) | **`#0A84FF`** Bleu principal | Accent de l'interface (boutons, jour sélectionné, liens) |
| ![](https://img.shields.io/badge/-%20%20%20%20-027CFE?style=flat-square) | **`#027CFE`** Bleu clair | Haut du dégradé du logo |
| ![](https://img.shields.io/badge/-%20%20%20%20-004CE1?style=flat-square) | **`#004CE1`** Bleu profond | Bas du dégradé du logo |
| ![](https://img.shields.io/badge/-%20%20%20%20-FFFFFF?style=flat-square) | **`#FFFFFF`** Blanc pur | Paille-en-queue, texte sur fond bleu |
| ![](https://img.shields.io/badge/-%20%20%20%20-D70015?style=flat-square) | **`#D70015`** Rouge alerte | Repère de l'heure actuelle dans la semaine |

Les deux bleus du dégradé sont mesurés sur le logo officiel.
Le rouge `#D70015` remplace `#FF3B30` depuis la v0.0.5 : avec du texte blanc, il atteint un contraste de **5,38:1** (niveau WCAG AA), contre 3,55:1 pour `#FF3B30`.

### Interface (variables CSS de `src/styles.css`)

| Rôle | Variable | Sombre (défaut) | Clair |
|---|---|---|---|
| Accent | `--accent` | `#0A84FF` | `#007AFF` |
| Fond | `--bg` | `#090A0C` | `#F5F6F8` |
| Cartes | `--card` | `#14161A` | `#FFFFFF` |
| Champs, boutons secondaires | `--field`, `--fill` | `#1D2026` | `#FFFFFF`, gris 12 % |
| Bouton principal | `--primary` | `#FFFFFF`, texte `#090A0C` | `#0066D6`, texte blanc |
| Texte | `--text` | `#F0F0F2` | `#171718` |
| Texte secondaire | `--muted` | `#9C9CA3` | `#5F5F66` |
| Bordures | `--border` | `rgba(255, 255, 255, .08)` | `rgba(15, 20, 30, .06)` |
| Erreurs | `--danger` | `#FF6961` | `#D70015` |
| Heure actuelle | `--today` | `#D70015` | `#D70015` |

Couleurs des matières : 12 teintes attribuées automatiquement à partir du nom de la matière (une matière garde toujours la même couleur).

## Logo

| Version | Fichier | Usage |
|---|---|---|
| <img src="logo.png" width="56" alt=""> | `app-icon.png` (1024 px, coins transparents) | Version principale : icônes, README, écrans de l'app |
| <img src="logo-mono-dark.png" width="56" alt=""> | `docs/logo-mono.png` | Monochrome blanc, **uniquement sur fond sombre ou bleu** |

**Règles d'usage**

- **Zone de sécurité** : garder autour de l'icône un espace libre d'au moins **1/8 de sa largeur** (ex. 16 px pour une icône de 128 px).
- **Ne pas déformer** : toujours conserver les proportions carrées.
- **Ne pas changer les couleurs** : pas d'autre dégradé, pas d'oiseau coloré, pas de contour ni d'ombre portée ajoutée au symbole.
- Le paille-en-queue ne s'utilise **jamais seul en bleu** ou sur un fond clair : version couleur, ou monochrome blanc sur fond sombre.
- Sur Android, l'icône adaptative utilise un fond plein cadre avec l'oiseau réduit pour rester entier quel que soit le masque du lanceur (rond, arrondi, goutte).

## Typographie

Police système native, pour la légèreté et la rapidité (aucune police à télécharger) :

```css
font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif;
```

Titres en demi-gras (600), texte courant en 400, heures en chiffres tabulaires.

## Formes

- Cartes à **14 px**, fiches à **20 px**, champs et boutons secondaires à **10 px**, bouton principal en pilule.
- La profondeur vient de l'élévation des surfaces et de bordures fines, pas d'ombres, de halos ni de dégradés.
- Chaque cours porte un liseré vertical de **3 px** à la couleur de sa matière : c'est la signature de l'app.
- Verre dépoli (18 px) réservé à l'en-tête et à la barre du bas.
- Le bleu marque la sélection et les liens. Pas d'étiquettes en majuscules, pas de pastilles décoratives.
- Animations courtes, coupées par le réglage de l'app ou du système.
