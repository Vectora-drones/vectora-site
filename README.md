# Site Vectora — vectora-drones.fr

Site vitrine de Vectora (groupe, Surveillance, Lift, Events, Services) et service des formulaires.

## Contenu

| Dossier | Rôle |
|---|---|
| `public/` | Pages du site (HTML statique), images, `robots.txt`, `sitemap.xml` |
| `server/forms.py` | Service des formulaires : reçoit `POST /api/contact`, enregistre la demande dans `/var/lib/vectora/leads.jsonl` et l'envoie à contact@ via Scaleway Transactional Email |
| `deploy/Caddyfile` | Serveur web Caddy : HTTPS automatique, `www` redirigé vers `vectora-drones.fr`, adresses propres (`/surveillance`…) |
| `deploy/cloud-init.yaml` | Installation automatique de l'Instance Scaleway (Ubuntu 24.04) |
| `deploy/update.sh` | Mise à jour automatique depuis GitHub toutes les 5 minutes |

## Mettre à jour le site

Modifier les fichiers de `public/` sur la branche `main` : le serveur récupère la nouvelle version en 5 minutes maximum.

## Hébergement

Scaleway (France), Instance + Caddy. Aucun cookie de suivi. Les demandes reçues restent aussi sur le serveur (`/var/lib/vectora/leads.jsonl`), en attendant le CRM.
