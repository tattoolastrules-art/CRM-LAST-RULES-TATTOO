#!/bin/bash
# Renderiza una composición por tramos (reintenta cada tramo) y los une sin recodificar.
# Uso: bash scripts/tutorial/render-partes.sh TutorialAdmin "salida.mp4"
COMP=$1; SAL=$2; TRAMO=1800
cd /c/Users/User/last-rules-app/tutorial-video/editor
export TEMP='E:\render-tmp' TMP='E:\render-tmp'
P=E:/render-tmp/partes/$COMP; mkdir -p $P
TOTAL=$(npx remotion compositions 2>/dev/null | grep "^$COMP " | awk '{print $4}')
echo "total $TOTAL"
i=0; lista=$P/lista.txt; : > $lista
for ((ini=0; ini<TOTAL; ini+=TRAMO)); do
  fin=$((ini+TRAMO-1)); [ $fin -ge $TOTAL ] && fin=$((TOTAL-1))
  out=$P/parte-$(printf %02d $i).mp4
  for intento in 1 2 3; do
    [ -s "$out" ] && break
    npx remotion render $COMP "$out" --frames=$ini-$fin --codec=h264 --crf=18 --concurrency=2 --log=error > $P/log-$i.txt 2>&1 || rm -f "$out"
  done
  [ -s "$out" ] || { echo "FALLO tramo $i"; exit 1; }
  echo "file '$out'" >> $lista; echo "tramo $i listo ($ini-$fin)"; i=$((i+1))
done
../../tools/ffmpeg-8.1.1-essentials_build/bin/ffmpeg.exe -y -loglevel error -f concat -safe 0 -i $lista -c copy "$SAL" && echo "LISTO $SAL"
