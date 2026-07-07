export default function LoadingState() {
  const steps = [
    { label: 'Transcribing with OpenAI Whisper', color: 'bg-emerald-400', delay: '0s' },
    { label: 'Scoring word-level accuracy', color: 'bg-amber-400', delay: '0.4s' },
    { label: 'Generating coach feedback', color: 'bg-indigo-400', delay: '0.8s' },
  ];

  return (
    <div className="flex flex-col items-center gap-8 py-12 select-none">
      {/* Spinner */}
      <div className="relative h-16 w-16">
        <div className="absolute inset-0 rounded-full border-4 border-indigo-100" />
        <div className="absolute inset-0 rounded-full border-4 border-t-indigo-600 animate-spin" />
      </div>

      {/* Heading */}
      <div className="text-center space-y-1">
        <p className="text-base font-semibold text-slate-800">Analyzing your pronunciation…</p>
        <p className="text-sm text-slate-500">This usually takes 15–20 seconds</p>
      </div>

      {/* Step indicators */}
      <ul className="space-y-3">
        {steps.map(step => (
          <li key={step.label} className="flex items-center gap-3 text-sm text-slate-500">
            <span
              className={`h-2.5 w-2.5 rounded-full ${step.color} animate-pulse flex-shrink-0`}
              style={{ animationDelay: step.delay }}
            />
            {step.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
