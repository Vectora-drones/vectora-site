#!/bin/sh
# Récupère la dernière version du site depuis GitHub (lancé toutes les 5 min par le minuteur systemd vectora-update.timer).
set -e
cd /srv/vectora
before=$(git rev-parse HEAD)
git fetch --quiet origin main
git reset --quiet --hard origin/main
after=$(git rev-parse HEAD)
if [ "$before" != "$after" ]; then
  if ! diff -q deploy/Caddyfile /etc/caddy/Caddyfile >/dev/null 2>&1; then
    cp deploy/Caddyfile /etc/caddy/Caddyfile && systemctl reload caddy
  fi
  systemctl restart vectora-forms
  echo "$(date -Is) mis à jour $before -> $after"
fi

# CRM (dépôt privé) : installation puis mises à jour, à chaque passage
sh /srv/vectora/deploy/crm.sh || true
