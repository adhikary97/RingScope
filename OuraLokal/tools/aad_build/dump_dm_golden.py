"""Referenzwerte der Tagesmediane."""
import json, warnings, torch, random
import os as _os
_MD = _os.environ.get('MODELS') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'models', 'originals', 'apk_7.12.1_und_7.15.0')
_OUT = _os.environ.get('GOLDEN_OUT') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'ring_reader', 'test', 'golden')
_os.makedirs(_OUT, exist_ok=True)

warnings.filterwarnings('ignore')
m = torch.jit.load(_os.path.join(_MD, 'daily_medians_1_1_0.pt'), map_location='cpu'); m.eval()
random.seed(7)
def bau(n_hrv, n_temp, schlaf, met_spitzen, schlechte):
    t0 = 1577836800
    hrv_ts = [t0 + i*300 for i in range(n_hrv)]
    hrv = [55.0 + 8*random.random() for _ in range(n_hrv)]
    acc = [50.0]*n_hrv
    for i in schlechte: acc[i] = 10.0
    hr_min = [48.0 + 6*random.random() for _ in range(n_hrv)]
    st_ts = [t0 + i*600 for i in range(n_temp)]
    st = [33.0 + 1.5*random.random() for _ in range(n_temp)]
    met_ts = [t0 + i*60 for i in range(n_hrv*5)]
    met = [1.1]*len(met_ts)
    for a,b in met_spitzen:
        for i in range(a, min(b, len(met))): met[i] = 3.5
    return dict(hrv=hrv, hrv_accuracy=acc, hrv_timestamps=hrv_ts, hr_min=hr_min,
                skin_temp=st, skin_temp_timestamps=st_ts, met=met, met_timestamps=met_ts,
                sleep_timestamps=schlaf)
T0 = 1577836800
faelle = {
 'normal':       bau(60, 40, [T0, T0+3600*3], [(200,240)], [5, 17]),
 'viel_bewegung':bau(60, 40, [T0, T0+3600*2], [(50,120),(200,260)], [3]),
 'kein_schlaf':  bau(48, 30, [], [(100,140)], [1, 2, 3]),
 'zwei_naechte': bau(72, 50, [T0, T0+3600*2, T0+3600*20, T0+3600*24], [(300,340)], [8, 30]),
 'ungerade_n':   bau(45, 33, [T0+3600, T0+3600*4], [(150,170)], [11]),
}
out = {}
for name, f in faelle.items():
    args = {k: torch.tensor(v, dtype=torch.float32) for k, v in f.items()}
    try:
        with torch.no_grad(): a, b, c = m(**args)

        out[name] = {**f, 'out_dhrv': float(a.flatten()[0]), 'out_hr_min': float(b.flatten()[0]), 'out_skin': float(c.flatten()[0])}
        print(f'{name:15s} dhrv {float(a.flatten()[0]):.4f}  hr_min {float(b.flatten()[0]):.4f}  haut {float(c.flatten()[0]):.4f}')
    except Exception as e:
        print(f'{name:15s} FEHLER {str(e)[:90]}')
json.dump(out, open(_os.path.join(_OUT, 'golden_dm.json'), 'w'))
print('geschrieben: golden_dm.json')
