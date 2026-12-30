# Relais CORS de la version web

Les serveurs ADE n'autorisent pas les sites web à lire leurs agendas. Ce Worker Cloudflare télécharge le `.ics` à la place du navigateur et le renvoie aussitôt. Il ne stocke rien et n'écrit aucun journal. Les applications Android et Windows ne l'utilisent pas.

## Déployer (offre gratuite, 100 000 requêtes par jour)

Avec un compte [Cloudflare](https://dash.cloudflare.com/sign-up), depuis ce dossier :

```bash
npx wrangler@4 login
```

```bash
npx wrangler@4 deploy
```

La seconde commande affiche l'adresse du relais, par exemple `https://meridian-relay.<compte>.workers.dev`.

## Activer dans la version web

Le site publié utilise par défaut `https://meridian-relay.zmze974.workers.dev` (valeur dans `.github/workflows/pages.yml`). Pour un autre relais :

1. GitHub → **Settings → Secrets and variables → Actions → Variables** : crée `ICS_PROXY_URL` avec cette adresse.
2. **Actions → Site web (PWA) → Run workflow**, depuis `main`.

En local, mets `ICS_PROXY_URL=…` dans `.env` avant `npm run build:web`. Sans cette valeur, la version web propose l'import d'un fichier `.ics`, comme avant.

## Vérifier avec ton agenda

```bash
curl -i -G -H "Origin: https://zmze974.github.io" --data-urlencode "url=TON_LIEN_ICS" https://meridian-relay.<compte>.workers.dev/
```

| Réponse | Sens |
|---|---|
| `200` | Le relais fonctionne |
| `400` | Adresse refusée |
| `403` | Site d'origine non autorisé |
| `413` / `422` | Plus de 10 Mo / pas un calendrier |
| `502` avec `X-Upstream-Status` | Réponse du serveur de l'établissement (lien expiré…) |
| `502` sans `X-Upstream-Status` | Cloudflare n'a pas pu le joindre, par exemple si son certificat est incomplet |
| `504` | Serveur trop lent |

## Protections

- Seulement `http(s)`, ports web, noms de domaine publics : les adresses IP et les noms locaux sont refusés, y compris après une redirection.
- Le nom n'est pas résolu avant l'appel : un domaine public qui pointe vers une adresse privée n'est pas détecté ici. Un Worker n'a pas d'accès à un réseau privé, sauf si on lui en ajoute un : ne le fais pas.
- Seul un fichier qui commence par `BEGIN:VCALENDAR` est renvoyé. L'en-tête `Origin` arrête les autres sites, pas un script qui l'imite.
