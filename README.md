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

Scaleway (Amsterdam, Pays-Bas), Instance + Caddy. Google Analytics 4 chargé seulement après accord du visiteur (`public/assets/js/mesure.js` : identifiant `GA_ID`, bandeau Refuser / Accepter, choix gardé 6 mois, lien « Gestion des cookies » en pied de page) ; tant que `GA_ID` est vide, aucun bandeau ni cookie. Les demandes reçues restent aussi sur le serveur (`/var/lib/vectora/leads.jsonl`), en attendant le CRM.

## Performance et référencement (audit du 06/12/2026)

Mesures Lighthouse mobile (4G simulée) après optimisation : LCP 1,4 à 1,7 s sur les 5 pages, SEO et accessibilité 100/100, saisie dans les formulaires sans blocage (INP < 50 ms).

- **Police** : Montserrat (variable, latin) hébergée dans `public/assets/fonts/` (licence OFL), préchargée, `font-display: swap`. Aucun appel à Google Fonts. Une police de secours aux mêmes dimensions (« Montserrat Fallback » : Arial ajustée, `size-adjust` 107,36 %) évite que le texte bouge pendant le chargement ; toute nouvelle pile de polices doit être `Montserrat, 'Montserrat Fallback', system-ui, sans-serif`.
- **Images** : chaque photo existe en WebP en 600 px, 900 px (si l'original est assez grand) et en grande taille (`nom-600.webp`, `nom-900.webp`, `nom-1200.webp`, ou la largeur d'origine si plus petite). Les balises `<img>` portent `srcset`, `sizes`, `width`/`height`, et `loading="lazy"` sauf l'image principale du haut de page (`fetchpriority="high"`). Les JPG d'origine restent pour les aperçus de partage (`og/`) et les données structurées.
  Ajouter une photo : la convertir en WebP (qualité ~72) aux deux tailles, puis reprendre le même modèle de balise.
- **Vidéos d'en-tête** : l'image d'attente (`*-poster.webp`) est préchargée et sert d'élément principal ; la vidéo (`data-video`, version légère `data-petit` sur téléphone) ne se charge qu'après l'affichage de la page, jamais en mode économie de données ni avec « réduire les animations ».
- **« Je ne suis pas un robot »** : le calcul SHA-256 tourne dans un Web Worker (`assets/js/verif-calcul.js`), la page reste fluide pendant la saisie.
- **Accessibilité** : contenu de chaque page dans `<main>` ; vidéos avec un nom accessible accompagnées d'une description (`.vtt`, « vidéo sans son »).
- **Titres** : un seul H1 par page, qui porte les mots-clés (la petite ligne au-dessus du slogan) ; le slogan est un paragraphe, même rendu à l'écran.
- **Serveur (Caddyfile)** : `/page.html` et `/index.html` redirigés (301) vers l'adresse propre ; page `404.html` dédiée (noindex) ; cache des fichiers `/assets/` 30 jours (changer le nom ou ajouter `?v=` quand un fichier est remplacé).
- **Moteurs IA (GEO)** : `llms.txt`, robots ouverts, FAQ et données structurées (Organization/LocalBusiness, Service, FAQPage, BreadcrumbList, VideoObject) sur chaque page métier.


> Attention : `deploy/seo.py` n'a pas été mis à jour avec les corrections de l'audit du 06/12 (descriptions raccourcies, balise de vérification Bing `msvalidate.01`). Ne pas le relancer tel quel : modifier les balises directement dans les pages, ou mettre le script à jour d'abord.
