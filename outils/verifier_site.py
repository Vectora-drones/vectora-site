"""Vérification complète du site avant chaque mise en ligne (voir TESTS.md).

Usage : python3 outils/verifier_site.py [--sans-lighthouse]
Sert le dossier public/ en local (comme Caddy : gzip, .html facultatif) puis contrôle chaque page :
- liens et ressources internes (aucune 404), ancres ;
- images : texte alternatif, largeur/hauteur, chargement différé hors du haut de page, poids (< 250 Ko) ;
- référencement : un seul H1, titre (≤ 65 car.), description (50 à 160 car.), canonique, données structurées JSON valides,
  sitemap et robots cohérents, aucun texte provisoire ([à …], TODO, lorem) ;
- affichage : téléphone 390 px et ordinateur 1300 px, aucune erreur JavaScript, aucun débordement horizontal,
  zones tactiles ≥ 24 px (WCAG 2.5.8) ;
- accessibilité : axe-core WCAG 2.1 A/AA, écarts « serious » et « critical » ;
- Lighthouse mobile (si installé dans /tmp/lh) : performance ≥ 90, accessibilité 100, bonnes pratiques ≥ 95, SEO 100.
Code de sortie 1 s'il reste un écart.
"""
import glob
import gzip
import json
import mimetypes
import os
import re
import subprocess
import sys
import threading
import urllib.request
from html.parser import HTMLParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

RACINE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')
PORT = 8530
B = f'http://127.0.0.1:{PORT}'
AXE = os.environ.get('AXE_JS', '/tmp/axe/node_modules/axe-core/axe.min.js')
LH = '/tmp/lh/node_modules/.bin/lighthouse'
NON_INDEXEES = {'merci.html', 'espace-client.html', 'surveillance-demo.html', '404.html'}
ecarts = []


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        p = self.path.split('?')[0].split('#')[0]
        if p == '/api/defi':
            d = b'{"algorithm":"SHA-256","challenge":"0","salt":"x","maxnumber":1,"signature":"x"}'
            self.send_response(200); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(d); return
        f = os.path.join(RACINE, p.lstrip('/'))
        for c in (f, f + '.html', os.path.join(f, 'index.html')):
            if os.path.isfile(c):
                f = c
                break
        else:
            self.send_response(404); self.end_headers(); return
        data = open(f, 'rb').read()
        mime = mimetypes.guess_type(f)[0] or 'application/octet-stream'
        self.send_response(200); self.send_header('Content-Type', mime)
        if mime.startswith('text') or mime in ('application/javascript', 'image/svg+xml', 'application/json'):
            data = gzip.compress(data); self.send_header('Content-Encoding', 'gzip')
        self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data)


class Analyse(HTMLParser):
    def __init__(self):
        super().__init__()
        self.h1 = 0; self.titre = ''; self._t = False; self.desc = None; self.canon = None; self.robots = ''
        self.liens = []; self.imgs = []; self.ids = set(); self.jsonld = []; self._ld = False; self._buf = ''

    def handle_starttag(self, tag, a):
        a = dict(a)
        if 'id' in a: self.ids.add(a['id'])
        if tag == 'h1': self.h1 += 1
        if tag == 'title': self._t = True
        if tag == 'meta' and a.get('name') == 'description': self.desc = a.get('content', '')
        if tag == 'meta' and a.get('name') == 'robots': self.robots = a.get('content', '')
        if tag == 'link' and a.get('rel') == 'canonical': self.canon = a.get('href')
        if tag in ('a', 'link') and a.get('href'): self.liens.append(a['href'])
        if tag in ('script', 'source', 'video', 'track') and (a.get('src') or a.get('srcset')):
            self.liens += [x.strip().split(' ')[0] for x in (a.get('src') or a.get('srcset')).split(',')]
        if tag == 'video' and a.get('poster'): self.liens.append(a['poster'])
        if tag == 'img':
            self.imgs.append(a)
            self.liens += [x.strip().split(' ')[0] for x in (a.get('srcset') or a.get('src', '')).split(',') if x.strip()]
        if tag == 'script' and a.get('type') == 'application/ld+json': self._ld = True; self._buf = ''

    def handle_endtag(self, tag):
        if tag == 'title': self._t = False
        if tag == 'script' and self._ld: self._ld = False; self.jsonld.append(self._buf)

    def handle_data(self, d):
        if self._t: self.titre += d
        if self._ld: self._buf += d


def objets_ld(x):
    """Tous les objets d'un bloc JSON-LD (y compris dans @graph et les objets imbriqués)."""
    if isinstance(x, dict):
        yield x
        for v in x.values(): yield from objets_ld(v)
    elif isinstance(x, list):
        for v in x: yield from objets_ld(v)


def statut(url):
    try:
        return urllib.request.urlopen(urllib.request.Request(url, method='GET'), timeout=10).status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception:
        return 0


def main():
    ThreadingHTTPServer.handle_error = lambda *a: None   # navigateur qui coupe une vidéo : sans intérêt
    srv = ThreadingHTTPServer(('127.0.0.1', PORT), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    pages = sorted(os.path.basename(p) for p in glob.glob(os.path.join(RACINE, '*.html')))
    vus = {}
    noindex = set()
    sitemap = open(os.path.join(RACINE, 'sitemap.xml'), encoding='utf-8').read() if os.path.exists(os.path.join(RACINE, 'sitemap.xml')) else ''
    # ---- contrôles statiques
    for nom in pages:
        html = open(os.path.join(RACINE, nom), encoding='utf-8').read()
        a = Analyse(); a.feed(html)
        e = lambda m: ecarts.append(f'{nom} : {m}')
        indexee = nom not in NON_INDEXEES and 'noindex' not in a.robots
        if not indexee: noindex.add(nom)
        if a.h1 != 1: e(f'{a.h1} titre(s) H1 (il en faut un seul)')
        if indexee:
            if not (10 <= len(a.titre.strip()) <= 65): e(f'titre de {len(a.titre.strip())} caractères (10 à 65)')
            if a.desc is None or not (50 <= len(a.desc) <= 160): e(f'description de {len(a.desc or "")} caractères (50 à 160)')
            if not a.canon: e('pas d’adresse canonique')
            chemin = '/' if nom == 'index.html' else '/' + nom[:-5]
            if f'vectora-drones.fr{chemin}<' not in sitemap and f'vectora-drones.fr{chemin}</loc>' not in sitemap: e('absente du sitemap')
        for bloc in a.jsonld:
            try: ld = json.loads(bloc)
            except ValueError: e('données structurées JSON invalides'); continue
            for obj in objets_ld(ld):
                t = obj.get('@type')
                if t == 'VideoObject':   # exigences Google (Search Console) pour les vidéos
                    for champ in ('name', 'description', 'thumbnailUrl', 'uploadDate'):
                        if not obj.get(champ): e(f'vidéo (données structurées) sans « {champ} »')
                    if obj.get('uploadDate') and not re.match(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)$', obj['uploadDate']):
                        e(f'vidéo : « uploadDate » doit avoir l’heure et le fuseau (ex. 2026-12-04T12:00:00+01:00), trouvé {obj["uploadDate"]}')
                for k, val in obj.items():   # adresses du site citées dans les données structurées : elles doivent exister
                    for u in (val if isinstance(val, list) else [val]):
                        if isinstance(u, str) and u.startswith('https://vectora-drones.fr/') and k not in ('@id',):
                            chemin = '/' + u.split('vectora-drones.fr/', 1)[1].split('#')[0]
                            if chemin not in vus: vus[chemin] = statut(B + chemin)
                            if vus[chemin] != 200: e(f'données structurées : adresse introuvable ({vus[chemin]}) : {u}')
        texte = re.sub(r'<script.*?</script>|<style.*?</style>', '', html, flags=re.S)
        if re.search(r'\[à [a-zé]|TODO|lorem ipsum|\[YOUR|\[VOTRE', texte, re.I): e('texte provisoire oublié')
        for i, img in enumerate(a.imgs):
            src = img.get('src', '')
            if 'alt' not in img: e(f'image sans texte alternatif : {src}')
            if not (img.get('width') and img.get('height')) and not src.endswith('.svg'): e(f'image sans largeur/hauteur : {src}')
            f = os.path.join(RACINE, src.lstrip('/')) if src.startswith('/') else None
            if f and os.path.isfile(f) and os.path.getsize(f) > 250_000: e(f'image lourde ({os.path.getsize(f) // 1024} Ko) : {src}')
        for l in a.liens:
            if l.startswith(('http://', 'https://', 'mailto:', 'tel:', 'data:', 'javascript:')): continue
            if l.startswith('#'):
                if len(l) > 1 and l[1:] not in a.ids: e(f'ancre introuvable : {l}')
                continue
            u = l.split('#')[0]
            if not u.startswith('/'): u = '/' + u
            if u not in vus: vus[u] = statut(B + u)
            if vus[u] != 200: e(f'lien ou ressource en erreur ({vus[u]}) : {l}')
    if 'Sitemap:' not in open(os.path.join(RACINE, 'robots.txt'), encoding='utf-8').read(): ecarts.append('robots.txt : pas de lien vers le sitemap')
    # ---- navigateur
    from playwright.sync_api import sync_playwright
    axe_js = open(AXE).read() if os.path.exists(AXE) else None
    if not axe_js: ecarts.append('axe-core introuvable : accessibilité non vérifiée (npm install axe-core dans /tmp/axe)')
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        for vw, vh, mob, app in [(390, 844, True, 'téléphone'), (1300, 900, False, 'ordinateur')]:
            ctx = b.new_context(viewport={'width': vw, 'height': vh}, is_mobile=mob, has_touch=mob)
            for nom in pages:
                if nom == 'surveillance-demo.html' and mob: continue
                pg = ctx.new_page(); errs = []
                pg.on('pageerror', lambda x: errs.append(str(x)[:140]))
                pg.goto(f'{B}/{nom}'); pg.wait_for_timeout(700)
                pg.evaluate('window.scrollTo(0, document.body.scrollHeight)'); pg.wait_for_timeout(400)
                m = pg.evaluate("""() => ({deb: document.documentElement.scrollWidth - innerWidth,
                  petits: [...document.querySelectorAll('a, button, input:not([type=hidden]), select')].filter(e => {
                    const r = e.getBoundingClientRect(); if (!(r.width > 2 && r.height > 2)) return false;   // champs masqués (case stylée, anti-robot)
                    if (e.tabIndex < 0 || e.closest('[aria-hidden=true]') || e.name === 'bot-field') return false;
                    if (e.closest('p, li, dd, td') && e.tagName === 'A') return false;   // lien dans une phrase : exception WCAG
                    if (e.closest('label') && e.tagName === 'INPUT') return false;   // case dans une étiquette : toute l'étiquette est cliquable
                    return r.width < 24 || r.height < 24; }).map(e => (e.innerText || e.getAttribute('aria-label') || e.name || '').trim().slice(0, 30))})""")
                lieu = f'{nom} · {app}'
                if errs: ecarts.append(f'{lieu} : erreur JavaScript : {"; ".join(errs)}')
                if m['deb'] > 2: ecarts.append(f'{lieu} : déborde de {m["deb"]} px sur le côté')
                if mob and m['petits']: ecarts.append(f'{lieu} : zones tactiles < 24 px : {", ".join(sorted(set(m["petits"])))[:200]}')
                if axe_js and not mob:
                    pg.add_script_tag(content=axe_js)
                    for v in pg.evaluate("() => axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa']}}).then(r => r.violations.map(v => ({id: v.id, impact: v.impact, n: v.nodes.length, c: v.nodes[0] && v.nodes[0].target.join(' ')})))"):
                        if v['impact'] in ('serious', 'critical'):
                            ecarts.append(f'{lieu} : accessibilité « {v["id"]} » ({v["n"]} élément(s), ex. {v["c"]})')
                pg.close()
            ctx.close()
        b.close()
    # ---- Lighthouse mobile
    if '--sans-lighthouse' not in sys.argv:
        if not os.path.exists(LH):
            ecarts.append('Lighthouse absent : cd /tmp/lh && npm install lighthouse (ou --sans-lighthouse)')
        else:
            from playwright.sync_api import sync_playwright as sp
            with sp() as p2:
                chrome = p2.chromium.executable_path
            for nom in pages:
                if nom in ('surveillance-demo.html', '404.html', 'merci.html'): continue
                sortie = f'/tmp/lh-{nom}.json'
                subprocess.run([LH, f'{B}/{nom}', '--quiet', '--chrome-flags=--headless=new --no-sandbox', '--output=json', f'--output-path={sortie}'],
                               env={**os.environ, 'CHROME_PATH': chrome}, capture_output=True, timeout=240)
                try:
                    c = json.load(open(sortie))['categories']
                except Exception:
                    ecarts.append(f'{nom} : Lighthouse n’a pas pu analyser la page'); continue
                s = {k: round(v['score'] * 100) for k, v in c.items()}
                seuils = {'performance': 90, 'accessibility': 100, 'best-practices': 95, 'seo': 100}
                if nom in noindex: seuils.pop('seo')   # page volontairement non indexée : le SEO de Lighthouse le signale, c'est voulu
                bas = [f'{k} {s[k]}' for k, mini in seuils.items() if s.get(k, 0) < mini]
                print(f'  Lighthouse {nom} : ' + ' / '.join(f'{k} {v}' for k, v in s.items()))
                if bas: ecarts.append(f'{nom} : Lighthouse sous le seuil ({", ".join(bas)})')
    srv.shutdown()
    if ecarts:
        print(f'{len(ecarts)} écart(s) :\n  - ' + '\n  - '.join(ecarts))
        sys.exit(1)
    print(f'Site : 0 écart ({len(pages)} pages, téléphone et ordinateur)')


if __name__ == '__main__':
    main()
