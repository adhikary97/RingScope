"""Anti-aliased line rasterisation reference (scikit-image `draw.line_aa`, the algorithm the whr
encoder's trace rasteriser mirrors) for test/lineaa.test.ts. Inputs are integer grid
coordinates only. Writes golden_lineaa.json to --out.
  python3 dump_lineaa_golden.py [--out DIR]"""
import argparse, json, os
from skimage.draw import line_aa
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser(); ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
CASES = [[3, 0, 3, 3], [10, 0, 40, 3], [40, 0, 10, 3], [0, 0, 127, 3], [5, 2, 5, 2], [60, 10, 62, 13], [100, 5, 60, 8], [3, 0, 124, 3], [127, 0, 0, 3], [50, 0, 51, 1],
         [0, 0, 0, 127], [20, 20, 90, 25], [90, 25, 20, 20], [64, 0, 64, 200], [1, 1, 126, 2]]
out = []
for r0, c0, r1, c1 in CASES:
    rr, cc, val = line_aa(r0, c0, r1, c1)
    out.append({"in": [r0, c0, r1, c1], "rr": [int(x) for x in rr], "cc": [int(x) for x in cc], "vals": [float(v) for v in val]})
json.dump(out, open(os.path.join(a.out, "golden_lineaa.json"), "w"))
print(f"golden_lineaa.json: {len(out)} cases -> {a.out}")
