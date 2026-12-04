"""Vectora Lift — simulateur de coût : drone (Dakota) vs hélicoptère, grue, nacelle.

Le calcul tourne sur le serveur : le visiteur ne voit que des écarts relatifs
(barres, « x fois le coût du drone »), jamais de prix en euros.

⚠️ HYPOTHÈSES PROVISOIRES (04/12/2026) — prix moyens de marché, € HT.
Dakota : 2 000 € HT/jour de location + 500 € HT/jour d'équipe (Geoffrey, 04/12), en attendant la grille DTA.
Pour corriger un chiffre : modifier H ci-dessous, puis pousser sur GitHub.
Sources : hub Vectora (héliportage 36–38 € HT/min, Helicomontage) ; guides
Hellopro / Obat / Kiloutou-CAPEB 2026 (grue mobile, camion-nacelle 20 m).
"""
import math

VERSION = 'hypothèses provisoires du 04/12/2026'

H = {
    'dakota': {
        'jour': 2500,            # 2 000 € HT de location du Dakota + 500 € HT d'équipe, par jour (Geoffrey, 04/12) — provisoire, en attendant la grille DTA
        'mobilisation': 1200,    # transport, mise en place, dossier et déclaration du vol
        'poids_max': 140,        # kg par charge (selon essais)
        'distance_max': 300,     # m entre la zone de décollage et la pose
        'hauteur_max': 30,       # m
        'heures_jour': 6,
        'cadence': [(100, 8), (200, 6), (300, 4)],   # (distance max, rotations / heure)
    },
    'helico': {
        'minute': 37,            # € HT la minute de vol (36–38)
        'convoyage_min': {'urbaine': 60, 'isolee': 45},   # aller-retour depuis la base
        'forfait_sol': 1500,     # équipe au sol, élingues, préparation
        'autorisation_urbaine': 1500,  # dossier de survol en zone peuplée, périmètre, sécurité
        'rotation_min': 2.5,
        'poids_max': 1200,
    },
    'grue': {
        'jour': 1600,            # grue mobile 40–60 t avec grutier
        'amenee_repli': 600,
        'voirie_urbaine': 600,   # arrêté de voirie, balisage, signalisation
        'surcout_acces_difficile': 0.3,
        'hauteur_max': 40,
        'distance_max': 30,      # portée utile depuis la voie
        'heures_jour': 7,
        'cadence': 5,
    },
    'nacelle': {
        'jour': 650,             # camion-nacelle 20 m + conducteur
        'poids_max': 80,         # panier ≈ 200 kg avec deux personnes
        'hauteur_max': 25,
        'distance_max': 10,
        'heures_jour': 7,
        'cadence': 6,
    },
}

NOMS = {'dakota': 'Drone de levage', 'helico': 'Hélicoptère', 'grue': 'Grue mobile', 'nacelle': 'Nacelle'}
SITES = {'toiture': 'Toiture ou terrasse', 'montagne': 'Montagne, zone sans route', 'reseau': 'Réseaux (poteaux, lignes, conduites)', 'autre': 'Autre site difficile d’accès'}
ACCES = {'oui': 'Oui, un camion peut venir au pied', 'difficile': 'Difficile (rue étroite, sol meuble, centre-ville)', 'non': 'Non, aucun accès pour un engin'}
ZONES = {'urbaine': 'Zone habitée', 'isolee': 'Zone isolée'}


def _jours(nb, cadence_h, heures, minimum=0.5):
    return max(minimum, math.ceil(2 * nb / (cadence_h * heures)) / 2)


def _duree_jours(j):
    if j <= 0.5:
        return 'une demi-journée'
    if j == 1:
        return '1 jour'
    return f"{str(j).replace('.0', '').replace('.', ',')} jours"


def lire(fields):
    """Valide les saisies du formulaire (dict de listes, comme parse_qs). Lève ValueError."""
    g = lambda k, d='': (fields.get(k) or [d])[0].strip()
    site, acces, zone = g('site'), g('acces'), g('zone')
    if site not in SITES or acces not in ACCES or zone not in ZONES:
        raise ValueError('choix invalide')
    try:
        poids = int(float(g('poids'))); nb = int(float(g('nb'))); hauteur = int(float(g('hauteur'))); distance = int(float(g('distance')))
    except ValueError:
        raise ValueError('nombre invalide')
    if not (1 <= poids <= 5000 and 1 <= nb <= 1000 and 0 <= hauteur <= 300 and 0 <= distance <= 5000):
        raise ValueError('valeur hors limites')
    return {'site': site, 'poids': poids, 'nb': nb, 'hauteur': hauteur, 'distance': distance, 'acces': acces, 'zone': zone}


def calculer(s):
    r = {}
    # Drone
    d = H['dakota']
    raisons = []
    if s['poids'] > d['poids_max']:
        raisons.append(f"charge au-delà de {d['poids_max']} kg : à découper en plusieurs rotations, à étudier")
    if s['distance'] > d['distance_max']:
        raisons.append(f"pose à plus de {d['distance_max']} m du point de décollage")
    if s['hauteur'] > d['hauteur_max']:
        raisons.append(f"hauteur au-delà de {d['hauteur_max']} m")
    if raisons:
        r['dakota'] = {'possible': False, 'raison': ' ; '.join(raisons)}
    else:
        cad = next(c for dist, c in d['cadence'] if s['distance'] <= dist)
        j = _jours(s['nb'], cad, d['heures_jour'])
        r['dakota'] = {'possible': True, 'cout': j * d['jour'] + d['mobilisation'], 'duree': _duree_jours(j),
                       'points': ['Aucune emprise au sol ni fermeture de voie', 'Vol à vue, par vent faible et sans pluie', 'Déclaration du vol auprès de l’aviation civile']}
    # Hélicoptère
    h = H['helico']
    if s['poids'] > h['poids_max']:
        r['helico'] = {'possible': False, 'raison': f"charge au-delà de {h['poids_max']} kg pour un hélicoptère léger"}
    else:
        minutes = h['convoyage_min'][s['zone']] + s['nb'] * h['rotation_min']
        cout = minutes * h['minute'] + h['forfait_sol'] + (h['autorisation_urbaine'] if s['zone'] == 'urbaine' else 0)
        pts = ['Facturé à la minute, convoyage depuis la base compris', 'Zone d’exclusion et équipe au sol', 'Plusieurs charges peuvent parfois voyager ensemble']
        if s['zone'] == 'urbaine':
            pts.insert(0, 'Autorisation de survol en zone habitée : délai de plusieurs semaines')
            pts.append('Bruit et souffle importants pour le voisinage')
        r['helico'] = {'possible': True, 'cout': cout, 'duree': f"{max(1, round(minutes / 60))} h de vol environ", 'points': pts}
    # Grue
    g = H['grue']
    raisons = []
    if s['acces'] == 'non':
        raisons.append('aucun accès pour l’engin')
    if s['distance'] > g['distance_max']:
        raisons.append(f"pose à plus de {g['distance_max']} m de la voie d’accès")
    if s['hauteur'] > g['hauteur_max']:
        raisons.append(f"hauteur au-delà de {g['hauteur_max']} m pour une grue mobile courante")
    if raisons:
        r['grue'] = {'possible': False, 'raison': ' ; '.join(raisons)}
    else:
        j = _jours(s['nb'], g['cadence'], g['heures_jour'], minimum=1)  # louée à la journée
        cout = j * g['jour'] + g['amenee_repli'] + (g['voirie_urbaine'] if s['zone'] == 'urbaine' else 0)
        pts = ['Calage et stabilisateurs : sol porteur nécessaire', 'Amenée et repli de l’engin']
        if s['zone'] == 'urbaine':
            pts.insert(0, 'Arrêté de voirie, balisage, voie fermée pendant le levage')
        if s['acces'] == 'difficile':
            cout *= 1 + g['surcout_acces_difficile']
            pts.insert(0, 'Accès difficile : grue plus grosse ou calage renforcé')
        r['grue'] = {'possible': True, 'cout': cout, 'duree': _duree_jours(j), 'points': pts}
    # Nacelle
    n = H['nacelle']
    raisons = []
    if s['poids'] > n['poids_max']:
        raisons.append('une nacelle transporte des personnes, pas des charges lourdes')
    if s['acces'] == 'non':
        raisons.append('aucun accès pour le camion')
    if s['hauteur'] > n['hauteur_max'] or s['distance'] > n['distance_max']:
        raisons.append('hors de portée d’un camion-nacelle courant')
    if raisons:
        r['nacelle'] = {'possible': False, 'raison': ' ; '.join(raisons)}
    else:
        j = _jours(s['nb'], n['cadence'], n['heures_jour'], minimum=1)  # louée à la journée
        pts = ['Charges montées à la main dans le panier', 'Emprise au sol du camion']
        if s['zone'] == 'urbaine':
            pts.insert(0, 'Stationnement ou arrêté de voirie à prévoir')
        r['nacelle'] = {'possible': True, 'cout': j * n['jour'], 'duree': _duree_jours(j), 'points': pts}

    # Indices relatifs (aucun euro renvoyé au navigateur)
    possibles = {k: v['cout'] for k, v in r.items() if v['possible']}
    base_cle = 'dakota' if r['dakota']['possible'] else (min(possibles, key=possibles.get) if possibles else None)
    for k, v in r.items():
        if v['possible'] and base_cle:
            v['indice'] = max(5, int(round(v['cout'] / possibles[base_cle] * 100 / 5) * 5))
    publique = {k: {kk: vv for kk, vv in v.items() if kk != 'cout'} | {'nom': NOMS[k]} for k, v in r.items()}
    resume = ''
    if r['dakota']['possible']:
        autres = {k: c for k, c in possibles.items() if k != 'dakota'}
        if autres:
            k_min = min(autres, key=autres.get)
            ecart = 1 - possibles['dakota'] / autres[k_min]
            if ecart >= 0.05:
                resume = f"Ici, le drone revient environ {int(round(ecart * 100 / 5) * 5)} % moins cher que la solution classique la moins chère ({NOMS[k_min].lower()})."
            elif ecart > -0.05:
                resume = f"Ici, le drone revient à peu près au même coût que la solution classique la moins chère ({NOMS[k_min].lower()}), avec moins de contraintes sur le site."
            else:
                resume = f"Ici, la {NOMS[k_min].lower()} reste moins chère que le drone. Nous vous le dirons aussi lors de l’étude." if k_min in ('grue', 'nacelle') else f"Ici, l’{NOMS[k_min].lower()} reste moins cher que le drone."
        else:
            resume = 'Ici, le drone est la seule des quatre solutions possible sur ce site.'
    else:
        resume = 'Ce chantier dépasse les capacités du drone telles quelles. Nous pouvons étudier un découpage des charges ou une autre solution.'
    return publique, r, resume
