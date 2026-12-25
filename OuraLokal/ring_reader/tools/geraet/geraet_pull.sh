#!/bin/bash

B=${OURA_BUNDLE:-com.example.ringreader}; DEV=${OURA_DEV:-IPHONE-UDID-CORE-DEVICE}
Z=${1:-$HOME/ring_dumps/$(date +%Y%m%d-%H%M%S)}; mkdir -p "$Z/crashlogs"
pm() { pymobiledevice3 "$@" 2> >(grep -v "RequestsDependencyWarning\|warnings.warn" >&2); }
if [ "$(pm usbmux list 2>/dev/null)" = "[]" ]; then echo "❌ Kein iPhone per USB sichtbar (usbmux leer). Kabel + entsperren + Vertrauen."; exit 1; fi
echo "▸ App-Dokumente ($B) → $Z"
for f in oura_nativ_absturz.json oura_nativ_phase.json oura_nativ_signal.txt oura_nativ_exception.txt oura_mem_last.json oura_mem_prev.json \
         oura_crash_log.json oura_crash_folge.json oura_lauf_phase.json oura_metrickit_diag.json oura_metrickit_metrik.json \
         oura_kalt_lauf.json oura_console.log oura_debug_result.json oura_perf_log.json oura_computed.json; do
  pm apps pull "$B" "Documents/$f" "$Z/$f" >/dev/null 2>&1
  if [ -f "$Z/$f" ]; then printf "  ✓ %-28s %8d B\n" "$f" "$(stat -f%z "$Z/$f")"; fi
done
echo "▸ iOS-Crash-Logs (systemCrashLogs) → $Z/crashlogs"
xcrun devicectl device info files --device "$DEV" --domain-type systemCrashLogs --json-output "$Z/crashlogs/_liste.json" >/dev/null 2>&1
python3 - "$Z/crashlogs/_liste.json" <<'PY'
import json,sys
d=json.load(open(sys.argv[1])); fs=[f.get('name','') for f in d.get('result',{}).get('files',[])]
rel=[n for n in fs if n.endswith('.ips') and (n.startswith('App-') or n.startswith('JetsamEvent') or n.startswith('RingReader') or n.startswith('Oura'))]
print('  Crash-Dateien gesamt:',len(fs),'| relevant:',rel if rel else 'keine (kein App-*/JetsamEvent-*)')
open(sys.argv[1]+'.rel','w').write('\n'.join(rel))
PY
while read -r n; do [ -n "$n" ] && xcrun devicectl device copy from --device "$DEV" --domain-type systemCrashLogs --source "$n" --destination "$Z/crashlogs/$n" >/dev/null 2>&1 && echo "  ✓ $n"; done < "$Z/crashlogs/_liste.json.rel"
echo "▸ Kurzbefund"
python3 - "$Z" <<'PY'
import json,sys,os
Z=sys.argv[1]
def j(n):
    try: return json.load(open(os.path.join(Z,n)))
    except Exception: return None
na=j('oura_nativ_absturz.json') or []
print('  nativ_absturz:',len(na),'Einträge')
for e in na[-5:]:
    if e.get('art')=='stufe-hinterlassen':
        m=e.get('marker',{}); p=m.get('proben',[]); mx=max([x[1] for x in p],default=m.get('footprintMB'))
        print(f"   [{e.get('gefunden','')[:19]}] STUFE {m.get('stufe')} · {m.get('modell')} · {m.get('einheiten')} · Footprint Start {m.get('footprintMB',0):.0f} MB, max {mx or 0:.0f} MB, Budget {m.get('availableMB',0):.0f} MB, Proben {len(p)}")
    else:
        print(f"   [{e.get('gefunden','')[:19]}] {e.get('art').upper()}: {e.get('text','').splitlines()[0][:100] if e.get('text') else ''}")
cl=j('oura_crash_log.json') or []
for e in cl[-3:]: print('  JS-Absturz:',e.get('phase'),e.get('seit','')[:19])
mp=j('oura_mem_prev.json');
if mp: print('  Vorgänger-Prozess: Peak %.0f MB, zuletzt %.0f MB frei %.0f MB um %s' % (mp.get('peakMB',0), mp.get('footprintMB',0), mp.get('availableMB',0), mp.get('at','')))
mk=j('oura_metrickit_diag.json')
if mk: print('  MetricKit-Diagnosen:',len(mk))
PY
echo "Fertig: $Z"
