#!/usr/bin/env bash
# Prepare l'environnement de capture JETABLE, a l'interieur de la distribution WSL Debian.
# Usage (dans la distribution) : bash setup.sh /chemin/vers/voltius_arm64.deb   (en root)
#
# Cote Windows (PowerShell), a lancer par Killian apres avoir approuve les telechargements.
# Le rootfs Debian (.tar.gz) et le .deb doivent deja etre sur le disque ; ce script ne telecharge rien.
#
#   $name = "voltius-capture"
#   $dir  = "$env:USERPROFILE\wsl-$name"
#   $root = "C:\chemin\vers\debian-rootfs-arm64.tar.gz"     # argument : chemin du rootfs
#   wsl --import $name $dir $root --version 2
#   # Isolation : pas de disques Windows, pas d'interop, pas de PATH Windows
#   $conf = "[automount]`nenabled=false`n[interop]`nenabled=false`nappendWindowsPath=false`n"
#   $conf | wsl -d $name -u root -- tee /etc/wsl.conf
#   wsl --terminate $name
#   # Copier setup.sh, seed.sql et le .deb dans la distribution (ex. via \\wsl$\voltius-capture\root\)
#   wsl -d $name -u root -- bash /root/setup.sh /root/voltius_arm64.deb
#
# Destruction complete : wsl --unregister voltius-capture ; puis supprimer le dossier $dir.

set -euo pipefail

DEB="${1:-}"
HERE="$(cd "$(dirname "$0")" && pwd)"

if [ -z "$DEB" ] || [ ! -f "$DEB" ]; then
  echo "Usage : $0 /chemin/vers/voltius_arm64.deb (fichier local, rien n'est telecharge)" >&2
  exit 2
fi

# Garde-fou : refuser de tourner si les disques Windows sont accessibles.
if [ -d /mnt/c ] && [ "$(ls -A /mnt/c 2>/dev/null | wc -l)" -gt 0 ]; then
  echo "REFUS : /mnt/c n'est pas vide, cette distribution n'est pas isolee." >&2
  echo "Verifier /etc/wsl.conf ([automount] enabled=false) puis wsl --terminate." >&2
  exit 1
fi

if [ ! -f "$HERE/seed.sql" ]; then
  echo "seed.sql introuvable a cote de setup.sh" >&2
  exit 2
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y postgresql xvfb ffmpeg xdotool
apt-get install -y "$DEB"

service postgresql start

# Base fictive : base 'shop', chargee depuis seed.sql
su postgres -c "psql -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS shop'"
su postgres -c "psql -v ON_ERROR_STOP=1 -c 'CREATE DATABASE shop'"
install -m 644 "$HERE/seed.sql" /tmp/er-seed.sql   # l'utilisateur postgres ne peut pas lire /root
su postgres -c "psql -v ON_ERROR_STOP=1 -d shop -f /tmp/er-seed.sql"
rm -f /tmp/er-seed.sql

echo "Tables creees :"
su postgres -c "psql -At -d shop -c \"SELECT count(*) FROM information_schema.tables WHERE table_schema='public'\""

cat <<'EOF'
Pret. Ecran virtuel et capture (a lancer au moment de filmer, apres accord de Killian) :
  Xvfb :99 -screen 0 3200x1800x24 &
  export DISPLAY=:99 GDK_SCALE=2
  ffmpeg -f x11grab -draw_mouse 0 -framerate 30 -video_size 3200x1800 -i :99 sortie.mp4
  xdotool mousemove X Y click 1     # la souris est pilotee ainsi
EOF
