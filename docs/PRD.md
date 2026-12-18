# Product Requirements Document: chad-move
**Full Name:** Capture Hands-free Audio & Documentation on-the-Move
**Repository:** `github.com/meownager/chad-move` | **Author:** Syeda M.
**Devices:** Any phone or iPad (iOS or Android) with a camera, microphone and Wi-Fi/cellular | **Date:** December 16, 2026
**Platform:** Installable browser app (PWA): one codebase for iPhone, iPad and Android, hosted on any HTTPS static host

---

## 1. Problem & Target Users
* **Primary users:** On-site electricians, industrial controls technicians (PLC/VFD/SCADA), mechanical engineers, contract workers on long hour shifts.
* **Pain points:**
  * **Fatigue:** Gloved or dirty hands; no one types detailed closeout notes after a long shift.
  * **Hostile environments:** Loud plant floors, dim cabinets, frequent loss of cellular/Wi-Fi.
  * **Devices:** Crews use a mix of phones and iPads, so the app must work on any device with a camera and Wi-Fi/cellular, with no app-store install.

---

## 2. Release Scope

| | v0 (Shipped Dec 18, 2026) | v1+ Target |
| :--- | :--- | :--- |
| Speech-to-text | On-device Whisper `tiny`/`base` (transformers.js, INT8) | + trade-term normalization, fine-tuned model |
| Summary | **Optional** cloud call (Gemini API, key set in Settings) | On-device small language model; no network |
| Photo | On-device blur/brightness/resolution gate | + on-device task tagging (ONNX) |
| Storage / export | On-device outbox + cloud sync (Postgres, private photo storage); CSV, print/PDF, JSON backup | + JSON, share sheet |
| Offline | Recording, ASR, photo gate, save, export offline after first load | 100% offline including summary |

**Non-goals (v0–v3):** Healthcare/HIPAA documentation · payroll, ERP or CMMS integrations · proprietary datasets, hosted GPU servers.

---

## 3. End-to-End User Flow

```text
[1. Record Voice] ──▶ [2. Choose Output Mode] ──▶ [3. Snap / Attach Photo]
                                                            │
[6. Export Log]   ◀── [5. Save Locally]        ◀── [4. Review & Edit]
```

1. **Record:** One large tap-to-record button; speak naturally.
2. **Mode:** **Word-for-Word** transcript or **Summary** (6-field shift form).
3. **Photo:** Snap a work photo; instant quality check (v1: task tag).
4. **Review:** Edit transcript/fields; summary shows a grounding score.
5. **Save:** Entry and compressed photo saved on device, then synced to the cloud when online.
6. **Export:** CSV or print/PDF (v1: JSON, share sheet).

---

## 4. Functional Requirements

| ID | Feature | Requirement | Acceptance Criteria | Release |
| :--- | :--- | :--- | :--- | :--- |
| **FR-1** | One-Tap Audio Capture | Tap to start/stop; audio resampled to 16 kHz mono. | 20/20 test clips up to 3 min captured with no failures. | v0 |
| **FR-2** | On-Device Speech-to-Text | Quantized Whisper `tiny` (default) / `base` in the browser. | Transcript produced with network off (after model cached). | v0 |
| **FR-2b** | Trade-Term Normalization | Post-ASR glossary/phonetic correction (`vee eff dee` → `VFD`, `P L C` → `PLC`). | Trade-term recall improves vs. FR-2 baseline on test set. | v1 |
| **FR-3** | Dual-Mode Output | Word-for-word or summary mapped to fixed schema (`task`, `asset_location`, `actions`, `parts`, `duration`, `follow_ups`); unstated fields left empty. | Both views from one recording; summary is schema-valid JSON. | v0 |
| **FR-3b** | Grounding Score | % of summary words found in transcript; warn below 80%. | Shown on every summary and saved with entry. | v0 |
| **FR-4** | Photo Quality Gate | Laplacian-variance blur + mean-luminance + min-resolution check; retake prompt, never blocks saving. | Bad-photo F1 ≥ 0.90 on held-out set; < 50 ms on a phone. | v0 |
| **FR-5** | Degraded-Photo Task Tagging | On-device classifier (`electrical_panel`, `wiring_termination`, `valve_piping`, `mechanical_repair`). | Top-1 tag + confidence on clean and degraded photos. | v2 |
| **FR-6** | Unified Review Screen | Transcript/fields, photo, quality badge (v2: tag) on one high-contrast screen. | Any field editable before save. | v0 |
| **FR-7** | Offline-First Sync | Entries + photos queued in IndexedDB, synced to the cloud when online; retries never duplicate. | 100% of entries survive airplane mode and app/browser restart, then sync. | v0 |
| **FR-8** | Export | CSV and print/PDF; v1 adds JSON and share sheet. | Exported file opens with no server dependency. | v0 / v1 |

---

## 5. Non-Functional Requirements

| ID | Category | Target |
| :--- | :--- | :--- |
| **NFR-1** | Device support | Any phone or iPad browser (Safari, Chrome) with camera, microphone and Wi-Fi/cellular. |
| **NFR-2** | Offline | v0: all steps except summary work offline after first load. v1: zero network calls. |
| **NFR-3** | Licensing | Permissive open-source weights and public datasets only (licenses logged in `eval/DATASETS.md`). |
| **NFR-4** | Memory & latency | Peak RAM < 1.2 GB; models loaded sequentially; ≤ 8 s ASR for a 30 s clip (`tiny`). |
| **NFR-5** | Field usability | Touch targets ≥ 48 px; high contrast; robust to noisy job sites and dim lighting. |

---

## 6. ML Architecture & Evaluation Plan

| Stage | Model | Comparison | Metrics |
| :--- | :--- | :--- | :--- |
| **1. ASR** | Whisper `tiny` (39M) / `base` (74M), INT8 ONNX in browser | 1. Pretrained baseline · 2. + trade-term normalization · 3. LoRA fine-tune on **synthetic trade speech** (open TTS, e.g. Piper, + MUSAN/ESC-50 noise) | Overall WER · trade-term recall · WER by **SNR (clean / 20 / 10 / 5 dB)** · seconds per clip |
| **2. Summary** | v0: Gemini API (opt-in) · v1: **Qwen2.5-0.5B INT4** on-device, fallback rule-based extractor · stretch: 1.5B on WebGPU phones | Fixed 6-field JSON, temperature 0, empty when unstated | **Hallucination rate** (fields inventing facts) · **field fill rate** · grounding score |
| **3. Photo** | Gate: Laplacian variance + luminance (JS, on device) · Tagger: MobileNetV3-Small / EfficientNet-Lite0 INT8 ONNX | Tagger trained with degradation augmentation (480p downscale, JPEG Q=30, low-light gamma, motion blur) | Gate precision/recall · tag top-1 accuracy reported **separately for good vs. degraded** photos |

**v0 measured:** photo gate F1 **0.95** (precision 0.97, recall 0.93) on held-out images; see `eval/RESULTS.md`. Model-by-model details: [`docs/METHODOLOGY.md`](METHODOLOGY.md).

---

## 7. Success Metrics

| Metric | Target | Method |
| :--- | :--- | :--- |
| Time to log an entry | **< 60 s** median | Timed walkthrough of 15 simulated shift tasks |
| Entry completion | **≥ 90%** saved without abandonment/crash | Test sessions on phones and iPads |
| Trade-term ASR | **≥ 25% relative WER reduction** vs. baseline at 10 dB SNR | Held-out 30-clip synthetic + self-recorded noisy set |
| Summary factuality | **< 5%** hallucination; **≥ 85%** field fill | Manual audit of 50 forms vs. transcripts |
| Degraded-photo tagging | **≥ 80%** accuracy; **≤ 10 pt** drop vs. good photos | Held-out split, original vs. degraded |

---

## 8. Milestones

| Milestone | Target | Exit Criteria |
| :--- | :--- | :--- |
| **v0 Prototype** | **Dec 18, 2026** | Live app: record → on-device Whisper → optional summary → photo gate → save → sync → export. Photo-gate eval published. |
| **v1 Offline & ML Baseline** | Jan 2027 | On-device summary; trade-term normalization; baseline WER, hallucination and photo metrics in repo. |
| **v2 Fine-Tuned Models** | Feb 2027 | Fine-tuned Whisper `base` + degradation-trained tagger; before/after tables published. |
| **v3 Field Pilot** | Mar 2027 | 20+ shift logs on phones and iPads (< 60 s median); pilot report. |

---

## 9. Risks & Mitigations

| Risk | Likelihood | Mitigation |
| :--- | :--- | :--- |
| Memory / heat on phones with less RAM | Medium | Sequential model loading, INT8/INT4, 30 s audio chunks, `tiny` default |
| Noise corrupting trade acronyms | High | Trade-term normalization, noise-augmented synthetic fine-tuning |
| No open dataset of trade-jargon speech | High | Generate synthetic speech with open TTS + open noise; add self-recorded clips |
| Blur / dark cabinets | High | On-device gate catches unusable photos; tagger trained on degraded samples |
| Summary invents parts or durations | Medium | Schema with empty defaults, temperature 0, grounding score, hallucination rate as release gate |
| Cloud summary privacy (v0, third-party API data-retention terms) | Medium | Opt-in only; no customer data in demos; removed in v1 by on-device model |
| Model download (40–150 MB) on weak data | Medium | One-time download over Wi-Fi; cached for offline use |
| IP / confidentiality | Low | MIT-licensed; open-source models and public data only; no company data in repo |

---
---
Author: Syeda M.
