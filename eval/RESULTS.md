# chad-move: Evaluation Results

## Photo quality gate (shipped `quality.js` run in headless Chromium)

Data: 15 open-source scikit-image photos upscaled to 1280px × 10 variants = 150 images. Tuned on 8 photos, tested on the other 7 (no overlap).

| Thresholds (sharp, dark, bright) | Precision | Recall | F1 |
|---|---|---|---|
| default (60, 50, 220) | 0.97 | 0.83 | 0.90 |
| **tuned (90, 20, 200)** | **0.97** | **0.93** | **0.95** |

| Variant | Label | Flagged on test set |
|---|---|---|
| orig | good | 0/7 |
| jpeg60 | good | 0/7 |
| noise4 | good | 0/7 |
| dim70 | good | 1/7 |
| blur3 | bad | 6/7 |
| blur6 | bad | 7/7 |
| motion21 | bad | 5/7 |
| dark15 | bad | 7/7 |
| overexp | bad | 7/7 |
| lowres | bad | 7/7 |

Limits: test photos are general open-source images, not field-site photos; field photos are the v1 test set. Shipped thresholds in `quality.js` = tuned values.

## Speech-to-text WER

_Pending: run `eval/asr_eval.py` on Kaggle and paste the table here._

---
Author: Syeda M.
