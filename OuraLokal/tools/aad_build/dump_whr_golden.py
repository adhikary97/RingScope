"""Reference values of the whr encoder for the TS comparison, on SYNTHETIC 0x73/0x74 traces
(synth/traces.py). Writes golden_whr_encoder.json to --out.
  python3 dump_whr_golden.py [--models DIR] [--out DIR] [--seed N]"""
import argparse, json, os, warnings, torch
from user_profile import whr_demo_list
from synth.traces import synth_traces
warnings.filterwarnings('ignore')
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument('--models', default=os.path.join(HERE, '..', '..', 'models', 'originals', 'apk_7.12.1_und_7.15.0'))
ap.add_argument('--out', default=os.path.join(HERE, '..', '..', 'ring_reader', 'test', 'golden'))
ap.add_argument('--seed', type=int, default=42)
args = ap.parse_args(); os.makedirs(args.out, exist_ok=True)
m = torch.jit.load(os.path.join(args.models, 'whr_2_7_1.pt'), map_location='cpu'); m.eval()
d = synth_traces(seed=args.seed)
win = {}
for r in d['traces']: win.setdefault((r['t'], r['flag']), []).extend(r['tri'])
keys = sorted([k for k in win if len(win[k]) == 5])
tp = sorted([k for k in keys if k[1] == 0]); ta = sorted([k for k in keys if k[1] == 1])
t0 = min(tp[0][0], ta[0][0]); W = 12.0
def build(ks):
    return [[[(k[0]-t0)/1000.0, (k[0]-t0)/1000.0+W, float(f0), float(f1), float(a), 0.0]
             for (f0,f1,a) in win[k]] for k in ks]
NW = 60
ppg_l, acc_l = build(tp[:NW]), build(ta[:NW])
acm_t, acm_v = [], []
for r in sorted(d['acm'], key=lambda x: x['t']):
    for i, v in enumerate(r['b']): acm_v.append(float(v)); acm_t.append((r['t']-t0)/1000.0 + i)
demo = whr_demo_list()
ppg, acc = torch.tensor(ppg_l), torch.tensor(acc_l)
with torch.no_grad():
    imgs, vecs, scal, _ = m.encoder(ppg, acc, torch.tensor(acm_v), torch.tensor(acm_t),
                                    torch.tensor([65535]), torch.tensor(demo))
    scal_enc = m.predictor.encode_activity(scal)
print('Bild', tuple(imgs.shape), 'Vektoren', tuple(vecs.shape), 'Skalare roh', tuple(scal.shape), '-> kodiert', tuple(scal_enc.shape))
json.dump({'ppg': ppg_l, 'acc': acc_l, 'acm_t': acm_t, 'acm_v': acm_v, 'demo': demo,
           'images': imgs.tolist(), 'vectors': vecs.squeeze(-1).tolist(),
           'scalars': scal_enc.tolist()}, open(os.path.join(args.out, 'golden_whr_encoder.json'), 'w'))
print('geschrieben: golden_whr_encoder.json')
