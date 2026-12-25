"""Referenzwerte der Trainingsbelastung für den TS-Vergleich."""
import json, math, warnings, torch
import os as _os
_MD = _os.environ.get('MODELS') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'models', 'originals', 'apk_7.12.1_und_7.15.0')
_OUT = _os.environ.get('GOLDEN_OUT') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'ring_reader', 'test', 'golden')
_os.makedirs(_OUT, exist_ok=True)

warnings.filterwarnings('ignore')
m = torch.jit.load(_os.path.join(_MD, 'training_stress_score_0_2_1.pt'), map_location='cpu'); m.eval()

def mets_serie(n, spitzen):
    v = [1.1]*n
    for (a, b, hoch) in spitzen:
        for i in range(a, min(b, n)): v[i] = hoch
    return v

faelle = {
  'radtour_mit_vo2max':  dict(mets=mets_serie(1440, [(800,900,6.5)]), age=35.0, sex=1.0, rhr=52.0, rd=75.0, vo2=45.0),
  'ohne_vo2max':         dict(mets=mets_serie(1440, [(800,900,6.5)]), age=35.0, sex=1.0, rhr=52.0, rd=75.0, vo2=float('nan')),
  'niedrige_readiness':  dict(mets=mets_serie(1440, [(800,900,6.5)]), age=35.0, sex=1.0, rhr=52.0, rd=45.0, vo2=45.0),
  'ruhetag':             dict(mets=mets_serie(1000, []),              age=35.0, sex=1.0, rhr=52.0, rd=80.0, vo2=45.0),
  'harter_tag':          dict(mets=mets_serie(1440, [(200,400,8.0),(900,1100,7.0)]), age=35.0, sex=1.0, rhr=52.0, rd=70.0, vo2=52.0),
  'weiblich_aelter':     dict(mets=mets_serie(1440, [(600,700,5.0)]), age=48.0, sex=-1.0, rhr=64.0, rd=65.0, vo2=32.0),
  'divers':              dict(mets=mets_serie(1440, [(600,700,5.0)]), age=35.0, sex=0.0, rhr=58.0, rd=70.0, vo2=float('nan')),
  'mit_luecken':         dict(mets=[(0.5 if 300 <= i < 500 else 1.2) for i in range(1440)], age=35.0, sex=1.0, rhr=52.0, rd=75.0, vo2=45.0),
}
START = 1577836800000
out = {}
for name, f in faelle.items():
    try:
        with torch.no_grad():
            ots, ts, hl = m(torch.tensor([START]), torch.tensor(f['mets'], dtype=torch.float32),
                            torch.tensor([f['age']]), torch.tensor([f['sex']]), torch.tensor([f['rhr']]),
                            torch.tensor([0]), torch.tensor([0]), torch.tensor([f['rd']]),
                            torch.tensor([f['vo2']]))

        f_json = {k: (None if isinstance(v, float) and v != v else v) for k, v in f.items()}
        out[name] = {**f_json, 'start': START,
                     'ots': [None if x != x else x for x in ots.tolist()],
                     'ts': ts.tolist(), 'hl': [None if x != x else x for x in hl.tolist()]}
        fin = [x for x in ots.tolist() if x == x]
        print(f'{name:22s} n={len(ots)}  ots {min(fin):.3f}..{max(fin):.3f}  hoch: {int(sum(x for x in hl.tolist() if x==x))}')
    except Exception as e:
        print(f'{name:22s} FEHLER {str(e)[:80]}')
json.dump(out, open(_os.path.join(_OUT, 'golden_tss.json'), 'w'))
print('geschrieben: golden_tss.json')
