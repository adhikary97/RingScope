
import json, math, warnings, torch
import os as _os
_MD = _os.environ.get('MODELS') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'models', 'originals', 'apk_7.12.1_und_7.15.0')
_OUT = _os.environ.get('GOLDEN_OUT') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'ring_reader', 'test', 'golden')
_os.makedirs(_OUT, exist_ok=True)

warnings.filterwarnings('ignore')
m = torch.jit.load(_os.path.join(_MD, 'automatic_activity_detection_3_1_12.pt'), map_location='cpu'); m.eval()
lp = m.pre_processor.location_preprocessor

def spur(kmh, n, t0, lat0=45.0, lon0=10.0, ostwest=False, hacc=5.0, jitter=0.0):
    rows = []
    for k in range(n):
        tmin = t0 + k/6.0
        km = kmh*(k/6.0)/60.0
        dlat = 0.0 if ostwest else km/111.0
        dlon = km/(111.0*math.cos(math.radians(lat0))) if ostwest else 0.0
        alt = 520.0 + (jitter*math.sin(k/5.0))
        rows.append([tmin, lat0+dlat, lon0+dlon, hacc, alt, 8.0])
    return rows

faelle = {
    'nord_20kmh':      spur(20.0, 103, 13*60+30),
    'ostwest_20kmh':   spur(20.0, 103, 13*60+30, ostwest=True),
    'gehen_5kmh':      spur(5.0, 103, 9*60),
    'mit_hoehe':       spur(15.0, 80, 10*60, jitter=25.0),
    'grob_ungenau':    spur(20.0, 60, 11*60, hacc=80.0),
    'kurz':            spur(20.0, 1, 12*60),
}
out = {}
for name, rows in faelle.items():
    t = torch.tensor(rows, dtype=torch.float32)
    with torch.no_grad(): o = lp(t)
    out[name] = {'input': rows, 'output': o.tolist(), 'shape': list(o.shape)}
    print(f'{name:16s} {len(rows):4d} Zeilen -> {tuple(o.shape)}')
json.dump(out, open(_os.path.join(_OUT, 'golden_location.json'), 'w'))
print('geschrieben: golden_location.json')
