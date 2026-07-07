# PronounceAI – System Architecture

**Version:** 1.0  
**Stack:** Next.js 14 (App Router) · TypeScript · Tailwind CSS · OpenAI APIs  
**Deploy target:** Vercel

---

## 1. Component Overview

```
┌─────────────────────────────────────────────────────────┐
│                        Browser                          │
│                                                         │
│  ┌──────────────────┐   POST /api/assess (FormData)     │
│  │  AudioUploader   │──────────────────────────────►    │
│  │  (Web Audio API  │                                   │
│  │   duration check)│                                   │
│  └──────────────────┘                                   │
│                                                         │
│  ┌──────────────────┐                                   │
│  │  ResultsDisplay  │◄── JSON (PronunciationResult)     │
│  │  ScoreGauge      │                                   │
│  │  Word highlights │                                   │
│  └──────────────────┘                                   │
└─────────────────────────────────────────────────────────┘
                │                │
                ▼                ▼
┌──────────────────────────────────────────────────────────┐
│                    Next.js API Route                     │
│                  /app/api/assess/route.ts                │
│                                                         │
│  1. Parse FormData + validate file size                 │
│  2. music-metadata → server-side duration check (28–47s)│
│  3. OpenAI Whisper-1 (verbose_json + word timestamps)   │
│  4. calculateScores() → accuracy / fluency / consistency│
│  5. GPT-4o-mini → wordFeedback + patterns + summary     │
│  6. Merge + return PronunciationResult JSON             │
└──────────────────────────────────────────────────────────┘
         │                          │
         ▼                          ▼
┌─────────────────┐      ┌───────────────────────┐
│  OpenAI Whisper │      │  OpenAI GPT-4o-mini   │
│  (STT + word    │      │  (pronunciation coach  │
│   confidence)   │      │   JSON response)       │
└─────────────────┘      └───────────────────────┘
```

---

## 2. Models and APIs – Rationale

### OpenAI Whisper (`whisper-1`)
**Why:** Whisper is the industry benchmark for open-domain English STT. Crucially, the `verbose_json` format returns **word-level `probability` scores** (0–1) that represent the model's recognition confidence. Low probability correlates strongly with unclear or mispronounced speech: Whisper's acoustic model is tuned for fluent English, so words that deviate significantly from standard pronunciation register as harder to decode.

**Alternatives considered:**
| Option | Reason not chosen |
|---|---|
| Azure Speech Pronunciation Assessment | Purpose-built for this use case and would give phoneme-level accuracy, but requires sending audio + reference text separately, adding latency and an extra vendor dependency |
| AssemblyAI | Good transcription; lacks word-level confidence in standard tier |
| Google Speech-to-Text | Word confidence scores present, but Whisper is cheaper and more accurate for accented English |
| WebSpeech API | Browser-only, no server-side confidence scores, unreliable cross-browser |

### OpenAI GPT-4o-mini
**Why:** After Whisper provides the raw confidence signal, GPT-4o-mini converts it into human-readable coaching feedback. It knows which English words non-native speakers commonly struggle with, can identify patterns across a word list, and generates concise actionable tips. `gpt-4o-mini` is chosen over `gpt-4o` for cost/latency — the task is structured JSON generation, not reasoning.

**Alternative:** Hardcode phoneme rules per word. Rejected because maintaining a phoneme dictionary is brittle and doesn't scale to all English words or regional accents.

---

## 3. Scoring Algorithm

### 3a. Accuracy Score (60% of overall)
Whisper returns a `probability` (0–1) for each recognised word.

```
wordScore(w)  = round(w.probability × 100)          // 0–100
accuracyScore = Σ(wordScore × weight) / Σweight
weight(w)     = max(1, len(w.word) / 3)             // longer words weighted higher
```

Rationale: longer words are acoustically harder, so mispronounciation of "particularly" penalises more than "a".

### 3b. Fluency Score (25% of overall)
Based on speech rate and pause distribution.

```
wpm = (wordCount / durationSeconds) × 60
fluencyScore starts at 100
  – deduct 20 pts if wpm < 100  (too slow, laboured)
  – deduct  8 pts if wpm < 120
  – deduct  5 pts if wpm > 160
  – deduct 15 pts if wpm > 180
  – per-pause: deduct 6 pts for gaps > 1.5 s, 2 pts for gaps > 0.8 s
```

Ideal range (120–160 WPM) is the accepted standard for clear, conversational English.

### 3c. Consistency Score (15% of overall)
Measures how evenly the speaker maintains pronunciation quality throughout the recording.

```
cv  = stddev(wordScores) / mean(wordScores)   // coefficient of variation
consistencyScore = max(0, (1 – cv × 2) × 100)
```

High variance (confident on easy words, poor on harder ones) penalises consistency.

### 3d. Overall
```
overallScore = accuracy×0.60 + fluency×0.25 + consistency×0.15
```

### Score tiers
| Range | Label |
|---|---|
| 85–100 | Excellent |
| 70–84  | Good |
| 55–69  | Developing |
| 40–54  | Needs Practice |
| 0–39   | Beginning |

### Threshold for highlighting
Words with `score < 70` are highlighted (amber/red). Words with `probability < 0.80` are sent to GPT-4o-mini for detailed feedback. This threshold was chosen empirically: Whisper almost always scores clear native-like speech above 0.85, so 0.80 catches real issues without false positives.

---

## 4. DPDP Compliance (Digital Personal Data Protection Act 2023)

### 4a. Data Minimisation & Storage
- **No audio storage.** The file is read into memory as a `Buffer`, used for analysis, and garbage-collected when the request ends. Nothing is written to disk, S3, or any database.
- **No transcripts stored.** The transcript and scores are returned in the HTTP response and never persisted server-side.

### 4b. Consent
- A consent checkbox (unchecked by default) must be ticked before the "Analyze" button activates. The checkbox text explicitly states: (a) what data is processed, (b) by which third party (OpenAI), (c) that it is not stored, and (d) that processing occurs outside India.
- This satisfies DPDP Section 6 (free, informed, specific, unconditional consent for processing personal data including biometric/voice data).

### 4c. Data Residency
- OpenAI processes data on servers in the United States. This cross-border transfer is disclosed in the consent notice and Privacy Notice section on the page.
- Future mitigation: Azure Speech (East Asia / Central India regions) or a self-hosted Whisper model (e.g., on an Indian cloud provider) would eliminate cross-border transfer.

### 4d. Retention & Deletion
- Since no data is stored, there is nothing to delete. Retention period: zero.
- Audio processing lifecycle: `POST /api/assess` → Buffer in RAM → OpenAI API call → response → Buffer GC'd.

### 4e. Data Fiduciary Obligations
- No personal data is collected (no name, email, IP is stored).
- Voice recordings may constitute biometric data under DPDP. The consent flow covers this explicitly.
- No data is shared with any party other than OpenAI for the purpose of processing the request.

### 4f. Children's Data
- The app does not collect age information and is not directed at minors. A note recommending parental guidance for under-18 users should be added in a production version.

---

## 5. Trade-offs Made

| Decision | Trade-off |
|---|---|
| Whisper confidence as pronunciation proxy | Simple and cheap, but Whisper is robust to accents — a mispronounced word with correct context may score high. Azure Pronunciation Assessment gives true phoneme-level scores but costs more and requires a reference text. |
| GPT-4o-mini for feedback | Fast and cheap. GPT-4o would produce more nuanced feedback. A fine-tuned model on pronunciation errors would be cheaper at scale. |
| No audio storage | Strong privacy; but means we cannot build a progress tracker or longitudinal improvement curve. |
| Client-side duration check (Web Audio API) | Zero-latency UX; server side validates too via music-metadata, so spoofing is caught. |
| Single-call API (Whisper + GPT in one request) | Simple to reason about; but if Whisper is slow the whole response is delayed. A job-queue approach (submit → poll) would be more resilient. |
| Vercel deployment | Zero-ops, global CDN. Free tier has 10s function timeout — audio analysis reliably takes 15–25s, so Vercel Pro (60s) or Fly.io with no timeout limit is needed for production. |

---

## 6. What I'd Build Next (with one more week)

1. **Azure Speech Pronunciation Assessment** as the primary scorer for true phoneme-level data (accuracy per phoneme, omission/insertion/substitution detection), falling back to Whisper for transcription only.
2. **Progress tracking** — store anonymised (hashed voice fingerprint + scores) in a database so learners can see improvement over time.
3. **Reference text mode** — let users pick a passage or enter their own text; compare pronunciation against the known correct text for a more objective score.
4. **Audio waveform visualiser** with per-word playback segments highlighted — let the learner hear the problem segment in isolation.
5. **Indian-accent calibration** — fine-tune or prompt-engineer the scoring to be fair to Indian English phonology (retroflex consonants, different vowel inventory) rather than penalising it as "wrong".
6. **DPDP-compliant Indian data residency** — deploy processing on an Indian cloud provider (AWS Mumbai, Azure India Central) or run Whisper locally to eliminate cross-border transfer.
