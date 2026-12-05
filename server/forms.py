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
import base64, hashlib, hmac, json, os, re, secrets, sys, threading, time, urllib.parse, urllib.request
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

# ---- vérification « Je ne suis pas un robot » (maison, sans service tiers ni cookie)
# Le navigateur reçoit un défi signé et doit trouver le nombre caché (calcul SHA-256, ~1 s) :
# coûteux pour un robot qui envoie en masse, invisible pour un visiteur. Chaque défi ne sert qu'une fois.
DEFI_MAX = 60_000                     # difficulté (nombre maximum à chercher)
DEFI_DUREE = 2 * 3600                 # un défi reste valable 2 h
DEFI_CLE_FICHIER = ENV('DEFI_KEY_FILE', os.path.join(os.path.dirname(LEADS_FILE), 'defi.key'))
REJETS_FILE = ENV('REJETS_FILE', os.path.join(os.path.dirname(LEADS_FILE), 'rejets.jsonl'))
DEFIS_UTILISES = {}                   # défi -> expiration
VERROU = threading.Lock()


def _cle_defi():
    try:
        with open(DEFI_CLE_FICHIER, 'rb') as f:
            cle = f.read()
        if len(cle) >= 32:
            return cle
    except OSError:
        pass
    cle = secrets.token_bytes(32)
    try:
        os.makedirs(os.path.dirname(DEFI_CLE_FICHIER), exist_ok=True)
        fd = os.open(DEFI_CLE_FICHIER, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, 'wb') as f:
            f.write(cle)
    except OSError:
        pass   # tests en lecture seule : clé en mémoire
    return cle


CLE_DEFI = _cle_defi()


def nouveau_defi():
    sel = f'{secrets.token_hex(12)}?e={int(time.time()) + DEFI_DUREE}'
    nombre = secrets.randbelow(DEFI_MAX + 1)
    defi = hashlib.sha256(f'{sel}{nombre}'.encode()).hexdigest()
    return {'algorithm': 'SHA-256', 'challenge': defi, 'salt': sel, 'maxnumber': DEFI_MAX,
            'signature': hmac.new(CLE_DEFI, defi.encode(), hashlib.sha256).hexdigest()}


def verifier_defi(valeur):
    """Renvoie '' si la vérification est bonne, sinon la raison du refus."""
    try:
        v = json.loads(base64.b64decode(valeur or '', validate=True).decode())
        sel, nombre, defi, sig = str(v['salt']), int(v['number']), str(v['challenge']), str(v['signature'])
    except (ValueError, KeyError, TypeError):
        return 'vérification absente'
    m = re.search(r'\?e=(\d+)$', sel)
    if not m or int(m.group(1)) < time.time():
        return 'vérification expirée'
    if not hmac.compare_digest(sig, hmac.new(CLE_DEFI, defi.encode(), hashlib.sha256).hexdigest()):
        return 'signature invalide'
    if not 0 <= nombre <= DEFI_MAX or hashlib.sha256(f'{sel}{nombre}'.encode()).hexdigest() != defi:
        return 'calcul faux'
    with VERROU:
        now = time.time()
        for k in [k for k, e in DEFIS_UTILISES.items() if e < now]:
            del DEFIS_UTILISES[k]
        if defi in DEFIS_UTILISES:
            return 'vérification déjà utilisée'
        DEFIS_UTILISES[defi] = int(m.group(1))
    return ''


LIEN = re.compile(r'https?://|www\.|\[url|<a\s', re.I)


def contenu_suspect(fields):
    """Spam typique : plusieurs liens, ou texte en alphabet cyrillique / chinois."""
    texte = ' '.join(v for k, vals in fields.items() if k not in ('verif', 'form-name') for v in vals)
    if len(LIEN.findall(texte)) >= 2:
        return 'liens dans le message'
    if len(re.findall(r'[\u0400-\u04FF\u4E00-\u9FFF]', texte)) > 10:
        return 'alphabet inattendu'
    return ''


def _purger_rejets():
    """Garde au plus 3 mois d'envois refusés (annoncé dans la politique de confidentialité)."""
    try:
        with open(REJETS_FILE, encoding='utf-8') as f:
            premiere = f.readline()
        limite = datetime.fromtimestamp(time.time() - 90 * 86400, timezone.utc).isoformat(timespec='seconds')
        if not premiere or json.loads(premiere).get('le', '') >= limite:
            return
        with open(REJETS_FILE, encoding='utf-8') as f:
            garder = [l for l in f if json.loads(l).get('le', '') >= limite]
        with open(REJETS_FILE + '.tmp', 'w', encoding='utf-8') as f:
            f.writelines(garder)
        os.replace(REJETS_FILE + '.tmp', REJETS_FILE)
    except (OSError, ValueError):
        pass


def noter_rejet(raison, fields, ip):
    _purger_rejets()
    try:
        if os.path.exists(REJETS_FILE) and os.path.getsize(REJETS_FILE) > 5_000_000:
            return   # en cas d'attaque massive, on ne remplit pas le disque
        with open(REJETS_FILE, 'a', encoding='utf-8') as f:
            f.write(json.dumps({'le': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'raison': raison, 'ip': ip,
                                'form': fields.get('form-name', [''])[0],
                                'apercu': {k: v[0][:120] for k, v in fields.items() if k != 'verif'}}, ensure_ascii=False) + '\n')
    except OSError:
        pass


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
        if self.path.split('?')[0] == '/api/defi':
            self._json(200, nouveau_defi()); return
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
        refus = verifier_defi(fields.get('verif', [''])[0])
        if refus:
            noter_rejet(refus, fields, ip)
            self._redirect('/verification'); return
        suspect = contenu_suspect(fields)
        if suspect:
            noter_rejet(suspect, fields, ip)
            self._redirect('/merci'); return
        if not rate_ok(ip):
            self._redirect('/merci'); return
        form = fields.get('form-name', ['inconnu'])[0]
        label = LABELS.get(form, form)
        meta = self._meta(ip)
        email, nom = first(fields, EMAIL_KEYS), first(fields, NAME_KEYS)
        lignes = [(emails.libelle(k), ', '.join(v)) for k, v in fields.items() if k not in ('form-name', 'bot-field', 'verif') and ', '.join(v).strip()]
        sent = envoyer_interne(label, (nom, email), lignes, meta)
        sent_visiteur = False
        if email:
            sujet, h, t = emails.visiteur_accuse(form, fields)
            sent_visiteur = envoyer_visiteur(email, sujet, h, t)
        fields.pop('verif', None)
        journal({'form': form, 'fields': fields, 'mail_sent': sent, 'accuse_envoye': sent_visiteur, **meta})
        self._redirect('/merci')

    def _simulateur(self, fields, ip):
        """Simulateur Lift : résultat relatif renvoyé seulement contre un e-mail valide."""
        if fields.get('bot-field', [''])[0]:
            self._json(400, {'erreur': 'Demande refusée.'}); return
        refus = verifier_defi(fields.pop('verif', [''])[0])
        if refus:
            noter_rejet(refus, fields, ip)
            self._json(400, {'erreur': 'Cochez « Je ne suis pas un robot » puis relancez le calcul.'}); return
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
