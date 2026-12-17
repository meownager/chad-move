# chad-move
CHAD Move - **Capture Hands-free Audio & Documentation on-the-Move.** 

Voice-first, on-device work logging for field technicians.

- 🎙 Tap to record → on-device Whisper transcript (word-for-word) or a structured timecard summary (Gemini, optional)
- 📷 Work photo with an on-device quality check (blur, darkness, overexposure, low resolution)
- 📴 Works offline after first load · 💾 entries stay on the phone · 📤 CSV / PDF export
- 🌐 No backend: static site on GitHub Pages, ML runs in the browser

## Run it
1. Repo **Settings → Pages →** deploy from branch `main`, folder `/ (root)`.
2. Open `https://meownager.github.io/chad-move/` on a phone → **Add to Home Screen**.
3. First launch downloads the speech model once (use Wi-Fi). For Summary mode, add a Gemini API key (aistudio.google.com) under Settings; it is stored only on that phone.

## Accuracy
See [`eval/RESULTS.md`](eval/RESULTS.md) · reproduce: `eval/img_eval.py` + `eval/img_features.mjs` (photo check), `eval/asr_eval.py` (speech, run on Kaggle GPU).

## Docs
[Product requirements](docs/PRD.md)

---
Author: Syeda M.
