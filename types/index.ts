export interface WordScore {
  word: string;
  start: number;
  end: number;
  probability: number;
  score: number; // 0–100 derived from probability
  issue?: string;
  tip?: string;
}

export interface PronunciationResult {
  transcript: string;
  overallScore: number;     // 0–100 weighted composite
  accuracyScore: number;    // 0–100 word recognition accuracy
  fluencyScore: number;     // 0–100 based on speech rate + pauses
  consistencyScore: number; // 0–100 inverse of score variance
  wordsPerMinute: number;
  durationSeconds: number;
  words: WordScore[];
  lowConfidenceWords: string[];
  patterns: string[];
  summary: string;
}

export interface AssessError {
  error: string;
}
