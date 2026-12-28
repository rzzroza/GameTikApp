#!/usr/bin/env bash
# Kompres aset tema ke WebP dan pakai ulang nama berkas di kode.
# Pakai: tools/optimize-assets.sh themes/niszaaa [quality]
# Butuh ImageMagick (`convert`) dan `identify`. Tanpa dependency baru.
set -euo pipefail

dir="${1:?pakai: tools/optimize-assets.sh themes/<id> [quality]}"
q="${2:-82}"
assets="$dir/assets"
[ -d "$assets" ] || { echo "tidak ada: $assets" >&2; exit 1; }

shopt -s nullglob
total_before=0
total_after=0
for src in "$assets"/*.png; do
  before=$(stat -c%s "$src")
  # skip berkas yang sudah kecil: WebP tidak banyak menolong dan alpha bisa bergeser
  if [ "$before" -lt 120000 ]; then continue; fi
  out="${src%.png}.webp"
  convert "$src" -quality "$q" -define webp:method=6 "$out"
  after=$(stat -c%s "$out")
  # jangan buang PNG asli kalau hasilnya tidak lebih kecil
  if [ "$after" -ge "$before" ]; then
    rm -f "$out"
    continue
  fi
  rm -f "$src"
  total_before=$((total_before + before))
  total_after=$((total_after + after))
  printf '%-40s %8s -> %8s\n' "$(basename "$src")" "$before" "$after"
done

# Ganti referensi di kode tema (bukan di assets/). Hanya nama berkas tema sendiri,
# supaya ikon PWA (/pwa/icons/*.png) dan aset bersama tidak ikut berubah.
names=""
for src in "$assets"/*.webp; do
  [ -f "$src" ] || continue
  names="$names $(basename "${src%.webp}")"
done
for f in "$dir"/*.html "$dir"/*.js "$dir"/*.json "$dir"/*.css; do
  [ -f "$f" ] || continue
  for n in $names; do
    sed -i "s/${n}\.png/${n}.webp/g" "$f"
  done
done
# CREDITS menyebut pola nama, perbarui juga
[ -f "$dir/CREDITS.md" ] && sed -i 's/\(\*\.\)png/\1webp/g' "$dir/CREDITS.md"

if [ "$total_before" -gt 0 ]; then
  saved=$((total_before - total_after))
  pct=$((saved * 100 / total_before))
  printf '\ntotal %s -> %s bytes, hemat %s%%\n' "$total_before" "$total_after" "$pct"
else
  echo "tidak ada PNG besar yang perlu dikompres"
fi
echo "periksa ulang referensi: grep -rn '\.png' $dir"
