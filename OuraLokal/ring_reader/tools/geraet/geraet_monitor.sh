#!/bin/bash

B=${OURA_BUNDLE:-com.example.ringreader.SIDESTORE}; export OURA_BUNDLE=$B
MAX=${1:-2400}; KON=${2:-/dev/null}
pm() { pymobiledevice3 "$@" 2> >(grep -v "RequestsDependencyWarning\|warnings.warn" >&2); }
T=$(mktemp -d); t0=$(date +%s); letzte=""
while [ $(( $(date +%s)-t0 )) -lt $MAX ]; do
  rm -f $T/*.json
  pm apps pull $B Documents/oura_lauf_phase.json $T/phase.json >/dev/null 2>&1
  pm apps pull $B Documents/oura_nativ_phase.json $T/nphase.json >/dev/null 2>&1
  pm apps pull $B Documents/oura_mem_last.json $T/mem.json >/dev/null 2>&1
  ph=$( [ -f $T/phase.json ] && python3 -c "import json;print(json.load(open('$T/phase.json')).get('phase'))" 2>/dev/null || echo "-" )
  nph=$( [ -f $T/nphase.json ] && python3 -c "import json;d=json.load(open('$T/nphase.json'));print(d.get('stufe'),d.get('modell'),d.get('einheiten'),'fp%.0f'%d.get('footprintMB',0))" 2>/dev/null || echo "-" )
  mem=$( [ -f $T/mem.json ] && python3 -c "import json;m=json.load(open('$T/mem.json'));print('%.0fMB frei %.0f peak %.0f warn %d' % (m['footprintMB'],m['availableMB'],m['peakMB'],len(m.get('warnungen',[]))))" 2>/dev/null || echo "-" )
  zeile="phase=[$ph] nativ=[$nph] app=[$mem]"
  [ "$zeile" != "$letzte" ] && echo "$(date +%H:%M:%S) $zeile"; letzte="$zeile"
  if grep -q "LAUNCH_EXIT" "$KON" 2>/dev/null; then
    echo "!!! $(date +%H:%M:%S) App-Prozess beendet — devicectl-Konsole (Ende):"; grep -vE "^\s*$" "$KON" | tail -6 | cut -c1-200
    bash "$(dirname "$0")/geraet_pull.sh" ~/ring_dumps/absturz_$(date +%H%M%S) | tail -14
    break
  fi
  sleep 20
done
rm -rf $T; echo MONITOR_ENDE
