"""Referenzwerte des CVA-Kalibrators."""
import json, warnings, torch
import os as _os
_MD = _os.environ.get('MODELS') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'models', 'originals', 'apk_7.12.1_und_7.15.0')
_OUT = _os.environ.get('GOLDEN_OUT') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'ring_reader', 'test', 'golden')
_os.makedirs(_OUT, exist_ok=True)

warnings.filterwarnings('ignore')
m = torch.jit.load(_os.path.join(_MD, 'cva_calibrator_1_3_0.pt'), map_location='cpu'); m.eval()
T0 = 1577836800
t = lambda x: torch.tensor(x, dtype=torch.float32)
c = lambda x: torch.tensor([[v] for v in x], dtype=torch.float32)

def lauf(name, cva, n, hw_vor_tagen, offsets, frozen, sex, reset=0.0, freeze_days=None, werte=None):
    vals = werte if werte is not None else [28.0 + 0.3*(i % 5) for i in range(n)]
    args = dict(daily_cva_value=t([cva]),
      hw_serial_change=c([T0 - 86400*hw_vor_tagen]),
      calibrated_cva_values=c(vals),
      offsets=c(offsets if isinstance(offsets, list) else [offsets]*n),
      is_offset_frozen=c(frozen if isinstance(frozen, list) else [frozen]*n),
      timestamps=c([T0 - 86400*(n-i) for i in range(n)]),
      sex_at_birth=c([sex]))
    if freeze_days is not None: args['freeze_offset_days'] = t([freeze_days])
    args['reset_baseline'] = c([reset])
    try:
        with torch.no_grad(): o = m(**args)

        def rein(v):
            f = float(v)
            return None if f != f else round(f, 6)
        raus = [rein(x.flatten()[0]) for x in o]
        print(f'{name:22s} -> {raus}')
        return {'cva': cva, 'n': n, 'hw_vor_tagen': hw_vor_tagen,
                'offsets': args['offsets'].flatten().tolist(),
                'frozen': args['is_offset_frozen'].flatten().tolist(),
                'werte': vals, 'sex': sex, 'reset': reset,
                'freeze_days': freeze_days, 'out': raus}
    except Exception as e:
        print(f'{name:22s} FEHLER {str(e)[-110:]}')
        return None

faelle = {
 'maennlich_normal':  lauf('maennlich_normal', 28.5, 20, 60, 0.0, 0.0, 1.0),
 'weiblich_normal':   lauf('weiblich_normal', 30.2, 20, 60, 0.0, 0.0, -1.0),
 'wenig_historie':    lauf('wenig_historie', 28.5, 8, 60, 0.0, 0.0, 1.0),
 'mit_offset':        lauf('mit_offset', 28.5, 20, 60, 1.5, 0.0, 1.0),
 'offset_eingefroren':lauf('offset_eingefroren', 28.5, 20, 60, 1.5, 1.0, 1.0),
 'hw_wechsel_frisch': lauf('hw_wechsel_frisch', 28.5, 20, 5, 0.0, 0.0, 1.0),
 'reset':             lauf('reset', 28.5, 20, 60, 1.5, 0.0, 1.0, reset=1.0),
 'hoher_cva':         lauf('hoher_cva', 42.0, 20, 60, 0.0, 0.0, 1.0),
}
json.dump({k: v for k, v in faelle.items() if v}, open(_os.path.join(_OUT, 'golden_cva_cal.json'), 'w'))
print('geschrieben: golden_cva_cal.json')
