import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  X,
  XCircle,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type { ActiveTestPayload } from '../types/api';

interface TestRunnerModalProps {
  testId: number | null;
  onClose: () => void;
  onCompleted: () => void;
}

export function TestRunnerModal({ testId, onClose, onCompleted }: TestRunnerModalProps) {
  const [payload, setPayload] = useState<ActiveTestPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<number>>(new Set());
  const questionEnterRef = useRef<number>(Date.now());
  const autoSubmittedRef = useRef(false);

  const loadTest = useCallback(async (id: number) => {
    setLoading(true);
    setError('');
    try {
      const res = await authFetch(`/api/tests/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load test.');
      setPayload(data as ActiveTestPayload);
      setIndex(0);
      autoSubmittedRef.current = false;
      const started = new Date(data.test.startedAt).getTime();
      const totalSec = (data.test.durationMinutes || 30) * 60;
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setSecondsLeft(Math.max(0, totalSec - elapsed));
      questionEnterRef.current = Date.now();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load test session.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (testId) {
      loadTest(testId);
    } else {
      setPayload(null);
    }
  }, [testId, loadTest]);

  const handleSubmitTest = useCallback(async () => {
    if (!payload || submitting) return;
    setSubmitting(true);
    try {
      const res = await authFetch(`/api/tests/${payload.test.id}/submit`, { method: 'POST' });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Submission failed.');
      }
      await loadTest(payload.test.id);
      onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit test.');
    } finally {
      setSubmitting(false);
    }
  }, [payload, submitting, loadTest, onCompleted]);

  // Countdown timer for active sessions
  useEffect(() => {
    if (!payload || payload.test.status === 'submitted') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void handleSubmitTest();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [payload, handleSubmitTest]);

  if (!testId) return null;

  const currentItem = payload?.items[index];
  const isSubmitted = payload?.test.status === 'submitted';
  const isPractice = payload?.test.testType === 'practice';

  const persistResponse = async (updates: {
    selectedOptionId?: number | null;
    responseText?: string;
    markedForReview?: boolean;
    manualOverride?: 'self_correct' | 'self_partial' | 'self_incorrect';
  }) => {
    if (!payload || !currentItem) return;
    setSavingAnswer(true);
    const spentDelta = Math.max(0, Math.round((Date.now() - questionEnterRef.current) / 1000));
    questionEnterRef.current = Date.now();
    const prevSpent = currentItem.response?.timeSpentSeconds ?? 0;

    try {
      const res = await authFetch(`/api/tests/${payload.test.id}/response`, {
        method: 'PUT',
        body: JSON.stringify({
          questionId: currentItem.questionId,
          selectedOptionId: updates.selectedOptionId !== undefined ? updates.selectedOptionId : (currentItem.response?.selectedOptionId ?? null),
          responseText: updates.responseText !== undefined ? updates.responseText : (currentItem.response?.responseText ?? ''),
          markedForReview: updates.markedForReview !== undefined ? updates.markedForReview : (currentItem.response?.markedForReview ?? false),
          timeSpentSeconds: prevSpent + spentDelta,
          manualOverride: updates.manualOverride,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save answer.');
      setPayload((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it, idx) => (idx === index ? { ...it, response: data.response } : it)),
        };
      });
      if (isSubmitted) {
        await loadTest(payload.test.id);
        onCompleted();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save response.');
    } finally {
      setSavingAnswer(false);
    }
  };

  const toggleBookmark = async (questionId: number) => {
    try {
      const res = await authFetch('/api/revision/bookmarks', {
        method: 'POST',
        body: JSON.stringify({ questionId, action: 'toggle' }),
      });
      const d = await res.json();
      setBookmarkedIds((prev) => {
        const next = new Set(prev);
        if (d.bookmarked) next.add(questionId);
        else next.delete(questionId);
        return next;
      });
    } catch {
      // ignore silently
    }
  };

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col text-[#0F172A] dark:text-[#F5F5F7]"
      role="dialog"
      aria-modal="true"
      aria-label="Practice and mock examination session"
    >
      <div className="ambient-mesh-bg" aria-hidden="true" />
      {/* Top Bar */}
      <div className="liquid-glass border-b border-black/[0.06] dark:border-white/[0.12] px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-white truncate">
            {payload?.test.title || 'Session'}
          </h2>
          {payload && (
            <p className="text-xs text-[#475569] dark:text-[#CBD5E1] tabular-nums">
              {payload.test.testType === 'practice' ? 'Practice' : 'Mock Examination'} · {payload.items.length} questions · {payload.test.totalMarks} marks
              {payload.test.negativeMarkingPerWrong > 0 && ` · -${payload.test.negativeMarkingPerWrong} negative`}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {payload && !isSubmitted && (
            <div
              className={`h-9 px-3.5 rounded-full font-mono text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums ${
                secondsLeft < 120
                  ? 'liquid-glass-control text-[#FF3B30] dark:text-[#FF453A]'
                  : 'liquid-glass-control text-[#0F172A] dark:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {formatTimer(secondsLeft)}
            </div>
          )}
          {payload && !isSubmitted && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitTest}
              className="glass-press liquid-glass-primary h-9 px-4 rounded-full text-white text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {submitting ? 'Submitting…' : 'Submit'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit session"
            className="glass-press liquid-glass-control w-9 h-9 rounded-full flex items-center justify-center text-[#0F172A] dark:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5">
          {loading && (
            <div className="py-20 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
              Preparing your session…
            </div>
          )}
          {error && (
            <div className="ios-card p-5 text-sm text-[#FF3B30] dark:text-[#FF453A]">{error}</div>
          )}

          {/* Submitted Scorecard Banner */}
          {payload && isSubmitted && payload.test.result && (
            <div className="ios-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#34C759] dark:text-[#30D158]">
                    Session Submitted & Evaluated
                  </p>
                  <h3 className="text-2xl font-bold text-[#1C1C1E] dark:text-white tabular-nums mt-0.5">
                    {payload.test.result.accuracyPercent}% Accuracy · {payload.test.result.marksObtained} / {payload.test.result.maxMarks} marks
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="ios-tap h-10 px-4 rounded-xl bg-[#E5E5EA] dark:bg-[#2C2C2E] text-sm font-semibold text-[#1C1C1E] dark:text-white cursor-pointer"
                >
                  Done
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-black/[0.06] dark:border-white/[0.08] tabular-nums">
                <div>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Correct</p>
                  <p className="text-lg font-bold text-[#34C759] dark:text-[#30D158]">{payload.test.result.correctCount}</p>
                </div>
                <div>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Incorrect</p>
                  <p className="text-lg font-bold text-[#FF3B30] dark:text-[#FF453A]">{payload.test.result.incorrectCount}</p>
                </div>
                <div>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Unattempted</p>
                  <p className="text-lg font-bold text-[#1C1C1E] dark:text-white">{payload.test.result.unattemptedCount}</p>
                </div>
                <div>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Avg Time / Q</p>
                  <p className="text-lg font-bold text-[#1C1C1E] dark:text-white">{payload.test.result.avgTimeSeconds}s</p>
                </div>
              </div>
            </div>
          )}

          {payload && currentItem && (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 items-start">
              {/* Main Question Card */}
              <div className="lg:col-span-3 ios-card p-5 sm:p-7 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] dark:border-white/[0.08] pb-3.5">
                  <div className="text-xs text-[#6E6E73] dark:text-[#98989D] tabular-nums">
                    <span className="font-semibold text-[#1C1C1E] dark:text-white">{currentItem.sectionName}</span>
                    {' · '}Question {index + 1} of {payload.items.length}
                    {' · '}{currentItem.marks} marks
                    {' · '}{currentItem.question.difficulty}
                    {' · '}{currentItem.question.topicName}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => persistResponse({ markedForReview: !currentItem.response?.markedForReview })}
                      aria-label="Mark for review"
                      className={`ios-tap h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        currentItem.response?.markedForReview
                          ? 'bg-[#FF9500]/15 text-[#B26800] dark:text-[#FF9F0A]'
                          : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#6E6E73] dark:text-[#98989D]'
                      }`}
                    >
                      <Flag className="w-3.5 h-3.5" />
                      {currentItem.response?.markedForReview ? 'Marked' : 'Review'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleBookmark(currentItem.questionId)}
                      aria-label="Bookmark question"
                      className={`ios-tap h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer ${
                        bookmarkedIds.has(currentItem.questionId)
                          ? 'bg-[#007AFF]/15 text-[#007AFF]'
                          : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#6E6E73] dark:text-[#98989D]'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-[16px] sm:text-[17px] leading-relaxed font-medium text-[#1C1C1E] dark:text-white">
                  {currentItem.question.questionText}
                </p>

                {currentItem.question.yearsAppeared.length > 0 && (
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
                    Historical appearances: {currentItem.question.yearsAppeared.join(', ')}
                  </p>
                )}

                {/* Answer Input Area */}
                {currentItem.question.questionType === 'mcq' && (
                  <div className="space-y-2.5">
                    {currentItem.question.options.map((opt) => {
                      const selected = currentItem.response?.selectedOptionId === opt.id;
                      const showEval = isSubmitted || (isPractice && currentItem.response?.selectedOptionId != null);
                      let cls =
                        'border border-black/[0.08] dark:border-white/[0.12] bg-[#F2F2F7]/60 dark:bg-[#2C2C2E]/70 text-[#1C1C1E] dark:text-white hover:bg-[#E5E5EA]/60 dark:hover:bg-[#3A3A3C]/70';
                      if (showEval && opt.isCorrect) {
                        cls = 'border border-[#34C759] bg-[#34C759]/12 text-[#166534] dark:text-[#30D158]';
                      } else if (showEval && selected && !opt.isCorrect) {
                        cls = 'border border-[#FF3B30] bg-[#FF3B30]/12 text-[#991B1B] dark:text-[#FF453A]';
                      } else if (selected) {
                        cls = 'border border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF] dark:text-[#0A84FF]';
                      }

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isSubmitted || savingAnswer}
                          onClick={() => persistResponse({ selectedOptionId: opt.id })}
                          className={`ios-tap w-full p-4 rounded-2xl text-left flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default ${cls}`}
                        >
                          <span className="text-sm font-medium">
                            <span className="font-mono text-xs mr-3 font-semibold">{opt.label}</span>
                            {opt.optionText}
                          </span>
                          {showEval && opt.isCorrect && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                          {showEval && selected && !opt.isCorrect && <XCircle className="w-4 h-4 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {currentItem.question.questionType === 'numerical' && (
                  <div className="space-y-3">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                        Enter numerical answer (tolerance ±{currentItem.question.numericalTolerance})
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          disabled={isSubmitted}
                          value={currentItem.response?.responseText ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPayload((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    items: prev.items.map((it, idx) =>
                                      idx === index
                                        ? {
                                            ...it,
                                            response: {
                                              selectedOptionId: null,
                                              responseText: val,
                                              isCorrect: it.response?.isCorrect ?? null,
                                              marksAwarded: it.response?.marksAwarded ?? 0,
                                              manualEvaluationStatus: it.response?.manualEvaluationStatus ?? 'auto',
                                              timeSpentSeconds: it.response?.timeSpentSeconds ?? 0,
                                              markedForReview: it.response?.markedForReview ?? false,
                                            },
                                          }
                                        : it,
                                    ),
                                  }
                                : prev,
                            );
                          }}
                          placeholder="e.g. 7 or 0.25"
                          className="liquid-glass-input flex-1 min-w-[180px] h-12 px-4 rounded-xl text-base font-mono tabular-nums text-[#0F172A] dark:text-white"
                        />
                        {!isSubmitted && (
                          <button
                            type="button"
                            disabled={savingAnswer}
                            onClick={() => persistResponse({ responseText: currentItem.response?.responseText ?? '' })}
                            className="glass-press liquid-glass-primary h-12 px-5 rounded-full text-white text-sm font-semibold cursor-pointer"
                          >
                            Check Answer
                          </button>
                        )}
                      </div>
                    </label>
                  </div>
                )}

                {currentItem.question.questionType === 'descriptive' && (
                  <div className="space-y-3">
                    <textarea
                      rows={5}
                      disabled={isSubmitted}
                      value={currentItem.response?.responseText ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPayload((prev) =>
                          prev
                            ? {
                                ...prev,
                                items: prev.items.map((it, idx) =>
                                  idx === index
                                    ? {
                                        ...it,
                                        response: {
                                          selectedOptionId: null,
                                          responseText: val,
                                          isCorrect: it.response?.isCorrect ?? null,
                                          marksAwarded: it.response?.marksAwarded ?? 0,
                                          manualEvaluationStatus: it.response?.manualEvaluationStatus ?? 'pending',
                                          timeSpentSeconds: it.response?.timeSpentSeconds ?? 0,
                                          markedForReview: it.response?.markedForReview ?? false,
                                        },
                                      }
                                    : it,
                                ),
                              }
                            : prev,
                        );
                      }}
                      placeholder="Write your structured answer or key derivation steps…"
                      className="liquid-glass-input w-full p-4 rounded-2xl text-sm text-[#0F172A] dark:text-white"
                    />
                    {!isSubmitted && (
                      <button
                        type="button"
                        disabled={savingAnswer}
                        onClick={() => persistResponse({ responseText: currentItem.response?.responseText ?? '' })}
                        className="glass-press liquid-glass-primary h-10 px-5 rounded-full text-white text-xs font-semibold cursor-pointer"
                      >
                        Save Answer
                      </button>
                    )}

                    {(isSubmitted || (isPractice && currentItem.response?.responseText?.trim())) && (
                      <div className="p-4 rounded-2xl bg-[#F2F2F7] dark:bg-[#2C2C2E] space-y-3">
                        <p className="text-xs font-semibold text-[#1C1C1E] dark:text-white">
                          Manual Evaluation Against Official Key
                        </p>
                        <p className="text-xs text-[#3A3A3C] dark:text-[#D1D1D6]">
                          <strong className="text-[#007AFF] dark:text-[#0A84FF]">Answer Key:</strong> {currentItem.question.answerKey}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => persistResponse({ manualOverride: 'self_correct' })}
                            className={`h-9 px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                              currentItem.response?.manualEvaluationStatus === 'self_correct'
                                ? 'bg-[#34C759] text-white'
                                : 'bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white'
                            }`}
                          >
                            Full Marks ({currentItem.marks})
                          </button>
                          <button
                            type="button"
                            onClick={() => persistResponse({ manualOverride: 'self_partial' })}
                            className={`h-9 px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                              currentItem.response?.manualEvaluationStatus === 'self_partial'
                                ? 'bg-[#FF9500] text-white'
                                : 'bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white'
                            }`}
                          >
                            Partial ({Math.round(currentItem.marks * 0.5 * 100) / 100})
                          </button>
                          <button
                            type="button"
                            onClick={() => persistResponse({ manualOverride: 'self_incorrect' })}
                            className={`h-9 px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                              currentItem.response?.manualEvaluationStatus === 'self_incorrect'
                                ? 'bg-[#FF3B30] text-white'
                                : 'bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white'
                            }`}
                          >
                            Needs Revision (0)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Worked Solution Reveal */}
                {(isSubmitted || (isPractice && currentItem.response?.isCorrect !== null && currentItem.response?.isCorrect !== undefined)) && (
                  <div className="p-4 rounded-2xl bg-[#F2F2F7] dark:bg-[#2C2C2E] space-y-1.5">
                    <p className="text-xs font-semibold text-[#1C1C1E] dark:text-white">
                      Official Answer Key: <span className="font-mono text-[#007AFF] dark:text-[#0A84FF]">{currentItem.question.answerKey}</span>
                      {currentItem.response?.isCorrect === true && ' · Correct'}
                      {currentItem.response?.isCorrect === false && ' · Incorrect (added to Mistake Notebook)'}
                    </p>
                    {currentItem.question.solutionSteps && (
                      <p className="text-xs text-[#3A3A3C] dark:text-[#D1D1D6] whitespace-pre-line leading-relaxed">
                        {currentItem.question.solutionSteps}
                      </p>
                    )}
                  </div>
                )}

                {/* Previous / Next Navigation */}
                <div className="flex items-center justify-between pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => {
                      questionEnterRef.current = Date.now();
                      setIndex((i) => Math.max(0, i - 1));
                    }}
                    className="ios-tap h-10 px-4 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-sm font-semibold text-[#1C1C1E] dark:text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={index >= payload.items.length - 1}
                    onClick={() => {
                      questionEnterRef.current = Date.now();
                      setIndex((i) => Math.min(payload.items.length - 1, i + 1));
                    }}
                    className="ios-tap h-10 px-4 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-sm font-semibold text-[#1C1C1E] dark:text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Question Navigation Palette */}
              <div className="ios-card p-4 space-y-3">
                <p className="text-xs font-bold text-[#1C1C1E] dark:text-white">Question Navigator</p>
                <div className="grid grid-cols-5 gap-2">
                  {payload.items.map((it, idx) => {
                    const answered =
                      it.response?.selectedOptionId != null || (it.response?.responseText?.trim().length ?? 0) > 0;
                    const marked = it.response?.markedForReview;
                    const isCurrent = idx === index;
                    let cls = 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white';
                    if (isSubmitted && it.response?.isCorrect === true) cls = 'bg-[#34C759]/20 text-[#166534] dark:text-[#30D158]';
                    else if (isSubmitted && it.response?.isCorrect === false) cls = 'bg-[#FF3B30]/20 text-[#991B1B] dark:text-[#FF453A]';
                    else if (marked) cls = 'bg-[#FF9500]/20 text-[#B26800] dark:text-[#FF9F0A]';
                    else if (answered) cls = 'bg-[#007AFF] text-white';

                    return (
                      <button
                        key={it.questionId}
                        type="button"
                        onClick={() => {
                          questionEnterRef.current = Date.now();
                          setIndex(idx);
                        }}
                        className={`h-10 rounded-xl font-mono text-xs font-semibold tabular-nums cursor-pointer ${cls} ${
                          isCurrent ? 'ring-2 ring-[#007AFF] ring-offset-2 ring-offset-white dark:ring-offset-[#1C1C1E]' : ''
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
                <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] space-y-1 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <p>Blue = Answered · Amber = Review</p>
                  <p>Grey = Unattempted</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
