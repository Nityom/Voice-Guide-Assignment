// Whisper API types (probability is present in verbose_json but not always in SDK types)
export interface WhisperWord {
  word: string;
  start: number;
  end: number;
  probability: number;
}

export interface WhisperSegment {
  text: string;
  start: number;
  end: number;
  no_speech_prob?: number;
  avg_logprob?: number;
}

export interface ScoringResult {
  overallScore: number;
  accuracyScore: number;
  fluencyScore: number;
  consistencyScore: number;
  wordsPerMinute: number;
  wordScores: Array<{
    word: string;
    start: number;
    end: number;
    probability: number;
    score: number;
  }>;
}

/**
 * Calculate pronunciation scores from Whisper word-level output.
 *
 * Accuracy  (60%) – weighted average of per-word recognition probability.
 *                    Longer words receive higher weight (harder to pronounce clearly).
 * Fluency   (25%) – speech rate (WPM) penalty + long-pause penalty.
 * Consistency (15%) – inverse of coefficient of variation across word scores.
 */
export function calculateScores(
  words: WhisperWord[],
  _segments: WhisperSegment[],
  audioDuration: number
): ScoringResult {
  if (words.length === 0) {
    return {
      overallScore: 0,
      accuracyScore: 0,
      fluencyScore: 0,
      consistencyScore: 0,
      wordsPerMinute: 0,
      wordScores: [],
    };
  }

  // ── Word scores ─────────────────────────────────────────────────────────────
  const wordScores = words.map(w => ({
    word: w.word,
    start: w.start,
    end: w.end,
    probability: w.probability,
    score: Math.round(Math.max(0, Math.min(100, w.probability * 100))),
  }));

  // ── Accuracy ────────────────────────────────────────────────────────────────
  let weightedSum = 0;
  let totalWeight = 0;
  for (const w of wordScores) {
    const weight = Math.max(1, w.word.trim().length / 3);
    weightedSum += w.score * weight;
    totalWeight += weight;
  }
  const accuracyScore = Math.round(weightedSum / totalWeight);

  // ── Fluency ─────────────────────────────────────────────────────────────────
  const wpm = audioDuration > 0 ? Math.round((words.length / audioDuration) * 60) : 0;
  let fluencyScore = 100;

  // Speech-rate penalty (ideal: 120–160 WPM)
  if (wpm < 70)       fluencyScore -= 35;
  else if (wpm < 100) fluencyScore -= 20;
  else if (wpm < 120) fluencyScore -= 8;
  else if (wpm > 220) fluencyScore -= 30;
  else if (wpm > 180) fluencyScore -= 15;
  else if (wpm > 160) fluencyScore -= 5;

  // Pause penalties
  for (let i = 1; i < words.length; i++) {
    const gap = words[i].start - words[i - 1].end;
    if (gap > 1.5)      fluencyScore -= 6;
    else if (gap > 0.8) fluencyScore -= 2;
  }
  fluencyScore = Math.max(0, Math.min(100, fluencyScore));

  // ── Consistency ─────────────────────────────────────────────────────────────
  const scores = wordScores.map(w => w.score);
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const variance =
    scores.reduce((sum, s) => sum + Math.pow(s - mean, 2), 0) / scores.length;
  const stdDev = Math.sqrt(variance);
  const cv = mean > 0 ? stdDev / mean : 1;
  // cv=0 → 100, cv=0.5 → 0
  const consistencyScore = Math.round(Math.max(0, Math.min(100, (1 - cv * 2) * 100)));

  // ── Overall ─────────────────────────────────────────────────────────────────
  const overallScore = Math.round(
    accuracyScore * 0.60 +
    fluencyScore  * 0.25 +
    consistencyScore * 0.15
  );

  return {
    overallScore,
    accuracyScore,
    fluencyScore,
    consistencyScore,
    wordsPerMinute: wpm,
    wordScores,
  };
}

/**
 * Synthesize word-level entries when the STT provider does not return
 * word-level timestamps (e.g. proxy APIs that strip timestamp_granularities).
 *
 * Uses segment avg_logprob as the confidence proxy when available;
 * otherwise assigns a conservative default of 0.82.
 */
export function synthesizeWordsFromSegments(
  text: string,
  segments: WhisperSegment[],
  totalDuration: number
): WhisperWord[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  // No segment data — distribute evenly with a neutral probability
  if (segments.length === 0) {
    const wordDur = totalDuration / tokens.length;
    return tokens.map((word, i) => ({
      word,
      start: i * wordDur,
      end: (i + 1) * wordDur,
      probability: 0.82,
    }));
  }

  // Use segment boundaries + avg_logprob as per-word probability
  const result: WhisperWord[] = [];
  let tokenIdx = 0;

  for (const seg of segments) {
    const segTokens = seg.text.trim().split(/\s+/).filter(Boolean);
    const count = Math.max(segTokens.length, 1);
    // avg_logprob is typically negative; exp() maps it to (0,1]
    const prob =
      seg.avg_logprob != null
        ? Math.min(1, Math.max(0, Math.exp(seg.avg_logprob)))
        : 0.82;
    const wordDur = (seg.end - seg.start) / count;

    for (let i = 0; i < count && tokenIdx < tokens.length; i++, tokenIdx++) {
      result.push({
        word: tokens[tokenIdx],
        start: seg.start + i * wordDur,
        end: seg.start + (i + 1) * wordDur,
        probability: prob,
      });
    }
  }

  // Spill any remaining tokens after the last segment
  const lastEnd = segments[segments.length - 1]?.end ?? totalDuration;
  while (tokenIdx < tokens.length) {
    result.push({
      word: tokens[tokenIdx],
      start: lastEnd,
      end: totalDuration,
      probability: 0.82,
    });
    tokenIdx++;
  }

  return result;
}

/**
 * Build the GPT-4o-mini prompt for human-readable pronunciation feedback.
 */
export function buildGPTPrompt(
  transcript: string,
  lowConfidenceWords: Array<{ word: string; probability: number }>,
  wpm: number
): string {
  const wordList =
    lowConfidenceWords.length > 0
      ? lowConfidenceWords
          .map(w => `"${w.word.trim()}" (confidence: ${Math.round(w.probability * 100)}%)`)
          .join(', ')
      : 'none';

  return `
You are an expert English pronunciation coach. A learner's speech was transcribed using Whisper.

Full transcript: "${transcript}"

Words where Whisper had LOW recognition confidence (likely mispronounced or unclear):
${wordList}

Speaking rate: ${wpm} WPM (ideal range for clear English speech: 120–160 WPM)

Respond ONLY with a JSON object matching this exact schema:
{
  "wordFeedback": [
    {
      "word": "<exact word from the low-confidence list>",
      "issue": "<≤12 words: describe the likely pronunciation problem>",
      "tip": "<≤15 words: specific, actionable improvement tip>"
    }
  ],
  "patterns": [
    "<pattern 1 observed across multiple words — max 20 words>",
    "<pattern 2>"
  ],
  "summary": "<2–3 sentence overall assessment and top priority for the learner>"
}

Only include words from the low-confidence list in wordFeedback. If there are none, set wordFeedback to [].
`.trim();
}
