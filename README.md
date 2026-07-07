# PronounceAI

An AI-powered English pronunciation assessment web app. Upload a 30–45 second recording, get an instant score, and see exactly which words need work — with actionable coaching tips.

**Live demo:** https://voiceechecker.netlify.app

---

## Features

- **Upload** MP3, M4A, WAV, or WebM audio (30–45 seconds enforced client- and server-side)
- **Overall score** (0–100) composed of Accuracy, Fluency, and Consistency sub-scores
- **Word-by-word transcript** colour-coded by confidence — click any flagged word for a specific tip
- **Coach feedback** — patterns observed across the recording and a 2-sentence summary
- **DPDP-compliant** — audio is never stored; explicit consent before processing; cross-border transfer disclosed

---

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 14 (App Router) + TypeScript |
| Styling | Tailwind CSS |
| STT | OpenAI Whisper (`whisper-1`) via `verbose_json` |
| Coaching | OpenAI GPT-4o-mini (structured JSON output) |
| API provider | [aicredits.in](https://aicredits.in) (OpenAI-compatible, INR billing) |
| Deployment | Vercel |

---

## Getting Started

### 1. Clone and install

```bash
git clone <your-repo-url>
cd assignment
npm install
```

### 2. Set up environment variables

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```env
# Standard OpenAI
OPENAI_API_KEY=sk-...

# OR aicredits.in (OpenAI-compatible, INR billing, no foreign card)
OPENAI_API_KEY=sk-live-...
OPENAI_BASE_URL=https://api.aicredits.in/v1
```

### 3. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Project Structure

```
app/
  api/assess/route.ts   # POST handler: Whisper → scoring → GPT-4o-mini
  page.tsx              # Main page (upload → loading → results)
  layout.tsx
components/
  AudioUploader.tsx     # Drag-drop upload with Web Audio duration check
  ResultsDisplay.tsx    # Score gauges + highlighted transcript
  ScoreGauge.tsx        # Animated SVG circle gauge
  LoadingState.tsx      # Step-by-step loading indicator
lib/
  pronunciation.ts      # Scoring algorithm + GPT prompt builder
types/
  index.ts              # Shared TypeScript interfaces
ARCHITECTURE.md         # System design, scoring, DPDP compliance, trade-offs
```

---

## Scoring

| Component | Weight | Signal |
|---|---|---|
| Accuracy | 60% | Whisper word recognition probability (or segment `avg_logprob`) |
| Fluency | 25% | Speech rate (WPM) + pause distribution |
| Consistency | 15% | Inverse of coefficient of variation across word scores |

**Score tiers:** Excellent (85+) · Good (70–84) · Developing (55–69) · Needs Practice (40–54) · Beginning (<40)

---

## Deploying to Vercel

```bash
npm run build   # verify locally first
```

Then push to GitHub and import the repo on [vercel.com](https://vercel.com).

Add these environment variables in the Vercel dashboard:

| Variable | Value |
|---|---|
| `OPENAI_API_KEY` | your key |
| `OPENAI_BASE_URL` | `https://api.aicredits.in/v1` _(if using aicredits.in)_ |

> **Note:** The `/api/assess` route needs ~20–30 s to complete. Set the Vercel function timeout to 60 s (requires Pro plan) or deploy to a platform with no timeout limit (Fly.io, Render, Railway).

---

## Privacy & DPDP Compliance

- Audio is processed **in memory only** — never written to disk or a database
- Deleted immediately after the API response is returned
- Explicit consent checkbox before any data is sent
- Cross-border transfer to OpenAI (US servers) disclosed on the page
- No cookies, no analytics, no PII collected

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full compliance section.
