"""Window bounds + per-window net outputs + final result — reference for the TS test
(reads golden_whr_encoder.json from --out, writes golden_whr_windows.json there).
  python3 dump_whr_windows.py [--models DIR] [--out DIR]"""
import argparse, json, os, warnings, torch
warnings.filterwarnings('ignore')
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument('--models', default=os.path.join(HERE, '..', '..', 'models', 'originals', 'apk_7.12.1_und_7.15.0'))
ap.add_argument('--out', default=os.path.join(HERE, '..', '..', 'ring_reader', 'test', 'golden'))
args = ap.parse_args()
m = torch.jit.load(os.path.join(args.models, 'whr_2_7_1.pt'), map_location='cpu'); m.eval()
p = m.predictor
g = json.load(open(os.path.join(args.out, 'golden_whr_encoder.json')))
imgs = torch.tensor(g['images'])
vecs = torch.tensor(g['vectors']).unsqueeze(-1)
scal = torch.tensor(g['scalars'])

with torch.no_grad():
    time, hr, sq, _dbg = p.predict_windows(imgs, vecs, scal)

WIN, OVL = 16*8, 0.5
orig = imgs.shape[1]; total = max(orig, WIN)
skip = int((1-OVL)*WIN)
import math
nwin = int(math.ceil((total-WIN)/skip)) + 1
starts, outs = [], []
start = -skip
for i in range(nwin):
    start = start + skip
    stop = start + WIN
    if stop > total: start, stop = total-WIN, total
    idx = torch.arange(start, stop)
    img = imgs[:, idx, :]; vec = vecs[idx, :]
    with torch.no_grad(): ph, ps, _ = p.run_model(img, vec, scal)
    starts.append(int(start))
    outs.append({'hr': ph.tolist(), 'sq': ps.tolist()})
print(f'Fenster: {nwin}, Starts: {starts}')
print(f'Endergebnis: hr {tuple(hr.shape)}, gültige {int(torch.isfinite(hr).sum())}')
json.dump({'starts': starts, 'perWindow': outs, 'totalLen': total,
           'hr': [None if x!=x else x for x in hr.tolist()],
           'sq': [None if x!=x else x for x in sq.tolist()],
           'time': time.tolist()}, open(os.path.join(args.out, 'golden_whr_windows.json'), 'w'))
print('geschrieben: golden_whr_windows.json')
