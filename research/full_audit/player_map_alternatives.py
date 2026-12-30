"""Player Map alternatives: weighted PCA (classical MDS of the Style Match distance) and t-SNE on the same distance,
scored with the same neighbourhood measures as player_map.py. Research only."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from player_map_lib import Z, W, season, evaluate, OUT
out = {}
try:
    from sklearn.manifold import TSNE
except Exception:
    TSNE = None
for s in [2005, 2026]:
    m = season == s; Zs = Z[m]
    Zw = (Zs - Zs.mean(0)) * np.sqrt(W); _, _, Vt = np.linalg.svd(Zw, full_matrices=False)
    r = {"weighted_pca": evaluate(Zs, Zw @ Vt[:2].T)}
    if TSNE is not None:
        Dh = np.sqrt(((Zs[:, None] - Zs[None]) ** 2 * W).sum(-1))
        r["tsne_on_style_distance"] = evaluate(Zs, TSNE(n_components=2, metric="precomputed", init="random", random_state=0, perplexity=15).fit_transform(Dh))
    out[s] = r
json.dump(out, open(os.path.join(OUT, "player_map_alternatives.json"), "w"), indent=1)
print(json.dumps(out, indent=1))
