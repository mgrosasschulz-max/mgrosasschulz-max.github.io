#!/usr/bin/env bash
# Genera los íconos y la pantalla de inicio de Android a partir de munin-maskable-512.png.
# Los originales vectoriales están en app-android/iconos/.
# Requiere ImageMagick (convert). Correr desde app-android/: bash scripts/icons.sh
set -euo pipefail
SRC=../munin-maskable-512.png
BG='#000000'
RES=android/app/src/main/res
declare -A L=([mdpi]=48 [hdpi]=72 [xhdpi]=96 [xxhdpi]=144 [xxxhdpi]=192)
declare -A F=([mdpi]=108 [hdpi]=162 [xhdpi]=216 [xxhdpi]=324 [xxxhdpi]=432)
for d in "${!L[@]}"; do
  s=${L[$d]}; f=${F[$d]}; inner=$(( f * 90 / 108 ))
  convert "$SRC" -resize ${s}x${s} "$RES/mipmap-$d/ic_launcher.png"
  convert "$SRC" -resize ${s}x${s} \( -size ${s}x${s} xc:none -fill white -draw "circle $((s/2)),$((s/2)) $((s/2)),0" \) -alpha off -compose CopyOpacity -composite "$RES/mipmap-$d/ic_launcher_round.png"
  convert -size ${f}x${f} "xc:$BG" \( "$SRC" -resize ${inner}x${inner} \) -gravity center -composite "$RES/mipmap-$d/ic_launcher_foreground.png"
done
for p in $(cd "$RES" && ls -d drawable drawable-port-* drawable-land-*); do
  file="$RES/$p/splash.png"; dim=$(identify -format '%wx%h' "$file"); w=${dim%x*}; h=${dim#*x}
  m=$(( w < h ? w : h )); logo=$(( m * 2 / 5 ))
  convert -size "$dim" xc:'#000000' \( "$SRC" -resize ${logo}x${logo} \) -gravity center -composite "$file"
done
sed -i "s|<color name=\"ic_launcher_background\">.*</color>|<color name=\"ic_launcher_background\">$BG</color>|" "$RES/values/ic_launcher_background.xml"
echo "Íconos listos"
