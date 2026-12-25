'use client';

/**
 * The spoken half of the hardest question on the form.
 *
 * "Юу хийдэг вэ, яаж орлого олдог вэ" is the question an economist most
 * needs answered properly and the one a buyer is least likely to type out
 * on a phone. So it is asked out loud, one short question at a time, and
 * what comes back is read to them before anything is kept.
 *
 * The buyer is always in charge of the words. The assistant tidies and
 * notices what is missing; it never adds a fact, and nothing reaches the
 * form until the person has read it and pressed accept. They can stop at
 * any point, and they can always type instead.
 */

import { useEffect, useRef, useState } from 'react';
import { composeVoice, transcribeVoice } from '@/lib/api';
import { canRecord, startRecording, MAX_SECONDS, type Recorder } from '@/lib/voice';
import { t } from '@/lib/labels';

type Turn = { question: string; answer: string };
type Phase = 'asking' | 'recording' | 'working' | 'review';

export default function VoiceInterview({
  onAccept,
  onClose,
}: {
  onAccept: (text: string) => void;
  onClose: () => void;
}) {
  const v = t.credit.voice;
  const [phase, setPhase] = useState<Phase>('asking');
  const [question, setQuestion] = useState(v.first);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [summary, setSummary] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<Recorder | null>(null);

  // Let go of the microphone if the panel closes mid-recording.
  useEffect(() => () => rec.current?.cancel(), []);

  useEffect(() => {
    if (phase !== 'recording') return;
    setSeconds(0);
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  const begin = async () => {
    setError('');
    try {
      rec.current = await startRecording(() => void finish());
      setPhase('recording');
    } catch {
      setError(v.noMic);
    }
  };

  const finish = async () => {
    const r = rec.current;
    rec.current = null;
    if (!r) return;
    setPhase('working');
    setNote(v.converting);

    const wav = await r.stop();
    if (!wav) {
      setError(v.nothingHeard);
      setPhase('asking');
      return;
    }

    const said = await transcribeVoice(wav);
    if (!said.ok) {
      setError(said.message);
      setPhase('asking');
      return;
    }

    const next = [...turns, { question, answer: said.text }];
    setTurns(next);
    setNote(v.thinking);

    try {
      const out = await composeVoice(next);
      setSummary(out.summary);
      if (out.question && next.length < 4) {
        setQuestion(out.question);
        setPhase('asking');
      } else {
        setPhase('review');
      }
    } catch {
      // The model is a convenience; their own words are the substance.
      setSummary(next.map((x) => x.answer).join(' '));
      setPhase('review');
    } finally {
      setNote('');
    }
  };

  /** "Энэ хэсгийг дуусгах" — stop answering and read back what there is. */
  const wrapUp = async () => {
    if (!turns.length) return;
    setPhase('working');
    setNote(v.thinking);
    try {
      const out = await composeVoice(turns);
      setSummary(out.summary);
    } catch {
      setSummary(turns.map((x) => x.answer).join(' '));
    } finally {
      setNote('');
      setPhase('review');
    }
  };

  if (!canRecord()) {
    return (
      <div className="rounded-xl border border-line bg-surface p-4 text-sm text-gray-600">
        {v.unsupported}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-brand/30 bg-brand-tint p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-bold text-brand-ink">{v.title}</p>
        <button type="button" className="text-xs text-gray-500 underline" onClick={onClose}>
          {v.close}
        </button>
      </div>

      {phase !== 'review' && (
        <p className="mt-3 text-sm leading-relaxed text-ink">{question}</p>
      )}

      {turns.length > 0 && phase !== 'review' && (
        <p className="mt-2 text-xs text-gray-500">{v.answered(turns.length)}</p>
      )}

      {phase === 'asking' && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={begin}>
            {turns.length ? v.answerMore : v.answer}
          </button>
          {turns.length > 0 && (
            <button type="button" className="btn-outline" onClick={wrapUp}>
              {v.done}
            </button>
          )}
        </div>
      )}

      {phase === 'recording' && (
        <div className="mt-4">
          <div className="flex items-center gap-2 text-sm font-medium text-red-600">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />
            {v.listening} {seconds}/{MAX_SECONDS}
          </div>
          <button type="button" className="btn-primary mt-3" onClick={() => void finish()}>
            {v.stop}
          </button>
        </div>
      )}

      {phase === 'working' && <p className="mt-4 text-sm text-gray-600">{note}</p>}

      {phase === 'review' && (
        <div className="mt-3">
          <p className="text-sm text-gray-600">{v.check}</p>
          <textarea
            className="input mt-2 min-h-[120px] resize-y"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary"
              disabled={!summary.trim()}
              onClick={() => onAccept(summary.trim())}
            >
              {v.accept}
            </button>
            <button type="button" className="btn-outline" onClick={() => setPhase('asking')}>
              {v.sayMore}
            </button>
          </div>
        </div>
      )}

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}
