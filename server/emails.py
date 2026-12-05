"""Vectora — gabarits des e-mails automatiques (HTML compatible messageries + texte brut).

- au visiteur : accusé de réception d'un formulaire, ou résultats du simulateur Lift (sans euros) ;
- en interne (contact@) : fiche du contact, avec les coûts en euros pour le simulateur.

Signature : Geoffrey Campoli, Directeur (choix du 04/12/2026). Pour la changer : modifier SIGNATURE.
"""
import html
import re

SITE = 'https://vectora-drones.fr'
RDV = 'https://calendar.app.google/EZvz2pCkBwyLktoD7'  # prise de rendez-vous (Google Agenda)
NAVY, ORANGE, GRIS, FOND = '#0B1F2A', '#FF9A3D', '#5C6B78', '#F3F5F7'
FONT = "Montserrat, 'Segoe UI', Helvetica, Arial, sans-serif"

SIGNATURE = {
    'nom': 'Geoffrey Campoli',
    'fonction': 'Directeur',
    'accroche': 'Voir plus loin. Agir plus vite.',
    'telephone': '+33 6 69 92 93 98',
    'email': 'contact@vectora-drones.fr',
    'site': 'www.vectora-drones.fr',
    'adresse': '15 Avenue Gaston Vernier, 26200 Montélimar',
}

# Libellés lisibles des champs des formulaires
CHAMPS = {
    'nom-et-prenom': 'Nom et prénom', 'nom': 'Nom', 'societe': 'Société', 'societe-organisme': 'Société ou organisme',
    'e-mail': 'E-mail', 'e-mail-professionnel': 'E-mail', 'telephone': 'Téléphone', 'activites': 'Activités',
    'poids-de-la-charge': 'Poids de la charge (kg)', 'dimensions': 'Dimensions', 'distance-et-denivele': 'Distance et dénivelé',
    'commune-du-chantier': 'Commune du chantier', 'date-souhaitee': 'Date souhaitée', 'acces-au-site': 'Accès au site',
    'votre-projet-en-quelques-mots': 'Votre projet', 'ce-qui-vous-preoccupe': 'Ce qui vous préoccupe',
    'votre-idee-en-quelques-mots': 'Votre idée', 'consentement': 'Consentement',
}
# Champs de texte libre : jamais renvoyés au visiteur (évite qu'un tiers se serve du formulaire pour envoyer un message à quelqu'un d'autre)
TEXTE_LIBRE = {'acces-au-site', 'votre-projet-en-quelques-mots', 'ce-qui-vous-preoccupe', 'votre-idee-en-quelques-mots'}
IGNORES = {'form-name', 'bot-field', 'consentement'}

# Objet de la demande vu par le visiteur (volontairement neutre pour la surveillance : règle L612-15 CSI)
DEMANDE_VISITEUR = {
    'index-contact-groupe': 'votre message',
    'surveillance-demande-d-etude-de-site': "votre demande d'étude de site",
    'lift-demande-d-etude-de-levage': "votre demande d'étude de levage",
    'events-demande-de-spectacle-ou-de-captation': 'votre demande de spectacle ou de captation',
    'services-demande-de-devis-nettoyage': 'votre demande de devis de nettoyage',
    'services-demande-d-etude-epandage': "votre demande d'étude d'épandage",
}

e = html.escape
LIEN = re.compile(r'(https?://|www\.|://)', re.I)


def libelle(k):
    return CHAMPS.get(k, k.replace('-', ' ').capitalize())


def sur(valeur, n=80):
    """Valeur courte et sans lien, pour ce qui est renvoyé au visiteur."""
    v = ' '.join(valeur.split())[:n]
    return '' if LIEN.search(v) else v


def prenom_salutation(nom):
    nom = sur(nom, 40)
    return f'Bonjour {nom},' if nom and '@' not in nom else 'Bonjour,'


# ---------- briques HTML ----------

def bouton(texte, url):
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="{ORANGE}" style="border-radius:8px">'
            f'<a href="{e(url)}" style="display:inline-block;padding:14px 22px;font-family:{FONT};font-size:15px;font-weight:700;color:{NAVY};text-decoration:none;border-radius:8px">{e(texte)}</a>'
            '</td></tr></table>')


def tableau(lignes):
    """lignes : [(libellé, valeur)]"""
    tr = ''.join(f'<tr><td style="padding:10px 0;border-bottom:1px solid #E3E8EC;font-size:13px;color:{GRIS};width:40%;vertical-align:top">{e(k)}</td>'
                 f'<td style="padding:10px 0 10px 12px;border-bottom:1px solid #E3E8EC;font-size:14px;color:{NAVY};vertical-align:top">{e(v).replace(chr(10), "<br>")}</td></tr>'
                 for k, v in lignes)
    return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:{FONT}">{tr}</table>'


def signature_html():
    s = SIGNATURE
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="font-family:{FONT};color:{NAVY}">'
            f'<tr><td style="padding:0 0 12px"><img src="{SITE}/assets/email/logo-bleu.png" width="170" height="39" alt="Vectora Drone Solutions" style="display:block;border:0"></td></tr>'
            f'<tr><td style="font-size:15px;font-weight:700">{e(s["nom"])}</td></tr>'
            f'<tr><td style="font-size:13px;color:{GRIS};padding-bottom:6px">{e(s["fonction"])}</td></tr>'
            f'<tr><td style="font-size:13px;font-weight:600;color:#B34D00;padding-bottom:8px">{e(s["accroche"])}</td></tr>'
            f'<tr><td style="font-size:13px;line-height:1.6">'
            f'<a href="tel:{s["telephone"].replace(" ", "")}" style="color:{NAVY};text-decoration:none">{e(s["telephone"])}</a><br>'
            f'<a href="mailto:{s["email"]}" style="color:{NAVY};text-decoration:none">{e(s["email"])}</a><br>'
            f'<a href="https://{s["site"]}" style="color:#B34D00;text-decoration:none;font-weight:600">{e(s["site"])}</a><br>'
            f'<span style="color:{GRIS}">{e(s["adresse"])}</span></td></tr></table>')


def signature_texte():
    s = SIGNATURE
    return f"\n--\n{s['nom']}\n{s['fonction']} — Vectora\n{s['accroche']}\n{s['telephone']}\n{s['email']}\n{s['site']}\n{s['adresse']}\n"


def page(titre, corps, apercu='', signature=True, pied=None):
    pied = pied if pied is not None else 'Vous recevez ce message à la suite de votre demande sur vectora-drones.fr. Pour toute question, répondez simplement à cet e-mail.'
    sig = f'<tr><td style="padding:8px 36px 32px">{signature_html()}</td></tr>' if signature else ''
    return f'''<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(titre)}</title></head>
<body style="margin:0;padding:0;background:{FOND}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">{e(apercu)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{FOND}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;border-radius:14px;overflow:hidden">
<tr><td bgcolor="{NAVY}" style="padding:24px 36px"><img src="{SITE}/assets/email/logo-blanc.png" width="160" height="37" alt="Vectora" style="display:block;border:0"></td></tr>
<tr><td style="height:4px;line-height:4px;font-size:0" bgcolor="{ORANGE}">&nbsp;</td></tr>
<tr><td style="padding:32px 36px 16px;font-family:{FONT};color:{NAVY};font-size:15px;line-height:1.6">{corps}</td></tr>
{sig}
</table>
<p style="max-width:600px;margin:16px auto 0;font-family:{FONT};font-size:11px;line-height:1.5;color:#7F92A3">{e(pied)}</p>
</td></tr></table></body></html>'''


def titre_h1(t):
    return f'<h1 style="margin:0 0 16px;font-family:{FONT};font-size:22px;line-height:1.3;color:{NAVY}">{e(t)}</h1>'


def barres(resultats, ordre):
    """Barres relatives (drone = référence), sans euros."""
    maxi = max([100] + [r['indice'] for r in resultats.values() if r.get('possible')])
    base_drone = resultats['dakota'].get('possible')
    out = ''
    for k in ordre:
        r = resultats[k]
        if r.get('possible'):
            pct = max(4, round(r['indice'] / maxi * 100))
            etiquette = 'Référence' if (k == 'dakota' and base_drone) else ('Moins cher' if (not base_drone and r['indice'] == 100) else f"× {r['indice'] / 100:.1f}".replace('.', ','))
            couleur = ORANGE if k == 'dakota' else '#7F92A3'
            barre = (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
                     f'<td width="{pct}%" bgcolor="{couleur}" style="height:14px;border-radius:4px;font-size:0;line-height:0">&nbsp;</td>'
                     f'<td style="font-size:0">&nbsp;</td></tr></table>')
            detail = f"Durée estimée : {e(r['duree'])}<br>" + '<br>'.join('· ' + e(p) for p in r['points'])
            nom_style = NAVY
        else:
            etiquette, barre, nom_style = 'Non adapté', '', '#9AA7B2'
            detail = e(r['raison'][0].upper() + r['raison'][1:]) + '.'
        out += (f'<tr><td style="padding:14px 0;border-bottom:1px solid #E3E8EC">'
                f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
                f'<td style="font-family:{FONT};font-size:15px;font-weight:700;color:{nom_style}">{e(r["nom"])}</td>'
                f'<td align="right" style="font-family:{FONT};font-size:13px;font-weight:700;color:{nom_style}">{e(etiquette)}</td></tr></table>'
                f'<div style="padding:8px 0 6px">{barre}</div>'
                f'<div style="font-family:{FONT};font-size:13px;line-height:1.55;color:{GRIS}">{detail}</div></td></tr>')
    return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">{out}</table>'


# ---------- e-mails au visiteur ----------

def visiteur_simulateur(resume, resultats, ordre, scen_lignes):
    corps = (titre_h1('Votre comparaison de levage')
             + '<p style="margin:0 0 16px">Bonjour,</p>'
             + '<p style="margin:0 0 20px">Merci d’avoir utilisé le simulateur Vectora Lift. Voici le résultat pour le chantier que vous avez décrit.</p>'
             + f'<p style="margin:0 0 8px;padding:16px 18px;background:{FOND};border-left:4px solid {ORANGE};border-radius:6px;font-weight:600">{e(resume)}</p>'
             + barres(resultats, ordre)
             + f'<p style="margin:16px 0 6px;font-size:13px;font-weight:700">Votre chantier</p>{tableau(scen_lignes)}'
             + f'<p style="margin:20px 0 20px;font-size:12px;line-height:1.5;color:{GRIS}">Estimation indicative, en coût relatif (le drone sert de référence), fondée sur des prix moyens du marché. Chaque chantier fait l’objet d’une étude avant devis.</p>'
             + bouton('Demander une étude de mon chantier', f'{SITE}/lift#demande')
             + '<p style="margin:24px 0 10px">Vous préférez en parler de vive voix ? Choisissez un créneau dans notre agenda :</p>'
             + bouton('Réserver un rendez-vous', RDV)
             + '<p style="margin:20px 0 0">Vous pouvez aussi répondre directement à cet e-mail : nous revenons vers vous sous 48 h ouvrées.</p>'
             + '<p style="margin:16px 0 0">Bien cordialement,</p>')
    texte = ('Bonjour,\n\nMerci d’avoir utilisé le simulateur Vectora Lift.\n\n' + resume + '\n\n'
             + '\n'.join(f"- {resultats[k]['nom']} : " + (('référence' if k == 'dakota' else f"× {resultats[k]['indice'] / 100:.1f}".replace('.', ',')) + f" — {resultats[k]['duree']}" if resultats[k].get('possible') else 'non adapté') for k in ordre)
             + '\n\nEstimation indicative, en coût relatif, fondée sur des prix moyens du marché. Chaque chantier fait l’objet d’une étude avant devis.\n'
             + f'Demander une étude : {SITE}/lift#demande\nRéserver un rendez-vous : {RDV}\n\nBien cordialement,' + signature_texte())
    return 'Votre comparaison de levage — Vectora Lift', page('Votre comparaison de levage', corps, apercu=resume), texte


def visiteur_accuse(form, fields):
    objet_demande = DEMANDE_VISITEUR.get(form, 'votre demande')
    nom = next((fields[k][0] for k in ('nom-et-prenom', 'nom') if fields.get(k) and fields[k][0].strip()), '')
    lignes = []
    for k, v in fields.items():
        if k in IGNORES or k in TEXTE_LIBRE:
            continue
        val = sur(', '.join(v))
        if val:
            lignes.append((libelle(k), val))
    a_message = any(fields.get(k, [''])[0].strip() for k in TEXTE_LIBRE)
    corps = (titre_h1('Nous avons bien reçu votre demande')
             + f'<p style="margin:0 0 16px">{e(prenom_salutation(nom))}</p>'
             + f'<p style="margin:0 0 16px">Merci pour {e(objet_demande)}. Un membre de l’équipe Vectora l’étudie et vous répond <strong>sous 48 h ouvrées</strong>.</p>'
             + (f'<p style="margin:16px 0 6px;font-size:13px;font-weight:700">Récapitulatif</p>{tableau(lignes)}' if lignes else '')
             + ('<p style="margin:12px 0 0;font-size:13px;color:' + GRIS + '">Votre message nous est bien parvenu.</p>' if a_message else '')
             + '<p style="margin:20px 0 10px">Pour gagner du temps, réservez dès maintenant un créneau pour en parler :</p>'
             + bouton('Réserver un rendez-vous', RDV)
             + '<p style="margin:20px 0 0">Une précision à ajouter ? Répondez simplement à cet e-mail.</p>'
             + '<p style="margin:16px 0 0">Bien cordialement,</p>')
    texte = (prenom_salutation(nom) + f'\n\nMerci pour {objet_demande}. Un membre de l’équipe Vectora l’étudie et vous répond sous 48 h ouvrées.\n\n'
             + '\n'.join(f'{k} : {v}' for k, v in lignes)
             + f'\n\nRéserver un rendez-vous : {RDV}\n\nUne précision à ajouter ? Répondez simplement à cet e-mail.\n\nBien cordialement,' + signature_texte())
    return 'Nous avons bien reçu votre demande — Vectora', page('Nous avons bien reçu votre demande', corps, apercu='Réponse sous 48 h ouvrées.'), texte


# ---------- e-mails internes (contact@) ----------

def interne(form_label, contact, lignes, page_url, recu, extra_html='', extra_texte=''):
    """contact : (nom, email) ; lignes : [(libellé, valeur)]"""
    nom, email = contact
    corps = (f'<p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#B34D00">{e(form_label)}</p>'
             + titre_h1(nom or email or 'Nouveau contact')
             + (f'<p style="margin:0 0 20px">{bouton("Répondre à " + email, "mailto:" + email)}</p>' if email else '')
             + extra_html
             + tableau(lignes)
             + f'<p style="margin:20px 0 0;font-size:12px;color:{GRIS}">Reçu le {e(recu)} · page {e(page_url)}</p>')
    texte = f'{form_label}\n\n' + extra_texte + '\n'.join(f'{k} : {v}' for k, v in lignes) + f'\n\nReçu le {recu} · page {page_url}\n'
    return page(form_label, corps, apercu=f'{form_label} — {nom or email}', signature=False,
                pied='Message interne envoyé par le site vectora-drones.fr.'), texte
