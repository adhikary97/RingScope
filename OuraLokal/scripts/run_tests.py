#!/usr/bin/env python3
"""Run the reviewed suite inventory. Missing fixtures, errors and unexpected skips fail."""
import argparse, hashlib, json, re, subprocess, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--suite', choices=['app','tools','all'], default='all'); ap.add_argument('--report', type=Path)
    args=ap.parse_args()
    inventory=json.loads((ROOT/'scripts/test_inventory.json').read_text())
    actual=sorted(str(p.relative_to(ROOT)) for pattern in ['ring_reader/test/*.test.ts','tools/aad_build/*.test.mts'] for p in ROOT.glob(pattern))
    if actual != sorted(inventory): raise RuntimeError('Test inventory changed: review and update scripts/test_inventory.json')
    golden=ROOT/'ring_reader/test/golden'; manifest=json.loads((golden/'MANIFEST.json').read_text())
    if len(manifest['steps']) != 34 or not all(s['ok'] for s in manifest['steps'].values()): raise RuntimeError('Incomplete golden regeneration manifest')
    for step in manifest['steps'].values():
        for name, sha in step['outputs'].items():
            p=(golden/name).resolve()
            if not p.is_relative_to(golden) or not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest()!=sha:
                raise RuntimeError('Missing or changed golden: '+name)
    report=[]
    for rel, entry in inventory.items():
        family='app' if rel.startswith('ring_reader/') else 'tools'
        if args.suite != 'all' and args.suite != family: continue
        if entry.get('skip'):
            report.append({'suite':rel,'status':'skipped','reason':entry['skip']}); print('SKIP '+rel+': '+entry['skip'],flush=True); continue
        try:
            run=subprocess.run(['node','--experimental-strip-types','--import','./test/tsresolve.mjs','--test','--test-reporter=tap',str(ROOT/rel)],cwd=ROOT/'ring_reader',capture_output=True,text=True,timeout=120)
            output=run.stdout+'\n'+run.stderr
            bad=bool(run.returncode or re.search(r'FEHLER|FAIL(?:\s|:)|✗|ÜBERSPRUNGEN|# SKIP|# skipped [1-9]',output))
            status='failed' if bad else 'passed'
            report.append({'suite':rel,'status':status,'exit':run.returncode})
            print(status.upper()+' '+rel,flush=True)
            if bad: print(output[-4500:],flush=True)
        except subprocess.TimeoutExpired:
            report.append({'suite':rel,'status':'failed','reason':'timeout'}); print('FAILED '+rel+': timeout',flush=True)
    counts={s:sum(x['status']==s for x in report) for s in ['passed','failed','skipped']}
    print(json.dumps(counts),flush=True)
    if args.report: args.report.write_text(json.dumps({'counts':counts,'suites':report},indent=2)+'\n')
    return bool(counts['failed'])
if __name__=='__main__':
    try: sys.exit(main())
    except Exception as error: print('FAILED:',error,file=sys.stderr); sys.exit(1)
