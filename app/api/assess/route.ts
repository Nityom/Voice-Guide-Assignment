import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { calculateScores, buildGPTPrompt, synthesizeWordsFromSegments } from '@/lib/pronunciation';
import type { WhisperWord, WhisperSegment } from '@/lib/pronunciation';
import type { PronunciationResult, AssessError } from '@/types';

export const maxDuration = 60; // Vercel: 60s on Pro, 10s on Hobby — upgrade if needed
export const runtime = 'nodejs';

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB (Whisper API limit)
const MIN_DURATION_S = 28; // 30s with 2s tolerance
const MAX_DURATION_S = 47; // 45s with 2s tolerance

interface GPTFeedback {
  wordFeedback: Array<{ word: string; issue: string; tip: string }>;
  patterns: string[];
  summary: string;
}

export async function POST(
  req: NextRequest
): Promise<NextResponse<PronunciationResult | AssessError>> {
  // ── Guard: API key ───────────────────────────────────────────────────────
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { error: 'Server configuration error: OPENAI_API_KEY is not set.' },
      { status: 500 }
    );
  }

  // Instantiate client inside the handler so build-time static analysis
  // doesn't throw when the env var is absent during `next build`.
  const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    // Supports OpenAI-compatible providers (e.g. aicredits.in) via OPENAI_BASE_URL
    ...(process.env.OPENAI_BASE_URL ? { baseURL: process.env.OPENAI_BASE_URL } : {}),
  });

  // ── Parse multipart form ─────────────────────────────────────────────────
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const audioFile = formData.get('audio') as File | null;
  const clientDuration = parseFloat((formData.get('duration') as string) ?? '0');

  if (!audioFile) {
    return NextResponse.json({ error: 'No audio file provided.' }, { status: 400 });
  }

  // ── File-size guard ──────────────────────────────────────────────────────
  if (audioFile.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: `File too large. Maximum allowed size is 25 MB.` },
      { status: 400 }
    );
  }

  // ── Read buffer once (reused for metadata + Whisper) ────────────────────
  const audioBuffer = Buffer.from(await audioFile.arrayBuffer());

  // ── Server-side duration validation via music-metadata ──────────────────
  let duration = clientDuration;
  try {
    const { parseBuffer } = await import('music-metadata');
    const meta = await parseBuffer(audioBuffer, { mimeType: audioFile.type });
    if (meta.format.duration && meta.format.duration > 0) {
      duration = meta.format.duration;
    }
  } catch {
    // Non-fatal: fall back to client-provided duration
  }

  if (duration < MIN_DURATION_S || duration > MAX_DURATION_S) {
    return NextResponse.json(
      {
        error: `Recording must be 30–45 seconds long. Detected: ${Math.round(duration)}s. Please trim or re-record.`,
      },
      { status: 400 }
    );
  }

  // ── Build a File object for the Whisper API ──────────────────────────────
  const ext = (audioFile.name.split('.').pop() ?? 'mp3').toLowerCase();
  const mimeType = audioFile.type || 'audio/mpeg';
  const whisperFile = new File([audioBuffer], `audio.${ext}`, { type: mimeType });

  // ── Step 1: Whisper transcription with word-level timestamps ─────────────
  let transcription: {
    text: string;
    words?: WhisperWord[];
    segments?: WhisperSegment[];
  };
  try {
    transcription = (await openai.audio.transcriptions.create({
      file: whisperFile,
      model: 'whisper-1',
      response_format: 'verbose_json',
      timestamp_granularities: ['word', 'segment'],
      language: 'en',
    })) as typeof transcription;
  } catch (err) {
    if (err instanceof OpenAI.APIError) {
      return NextResponse.json(
        { error: `Transcription failed: ${err.message}` },
        { status: err.status ?? 500 }
      );
    }
    throw err;
  }

  const rawWords: WhisperWord[] = (transcription.words ?? []) as WhisperWord[];
  const segments: WhisperSegment[] = (transcription.segments ?? []) as WhisperSegment[];

  const transcriptText = transcription.text?.trim() ?? '';
  if (transcriptText.split(/\s+/).filter(Boolean).length < 5) {
    return NextResponse.json(
      {
        error:
          'Not enough speech detected. Please ensure the recording contains clear English speech.',
      },
      { status: 400 }
    );
  }

  // Proxy APIs (e.g. aicredits.in) may omit word-level timestamps.
  // Fall back to synthesising per-word entries from segment data.
  const words: WhisperWord[] =
    rawWords.length >= 5
      ? rawWords
      : synthesizeWordsFromSegments(transcriptText, segments, duration);

  // ── Step 2: Calculate pronunciation scores ───────────────────────────────
  const scores = calculateScores(words, segments, duration);

  // ── Step 3: GPT-4o-mini for human-readable feedback ──────────────────────
  const lowConfWords = words
    .filter(w => w.probability < 0.80)
    .map(w => ({ word: w.word.trim(), probability: w.probability }))
    .slice(0, 20); // cap to avoid token explosion

  const prompt = buildGPTPrompt(transcription.text, lowConfWords, scores.wordsPerMinute);

  let feedback: GPTFeedback = { wordFeedback: [], patterns: [], summary: '' };
  try {
    const gptRes = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content:
            'You are an expert English pronunciation coach. Respond ONLY with valid JSON that matches the requested schema exactly.',
        },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      max_tokens: 1200,
      temperature: 0.3,
    });
    const raw = gptRes.choices[0]?.message?.content ?? '{}';
    feedback = JSON.parse(raw) as GPTFeedback;
  } catch {
    feedback.summary =
      'Analysis complete. Review the highlighted words in the transcript for areas to improve.';
  }

  // ── Merge GPT word feedback into word scores ─────────────────────────────
  const feedbackMap = new Map<string, { issue: string; tip: string }>();
  for (const fb of feedback.wordFeedback ?? []) {
    const key = fb.word.toLowerCase().replace(/[^a-z']/g, '');
    feedbackMap.set(key, { issue: fb.issue, tip: fb.tip });
  }

  const mergedWords = scores.wordScores.map(w => {
    const key = w.word.toLowerCase().replace(/[^a-z']/g, '');
    const fb = feedbackMap.get(key);
    return { ...w, issue: fb?.issue, tip: fb?.tip };
  });

  // ── Compose final result ─────────────────────────────────────────────────
  const result: PronunciationResult = {
    transcript: transcription.text.trim(),
    overallScore: scores.overallScore,
    accuracyScore: scores.accuracyScore,
    fluencyScore: scores.fluencyScore,
    consistencyScore: scores.consistencyScore,
    wordsPerMinute: scores.wordsPerMinute,
    durationSeconds: Math.round(duration),
    words: mergedWords,
    lowConfidenceWords: lowConfWords.map(w => w.word),
    patterns: feedback.patterns ?? [],
    summary: feedback.summary || 'Analysis complete.',
  };

  return NextResponse.json(result);
}
