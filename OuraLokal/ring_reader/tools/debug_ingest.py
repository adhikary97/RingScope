#!/usr/bin/env python3
"""Geräte-Debug-Export auf EINEN Schirm bringen — statt 700 Zeilen JSON von Hand lesen.

Aufruf:  python3 tools/debug_ingest.py [pfad/zur/oura_debug*.json]
Ohne Argument: nimmt den NEUESTEN oura_debug*-Export aus ~/Downloads (rekursiv 1 Ebene).
"""
import json, os, sys, glob
from datetime import datetime, timezone

def finde_neuesten():
    kand = []
    for muster in ("~/Downloads/oura_debug*.json", "~/Downloads/*/oura_debug*.json"):
        kand += glob.glob(os.path.expanduser(muster))
    if not kand:
        sys.exit("kein oura_debug*.json in ~/Downloads gefunden")
    return max(kand, key=os.path.getmtime)

pfad = sys.argv[1] if len(sys.argv) > 1 else finde_neuesten()
d = json.load(open(pfad))
print(f"═══ {os.path.basename(pfad)} ═══")
print(f"Build   : {d.get('buildStempel')}")
print(f"Erstellt: {d.get('erstellt')}  ·  computeVersion {d.get('computeVersion')}")

absturz = d.get("absturzLog") or []
try:
    erstellt = datetime.fromisoformat(d["erstellt"].replace("Z", "+00:00"))
except Exception:
    erstellt = datetime.now(timezone.utc)
frisch, alt = [], 0
for e in absturz:
    try:
        seit = datetime.fromisoformat(e["seit"].replace("Z", "+00:00"))
        (frisch if (erstellt - seit).days < 7 else None) is None or None
        if (erstellt - seit).days < 7:
            frisch.append(e)
        else:
            alt += 1
    except Exception:
        frisch.append(e)
print(f"\nAbstürze: {len(absturz)} gesamt ({alt} älter als 7 Tage)")
for e in frisch:
    dauer = ""
    try:
        s = datetime.fromisoformat(e["seit"].replace("Z", "+00:00"))
        x = datetime.fromisoformat(e["entdeckt"].replace("Z", "+00:00"))
        mins = (x - s).total_seconds() / 60
        dauer = f"  (entdeckt nach {mins/60:.1f} h)" if mins > 90 else f"  (nach {mins:.0f} min)"

        if mins > 90:
            dauer += "  ← eher iOS-Suspend als Crash"
    except Exception:
        pass
    print(f"  ✗ {e.get('phase')}{dauer}")

laeufe = d.get("rechenLaeufe") or []
if laeufe:
    p = laeufe[-1]
    print(f"\nLetzter Lauf ({p.get('am','?')[:16]}):")
    print(f"  records {p.get('records'):,} · Nächte neu {p.get('naechte_neu')} / Cache {p.get('naechte_cache')} · gesamt {p.get('gesamt_ms',0)/1000:.0f}s")
    teile = [(k, v) for k, v in p.items() if k.endswith(("_ms",)) is False and isinstance(v, (int, float))
             and k not in ("records", "naechte_neu", "naechte_cache", "gesamt_ms")]
    if teile:
        print("  " + " · ".join(f"{k} {v}" for k, v in teile))

print(f"\nwhr-Marker: '{d.get('hfRekonstruktionsMarker','')}' · TagVersuche {d.get('whrTagVersuche')}")
a = d.get("aktivitaeten") or {}
print(f"Aktivitäten: {a.get('workouts','–')} Workouts · Diagnose: {a.get('diagnose','–')}")
naechte = d.get("naechte") or {}
ohne_v2 = [k for k, n in naechte.items() if not n.get("v2")]
print(f"Nächte: {len(naechte)} · ohne v2: {len(ohne_v2)}{' — ' + ', '.join(sorted(ohne_v2)[:5]) if ohne_v2 else ''}")
sync = d.get("syncProtokoll") or []
if sync:
    print(f"\nSync (letzte Zeile): {sync[-1]}")
