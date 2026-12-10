#!/usr/bin/env python3
"""Contrôle de l'assistant du site (public/assets/js/chat.js) dans un vrai navigateur, sans CRM ni Claude.

Les réponses du CRM (/api/chat/etat, /api/chat, /api/chat/contact) sont simulées. Vérifie, sur téléphone (390 px) et ordinateur :
- rien ne s'affiche si le CRM dit « indisponible » (ou ne répond pas) ;
- bouton, ouverture, question → réponse (liens vers les pages du site), texte échappé, « Laisser mes coordonnées » → formulaire → merci ;
- Échap ferme et rend le focus ; bascule FR / EN ; la conversation survit à un rechargement de l'onglet ;
- accessibilité axe-core (écarts graves), aucun débordement de côté, zones tactiles ≥ 24 px, aucune erreur JavaScript.
Usage : python3 outils/verifier_chat.py   (code 0 = tout est vert). axe-core : /tmp/axe/node_modules/axe-core/axe.min.js
"""
import functools
import http.server
import json
import os
import sys
import threading

from playwright.sync_api import sync_playwright

RACINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
AXE = os.environ.get('AXE_JS', '/tmp/axe/node_modules/axe-core/axe.min.js')


class Serveur(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send_head(self):
        p = self.path.split('?')[0]
        if '.' not in os.path.basename(p) and p != '/' and os.path.exists(os.path.join(RACINE, p.lstrip('/') + '.html')):
            self.path = p + '.html'
        return super().send_head()


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Serveur, directory=RACINE))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{srv.server_address[1]}'
    ecarts, recus = [], []

    def ecart(m):
        ecarts.append(m)
        print('  ÉCART :', m)

    def routes(page, actif=True):
        page.route('**/api/chat/etat', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'actif': actif})))

        def chat(r):
            d = json.loads(r.request.post_data or '{}')
            recus.append(d)
            rep = {'jeton': 'jeton-essai', 'reponse': 'Nous intervenons partout en France : voir /zones-intervention. <b>pas de HTML</b>', 'contact': 'devis' in d['message']}
            r.fulfill(status=200, content_type='application/json', body=json.dumps(rep))
        page.route('**/api/chat', chat)

        def contact(r):
            d = json.loads(r.request.post_data or '{}')
            recus.append(d)
            if not d.get('consentement'):
                return r.fulfill(status=400, content_type='application/json', body=json.dumps({'erreur': 'Cochez la case.'}))
            r.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True}))
        page.route('**/api/chat/contact', contact)

    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        axe = open(AXE).read() if os.path.exists(AXE) else None
        for nom, vue, tactile in (('téléphone', {'width': 390, 'height': 844}, True), ('ordinateur', {'width': 1300, 'height': 900}, False)):
            print(f'== {nom}')
            # 1) indisponible → rien
            ctx = b.new_context(viewport=vue, has_touch=tactile, is_mobile=tactile, locale='fr-FR')
            pg = ctx.new_page()
            routes(pg, actif=False)
            pg.goto(base + '/lift')
            pg.wait_for_timeout(1500)
            if pg.locator('.vxc-btn').count():
                ecart(f'{nom} : bouton affiché alors que le CRM est indisponible')
            ctx.close()
            # 2) disponible
            ctx = b.new_context(viewport=vue, has_touch=tactile, is_mobile=tactile, locale='fr-FR')
            pg = ctx.new_page()
            erreurs = []
            pg.on('pageerror', lambda e: erreurs.append(str(e)))
            routes(pg)
            pg.goto(base + '/lift')
            pg.locator('.vxc-btn').wait_for(timeout=5000)
            btn = pg.locator('.vxc-btn')
            if btn.get_attribute('aria-label') != 'Une question ? Discuter avec l’assistant':
                ecart(f'{nom} : libellé du bouton')
            haut = pg.evaluate("(() => { const a = document.querySelector('.vx-haut'), b = document.querySelector('.vxc-btn'); if (!a) return true;"
                               " const r1 = a.getBoundingClientRect(), r2 = b.getBoundingClientRect(); return r1.bottom <= r2.top || r1.top >= r2.bottom; })()")
            if not haut:
                ecart(f'{nom} : le bouton « haut de page » chevauche l’assistant')
            cache = pg.evaluate("(() => { const c = document.querySelector('.vx-cookies'); if (!c) return false; const r = c.getBoundingClientRect(),"
                                " q = document.querySelector('.vxc-btn').getBoundingClientRect(); return !(q.bottom <= r.top || q.top >= r.bottom || q.right <= r.left || q.left >= r.right); })()")
            if cache:
                ecart(f'{nom} : le bandeau cookies recouvre le bouton de l’assistant')
            btn.click()
            pg.locator('#vxc').wait_for(state='visible')
            if pg.evaluate('document.activeElement.id') != 'vxc-q':
                ecart(f'{nom} : le focus ne va pas dans le champ')
            pg.locator('.vxc-sugg button').first.click()
            pg.locator('.vxc-b a[href="/zones-intervention"]').wait_for(timeout=5000)
            if pg.locator('.vxc-b b').count():
                ecart(f'{nom} : HTML de la réponse interprété')
            if not recus or recus[-1].get('page') != '/lift' or recus[-1].get('langue') != 'fr':
                ecart(f'{nom} : page ou langue non transmises')
            pg.fill('#vxc-q', 'Il me faut un devis')
            pg.keyboard.press('Enter')
            pg.locator('.vxc-coord').wait_for(timeout=5000)
            if recus[-1].get('jeton') != 'jeton-essai':
                ecart(f'{nom} : la conversation ne suit pas (jeton)')
            pg.locator('.vxc-coord').click()
            pg.locator('.vxc-form').wait_for()
            pg.fill('#vxc-n', 'Léa Test')
            pg.fill('#vxc-e', 'lea@exemple.fr')
            pg.locator('.vxc-form button[type=submit]').click()
            pg.locator('.vxc-err', has_text='Cochez').wait_for(timeout=5000)
            # accessibilité et mise en page, formulaire ouvert
            if axe:
                pg.add_script_tag(content=axe)
                r = pg.evaluate("async () => (await axe.run(document.querySelector('#vxc'), {runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']})).violations"
                                ".filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id + ' : ' + v.nodes.length)")
                for v in r:
                    ecart(f'{nom} : axe {v}')
            deb = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
            if deb > 0:
                ecart(f'{nom} : débordement de côté de {deb} px')
            petits = pg.evaluate("""[...document.querySelectorAll('#vxc button, #vxc input[type=checkbox], .vxc-btn')].filter(e => {
                const r = e.getBoundingClientRect(); return r.width > 0 && (r.width < 24 || r.height < 24); }).map(e => e.innerText || e.type)""")
            if petits:
                ecart(f'{nom} : zones tactiles trop petites {petits}')
            debord = pg.evaluate("(() => { const p = document.querySelector('#vxc').getBoundingClientRect(); return p.left < 0 || p.right > innerWidth + 1 || p.top < 0 || p.bottom > innerHeight + 1; })()")
            if debord:
                ecart(f'{nom} : la fenêtre de l’assistant sort de l’écran')
            pg.check('#vxc-a')
            pg.locator('.vxc-form button[type=submit]').click()
            pg.locator('.vxc-b', has_text='Merci').wait_for(timeout=5000)
            if not recus[-1].get('consentement') or recus[-1].get('nom') != 'Léa Test':
                ecart(f'{nom} : coordonnées mal transmises')
            # Échap, focus rendu
            pg.keyboard.press('Escape')
            if pg.locator('#vxc').is_visible() or not pg.evaluate("document.activeElement.classList.contains('vxc-btn')"):
                ecart(f'{nom} : Échap ne ferme pas ou le focus n’est pas rendu')
            # rechargement : la conversation reste ; bascule de langue
            pg.reload()
            pg.locator('.vxc-btn').wait_for(timeout=5000)
            pg.locator('.vxc-btn').click()
            if pg.locator('.vxc-v').count() != 2 or not pg.locator('.vxc-b', has_text='Merci').count():
                ecart(f'{nom} : conversation perdue au rechargement')
            pg.locator('[data-langue]').click()
            if pg.locator('#vxc h2').inner_text() != 'Vectora assistant' or pg.get_attribute('#vxc', 'lang') != 'en':
                ecart(f'{nom} : bascule en anglais')
            if erreurs:
                ecart(f'{nom} : erreurs JavaScript {erreurs}')
            ctx.close()
        b.close()
    srv.shutdown()
    print('TOUT EST VERT' if not ecarts else f'{len(ecarts)} écart(s)')
    return 1 if ecarts else 0


if __name__ == '__main__':
    sys.exit(main())
