"""Synthetic ring history (NDJSON store format) -> test/golden/db_fixture.ndjson.
  python3 dump_db_fixture.py [--out DIR] [--seed N] [--days N]"""
import argparse, os
from synth.ringrecords import synth_history, to_ndjson
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42); ap.add_argument("--days", type=int, default=3)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
recs = synth_history(seed=a.seed, days=a.days)
open(os.path.join(a.out, "db_fixture.ndjson"), "w").write(to_ndjson(recs))
from collections import Counter
c = Counter(t for t, _, _ in recs)
print(f"db_fixture.ndjson: {len(recs)} records; per tag:", {hex(k): v for k, v in sorted(c.items())})
