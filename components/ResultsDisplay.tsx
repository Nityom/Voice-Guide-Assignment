'use client';

import { useState } from 'react';
import ScoreGauge from './ScoreGauge';
import type { PronunciationResult, WordScore } from '@/types';
import { RotateCcw, TrendingUp, MessageSquare, AlertTriangle } from 'lucide-react';

interface ResultsDisplayProps {
  result: PronunciationResult;
  onReset: () => void;
}

function wordBg(score: number): string {
  if (score >= 85) return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (score >= 70) return 'bg-amber-100 text-amber-800 border-amber-200';
  if (score >= 50) return 'bg-orange-100 text-orange-800 border-orange-200';
  return 'bg-rose-100 text-rose-800 border-rose-200 underline decoration-wavy decoration-rose-400';
}

export default function ResultsDisplay({ result, onReset }: ResultsDisplayProps) {
  const [selectedWord, setSelectedWord] = useState<WordScore | null>(null);

  return (
    <div className="space-y-6">
      {/* ── Score overview ───────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <h2 className="text-lg font-semibold text-slate-800 mb-6">Overall Assessment</h2>

        <div className="flex flex-wrap items-center justify-center gap-8 md:gap-14">
          {/* Large overall gauge */}
          <ScoreGauge score={result.overallScore} label="Overall Score" size="lg" />

          {/* Sub-scores */}
          <div className="grid grid-cols-3 gap-6">
            <ScoreGauge score={result.accuracyScore} label="Accuracy" size="sm" />
            <ScoreGauge score={result.fluencyScore} label="Fluency" size="sm" />
            <ScoreGauge score={result.consistencyScore} label="Consistency" size="sm" />
          </div>
        </div>

        {/* Stats row */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <StatCard label="Speaking Rate" value={`${result.wordsPerMinute} WPM`} note="ideal: 120–160" />
          <StatCard label="Duration" value={`${result.durationSeconds}s`} />
          <StatCard label="Words Analyzed" value={`${result.words.length}`} className="col-span-2 sm:col-span-1" />
        </div>
      </div>

      {/* ── Coach summary ────────────────────────────────────────────────── */}
      {result.summary && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-5 flex gap-3">
          <MessageSquare className="h-5 w-5 text-indigo-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-indigo-700 mb-1">Coach&apos;s Feedback</p>
            <p className="text-slate-700 text-sm leading-relaxed">{result.summary}</p>
          </div>
        </div>
      )}

      {/* ── Transcript ───────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <h2 className="text-lg font-semibold text-slate-800">Word-by-Word Analysis</h2>
          <div className="flex items-center gap-3 ml-auto text-xs text-slate-500">
            <LegendDot color="bg-emerald-200" label="Clear (≥85)" />
            <LegendDot color="bg-amber-200" label="Fair (70–84)" />
            <LegendDot color="bg-rose-200" label="Needs work (&lt;70)" />
          </div>
        </div>

        <p className="text-xs text-slate-400 mb-4">
          Click a highlighted word to see pronunciation feedback.
        </p>

        <div className="leading-loose">
          {result.words.map((w, i) => (
            <span key={i}>
              <button
                type="button"
                onClick={() =>
                  w.issue ? setSelectedWord(prev => (prev?.start === w.start ? null : w)) : undefined
                }
                className={[
                  'inline px-1 py-0.5 rounded border text-sm font-medium mx-px transition-all',
                  wordBg(w.score),
                  w.issue ? 'cursor-pointer hover:opacity-75 hover:shadow-sm' : 'cursor-default',
                  selectedWord?.start === w.start ? 'ring-2 ring-offset-1 ring-indigo-400' : '',
                ].join(' ')}
                title={`Score: ${w.score}/100${w.issue ? ` · ${w.issue}` : ''}`}
                aria-label={`Word: ${w.word.trim()}, score: ${w.score} out of 100${w.issue ? `, issue: ${w.issue}` : ''}`}
              >
                {w.word.trim()}
              </button>{' '}
            </span>
          ))}
        </div>
      </div>

      {/* ── Word detail panel ────────────────────────────────────────────── */}
      {selectedWord && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 animate-in fade-in duration-200">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0" />
              <h3 className="font-semibold text-amber-900">
                &ldquo;{selectedWord.word.trim()}&rdquo;
                <span className="ml-2 text-sm font-normal text-amber-700">
                  Score: {selectedWord.score}/100
                </span>
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setSelectedWord(null)}
              className="text-amber-400 hover:text-amber-700 transition-colors text-lg leading-none"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
          <dl className="space-y-2 pl-7 text-sm text-slate-700">
            {selectedWord.issue && (
              <div>
                <dt className="font-semibold text-slate-600 inline">Issue: </dt>
                <dd className="inline">{selectedWord.issue}</dd>
              </div>
            )}
            {selectedWord.tip && (
              <div>
                <dt className="font-semibold text-slate-600 inline">Tip: </dt>
                <dd className="inline">{selectedWord.tip}</dd>
              </div>
            )}
          </dl>
        </div>
      )}

      {/* ── Pronunciation patterns ───────────────────────────────────────── */}
      {result.patterns.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-semibold text-slate-800">Observed Patterns</h2>
          </div>
          <ul className="space-y-2">
            {result.patterns.map((p, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                <span className="text-indigo-400 font-bold mt-0.5 flex-shrink-0">→</span>
                {p}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Focus words ──────────────────────────────────────────────────── */}
      {result.lowConfidenceWords.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <h2 className="text-lg font-semibold text-slate-800 mb-2">Focus Words</h2>
          <p className="text-sm text-slate-500 mb-4">
            Practice these words individually — they had the lowest recognition confidence.
          </p>
          <div className="flex flex-wrap gap-2">
            {result.lowConfidenceWords.map((w, i) => (
              <span
                key={i}
                className="px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-sm font-medium border border-rose-200"
              >
                {w}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ── Reset button ─────────────────────────────────────────────────── */}
      <div className="flex justify-center pt-2">
        <button
          type="button"
          onClick={onReset}
          className="flex items-center gap-2 py-3 px-8 rounded-xl border-2 border-slate-300 text-slate-600 font-medium hover:border-indigo-400 hover:text-indigo-600 transition-all"
        >
          <RotateCcw className="h-4 w-4" />
          Analyze Another Recording
        </button>
      </div>
    </div>
  );
}

// ── Small helper components ──────────────────────────────────────────────────

function StatCard({
  label,
  value,
  note,
  className = '',
}: {
  label: string;
  value: string;
  note?: string;
  className?: string;
}) {
  return (
    <div className={`rounded-xl bg-slate-50 border border-slate-100 p-3 text-center ${className}`}>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-semibold text-slate-800 mt-0.5">{value}</p>
      {note && <p className="text-xs text-slate-400 mt-0.5">{note}</p>}
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`inline-block h-3 w-3 rounded ${color} border border-slate-200`} />
      {label}
    </span>
  );
}
