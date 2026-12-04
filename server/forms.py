#!/usr/bin/env python3
"""Vectora — service des formulaires du site.

Reçoit les formulaires (POST /api/contact), garde chaque demande dans un
fichier JSONL et l'envoie par e-mail à contact@ via Scaleway Transactional
Email (API HTTPS, pas de SMTP). Aucune dépendance : Python 3 standard.

Variables d'environnement (fichier /etc/vectora/forms.env) :
  SCW_SECRET_KEY   clé secrète API Scaleway (droits TransactionalEmail)
  SCW_PROJECT_ID   ID du projet Scaleway
  MAIL_FROM        expéditeur vérifié, ex. site@vectora-drones.fr
  MAIL_TO          destinataire, ex. contact@vectora-drones.fr
  LEADS_FILE       défaut /var/lib/vectora/leads.jsonl
  PORT             défaut 8080
  DRY_RUN=1        n'envoie pas d'e-mail (tests)
"""
import html, json, os, re, sys, time, urllib.parse, urllib.request
from collections import defaultdict, deque
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lift_sim  # noqa: E402

ENV = os.environ.get
PORT = int(ENV('PORT', '8080'))
LEADS_FILE = ENV('LEADS_FILE', '/var/lib/vectora/leads.jsonl')
MAIL_FROM = ENV('MAIL_FROM', 'site@vectora-drones.fr')
MAIL_TO = ENV('MAIL_TO', 'contact@vectora-drones.fr')
DRY_RUN = ENV('DRY_RUN') == '1'
TEM_URL = 'https://api.scaleway.com/transactional-email/v1alpha1/regions/fr-par/emails'

MAX_BODY = 50_000
RATE = defaultdict(deque)          # ip -> timestamps
RATE_MAX, RATE_WINDOW = 6, 600     # 6 envois / 10 min / IP

LABELS = {
    'index-contact-groupe': 'Contact (page groupe)',
    'surveillance-demande-d-etude-de-site': 'Surveillance — étude de site',
    'lift-demande-d-etude-de-levage': 'Lift — étude de levage',
    'events-demande-de-spectacle-ou-de-captation': 'Events — spectacle / captation',
    'services-demande-de-devis-nettoyage': 'Services — devis nettoyage',
    'services-demande-d-etude-epandage': 'Services — étude épandage',
    'lift-simulateur': 'Lift — simulateur de coût',
}
EMAIL_KEYS = ('e-mail', 'e-mail-professionnel', 'email')
NAME_KEYS = ('nom-et-prenom', 'nom')


def first(fields, keys):
    for k in keys:
        if fields.get(k) and fields[k][0].strip():
            return fields[k][0].strip()
    return ''


def rate_ok(ip):
    now = time.time(); q = RATE[ip]
    while q and now - q[0] > RATE_WINDOW:
        q.popleft()
    if len(q) >= RATE_MAX:
        return False
    q.append(now); return True


def send_mail(form_label, fields, meta):
    reply_to = first(fields, EMAIL_KEYS)
    name = first(fields, NAME_KEYS) or 'Visiteur'
    rows = [(k, ', '.join(v)) for k, v in fields.items() if k not in ('form-name', 'bot-field')]
    text = f'Nouvelle demande : {form_label}\n\n' + '\n'.join(f'{k} : {v}' for k, v in rows) + \
           f"\n\nPage : {meta['page']}\nReçue le : {meta['received']}\n"
    html_rows = ''.join(f'<tr><td style="padding:6px 12px;color:#556270;vertical-align:top">{html.escape(k)}</td>'
                        f'<td style="padding:6px 12px">{html.escape(v).replace(chr(10), "<br>")}</td></tr>' for k, v in rows)
    body_html = (f'<div style="font-family:Arial,sans-serif;color:#0B1F2A"><h2 style="margin:0 0 12px">{html.escape(form_label)}</h2>'
                 f'<table style="border-collapse:collapse;font-size:14px">{html_rows}</table>'
                 f'<p style="color:#556270;font-size:12px">Page : {html.escape(meta["page"])} · Reçue le {meta["received"]}</p></div>')
    payload = {
        'from': {'email': MAIL_FROM, 'name': 'Site Vectora'},
        'to': [{'email': MAIL_TO, 'name': 'Vectora'}],
        'subject': f'[Site Vectora] {form_label} — {name}'[:200],
        'text': text, 'html': body_html,
        'project_id': ENV('SCW_PROJECT_ID', ''),
    }
    if reply_to and '@' in reply_to and '\n' not in reply_to:
        payload['additional_headers'] = [{'key': 'Reply-To', 'value': reply_to}]
    if DRY_RUN:
        print('[DRY_RUN] e-mail non envoyé :', payload['subject'], flush=True); return True
    req = urllib.request.Request(TEM_URL, data=json.dumps(payload).encode(), method='POST',
                                 headers={'X-Auth-Token': ENV('SCW_SECRET_KEY', ''), 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return 200 <= r.status < 300
    except Exception as e:  # la demande reste enregistrée dans le fichier JSONL
        print('Erreur envoi e-mail :', e, flush=True); return False


class Handler(BaseHTTPRequestHandler):
    server_version = 'VectoraForms/1.0'

    def _redirect(self, location):
        self.send_response(303); self.send_header('Location', location); self.end_headers()

    def do_GET(self):
        if self.path == '/api/health':
            self.send_response(200); self.send_header('Content-Type', 'text/plain'); self.end_headers(); self.wfile.write(b'ok')
        else:
            self._redirect('/')

    def _json(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body))); self.send_header('Cache-Control', 'no-store'); self.end_headers()
        self.wfile.write(body)

    def _simulateur(self, fields, ip):
        """Simulateur Lift : résultat relatif renvoyé seulement contre un e-mail valide."""
        if fields.get('bot-field', [''])[0]:
            self._json(400, {'erreur': 'Demande refusée.'}); return
        email = first(fields, EMAIL_KEYS)
        if not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', email or ''):
            self._json(400, {'erreur': 'Indiquez une adresse e-mail valide.'}); return
        try:
            scen = lift_sim.lire(fields)
        except ValueError:
            self._json(400, {'erreur': 'Vérifiez les informations du chantier.'}); return
        if not rate_ok(ip):
            self._json(429, {'erreur': 'Trop de simulations d’affilée. Réessayez dans quelques minutes.'}); return
        publique, interne, resume = lift_sim.calculer(scen)
        meta = {'page': self.headers.get('Referer', ''), 'received': datetime.now(timezone.utc).astimezone().strftime('%d/%m/%Y %H:%M'),
                'ip': ip, 'user_agent': self.headers.get('User-Agent', '')[:200]}
        lignes = []
        for k, v in interne.items():
            if v['possible']:
                lignes.append(f"{lift_sim.NOMS[k]} : ≈ {round(v['cout']):,} € HT (indice {v.get('indice', '-')}) — {v['duree']}".replace(',', ' '))
            else:
                lignes.append(f"{lift_sim.NOMS[k]} : non adapté ({v['raison']})")
        mail_fields = {
            'e-mail': [email], 'societe': [first(fields, ('societe',))],
            'chantier': [lift_sim.SITES[scen['site']]], 'poids de la charge la plus lourde': [f"{scen['poids']} kg"],
            'nombre de charges': [str(scen['nb'])], 'hauteur de pose': [f"{scen['hauteur']} m"],
            'distance depuis l’accès engins': [f"{scen['distance']} m"], 'accès engins': [lift_sim.ACCES[scen['acces']]],
            'zone': [lift_sim.ZONES[scen['zone']]], 'résultat (interne, non montré en €)': ['\n'.join(lignes)],
            'phrase affichée': [resume], 'base de calcul': [lift_sim.VERSION],
        }
        sent = send_mail(LABELS['lift-simulateur'], mail_fields, meta)
        os.makedirs(os.path.dirname(LEADS_FILE), exist_ok=True)
        with open(LEADS_FILE, 'a', encoding='utf-8') as f:
            f.write(json.dumps({'form': 'lift-simulateur', 'fields': fields, 'scenario': scen, 'mail_sent': sent, **meta}, ensure_ascii=False) + '\n')
        self._json(200, {'resultats': publique, 'resume': resume, 'ordre': ['dakota', 'helico', 'grue', 'nacelle']})

    def do_POST(self):
        route = self.path.split('?')[0]
        if route not in ('/api/contact', '/api/simulateur-lift'):
            self.send_error(404); return
        ip = self.headers.get('X-Forwarded-For', self.client_address[0]).split(',')[0].strip()
        length = int(self.headers.get('Content-Length') or 0)
        if length <= 0 or length > MAX_BODY or 'application/x-www-form-urlencoded' not in (self.headers.get('Content-Type') or ''):
            self.send_error(400); return
        fields = urllib.parse.parse_qs(self.rfile.read(length).decode('utf-8', 'replace'), keep_blank_values=True)
        fields = {k[:60]: [v[:4000] for v in vals][:10] for k, vals in list(fields.items())[:40]}
        if route == '/api/simulateur-lift':
            self._simulateur(fields, ip); return
        if fields.get('bot-field', [''])[0]:          # pot de miel rempli = robot
            self._redirect('/merci'); return
        if not rate_ok(ip):
            self._redirect('/merci'); return
        form = fields.get('form-name', ['inconnu'])[0]
        meta = {'page': self.headers.get('Referer', ''), 'received': datetime.now(timezone.utc).astimezone().strftime('%d/%m/%Y %H:%M'),
                'ip': ip, 'user_agent': self.headers.get('User-Agent', '')[:200]}
        sent = send_mail(LABELS.get(form, form), fields, meta)
        os.makedirs(os.path.dirname(LEADS_FILE), exist_ok=True)
        with open(LEADS_FILE, 'a', encoding='utf-8') as f:
            f.write(json.dumps({'form': form, 'fields': fields, 'mail_sent': sent, **meta}, ensure_ascii=False) + '\n')
        self._redirect('/merci')

    def log_message(self, fmt, *args):
        print('%s - %s' % (self.address_string(), fmt % args), flush=True)


if __name__ == '__main__':
    print(f'Service formulaires Vectora sur 127.0.0.1:{PORT} (DRY_RUN={DRY_RUN})', flush=True)
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
