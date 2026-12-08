#!/usr/bin/env python3
"""Vectora — balises de référencement (Google + IA) de chaque page.

Réécrit, entre <!-- seo:debut --> et <!-- seo:fin -->, dans le <head> de chaque page :
titre, description, adresse canonique, aperçu au partage (Open Graph / X),
données structurées JSON-LD (organisation, service, vidéo, questions-réponses).
Met aussi à jour sitemap.xml (date du jour).

À relancer après chaque modification de contenu :  python3 deploy/seo.py
"""
import datetime, html, json, os, re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
SITE = 'https://vectora-drones.fr'
TODAY = datetime.date.today().isoformat()

ORG_ID = SITE + '/#organisation'
ORG = {
    '@type': ['Organization', 'LocalBusiness'], '@id': ORG_ID,
    'name': 'Vectora', 'alternateName': 'Vectora Drone Solutions', 'url': SITE + '/',
    'logo': SITE + '/assets/email/logo-bleu.png', 'image': SITE + '/assets/og/groupe.jpg',
    'email': 'contact@vectora-drones.fr', 'telephone': '+33 6 69 92 93 98',
    'slogan': 'Surveiller. Lever. Émerveiller.',
    'description': "Opérateur de drones professionnels basé à Montélimar (Drôme) : surveillance de sites par drone autonome, levage de charges, spectacles de drones lumineux, nettoyage et épandage.",
    'address': {'@type': 'PostalAddress', 'streetAddress': '15 Avenue Gaston Vernier', 'postalCode': '26200',
                'addressLocality': 'Montélimar', 'addressRegion': 'Auvergne-Rhône-Alpes', 'addressCountry': 'FR'},
    'areaServed': [{'@type': 'Country', 'name': 'France'}, {'@type': 'Place', 'name': 'Départements et territoires d’outre-mer'}],
    'knowsLanguage': 'fr',
    'sameAs': ['https://www.linkedin.com/company/vectora-drones/'],
}

PAGES = {
    'index.html': dict(path='/', og='groupe',
        title='Vectora — Drones : surveillance, levage, spectacles et services',
        desc="Vectora, opérateur de drones à Montélimar (Drôme) : surveillance de sites, levage de charges, spectacles lumineux, nettoyage et épandage. France entière."),
    'surveillance.html': dict(path='/surveillance', og='surveillance',
        title='Surveillance de sites par drone autonome | Vectora',
        desc='Surveillance de sites industriels, solaires et de chantiers par drone autonome DJI Dock : rondes programmées, levée de doute, alertes. Étude sur demande.',
        service=('Surveillance de sites par drone autonome', 'Surveillance de site par drone',
                 "Station DJI Dock installée sur le site : le drone fait seul ses rondes programmées, de jour comme de nuit, et alerte dès qu'il repère une anomalie.")),
    'lift.html': dict(path='/lift', og='lift',
        title='Levage par drone : toits, montagne, sites isolés | Vectora Lift',
        desc='Levage de charges par drone là où grue, nacelle ou hélicoptère ne passent pas : toitures, montagne, sites isolés. Simulateur de coût en ligne.',
        service=('Levage par drone', 'Levage et transport de charges par drone',
                 "Levage et pose de charges par drone lourd (octocoptère électrique, élingue d'environ 20 m) sur toitures, en montagne et sur les sites difficiles d'accès."),
        video=dict(name="Levage d'un poteau par drone", description="Le drone de levage décolle, soulève un poteau, le transporte puis le repose au sol. Séquence accélérée.",
                   thumbnailUrl=SITE + '/assets/lift-dakota-vol-poster.jpg', contentUrl=SITE + '/assets/lift-dakota-vol.mp4', duration='PT31S', uploadDate='2026-12-04T12:00:00+01:00')),
    'events.html': dict(path='/events', og='events',
        title='Spectacles de drones lumineux | Vectora Events',
        desc='Spectacles de drones lumineux pour communes, entreprises et événements : logos et messages dans le ciel, sans pyrotechnie ni retombées.',
        service=('Spectacles de drones', 'Spectacle de drones lumineux',
                 "Des centaines de drones lumineux dessinent un logo, une histoire ou un final, sur une bande son. Alternative aux feux d'artifice, sans pyrotechnie ni retombées.")),
    'nettoyage-par-drone.html': dict(path='/nettoyage-par-drone', og='services',
        title='Nettoyage de panneaux solaires et toitures par drone | Vectora',
        desc='Nettoyage par drone de panneaux solaires, toitures, façades et bardages : eau déminéralisée, sans nacelle ni échafaudage. France entière.',
        service=('Nettoyage par drone', 'Nettoyage de panneaux solaires et de toitures par drone',
                 "Nettoyage de panneaux photovoltaïques, toitures, façades et bardages par drone, à l'eau déminéralisée pour les panneaux, sans nacelle ni travail en hauteur.")),
    'epandage-par-drone.html': dict(path='/epandage-par-drone', og='services',
        title='Épandage par drone sur parcelles en pente | Vectora',
        desc="Épandage par drone là où la loi l'autorise : parcelles en pente d'au moins 20 %, vignes mères, bananeraies. Étude réglementaire avant tout devis.",
        service=('Épandage par drone', 'Épandage agricole par drone',
                 "Épandage par drone de produits de biocontrôle, autorisés en bio ou à faible risque, sur les parcelles en pente d'au moins 20 %, les vignes mères et les bananeraies.")),
    'levage-poteaux-par-drone.html': dict(path='/levage-poteaux-par-drone', og='lift', parent=('Levage par drone', '/lift'),
        title='Pose de poteaux par drone en terrain difficile | Vectora',
        desc="Pose de poteaux par drone de levage là où le camion-grue ne passe pas : lignes électriques, télécoms, clôtures. Jusqu'à 140 kg selon essais.",
        service=('Pose de poteaux par drone', 'Pose de poteaux par drone',
                 "Levage, transport et pose de poteaux (lignes électriques, télécoms, clôtures) par drone de levage lourd, en terrain sans accès pour les engins.")),
    'transport-materiel-montagne-drone.html': dict(path='/transport-materiel-montagne-drone', og='lift', parent=('Levage par drone', '/lift'),
        title='Transport de matériel en montagne par drone | Vectora',
        desc="Transport de matériel en montagne par drone de levage : groupes électrogènes, outillage, pièces, sans porteurs ni hélicoptère. Jusqu'à 140 kg selon essais.",
        service=('Transport de matériel en montagne par drone', 'Transport de matériel par drone',
                 "Acheminement de matériel et d'équipements par drone de levage lourd en montagne et sur les sites sans accès routier.")),
    'drone-helicoptere-grue-nacelle.html': dict(path='/drone-helicoptere-grue-nacelle', og='lift', parent=('Levage par drone', '/lift'),
        title='Drone, hélicoptère, grue ou nacelle : que choisir ? | Vectora',
        desc="Levage en site difficile : comparez drone, hélicoptère, grue et nacelle selon le poids, la distance, l'accès et les démarches. Guide sans jargon.",
        article=('Drone, hélicoptère, grue ou nacelle : que choisir pour un levage ?', '2026-12-08')),
    'zones-intervention.html': dict(path='/zones-intervention', og='groupe',
        title="Zones d'intervention : France entière et outre-mer | Vectora",
        desc="Vectora, opérateur de drones basé à Montélimar (Drôme), intervient en France entière et en outre-mer : surveillance, levage, spectacles, nettoyage et épandage."),
    'mentions-legales.html': dict(path='/mentions-legales', title='Mentions légales — Vectora', desc='Mentions légales du site vectora-drones.fr : éditeur, directeur de la publication, hébergeur.'),
    'confidentialite.html': dict(path='/confidentialite', title='Politique de confidentialité — Vectora', desc='Comment Vectora traite les données envoyées par les formulaires du site vectora-drones.fr.'),
    'merci.html': dict(path='/merci', title='Merci — Vectora', desc='Votre demande a bien été envoyée.', noindex=True),
    'verification.html': dict(path='/verification', title='Vérification — Vectora', desc='Votre demande n’a pas pu être vérifiée.', noindex=True),
    'espace-client.html': dict(path='/espace-client', title='Espace client — Vectora', desc='Espace client Vectora.', noindex=True),
    'surveillance-demo.html': dict(path='/surveillance-demo', og='surveillance', title='Démo — Vectora Surveillance', desc="Démonstration 3D interactive d'une intervention de surveillance par drone autonome.", noindex=True),
}
SITEMAP = ['index.html', 'surveillance.html', 'lift.html', 'levage-poteaux-par-drone.html', 'transport-materiel-montagne-drone.html', 'drone-helicoptere-grue-nacelle.html', 'events.html',
           'nettoyage-par-drone.html', 'epandage-par-drone.html', 'zones-intervention.html', 'mentions-legales.html', 'confidentialite.html']


def faq(source):
    items = re.findall(r'<details[^>]*>\s*<summary[^>]*>(.*?)</summary>(.*?)</details>', source, re.S)
    nettoie = lambda t: html.unescape(' '.join(re.sub(r'<[^>]+>', ' ', t).split()))
    return [{'@type': 'Question', 'name': nettoie(q), 'acceptedAnswer': {'@type': 'Answer', 'text': nettoie(r)}} for q, r in items if nettoie(r)]


def bloc(nom, p, source):
    url = SITE + p['path']
    a = lambda t: html.escape(t, quote=True)
    lignes = [f'<meta name="description" content="{a(p["desc"])}">', f'<link rel="canonical" href="{url}">']
    if p.get('noindex'):
        lignes.append('<meta name="robots" content="noindex, follow">')
    og_img = SITE + f'/assets/og/{p.get("og", "groupe")}.jpg'
    lignes += [
        '<meta property="og:type" content="website">', '<meta property="og:site_name" content="Vectora">', '<meta property="og:locale" content="fr_FR">',
        f'<meta property="og:title" content="{a(p["title"])}">', f'<meta property="og:description" content="{a(p["desc"])}">',
        f'<meta property="og:url" content="{url}">', f'<meta property="og:image" content="{og_img}">',
        '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
    ]
    if not p.get('noindex'):
        graph = [ORG, {'@type': 'WebSite', '@id': SITE + '/#site', 'url': SITE + '/', 'name': 'Vectora', 'inLanguage': 'fr-FR', 'publisher': {'@id': ORG_ID}},
                 {'@type': 'WebPage', '@id': url + '#page', 'url': url, 'name': p['title'], 'description': p['desc'], 'inLanguage': 'fr-FR',
                  'isPartOf': {'@id': SITE + '/#site'}, 'about': {'@id': ORG_ID}, 'dateModified': TODAY}]
        if p['path'] != '/':
            fil = [{'@type': 'ListItem', 'position': 1, 'name': 'Vectora', 'item': SITE + '/'}]
            if 'parent' in p:
                fil.append({'@type': 'ListItem', 'position': 2, 'name': p['parent'][0], 'item': SITE + p['parent'][1]})
            fil.append({'@type': 'ListItem', 'position': len(fil) + 1, 'name': p['title'].split(' |')[0].split(' —')[0], 'item': url})
            graph.append({'@type': 'BreadcrumbList', 'itemListElement': fil})
        if 'service' in p:
            n, t, d = p['service']
            graph.append({'@type': 'Service', '@id': url + '#service', 'name': n, 'serviceType': t, 'description': d,
                          'provider': {'@id': ORG_ID}, 'areaServed': ORG['areaServed'], 'url': url})
        if 'article' in p:
            graph.append({'@type': 'Article', '@id': url + '#article', 'headline': p['article'][0], 'description': p['desc'], 'inLanguage': 'fr-FR',
                          'datePublished': p['article'][1], 'dateModified': TODAY, 'author': {'@id': ORG_ID}, 'publisher': {'@id': ORG_ID},
                          'mainEntityOfPage': {'@id': url + '#page'}, 'image': og_img})
        if 'video' in p:
            graph.append({'@type': 'VideoObject', **p['video']})
        q = faq(source)
        if q:
            graph.append({'@type': 'FAQPage', '@id': url + '#faq', 'mainEntity': q})
        lignes.append('<script type="application/ld+json">' + json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False).replace('</', '<\\/') + '</script>')
    return '<!-- seo:debut -->\n' + '\n'.join(lignes) + '\n<!-- seo:fin -->'


for nom, p in PAGES.items():
    chemin = os.path.join(ROOT, nom)
    s = open(chemin, encoding='utf-8').read()
    s = re.sub(r'\n?<!-- seo:debut -->.*?<!-- seo:fin -->', '', s, flags=re.S)
    s = re.sub(r'<title>.*?</title>', lambda m: f'<title>{html.escape(p["title"], quote=False)}</title>', s, count=1, flags=re.S)
    s = s.replace('</title>', '</title>\n' + bloc(nom, p, s), 1)
    open(chemin, 'w', encoding='utf-8').write(s)

with open(os.path.join(ROOT, 'sitemap.xml'), 'w', encoding='utf-8') as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for nom in SITEMAP:
        f.write(f'  <url><loc>{SITE}{PAGES[nom]["path"]}</loc><lastmod>{TODAY}</lastmod></url>\n')
    f.write('</urlset>\n')
print('SEO mis à jour :', ', '.join(PAGES))
