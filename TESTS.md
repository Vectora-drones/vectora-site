# Plan de test du site — à suivre avant chaque mise en ligne

Règle (demandée par Geoffrey le 06/12/2026) : **rien ne part en ligne sans `python3 outils/verifier_site.py` au vert**,
et chaque changement est pensé pour toutes les conditions ci-dessous. À chaque mise à jour : images optimisées,
référencement (SEO / GEO) et rapidité soignés.

## 1. La commande

```bash
python3 outils/verifier_site.py                    # ~10 min avec Lighthouse ; code 0 = tout est vert
python3 outils/verifier_site.py --sans-lighthouse  # ~3 min, pour les petites retouches
python3 outils/verifier_chat.py                    # ~1 min : assistant du site (chat.js), réponses du CRM simulées
```

Ce qui est vérifié sur les 12 pages :

| Domaine | Contrôle |
|---|---|
| Liens | aucun lien, image, vidéo, script ou ancre en erreur |
| Images | texte alternatif, largeur/hauteur, poids < 250 Ko (WebP en 600/900/1200 + `srcset`/`sizes`, `loading="lazy"` hors du haut de page) |
| Référencement | un seul H1, titre 10–65 caractères, description 50–160, canonique, JSON-LD valide, page dans le sitemap, robots.txt, aucun texte provisoire |
| Affichage | téléphone 390 px (tactile) et ordinateur 1300 px : aucune erreur JavaScript, aucun débordement de côté, zones tactiles ≥ 24 px |
| Accessibilité | axe-core WCAG 2.1 AA (écarts graves) + Lighthouse accessibilité = 100 |
| Rapidité | Lighthouse mobile : performance ≥ 90, bonnes pratiques ≥ 95, SEO = 100 |

## 2. Les conditions à passer en revue

- **Appareils** : iPhone (encoche, barre d'accueil, zoom des champs à 16 px), Android, tablette, ordinateur ; écran étroit et très large.
- **Contenus** : texte long, titres sur 2–3 lignes, image absente ou lente, vidéo qui ne démarre pas (affiche visible), mode « réduire les animations ».
- **Formulaires** : chaque formulaire envoyé une fois (e-mail à contact@, accusé au visiteur, demande dans le CRM : société, contact, affaire, notification) ; champ manquant, e-mail invalide, double envoi, anti-robot, limite d'envois.
- **Navigation** : liens du menu et du pied de page, ancres, bouton « haut de page », page 404, redirections (.html, www, .com).
- **Référencement / GEO** : titres et descriptions à jour, données structurées, `llms.txt`, sitemap daté ; ne pas relancer `deploy/seo.py` tel quel (voir README).
- **Règles Vectora** : aucune mention CNAPS ni de numéro d'autorisation, aucun prix, aucun lien avec le groupe DI, visages et plaques floutés, EDF / DTA cités seulement avec leur accord.

## 3. Après la mise en ligne

1. Attendre la mise à jour (5 min) ; vérifier la page en ligne (et `/version.txt`).
2. PageSpeed Insights sur la page modifiée, téléphone et ordinateur.
3. Si une page nouvelle : sitemap, Search Console (indexation), Bing.

## 4. Entretien mensuel (le 3 du mois)

Le rapport mensuel inclut `python3 outils/verifier_site.py` complet (en lecture seule : aucune correction sans l'accord de Geoffrey).
