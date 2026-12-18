# chad-move: Methodology

Each model and algorithm in chad-move: input, processing, output, and where the result is stored.

## Devices

Any phone or iPad (iOS or Android) with a camera, microphone and Wi-Fi/cellular. Runs in the browser; can be added to the Home Screen. No app-store install.

## Pipeline overview

```text
Voice ──▶ [1. Audio capture] ──▶ [2. Whisper speech-to-text] ──▶ Transcript
                                                                    │
                                            (Summary mode) ─────────┤
                                                                    ▼
                                            [3. Gemini structured summary] ──▶ 6-field form + grounding score
Photo ──▶ [4. Photo quality gate] ──▶ [5. Compression] ──▶ JPEG + quality flags
All of the above + job details ──▶ [6. Save & sync] ──▶ Database row + photo file
```

| Stage | Model / method | Runs on | Input | Output | Stored as |
|---|---|---|---|---|---|
| 1. Audio capture | Browser MediaRecorder + Web Audio | Phone | Microphone sound | 16 kHz mono PCM samples | Not stored |
| 2. Speech-to-text | OpenAI Whisper `tiny.en` / `base.en` | Phone | 16 kHz PCM samples | English text | `transcript`, `asr_model`, `asr_ms` |
| 3. Summary (optional) | Google Gemini `gemini-2.5-flash` | Cloud | Transcript text | JSON with 6 fields | `summary`, `grounding` |
| 4. Photo check | Laplacian variance + mean luminance + size check | Phone | Camera photo | Pass/fail + list of issues | `photo_ok`, `photo_issues` |
| 5. Compression | Canvas resize + JPEG encode | Phone | Camera photo | JPEG ≤ 1280 px | `photos/<user_id>/<entry_id>.jpg` |
| 6. Save & sync | IndexedDB outbox + Supabase | Phone → cloud | Entry | Row + file | `entries` table, `photos` bucket |

---

## 1. Audio capture

| Step | What happens |
|---|---|
| Permission | `navigator.mediaDevices.getUserMedia({audio:true})` asks for the microphone (HTTPS required). |
| Recording | `MediaRecorder` records compressed audio in the browser's native format (Opus/WebM in Chrome, AAC/MP4 in Safari). |
| Decode + resample | On stop, `AudioContext({sampleRate:16000}).decodeAudioData()` decodes the recording and resamples it to **16,000 samples per second**, the rate Whisper was trained on. |
| Mono | Channel 0 is kept → one `Float32Array` of samples in the range −1 to 1. |
| Hand-off | The array is transferred to a background Web Worker so the UI stays responsive during transcription. |

Audio stays on the phone and is discarded after transcription.

## 2. Speech-to-text: OpenAI Whisper

| Property | Value |
|---|---|
| Models | `Xenova/whisper-tiny.en` (≈39 M parameters, default) · `Xenova/whisper-base.en` (≈74 M parameters, selectable in Settings) |
| Origin | OpenAI Whisper, open-source (MIT), trained on ~680,000 hours of multilingual web audio; `.en` = English-only variants |
| Format | ONNX, **8-bit quantized weights** (`dtype:'q8'`), about 4× smaller than full precision |
| Runtime | Transformers.js v3 → ONNX Runtime Web, **WebAssembly backend** (phone CPU) inside a Web Worker |
| Download | Once, from the Hugging Face Hub, on first use; then cached by the browser and works offline |

**What the model does, step by step**

1. **Feature extraction:** 16 kHz samples → **80-channel log-Mel spectrogram** (25 ms windows, 10 ms hop). Each 30 s window becomes 3,000 frames, padded with silence if shorter.
2. **Encoder:** a Transformer reads the spectrogram and encodes it into a sequence of audio embeddings.
3. **Decoder:** a second Transformer generates text one token at a time (byte-pair-encoded word pieces), each token conditioned on the audio embeddings and the tokens before it, with greedy decoding, including punctuation and capitalization.
4. **Long recordings:** audio is split into **30 s chunks with 5 s overlap** (`chunk_length_s:30, stride_length_s:5`); overlaps are merged so words at chunk boundaries are not cut.
5. **Output:** one text string plus the processing time in milliseconds.

**Mapping:** text → editable transcript box → `transcript`; model name → `asr_model`; processing time → `asr_ms`.

**Why Whisper:** noise-robust, open-source, and small enough to run on the phone, which keeps audio private and works offline. `tiny.en` is the speed default; `base.en` trades speed for accuracy.

**Evaluation:** `eval/asr_eval.py` measures word error rate (WER) for both models on LibriSpeech samples, clean and with added noise at 20 / 10 / 5 dB signal-to-noise ratio, plus seconds per clip.

## 3. Structured summary: Google Gemini (optional)

| Property | Value |
|---|---|
| Model | `gemini-2.5-flash` (changeable in Settings) |
| Runs | Google's cloud, via the Gemini REST API (`generateContent`); used only when **Summary** mode is selected and an API key is configured |
| Sent | Only the transcript text. No audio, photo, name, email, job number or location data |
| Settings | `temperature: 0` (deterministic output) · `responseMimeType: application/json` · `responseSchema` (below) |

**Instruction sent with the transcript:** *"Convert this field technician voice note into a timecard entry. Use ONLY facts stated in the note. Leave a field empty if not stated. Never guess."*

**Output schema (enforced by the API):**

| Field | Type | Meaning | Example (from "Swapped the VFD on pump 3 in building B, used two fuses, took 45 minutes, need to order a spare") |
|---|---|---|---|
| `task` | text (required) | What job was done | Replace VFD |
| `asset_location` | text | Which equipment and where | Pump 3, Building B |
| `actions` | list (required) | Steps taken | Swapped the VFD |
| `parts` | list | Parts or materials used | 2 fuses |
| `duration` | text | Time spent | 45 minutes |
| `follow_ups` | list | Open items | Order a spare VFD |

**Grounding score (computed on the phone, no model):**
1. Lowercase the transcript and the summary; split into words made of letters/digits; drop words of 1–2 letters.
2. Grounding % = share of summary words that also appear in the transcript.
3. Below 80%, an amber chip warns that the summary may include words the technician did not say.

**Mapping:** JSON → shown as a labeled list for review → `summary` (JSON column); grounding % → `grounding`. In CSV/PDF exports the summary is flattened to `field: value` lines.

**Why Gemini Flash:** native JSON-schema output, low latency and reliable instruction following. Optional by design: word-for-word mode needs no cloud model.

## 4. Photo quality gate (classical computer vision, no neural network)

| Step | What happens |
|---|---|
| Decode | `createImageBitmap()` reads the camera photo (JPEG, HEIC on iPhone, PNG, etc.). |
| Downscale | Longest side scaled to **512 px** on an `OffscreenCanvas` so the check runs in milliseconds. |
| Grayscale | Each pixel → brightness `Y = 0.299·R + 0.587·G + 0.114·B` (ITU-R BT.601 luma). |
| Sharpness | 4-neighbour **Laplacian** filter `[[0,1,0],[1,−4,1],[0,1,0]]` over every interior pixel, then the **variance** of the results. Low variance indicates blur. |
| Brightness | **Mean luma** of all pixels (0–255). |
| Resolution | **Shorter side** of the original photo, in pixels. |

**Decision rules (tuned thresholds):**

| Check | Flag when | Issue label |
|---|---|---|
| Sharpness | Laplacian variance < **90** | blurry |
| Darkness | Mean luma < **20** | too dark |
| Glare | Mean luma > **200** | overexposed |
| Size | Shorter side < **480 px** | low resolution |

**Output:** `{ok, issues[]}` → green "Photo OK" or amber chip naming the issues with a retake hint. It never blocks saving.

**Mapping:** `ok` → `photo_ok`; issue labels → `photo_issues`.

**How the thresholds were tuned (`eval/img_eval.py`):**
1. 15 open-source scikit-image photos, resized to 1280 px.
2. 10 versions of each (150 images): 4 acceptable (original, JPEG quality 60, light noise, 70% brightness) and 6 unacceptable (Gaussian blur 3 and 6, 21-px motion blur, 15% brightness, overexposed, 360-px low resolution).
3. Features extracted by the shipped `quality.js` code in a headless browser, so the evaluation measures exactly what runs in the app.
4. Split **by photo** (8 for tuning, 7 for testing, no overlap); grid search over sharpness 5–400, dark 20–80, bright 200–250 to maximise F1 on the tuning set.
5. Held-out result: **F1 0.95** (precision 0.97, recall 0.93) vs. F1 0.90 for default thresholds. Details in `eval/RESULTS.md`.

**Why classical CV over a neural network:** instant, no model download, explainable, and re-tunable with four numbers.

## 5. Photo compression

Photo → longest side ≤ **1280 px** → **JPEG, quality 0.7** → stored as raw bytes (ArrayBuffer; Safari's IndexedDB does not reliably store image Blobs). Uploaded to the private `photos` bucket at `<user_id>/<entry_id>.jpg` (max 5 MB, JPEG only).

## 6. Save, sync and access

| Step | What happens |
|---|---|
| Entry | Job number, task category, site, mode, transcript, summary, grounding, photo, quality flags, model name and timing are combined with a random unique ID and a timestamp. |
| Outbox | Saved first to **IndexedDB** on the phone so nothing is lost offline. |
| Sync | When online: photo uploaded, then the row inserted into `entries`. The client-generated ID makes retries idempotent. Synced entries leave the outbox. |
| Access | Database row-level security: workers can add and read only their own entries; admins can read, filter, export and delete all entries in their organization. Photos are viewed through signed links that expire after 1 hour. |
| Export | CSV (one row per entry, 14 columns) and print/PDF of the filtered list; admins also get a JSON backup. |

## Future build

* **Speech:** LoRA fine-tune of Whisper on made-up trade speech generated with open text-to-speech voices, mixed with open job-site noise, so acronyms like VFD, PLC and SCADA are recognized reliably.
* **Summary:** move from Gemini to Qwen2.5-0.5B running on the phone, with a simple rule-based fallback, so summaries work fully offline and no text leaves the device.
* **Photo:** train a small image classifier (MobileNetV3 or EfficientNet-Lite) on deliberately degraded photos, to tag each photo by task type (electrical panel, wiring termination, valve/piping, mechanical repair).

---
Author: Syeda M.
