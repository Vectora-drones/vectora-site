#!/bin/sh
# Installe puis met à jour le CRM Vectora (dépôt privé Vectora-drones/vectora-crm).
# Lancé à chaque passage de update.sh (toutes les 5 min). Sans effet tant que la clé
# de déploiement du serveur n'est pas autorisée sur GitHub.
KEY=/root/.ssh/vectora_crm
DIR=/srv/vectora-crm
REPO=git@github.com:Vectora-drones/vectora-crm.git
DATA=/var/lib/vectora-crm

mkdir -p /root/.ssh && chmod 700 /root/.ssh
if [ ! -f "$KEY" ]; then
  ssh-keygen -q -t ed25519 -N '' -C 'vectora-web lecture vectora-crm' -f "$KEY"
  (set -a; . /etc/vectora/forms.env; set +a; python3 /srv/vectora/deploy/crm_cle.py "$KEY.pub") || true
fi
export GIT_SSH_COMMAND="ssh -i $KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o BatchMode=yes"

NOUVEAU=0
if [ ! -d "$DIR/.git" ]; then
  git clone --quiet --depth 1 "$REPO" "$DIR" 2>/dev/null || exit 0
  NOUVEAU=1
fi
avant=$(git -C "$DIR" rev-parse HEAD)
git -C "$DIR" fetch --quiet --depth 1 origin main 2>/dev/null && git -C "$DIR" reset --quiet --hard origin/main
apres=$(git -C "$DIR" rev-parse HEAD)

# Réglages : mêmes clés d'envoi d'e-mails que le service des formulaires
if [ ! -f /etc/vectora/crm.env ]; then
  (umask 077; {
    grep -E '^(SCW_SECRET_KEY|SCW_PROJECT_ID)=' /etc/vectora/forms.env
    echo "CRM_MAIL_FROM=contact@vectora-drones.fr"
    echo "CRM_NOTIF=contact@vectora-drones.fr"
    echo "CRM_SUPERADMIN=contact@vectora-drones.fr"
    echo "CRM_URL=https://crm.vectora-drones.fr"
    echo "CRM_DB=$DATA/crm.sqlite3"
    echo "CRM_FILES=$DATA/fichiers"
    echo "LEADS_FILE=/var/lib/vectora/leads.jsonl"
  } > /etc/vectora/crm.env)
fi
mkdir -p "$DATA/fichiers" /var/backups/vectora-crm
chown -R vectora:vectora "$DATA" && chmod 750 "$DATA"

if ! cmp -s "$DIR/deploy/vectora-crm.service" /etc/systemd/system/vectora-crm.service; then
  cp "$DIR/deploy/vectora-crm.service" /etc/systemd/system/vectora-crm.service
  systemctl daemon-reload
  systemctl enable vectora-crm >/dev/null 2>&1
  NOUVEAU=1
fi
if [ "$NOUVEAU" = 1 ] || [ "$avant" != "$apres" ]; then
  systemctl restart vectora-crm
  echo "$(date -Is) CRM mis à jour $avant -> $apres"
fi

# Import unique du tableau de prospection du 24/11
if [ ! -f "$DATA/.prospection_importee" ] && [ -f "$DIR/data/prospection_2026-11-25.json" ]; then
  sleep 3
  (cd "$DIR" && runuser -u vectora -- env CRM_DB="$DATA/crm.sqlite3" python3 -m crm.importer_prospection data/prospection_2026-11-25.json) \
    && touch "$DATA/.prospection_importee"
fi

# Sauvegarde quotidienne de la base (14 jours gardés)
JOUR=$(date +%F)
if [ -f "$DATA/crm.sqlite3" ] && [ ! -f "/var/backups/vectora-crm/crm-$JOUR.sqlite3" ]; then
  python3 -c "import sqlite3,sys;s=sqlite3.connect(sys.argv[1]);d=sqlite3.connect(sys.argv[2]);s.backup(d);d.close()" \
    "$DATA/crm.sqlite3" "/var/backups/vectora-crm/crm-$JOUR.sqlite3"
  chmod 600 "/var/backups/vectora-crm/crm-$JOUR.sqlite3"
  find /var/backups/vectora-crm -name 'crm-*.sqlite3' -mtime +14 -delete
fi

# Copie hors du serveur (Scaleway Object Storage), une fois par jour, dès que c'est configuré
if [ -f "/var/backups/vectora-crm/crm-$JOUR.sqlite3" ] && [ ! -f "/var/backups/vectora-crm/.distant-$JOUR" ] \
   && grep -q '^SCW_ACCESS_KEY=.' "$DIR/deploy/sauvegarde.conf" 2>/dev/null; then
  if (set -a; . /etc/vectora/crm.env; . "$DIR/deploy/sauvegarde.conf"; set +a; \
      python3 "$DIR/crm/sauvegarde_s3.py" "/var/backups/vectora-crm/crm-$JOUR.sqlite3" "$DATA/fichiers"); then
    rm -f /var/backups/vectora-crm/.distant-*; touch "/var/backups/vectora-crm/.distant-$JOUR"
  fi
fi

# Rappels d'échéance par e-mail (liste dans deploy/rappels.tsv du dépôt vectora-crm)
if [ -f "$DIR/deploy/rappels.tsv" ]; then
  (set -a; . /etc/vectora/crm.env; set +a; cd "$DIR" && python3 crm/rappels.py deploy/rappels.tsv "$DATA/.rappels_envoyes") || true
fi
exit 0
