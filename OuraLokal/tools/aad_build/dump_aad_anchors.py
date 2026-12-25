"""AAD post-processor anchors (target embeddings + activity id mapping) from the model -> test/golden/aad_anchors.json."""
import argparse, json, os, warnings, torch
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
m = torch.jit.load(os.path.join(a.models, "automatic_activity_detection_3_1_12.pt"), map_location="cpu")
pp = m.post_processor
json.dump({"target_embeddings": pp.target_embeddings.tolist(), "activity_id_mapping": [int(x) for x in pp.activity_id_mapping.tolist()]},
          open(os.path.join(a.out, "aad_anchors.json"), "w"))
print("aad_anchors.json:", tuple(pp.target_embeddings.shape))
