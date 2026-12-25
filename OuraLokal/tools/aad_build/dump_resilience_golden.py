"""Referenzwerte der Stress-Resilienz für den TS-Vergleich."""
import json, math, warnings, torch
import os as _os
_MD = _os.environ.get('MODELS') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'models', 'originals', 'apk_7.12.1_und_7.15.0')
_OUT = _os.environ.get('GOLDEN_OUT') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'ring_reader', 'test', 'golden')
_os.makedirs(_OUT, exist_ok=True)

warnings.filterwarnings('ignore')
m = torch.jit.load(_os.path.join(_MD, 'stress_resilience_2_2_1.pt'), map_location='cpu'); m.eval()
T0 = 1577836800_000; TAG = 86400_000
t = lambda x: torch.tensor(x, dtype=torch.float32)
c = lambda x: torch.tensor([[v] for v in x], dtype=torch.float32)

def bau(name, n_tage, stress_form, sleep_score, hrv_bal, rec_idx, rhr, tages):
    ts = [T0 - TAG*n_tage + 300_000*i for i in range(n_tage*288)]
    st = [stress_form(i) for i in range(len(ts))]
    return dict(name=name,
      sleep_start=[T0-TAG*(i+1)+3600_000 for i in range(n_tage)][::-1],
      sleep_end=[T0-TAG*(i+1)+3600_000*8 for i in range(n_tage)][::-1],
      sleep_score=sleep_score, hrv_balance=hrv_bal, recovery_index=rec_idx, resting_heart_rate=rhr,
      stress=st, stress_ts=ts,
      daily_stress_list=tages[0], daily_restorative_list=tages[1], daily_sleep_recovery_list=tages[2])

L1 = ([40.0+2*(i%5) for i in range(13)], [30.0+1.5*(i%4) for i in range(13)], [55.0+2*(i%6) for i in range(13)])
L2 = ([70.0+2*(i%5) for i in range(13)], [15.0+1.0*(i%4) for i in range(13)], [35.0+2*(i%6) for i in range(13)])
faelle = [
  bau('ausgeglichen', 14, lambda i: -2.0+4.0*(0.5+0.5*math.sin(i/40)), 80.0, 72.0, 78.0, 84.0, L1),
  bau('viel_stress',  14, lambda i: -2.0+4.0*(0.25+0.25*math.sin(i/40)), 62.0, 45.0, 55.0, 60.0, L2),
  bau('gut_erholt',   14, lambda i: -2.0+4.0*(0.75+0.25*math.sin(i/30)), 92.0, 88.0, 90.0, 93.0, L1),
  bau('ohne_hrv',     14, lambda i: -2.0+4.0*(0.5+0.5*math.sin(i/40)), 80.0, float('nan'), 78.0, 84.0, L1),

  bau('unruhig',      14, lambda i: -2.0+4.0*(0.5+0.5*math.sin(i/7.3)*math.cos(i/2.1)+0.18*math.sin(i*1.7)),
      74.0, 66.0, 71.0, 79.0, L1),
  bau('sprunghaft',   14, lambda i: (-1.9 if (i//7) % 3 == 0 else (1.8 if (i//7) % 3 == 1 else 0.1)),
      68.0, 58.0, 64.0, 72.0, L2),
]
out = {}
for f in faelle:
    args = dict(
      sleep_start_timestamps=t(f['sleep_start']), sleep_end_timestamps=t(f['sleep_end']),
      sleep_score=t([f['sleep_score']]), hrv_balance=t([f['hrv_balance']]),
      recovery_index=t([f['recovery_index']]), resting_heart_rate=t([f['resting_heart_rate']]),
      stress_lim=t([-0.5]), recovery_lim=t([0.5]),
      saturation_stress_deviation=t([-2.0]), saturation_recovery_deviation=t([2.0]),
      stress=t(f['stress']), stress_timestamps=t(f['stress_ts']),
      daily_stress_list=c(f['daily_stress_list']),
      daily_restorative_time_list=c(f['daily_restorative_list']),

      daily_sleep_recovery_list=t(f['daily_sleep_recovery_list']))
    try:
        with torch.no_grad(): o = m(**args)
        werte = [None if (x != x) else round(float(x), 6) for x in [y.flatten()[0] for y in o]]

        rein = {k: (None if isinstance(v, float) and v != v else v)
                for k, v in f.items() if k != 'name'}
        out[f['name']] = {**rein, 'out': werte}
        print(f"{f['name']:14s} -> {werte[:8]}")
    except Exception as e:
        print(f"{f['name']:14s} FEHLER {str(e)[-120:]}")
json.dump(out, open(_os.path.join(_OUT, 'resilience_golden.json'), 'w'))
print('geschrieben: golden_resilience.json')
