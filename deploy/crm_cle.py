"""Envoie à contact@ la clé publique de déploiement du serveur (à ajouter en lecture seule sur GitHub)."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'server'))
import forms  # noqa: E402

cle = open(sys.argv[1], encoding='utf-8').read().strip()
html = ('<p>Clé publique du serveur vectora-web, à ajouter sur GitHub : dépôt <b>Vectora-drones/vectora-crm</b> '
        '› Settings › Deploy keys › Add deploy key, titre « serveur vectora-web », <b>sans</b> cocher « Allow write access ».</p>'
        f'<pre style="white-space:pre-wrap;word-break:break-all;background:#F2F5F7;padding:12px">{cle}</pre>'
        '<p>Une clé publique n’est pas un secret : elle permet seulement au serveur de lire le code du CRM.</p>')
forms.envoyer(forms.MAIL_TO, '[Serveur Vectora] Clé de déploiement du CRM', html, cle, forms.MAIL_FROM, 'Serveur Vectora')
