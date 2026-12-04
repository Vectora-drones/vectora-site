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
# Diagnostic temporaire (à retirer) : état de Caddy lisible sur http://51.15.109.234/diag.txt
mkdir -p /srv/diag
{
  date -Is
  caddy version 2>&1
  cloud-init status 2>&1
  systemctl is-active caddy vectora-forms 2>&1
  journalctl -u caddy --no-pager -n 60 2>&1 | cut -c1-400
} > /srv/diag/diag.txt 2>&1 || true
chmod -R a+rX /srv/diag
