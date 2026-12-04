#!/usr/bin/env python3
"""Vectora — service des formulaires du site.

Reçoit les formulaires (POST /api/contact) et le simulateur Lift
(POST /api/simulateur-lift), garde chaque demande dans un fichier JSONL et
envoie les e-mails via Scaleway Transactional Email (API HTTPS, pas de SMTP) :
  - à contact@ : la fiche du contact (expéditeur site@, réponse = visiteur) ;
  - au visiteur : accusé de réception ou résultats du simulateur
    (expéditeur contact@, signature de Geoffrey — voir emails.py).
Aucune dépendance : Python 3 standard.

Variables d'environnement (fichier /etc/vectora/forms.env) :
  SCW_SECRET_KEY   clé secrète API Scaleway (droits TransactionalEmail)
  SCW_PROJECT_ID   ID du projet Scaleway
  MAIL_FROM        expéditeur des e-mails internes, ex. site@vectora-drones.fr
  MAIL_TO          destinataire interne, ex. contact@vectora-drones.fr
  VISITOR_FROM     expéditeur des e-mails aux visiteurs (défaut : MAIL_TO)
  LEADS_FILE       défaut /var/lib/vectora/leads.jsonl
  PORT             défaut 8080
  DRY_RUN=1        n'envoie pas d'e-mail (tests)
  DUMP_DIR         (tests) enregistre chaque e-mail HTML dans ce dossier
"""
import json, os, re, sys, time, urllib.parse, urllib.request
from collections import defaultdict, deque
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import emails    # noqa: E402
import lift_sim  # noqa: E402

ENV = os.environ.get
PORT = int(ENV('PORT', '8080'))
LEADS_FILE = ENV('LEADS_FILE', '/var/lib/vectora/leads.jsonl')
MAIL_FROM = ENV('MAIL_FROM', 'site@vectora-drones.fr')
MAIL_TO = ENV('MAIL_TO', 'contact@vectora-drones.fr')
VISITOR_FROM = ENV('VISITOR_FROM', MAIL_TO)
DRY_RUN = ENV('DRY_RUN') == '1'
DUMP_DIR = ENV('DUMP_DIR')
TEM_URL = 'https://api.scaleway.com/transactional-email/v1alpha1/regions/fr-par/emails'

MAX_BODY = 50_000
RATE = defaultdict(deque)            # ip -> horodatages
RATE_MAX, RATE_WINDOW = 6, 600       # 6 envois / 10 min / IP
VISITEURS = defaultdict(deque)       # adresse -> horodatages des e-mails envoyés au visiteur
VISITEUR_MAX = 3                     # au plus 3 e-mails / jour à une même adresse
JOUR = deque()                       # tous les e-mails visiteurs des dernières 24 h
JOUR_MAX = 80                        # plafond global / 24 h (protège le quota TEM)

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
EMAIL_OK = re.compile(r'[^@\s]+@[^@\s]+\.[^@\s]+')


def first(fields, keys):
    for k in keys:
        if fields.get(k) and fields[k][0].strip():
            return fields[k][0].strip()
    return ''


def _fenetre(q, duree):
    now = time.time()
    while q and now - q[0] > duree:
        q.popleft()
    return now


def rate_ok(ip):
    q = RATE[ip]; now = _fenetre(q, RATE_WINDOW)
    if len(q) >= RATE_MAX:
        return False
    q.append(now); return True


def visiteur_ok(adresse):
    q = VISITEURS[adresse.lower()]; now = _fenetre(q, 86400); _fenetre(JOUR, 86400)
    if len(q) >= VISITEUR_MAX or len(JOUR) >= JOUR_MAX:
        return False
    q.append(now); JOUR.append(now); return True


def envoyer(to, sujet, html_body, texte, expediteur, nom_expediteur, reply_to=None):
    payload = {
        'from': {'email': expediteur, 'name': nom_expediteur},
        'to': [{'email': to}],
        'subject': sujet[:200], 'text': texte, 'html': html_body,
        'project_id': ENV('SCW_PROJECT_ID', ''),
    }
    if reply_to and EMAIL_OK.fullmatch(reply_to):
        payload['additional_headers'] = [{'key': 'Reply-To', 'value': reply_to}]
    if DUMP_DIR:
        os.makedirs(DUMP_DIR, exist_ok=True)
        nom = re.sub(r'[^a-z0-9]+', '-', (to + '-' + sujet).lower())[:80]
        with open(os.path.join(DUMP_DIR, f'{int(time.time() * 1000)}-{nom}.html'), 'w', encoding='utf-8') as f:
            f.write(html_body)
    if DRY_RUN:
        print('[DRY_RUN] e-mail non envoyé :', to, '|', sujet, flush=True); return True
    req = urllib.request.Request(TEM_URL, data=json.dumps(payload).encode(), method='POST',
                                 headers={'X-Auth-Token': ENV('SCW_SECRET_KEY', ''), 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return 200 <= r.status < 300
    except Exception as ex:  # la demande reste enregistrée dans le fichier JSONL
        print('Erreur envoi e-mail :', ex, flush=True); return False


def envoyer_interne(form_label, contact, lignes, meta, extra_html='', extra_texte=''):
    nom, email = contact
    html_body, texte = emails.interne(form_label, contact, lignes, meta['page'], meta['received'], extra_html, extra_texte)
    return envoyer(MAIL_TO, f'[Site Vectora] {form_label} — {nom or email or "Visiteur"}', html_body, texte,
                   MAIL_FROM, 'Site Vectora', reply_to=email)


def envoyer_visiteur(adresse, sujet, html_body, texte):
    if not EMAIL_OK.fullmatch(adresse or '') or not visiteur_ok(adresse):
        return False
    return envoyer(adresse, sujet, html_body, texte, VISITOR_FROM, 'Vectora', reply_to=MAIL_TO)


def journal(entree):
    os.makedirs(os.path.dirname(LEADS_FILE), exist_ok=True)
    with open(LEADS_FILE, 'a', encoding='utf-8') as f:
        f.write(json.dumps(entree, ensure_ascii=False) + '\n')


class Handler(BaseHTTPRequestHandler):
    server_version = 'VectoraForms/1.1'

    def _redirect(self, location):
        self.send_response(303); self.send_header('Location', location); self.end_headers()

    def _json(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body))); self.send_header('Cache-Control', 'no-store'); self.end_headers()
        self.wfile.write(body)

    def _meta(self, ip):
        return {'page': self.headers.get('Referer', ''), 'received': datetime.now(timezone.utc).astimezone().strftime('%d/%m/%Y %H:%M'),
                'ip': ip, 'user_agent': self.headers.get('User-Agent', '')[:200]}

    def do_GET(self):
        if self.path == '/api/health':
            self.send_response(200); self.send_header('Content-Type', 'text/plain'); self.end_headers(); self.wfile.write(b'ok')
        else:
            self._redirect('/')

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
        label = LABELS.get(form, form)
        meta = self._meta(ip)
        email, nom = first(fields, EMAIL_KEYS), first(fields, NAME_KEYS)
        lignes = [(emails.libelle(k), ', '.join(v)) for k, v in fields.items() if k not in ('form-name', 'bot-field') and ', '.join(v).strip()]
        sent = envoyer_interne(label, (nom, email), lignes, meta)
        sent_visiteur = False
        if email:
            sujet, h, t = emails.visiteur_accuse(form, fields)
            sent_visiteur = envoyer_visiteur(email, sujet, h, t)
        journal({'form': form, 'fields': fields, 'mail_sent': sent, 'accuse_envoye': sent_visiteur, **meta})
        self._redirect('/merci')

    def _simulateur(self, fields, ip):
        """Simulateur Lift : résultat relatif renvoyé seulement contre un e-mail valide."""
        if fields.get('bot-field', [''])[0]:
            self._json(400, {'erreur': 'Demande refusée.'}); return
        email = first(fields, EMAIL_KEYS)
        if not EMAIL_OK.fullmatch(email or ''):
            self._json(400, {'erreur': 'Indiquez une adresse e-mail valide.'}); return
        try:
            scen = lift_sim.lire(fields)
        except ValueError:
            self._json(400, {'erreur': 'Vérifiez les informations du chantier.'}); return
        if not rate_ok(ip):
            self._json(429, {'erreur': 'Trop de simulations d’affilée. Réessayez dans quelques minutes.'}); return
        publique, interne, resume = lift_sim.calculer(scen)
        ordre = ['dakota', 'helico', 'grue', 'nacelle']
        meta = self._meta(ip)
        scen_lignes = [
            ('Chantier', lift_sim.SITES[scen['site']]), ('Charge la plus lourde', f"{scen['poids']} kg"),
            ('Nombre de charges', str(scen['nb'])), ('Hauteur de pose', f"{scen['hauteur']} m"),
            ('Distance depuis la route', f"{scen['distance']} m"), ('Accès pour un camion', lift_sim.ACCES[scen['acces']]),
            ('Environnement', lift_sim.ZONES[scen['zone']]),
        ]
        # Interne : coûts estimés en euros (jamais montrés au visiteur)
        res_lignes = []
        for k in ordre:
            v = interne[k]
            if v['possible']:
                res_lignes.append((lift_sim.NOMS[k], f"≈ {round(v['cout']):,} € HT — {v['duree']}".replace(',', ' ')))
            else:
                res_lignes.append((lift_sim.NOMS[k], f"Non adapté : {v['raison']}"))
        societe = first(fields, ('societe',))
        lignes = ([('E-mail', email)] + ([('Société', societe)] if societe else []) + scen_lignes
                  + [('Estimation interne', 'non montrée au visiteur, € HT')] + res_lignes
                  + [('Phrase affichée au visiteur', resume), ('Base de calcul', lift_sim.VERSION)])
        sent = envoyer_interne(LABELS['lift-simulateur'], (societe, email), lignes, meta)
        sujet, h, t = emails.visiteur_simulateur(resume, publique, ordre, scen_lignes)
        sent_visiteur = envoyer_visiteur(email, sujet, h, t)
        journal({'form': 'lift-simulateur', 'fields': fields, 'scenario': scen, 'mail_sent': sent, 'resultat_envoye': sent_visiteur, **meta})
        self._json(200, {'resultats': publique, 'resume': resume, 'ordre': ordre, 'email_envoye': sent_visiteur})

    def log_message(self, fmt, *args):
        print('%s - %s' % (self.address_string(), fmt % args), flush=True)


if __name__ == '__main__':
    print(f'Service formulaires Vectora sur 127.0.0.1:{PORT} (DRY_RUN={DRY_RUN})', flush=True)
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
