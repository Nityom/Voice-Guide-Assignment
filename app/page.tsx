'use client';

import { useState } from 'react';
import AudioUploader from '@/components/AudioUploader';
import ResultsDisplay from '@/components/ResultsDisplay';
import LoadingState from '@/components/LoadingState';
import type { PronunciationResult, AssessError } from '@/types';
import { Mic2, GitFork } from 'lucide-react';

type AppState = 'idle' | 'loading' | 'result' | 'error';

export default function Home() {
  const [appState, setAppState] = useState<AppState>('idle');
  const [result, setResult] = useState<PronunciationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAnalyze = async (file: File, duration: number) => {
    setAppState('loading');
    setErrorMsg(null);

    const formData = new FormData();
    formData.append('audio', file);
    formData.append('duration', String(duration));

    try {
      const res = await fetch('/api/assess', { method: 'POST', body: formData });
      const data: PronunciationResult | AssessError = await res.json();

      if (!res.ok || 'error' in data) {
        setErrorMsg((data as AssessError).error ?? 'Analysis failed. Please try again.');
        setAppState('error');
        return;
      }

      setResult(data as PronunciationResult);
      setAppState('result');
    } catch {
      setErrorMsg('Network error. Please check your connection and try again.');
      setAppState('error');
    }
  };

  const handleReset = () => {
    setAppState('idle');
    setResult(null);
    setErrorMsg(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
          <div className="rounded-xl bg-indigo-600 p-2">
            <Mic2 className="h-5 w-5 text-white" />
          </div>
          <div className="flex-1">
            <h1 className="text-base font-bold text-slate-900 leading-tight">PronounceAI</h1>
            <p className="text-xs text-slate-500 leading-tight">English Pronunciation Assessment</p>
          </div>
          <a
            href="https://github.com/Nityom/Voice-Guide-Assignment"
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-400 hover:text-slate-700 transition-colors"
            aria-label="GitHub"
          >
            <GitFork className="h-5 w-5" />
          </a>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10">
        {(appState === 'idle' || appState === 'error') && (
          <div className="space-y-8">
            {/* Hero */}
            <div className="text-center space-y-3">
              <h2 className="text-3xl font-bold text-slate-900">
                How clearly do you speak English?
              </h2>
              <p className="text-slate-600 max-w-xl mx-auto leading-relaxed">
                Upload a 30&ndash;45 second English recording and get an instant AI-powered
                pronunciation score with word-by-word analysis.
              </p>
            </div>

            {/* How it works */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { num: '1', title: 'Upload', desc: 'Drop a 30\u201345 s audio file (MP3, M4A, WAV)' },
                { num: '2', title: 'Analyze', desc: 'Whisper transcribes; GPT-4o-mini coaches' },
                { num: '3', title: 'Improve', desc: 'See scores, mistakes, and actionable tips' },
              ].map(step => (
                <div
                  key={step.num}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex gap-4 items-start shadow-sm"
                >
                  <span className="rounded-full bg-indigo-600 text-white text-sm font-bold h-7 w-7 flex items-center justify-center flex-shrink-0">
                    {step.num}
                  </span>
                  <div>
                    <p className="font-semibold text-slate-800">{step.title}</p>
                    <p className="text-sm text-slate-500 mt-0.5">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Error banner */}
            {appState === 'error' && errorMsg && (
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-rose-700 text-sm">
                <strong>Error:</strong> {errorMsg}
              </div>
            )}

            {/* Upload card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
              <AudioUploader onAnalyze={handleAnalyze} isLoading={false} />
            </div>

            {/* Privacy notice */}
            <div
              id="privacy"
              className="bg-slate-100 rounded-2xl p-6 text-sm text-slate-600 space-y-3"
            >
              <p className="font-semibold text-slate-800">Privacy Notice &mdash; DPDP Act 2023</p>
              <p>
                Your voice recording is transmitted to OpenAI&apos;s Whisper and GPT-4o-mini APIs
                solely to generate the pronunciation report.{' '}
                <strong className="text-slate-700">
                  It is not stored on our servers or any database.
                </strong>{' '}
                Audio is deleted immediately after the API response is received.
              </p>
              <p>
                OpenAI processes data on servers in the United States. By submitting a recording you
                acknowledge cross-border transfer outside India under the Digital Personal Data
                Protection Act 2023. No personally identifiable information is collected. No cookies
                or analytics are used. You may withdraw consent at any time by not submitting the
                form.
              </p>
            </div>
          </div>
        )}

        {appState === 'loading' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
            <LoadingState />
          </div>
        )}

        {appState === 'result' && result && (
          <ResultsDisplay result={result} onReset={handleReset} />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-4">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 flex flex-wrap gap-2 items-center justify-between text-xs text-slate-400">
          <span>PronounceAI &copy; {new Date().getFullYear()}</span>
          <span>Powered by OpenAI Whisper + GPT-4o-mini</span>
        </div>
      </footer>
    </div>
  );
}
