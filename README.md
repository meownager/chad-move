# chad-move
**Capture Hands-free Audio & Documentation on-the-Move.**
Voice-first work logging for field technicians: speak a closeout note, snap a photo, and get a clean, searchable record.

## Features
- **Voice notes, transcribed on the phone**: word-for-word, or an optional structured summary (task, asset/location, actions, parts, duration, follow-ups) with a grounding score.
- **Photo quality check** on the phone: flags blurry, dark, overexposed or low-resolution photos.
- **Job details** on every entry: project/job number, task category, site/area.
- **Offline-first**: entries save on the phone and sync when there is signal.
- **Invite-only sign-in** and row-level security: workers see only their own entries; admins see all, with filters, CSV/PDF export and JSON backup.

## How it works
Works on any phone or iPad (iOS or Android) with a camera and Wi-Fi/cellular. Full model-by-model details: [docs/METHODOLOGY.md](docs/METHODOLOGY.md).

| Layer | Technology | Why |
|---|---|---|
| Speech-to-text | OpenAI Whisper `tiny.en` / `base.en` (open-source), ONNX 8-bit via Transformers.js, runs in the browser | Works offline; audio never leaves the device; no speech server |
| Summary (optional) | Google Gemini (`gemini-2.5-flash`), fixed JSON schema, temperature 0 | Consistent structured output; grounding score flags words not in the transcript |
| Photo check | Laplacian-variance blur + mean luminance + resolution check (JavaScript) | Instant on any phone or iPad; tuned on degraded open-source images (held-out F1 0.95) |
| App | Static installable web app (HTML/CSS/JS, service worker) | One codebase for iPhone, iPad and Android; any HTTPS host |
| Backend | Supabase (Postgres, Auth, Storage) with row-level security | Private photo bucket, per-user access rules, append-only entries |

All backend calls live in `cloud.js`, so the app can be pointed at a different backend by replacing that one file.

## Get started
1. Set up the backend and fill in `config.js`: see **[docs/SETUP.md](docs/SETUP.md)**.
2. Host the files on any HTTPS static host (e.g. GitHub Pages, an internal web server). HTTPS is required for the microphone and camera.
3. Open the app on a phone → sign in → optionally **Add to Home Screen**.

## Decisions & lessons
- **Privacy first:** I put speech-to-text on the phone so field audio never leaves the device; only the optional summary uses the cloud.
- **Real devices break assumptions:** saving worked on Chrome but failed silently on iPhone because Safari couldn't store photos in its local database. Storing photos as raw bytes fixed it, and I added visible error messages so failures are never silent.
- **Measure before shipping:** the default photo thresholds missed too much blur. I tuned them on a held-out split, which raised F1 from 0.90 to 0.95.
- **Explainable over complex:** I chose a classical photo check over a neural network for v0. It's instant, needs no download, and every flag has a measurable reason.

## Known limitations
- Sign-in emails: the backend's built-in email sender only reaches project team members; connect your own email service (SMTP) before inviting workers.
- AI summaries send transcript text to Google's Gemini API; review the data terms before enabling.
- Speech accuracy (WER) has not been measured yet; the photo check has (see below).
- Tested on iPhone (Safari) and desktop Chromium; test on your crews' devices before rollout.

## Accuracy
See [`eval/RESULTS.md`](eval/RESULTS.md). Reproduce: `eval/img_eval.py` + `eval/img_features.mjs` (photo check), `eval/asr_eval.py` (speech).

## Docs
[Product requirements](docs/PRD.md) · [Methodology](docs/METHODOLOGY.md) · [Setup](docs/SETUP.md)

## License
MIT, provided as-is. See [LICENSE](LICENSE).

---
Author: Syeda M.
