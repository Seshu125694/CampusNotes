import React, { useEffect, useState } from 'react';
import {
  X,
  Sparkles,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Layers,
  RotateCw,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Timer,
} from 'lucide-react';
import { api } from '../services/api';

export default function AiAssistantModal({ note, onClose }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('summary'); // 'summary' | 'flashcards' | 'quiz'
  const [copied, setCopied] = useState(false);

  // Flashcards state
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [mastered, setMastered] = useState({});

  // Quiz state
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!note) return;
    let active = true;
    setLoading(true);
    setError('');
    setTab('summary');
    setSelectedAnswers({});
    setCardIndex(0);
    setFlipped(false);
    setMastered({});
    setElapsedSec(0);

    api
      .post('/ai/summarize', { noteId: note.id })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to generate study assistant output');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [note]);

  useEffect(() => {
    if (!note || tab !== 'quiz' || loading) return;
    const mcqs = data?.mcqs || [];
    if (mcqs.length > 0 && Object.keys(selectedAnswers).length === mcqs.length) return;
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [note, tab, loading, data, selectedAnswers]);

  useEffect(() => {
    if (!note) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [note, onClose]);

  if (!note) return null;

  const flashcards = data?.flashcards || [];
  const mcqs = data?.mcqs || [];
  const currentCard = flashcards[cardIndex];
  const masteredCount = Object.values(mastered).filter(Boolean).length;

  const correctCount = mcqs.reduce(
    (acc, q, idx) => (selectedAnswers[idx] === q.answerIndex ? acc + 1 : acc),
    0
  );

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText((data?.summary || []).join('\n• '));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs overflow-y-auto overscroll-contain">
      <div className="my-auto bg-white border border-[#E5E0D5] rounded-2xl max-w-2xl w-full max-h-[88dvh] overflow-y-auto overscroll-contain shadow-2xl">
        <div className="px-6 py-4 border-b border-[#E5E0D5] flex items-center justify-between bg-[#FAF8F4] sticky top-0 z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#141B29]">Interactive AI Study Studio</h3>
              <p className="text-xs text-slate-500 line-clamp-1">{note.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-[#EFECE4]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        {!loading && !error && (
          <div className="px-6 pt-4 flex items-center gap-2 border-b border-[#F0ECE3] pb-3">
            {[
              { id: 'summary', label: 'Key Summary', icon: CheckCircle2 },
              { id: 'flashcards', label: `Flashcards (${flashcards.length})`, icon: Layers },
              { id: 'quiz', label: `Practice Quiz (${mcqs.length})`, icon: HelpCircle },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    tab === item.id
                      ? 'bg-violet-700 text-white'
                      : 'bg-[#FAF8F4] text-slate-700 hover:bg-[#EFECE4]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="p-6">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-violet-600" />
              <p className="text-sm">Synthesizing summary, flashcards, and quiz…</p>
            </div>
          ) : error ? (
            <p className="text-sm text-rose-700 bg-rose-50 p-3 rounded-lg">{error}</p>
          ) : tab === 'summary' ? (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Key Revision Summary
                </h4>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5E0D5] text-xs font-medium text-slate-700 hover:bg-[#FAF8F4]"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Notes'}
                </button>
              </div>
              <ul className="space-y-2.5">
                {(data?.summary || []).map((bullet, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm text-slate-700 bg-[#FAF8F4] p-3 rounded-xl border border-[#EFECE4]"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : tab === 'flashcards' ? (
            <div>
              {currentCard ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Card {cardIndex + 1} of {flashcards.length}
                    </span>
                    <span className="font-semibold text-[#0F766E]">
                      Mastered: {masteredCount}/{flashcards.length}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className={`w-full min-h-[190px] rounded-2xl border-2 p-6 text-center flex flex-col items-center justify-center transition-all cursor-pointer ${
                      flipped
                        ? 'bg-[#13294B] text-white border-[#13294B]'
                        : 'bg-[#FAF8F4] text-[#141B29] border-[#DCD5C7] hover:border-[#13294B]'
                    }`}
                  >
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider mb-2 ${
                        flipped ? 'text-amber-300' : 'text-violet-700'
                      }`}
                    >
                      {flipped ? 'Answer / Explanation' : 'Prompt (Click to Flip)'}
                    </span>
                    <p className="text-base font-semibold leading-relaxed">
                      {flipped ? currentCard.back : currentCard.front}
                    </p>
                  </button>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCardIndex((i) => Math.max(0, i - 1));
                          setFlipped(false);
                        }}
                        disabled={cardIndex === 0}
                        className="p-2 rounded-lg border border-[#E5E0D5] disabled:opacity-40 hover:bg-[#FAF8F4]"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCardIndex((i) => Math.min(flashcards.length - 1, i + 1));
                          setFlipped(false);
                        }}
                        disabled={cardIndex === flashcards.length - 1}
                        className="p-2 rounded-lg border border-[#E5E0D5] disabled:opacity-40 hover:bg-[#FAF8F4]"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setMastered((prev) => ({ ...prev, [cardIndex]: !prev[cardIndex] }));
                        if (!mastered[cardIndex] && cardIndex < flashcards.length - 1) {
                          setCardIndex((i) => i + 1);
                          setFlipped(false);
                        }
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        mastered[cardIndex]
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-[#0F766E] text-white hover:bg-[#0D635C]'
                      }`}
                    >
                      {mastered[cardIndex] ? '✓ Marked Mastered' : 'Mark as Mastered'}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500">No flashcards available.</p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-[#FAF8F4] px-4 py-2.5 rounded-xl border border-[#EFECE4]">
                <span className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5">
                  <Timer className="w-4 h-4 text-violet-700" />
                  Elapsed: {elapsedSec}s
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-[#13294B]">
                    Score: {correctCount} / {mcqs.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAnswers({});
                      setElapsedSec(0);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline"
                  >
                    <RotateCw className="w-3.5 h-3.5" /> Reset
                  </button>
                </div>
              </div>

              {mcqs.map((q, qIdx) => {
                const chosen = selectedAnswers[qIdx];
                return (
                  <div key={qIdx} className="p-4 rounded-xl border border-[#E5E0D5] bg-white">
                    <p className="text-sm font-semibold text-slate-800 mb-3">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const isSelected = chosen === optIdx;
                        const isCorrect = q.answerIndex === optIdx;
                        let btnStyle = 'border-[#E5E0D5] hover:bg-[#FAF8F4] text-slate-700';
                        if (chosen !== undefined) {
                          if (isCorrect) btnStyle = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-medium';
                          else if (isSelected) btnStyle = 'border-rose-400 bg-rose-50 text-rose-800';
                        }
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                            className={`text-left text-xs px-3 py-2.5 rounded-lg border transition-colors ${btnStyle}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
