"""ecore_vo2max_ukk_6min_walk oracle via the Unicorn emulator (float args as raw bits, softfp ABI) on 24 synthetic
points -> test/golden/vo2max_ukk.json. Requires a Python with `unicorn`.
  python3 dump_vo2max_golden.py [--out DIR] [--seed N]"""
import argparse, json, os, random, struct, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "ring_reader", "tools", "emu"))
import emu
ap = argparse.ArgumentParser()
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
e = emu.Emu(); VO = emu.symbols['ecore_vo2max_ukk_6min_walk'][0] & ~1
fb = lambda x: struct.unpack('<I', struct.pack('<f', x))[0]; asf = lambda u: struct.unpack('<f', struct.pack('<I', u & 0xffffffff))[0]
rng = random.Random(a.seed); pts = []
for i in range(24):
    g = 1 if i % 2 == 0 else 2
    age = rng.randint(20, 70); w = rng.randint(50, 110); dist = rng.randint(300, 800); h = rng.randint(150, 200); hr = rng.randint(80, 160)
    pts.append(dict(age=age, weight=w, gender=g, distance=dist, height=h, hr=hr, out=asf(e.call(VO, (fb(age), fb(w), g, fb(dist)), (fb(h), fb(hr))))))
json.dump(pts, open(os.path.join(a.out, "vo2max_ukk.json"), "w")); print("vo2max_ukk.json:", len(pts), "points")
