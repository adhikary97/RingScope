"""Referenzwerte der Krankheitserkennung für den TS-Vergleich."""
import json, warnings, torch
import os as _os
_MD = _os.environ.get('MODELS') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'models', 'originals', 'apk_7.12.1_und_7.15.0')
_OUT = _os.environ.get('GOLDEN_OUT') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'ring_reader', 'test', 'golden')
_os.makedirs(_OUT, exist_ok=True)

warnings.filterwarnings('ignore')
m = torch.jit.load(_os.path.join(_MD, 'illness_detection_0_5_1.pt'), map_location='cpu'); m.eval()
NAN = float('nan')
def col(v, n=30):
    v = list(v) + [NAN]*(n-len(v)); return torch.tensor([[x] for x in v], dtype=torch.float32)
def jn(x): return None if x != x else x

def bau(tage, temp0=None, hr0=None, hrv0=None):
    d = dict(
      average_breath=[12.0+0.2*(i%5) for i in range(tage)],
      average_heart_rate=[53.0+0.5*(i%7) for i in range(tage)],
      lowest_heart_rate=[47.0+0.3*(i%4) for i in range(tage)],
      average_hrv=[59.0-0.5*(i%6) for i in range(tage)],
      temperature_deviation=[0.05*(i%3-1) for i in range(tage)],
      sedentary_time=[28000.0+100*(i%9) for i in range(tage)],
      resting_time=[9000.0+50*(i%8) for i in range(tage)])
    if temp0 is not None: d['temperature_deviation'][0] = temp0
    if hr0 is not None: d['average_heart_rate'][0] = hr0
    if hrv0 is not None: d['average_hrv'][0] = hrv0
    return d

faelle = {
 'gesund_9tage':   dict(**bau(9),  age=35.0, bmi=21.0, sex=1.0, dow=4.0),
 'krank_9tage':    dict(**bau(9, temp0=0.9, hr0=64.0, hrv0=38.0), age=35.0, bmi=21.0, sex=1.0, dow=4.0),
 'gesund_30tage':  dict(**bau(30), age=35.0, bmi=21.0, sex=1.0, dow=1.0),
 'krank_30tage':   dict(**bau(30, temp0=1.2, hr0=68.0, hrv0=33.0), age=35.0, bmi=21.0, sex=1.0, dow=1.0),
 'leicht_erhoeht': dict(**bau(20, temp0=0.35, hr0=57.0), age=35.0, bmi=21.0, sex=1.0, dow=2.0),
 'weiblich':       dict(**bau(20, temp0=0.5), age=34.0, bmi=23.0, sex=-1.0, dow=3.0),
 'aelter_maennl':  dict(**bau(25, temp0=0.7, hr0=70.0), age=44.0, bmi=27.0, sex=1.0, dow=6.0),
}
BASIS = dict(cycle_phase=torch.tensor([[NAN]]), reason_for_no_cycle_phase=torch.tensor([[3.0]]),
             predicted_period_start=torch.tensor([[NAN]]), predicted_ovulation=torch.tensor([[NAN]]),
             resting_hr_avg=torch.tensor([[52.0]]), resting_hr_dev=torch.tensor([[3.0]]),
             hrv_avg=torch.tensor([[58.0]]), hrv_dev=torch.tensor([[8.0]]),
             temperature_avg=torch.tensor([[0.0]]), temperature_dev=torch.tensor([[0.15]]),
             sedentary_activity_avg=torch.tensor([[28000.0]]), sedentary_activity_dev=torch.tensor([[2000.0]]))
out = {}
for name, f in faelle.items():
    args = dict(BASIS,
        average_breath=col(f['average_breath']), average_heart_rate=col(f['average_heart_rate']),
        lowest_heart_rate=col(f['lowest_heart_rate']), average_hrv=col(f['average_hrv']),
        temperature_deviation=col(f['temperature_deviation']), sedentary_time=col(f['sedentary_time']),
        resting_time=col(f['resting_time']), age=torch.tensor([[f['age']]]), BMI=torch.tensor([[f['bmi']]]),
        sex=torch.tensor([[f['sex']]]), day_of_week=torch.tensor([[f['dow']]]))
    try:
        with torch.no_grad():
            sample = m._preprocessor(**args)
            sc = torch.movedim(sample['scalar_feature_data'], 1, 0).float()
            ts = torch.movedim(sample['time_series_feature_data'], 2, 0).float()
            raw = m._model_runner.trained_model(sc, ts)
            res = m(**args)
        out[name] = {**{k: (v if not isinstance(v, float) or v == v else None) for k, v in f.items()},
                     'scalars': sc.flatten().tolist(), 'series': ts[0].tolist(), 'raw': float(raw.item()),
                     'score': jn(float(res[0].item())), 'decision': jn(float(res[1].item())),
                     'biomarkers': [[jn(float(x)) for x in res[2+i].flatten().tolist()] for i in range(7)]}
        print(f"{name:16s} raw {float(raw.item()):.4f} -> score {float(res[0].item()):.4f}  Stufe {int(res[1].item())}")
    except Exception as e:
        print(f'{name:16s} FEHLER {str(e)[:90]}')
json.dump(out, open(_os.path.join(_OUT, 'golden_illness.json'), 'w'))
print('geschrieben: golden_illness.json')
