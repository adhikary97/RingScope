#!/bin/bash

B=${OURA_BUNDLE:-com.example.ringreader}; T=${2:-120}
pm() { pymobiledevice3 "$@" 2> >(grep -v "RequestsDependencyWarning\|warnings.warn" >&2); }
TMP=$(mktemp -d); echo "$1" > "$TMP/cmd.json"
pm apps rm "$B" Documents/oura_debug_result.json >/dev/null 2>&1
pm apps push "$B" "$TMP/cmd.json" Documents/oura_debug_cmd.json >/dev/null 2>&1 || { echo "❌ push fehlgeschlagen (USB? Bundle $B?)"; exit 1; }
for i in $(seq 1 $((T/2))); do
  sleep 2
  pm apps pull "$B" Documents/oura_debug_result.json "$TMP/res.json" >/dev/null 2>&1
  if [ -f "$TMP/res.json" ]; then cat "$TMP/res.json" | cut -c1-600; echo; rm -rf "$TMP"; exit 0; fi
done
echo "TIMEOUT ohne Ergebnis (App gestorben? → geraet_pull.sh)"; rm -rf "$TMP"; exit 1
