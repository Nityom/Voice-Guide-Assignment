'use client';

import { useState, useRef, useCallback } from 'react';
import { Upload, Mic, AlertCircle, CheckCircle, X } from 'lucide-react';

interface AudioUploaderProps {
  onAnalyze: (file: File, duration: number) => void;
  isLoading: boolean;
}

const MIN_DURATION = 30;
const MAX_DURATION = 45;
const TOLERANCE = 2;
const MAX_FILE_MB = 25;

export default function AudioUploader({ onAnalyze, isLoading }: AudioUploaderProps) {
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [durationError, setDurationError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [consent, setConsent] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  const processFile = useCallback(async (f: File) => {
    // Revoke old object URL to free memory
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    setFile(null);
    setDuration(null);
    setDurationError(null);

    if (f.size > MAX_FILE_MB * 1024 * 1024) {
      setDurationError(`File too large. Max ${MAX_FILE_MB} MB.`);
      return;
    }

    try {
      const arrayBuffer = await f.arrayBuffer();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const AudioCtx = window.AudioContext ?? (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      await ctx.close();
      const d = audioBuffer.duration;

      if (d < MIN_DURATION - TOLERANCE || d > MAX_DURATION + TOLERANCE) {
        setDurationError(
          `Recording must be ${MIN_DURATION}–${MAX_DURATION} seconds. Detected: ${d.toFixed(1)}s.`
        );
        return;
      }

      const url = URL.createObjectURL(f);
      objectUrlRef.current = url;
      if (audioRef.current) audioRef.current.src = url;
      setFile(f);
      setDuration(d);
    } catch {
      setDurationError(
        'Could not read audio file. Please try MP3, M4A, or WAV format.'
      );
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const f = e.dataTransfer.files[0];
      if (f) processFile(f);
    },
    [processFile]
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      if (f) processFile(f);
    },
    [processFile]
  );

  const handleRemove = () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
    setFile(null);
    setDuration(null);
    setDurationError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const durationOk =
    duration !== null &&
    duration >= MIN_DURATION - TOLERANCE &&
    duration <= MAX_DURATION + TOLERANCE;

  const canSubmit = file && durationOk && consent && !isLoading;

  return (
    <div className="space-y-5">
      {/* ── Drop zone ──────────────────────────────────────────────────────── */}
      <div
        onDragOver={e => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => !file && inputRef.current?.click()}
        className={[
          'relative border-2 border-dashed rounded-2xl p-10 text-center transition-all',
          isDragging
            ? 'border-indigo-400 bg-indigo-50'
            : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50',
          !file ? 'cursor-pointer' : '',
        ].join(' ')}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".mp3,.m4a,.wav,.webm,.ogg,.aac,audio/*"
          onChange={handleChange}
          className="hidden"
        />

        {file ? (
          <div className="space-y-3">
            <div className="flex items-center justify-center gap-2 text-emerald-600">
              <CheckCircle className="h-6 w-6 flex-shrink-0" />
              <span className="font-medium truncate max-w-xs">{file.name}</span>
            </div>
            <p className="text-sm text-slate-500">
              Duration: <strong>{duration?.toFixed(1)}s</strong> &middot;{' '}
              {(file.size / 1024 / 1024).toFixed(2)} MB
            </p>
            <audio
              ref={audioRef}
              controls
              className="mx-auto mt-2 max-w-xs w-full"
            />
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                handleRemove();
              }}
              className="flex items-center gap-1 mx-auto text-sm text-slate-400 hover:text-rose-500 transition-colors"
            >
              <X className="h-4 w-4" />
              Remove file
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex justify-center">
              <div className="rounded-full bg-indigo-100 p-4">
                <Upload className="h-8 w-8 text-indigo-600" />
              </div>
            </div>
            <div>
              <p className="text-base font-medium text-slate-700">
                Drop your audio file here
              </p>
              <p className="text-sm text-slate-500 mt-1">or click to browse</p>
            </div>
            <p className="text-xs text-slate-400">
              MP3, M4A, WAV, WebM &middot; 30–45 seconds &middot; Max 25 MB
            </p>
          </div>
        )}
      </div>

      {/* ── Duration error ─────────────────────────────────────────────────── */}
      {durationError && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-4">
          <AlertCircle className="h-5 w-5 text-rose-500 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-rose-700">{durationError}</p>
        </div>
      )}

      {/* ── Consent checkbox ───────────────────────────────────────────────── */}
      {file && durationOk && (
        <label className="flex items-start gap-3 cursor-pointer select-none rounded-xl bg-slate-50 border border-slate-200 p-4">
          <input
            type="checkbox"
            checked={consent}
            onChange={e => setConsent(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 flex-shrink-0"
          />
          <span className="text-sm text-slate-600 leading-relaxed">
            I consent to my voice recording being processed by OpenAI&apos;s Whisper and GPT-4o-mini
            APIs for pronunciation analysis. The audio is{' '}
            <strong className="text-slate-700">not stored</strong> after processing and is deleted
            immediately. Data is processed on servers outside India.{' '}
            <a href="#privacy" className="text-indigo-600 underline hover:text-indigo-800">
              See Privacy Notice.
            </a>
          </span>
        </label>
      )}

      {/* ── Submit button ──────────────────────────────────────────────────── */}
      <button
        type="button"
        onClick={() => file && duration !== null && onAnalyze(file, duration)}
        disabled={!canSubmit}
        className={[
          'w-full py-3 px-6 rounded-xl font-semibold text-base transition-all flex items-center justify-center gap-2',
          canSubmit
            ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md hover:shadow-lg active:scale-[0.98]'
            : 'bg-slate-200 text-slate-400 cursor-not-allowed',
        ].join(' ')}
      >
        <Mic className="h-5 w-5" />
        {isLoading ? 'Analyzing…' : 'Analyze Pronunciation'}
      </button>
    </div>
  );
}
