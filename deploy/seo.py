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
        desc="Vectora, opérateur de drones basé à Montélimar (Drôme) : surveillance de sites, levage de charges, spectacles lumineux, nettoyage et épandage. France et outre-mer."),
    'surveillance.html': dict(path='/surveillance', og='surveillance',
        title='Surveillance de sites par drone autonome | Vectora',
        desc="Surveillance de sites industriels, solaires, logistiques et de chantiers par drone autonome DJI Dock : rondes programmées, levée de doute, alertes. Étude de site sur demande.",
        service=('Surveillance de sites par drone autonome', 'Surveillance de site par drone',
                 "Station DJI Dock installée sur le site : le drone décolle seul sur alarme ou en ronde programmée, de jour comme de nuit, et confirme l'incident en quelques minutes.")),
    'lift.html': dict(path='/lift', og='lift',
        title='Levage par drone : toitures, montagne, sites isolés | Vectora Lift',
        desc="Levage et pose de charges par drone là où grue, nacelle ou hélicoptère coûtent cher ou ne passent pas : toitures, montagne, sites isolés. Simulateur de coût en ligne.",
        service=('Levage par drone', 'Levage et transport de charges par drone',
                 "Levage et pose de charges par drone lourd (octocoptère électrique, élingue d'environ 20 m) sur toitures, en montagne et sur les sites difficiles d'accès."),
        video=dict(name="Levage d'un poteau par drone", description="Le drone de levage décolle, soulève un poteau, le transporte puis le repose au sol. Séquence accélérée.",
                   thumbnailUrl=SITE + '/assets/lift-dakota-vol-poster.jpg', contentUrl=SITE + '/assets/lift-dakota-vol.mp4', duration='PT31S', uploadDate='2026-12-04')),
    'events.html': dict(path='/events', og='events',
        title='Spectacles de drones lumineux | Vectora Events',
        desc="Spectacles de drones lumineux pour communes, entreprises et événements : logos et messages dans le ciel, sans fumée ni risque d'incendie. France et outre-mer.",
        service=('Spectacles de drones', 'Spectacle de drones lumineux',
                 "Des centaines de drones lumineux dessinent un logo, une histoire ou un final, sur une bande son. Alternative aux feux d'artifice, sans fumée ni retombées.")),
    'services.html': dict(path='/services', og='services',
        title='Nettoyage et épandage par drone | Vectora Services',
        desc="Nettoyage de toitures, panneaux solaires et façades, et épandage sur parcelles en pente par drone : sans nacelle, sans échafaudage, sans travail en hauteur.",
        service=('Nettoyage et épandage par drone', 'Nettoyage et épandage par drone',
                 "Nettoyage de toitures, panneaux solaires, façades et bardages, et épandage sur les parcelles en pente où il est autorisé, par drone.")),
    'mentions-legales.html': dict(path='/mentions-legales', title='Mentions légales — Vectora', desc='Mentions légales du site vectora-drones.fr : éditeur, directeur de la publication, hébergeur.'),
    'confidentialite.html': dict(path='/confidentialite', title='Politique de confidentialité — Vectora', desc='Comment Vectora traite les données envoyées par les formulaires du site vectora-drones.fr.'),
    'merci.html': dict(path='/merci', title='Merci — Vectora', desc='Votre demande a bien été envoyée.', noindex=True),
    'verification.html': dict(path='/verification', title='Vérification — Vectora', desc='Votre demande n’a pas pu être vérifiée.', noindex=True),
    'espace-client.html': dict(path='/espace-client', title='Espace client — Vectora', desc='Espace client Vectora.', noindex=True),
    'surveillance-demo.html': dict(path='/surveillance-demo', og='surveillance', title='Démo — Vectora Surveillance', desc="Démonstration 3D interactive d'une intervention de surveillance par drone autonome.", noindex=True),
}
SITEMAP = ['index.html', 'surveillance.html', 'lift.html', 'events.html', 'services.html', 'mentions-legales.html', 'confidentialite.html']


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
            graph.append({'@type': 'BreadcrumbList', 'itemListElement': [
                {'@type': 'ListItem', 'position': 1, 'name': 'Vectora', 'item': SITE + '/'},
                {'@type': 'ListItem', 'position': 2, 'name': p['title'].split(' |')[0].split(' —')[0], 'item': url}]})
        if 'service' in p:
            n, t, d = p['service']
            graph.append({'@type': 'Service', '@id': url + '#service', 'name': n, 'serviceType': t, 'description': d,
                          'provider': {'@id': ORG_ID}, 'areaServed': ORG['areaServed'], 'url': url})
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
