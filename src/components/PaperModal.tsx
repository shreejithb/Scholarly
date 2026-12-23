import { useEffect, useState } from 'react';
import { BookOpen, Clock, Eye, EyeOff, Play, Printer, X } from 'lucide-react';
import type { QuestionPaper, StructuredQuestion } from '../types/api';

interface PaperDetail {
  paper: QuestionPaper;
  items: Array<{
    sectionName: string;
    questionOrder: number;
    marks: number;
    question: StructuredQuestion;
  }>;
}

interface PaperModalProps {
  paperId: number | null;
  onClose: () => void;
  onStartSimulation: (paperId: number, title: string) => void;
}

export function PaperModal({ paperId, onClose, onStartSimulation }: PaperModalProps) {
  const [detail, setDetail] = useState<PaperDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showSolutions, setShowSolutions] = useState(false);

  useEffect(() => {
    if (!paperId) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    setShowSolutions(false);
    fetch(`/api/papers/${paperId}`)
      .then((r) => {
        if (!r.ok) throw new Error('Could not load question paper.');
        return r.json();
      })
      .then((data: PaperDetail) => {
        if (active) setDetail(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load paper.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [paperId]);

  if (!paperId) return null;

  // Group items by section
  const sections = new Map<string, PaperDetail['items']>();
  if (detail) {
    for (const item of detail.items) {
      const list = sections.get(item.sectionName) ?? [];
      list.push(item);
      sections.set(item.sectionName, list);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 dark:bg-black/55 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Question paper viewer"
    >
      <div className="print-paper liquid-glass-sheet w-full max-w-4xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="no-print sticky top-0 liquid-glass border-b border-black/[0.06] dark:border-white/[0.12] px-5 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white truncate">
              {detail?.paper.title || 'Question Paper'}
            </h2>
            {detail && (
              <p className="text-xs text-[#475569] dark:text-[#CBD5E1] tabular-nums mt-0.5 truncate">
                {detail.paper.paperCode} · {detail.paper.examType} · {detail.paper.examSession} {detail.paper.examYear} · {detail.paper.totalMarks} marks
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close paper viewer"
            className="glass-press liquid-glass-control w-10 h-10 rounded-full flex items-center justify-center text-[#0F172A] dark:text-white shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar */}
        {detail && (
          <div className="no-print px-5 py-3 border-b border-black/[0.06] dark:border-white/[0.10] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs text-[#475569] dark:text-[#CBD5E1] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                {detail.paper.durationMinutes} min
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                {detail.items.length} questions
              </span>
            </div>
            <div data-glass-group="paper-modal-actions" className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSolutions((v) => !v)}
                className="glass-press liquid-glass-control h-9 px-3.5 rounded-full text-xs font-semibold text-[#0F172A] dark:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {showSolutions ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showSolutions ? 'Hide Solutions' : 'Show Answer Key'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="glass-press liquid-glass-control h-9 px-3.5 rounded-full text-xs font-semibold text-[#0F172A] dark:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Save PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartSimulation(detail.paper.id, detail.paper.title);
                }}
                className="glass-press liquid-glass-primary h-9 px-4 rounded-full text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                Attempt as Mock Exam
              </button>
            </div>
          </div>
        )}

        {/* Paper Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6">
          {loading && (
            <div className="py-16 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
              Loading structured question paper…
            </div>
          )}
          {error && (
            <div className="ios-card p-6 text-center text-sm text-[#FF3B30] dark:text-[#FF453A]">
              {error}
            </div>
          )}
          {detail && (
            <div className="ios-card p-6 sm:p-8 space-y-6">
              <div className="text-center border-b border-black/[0.08] dark:border-white/[0.12] pb-5">
                <p className="text-xs font-mono text-[#6E6E73] dark:text-[#98989D] tracking-wide">
                  {detail.paper.paperCode}
                </p>
                <h3 className="text-xl font-bold text-[#1C1C1E] dark:text-white mt-1">
                  {detail.paper.subjectCode} · {detail.paper.subjectName}
                </h3>
                <p className="text-sm text-[#6E6E73] dark:text-[#98989D] mt-1">
                  {detail.paper.examType} Examination · {detail.paper.examSession} {detail.paper.examYear} · Max Marks: {detail.paper.totalMarks} · Time: {detail.paper.durationMinutes} min
                </p>
                <p className="text-xs text-[#6E6E73] dark:text-[#98989D] max-w-2xl mx-auto mt-3">
                  {detail.paper.instructions}
                </p>
              </div>

              {Array.from(sections.entries()).map(([sectionName, sectionItems]) => (
                <section key={sectionName} className="space-y-4">
                  <h4 className="text-sm font-bold text-[#1C1C1E] dark:text-white border-b border-black/[0.06] dark:border-white/[0.08] pb-2">
                    {sectionName}
                  </h4>
                  <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {sectionItems.map((item, idx) => (
                      <article key={item.question.id} className="py-4 first:pt-1 space-y-2.5">
                        <div className="flex items-start justify-between gap-4">
                          <p className="text-[15px] leading-relaxed text-[#1C1C1E] dark:text-[#F5F5F7] font-medium">
                            <span className="font-mono text-xs text-[#6E6E73] dark:text-[#98989D] mr-2.5 tabular-nums">
                              Q{idx + 1}.
                            </span>
                            {item.question.questionText}
                          </p>
                          <span className="font-mono text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] whitespace-nowrap shrink-0 tabular-nums">
                            [{item.marks} marks]
                          </span>
                        </div>

                        <p className="text-xs text-[#6E6E73] dark:text-[#98989D] pl-8">
                          {item.question.unitTitle} · {item.question.topicName} · {item.question.difficulty} · {item.question.questionType.toUpperCase()}
                          {item.question.yearsAppeared.length > 1 && (
                            <> · Appeared in {item.question.yearsAppeared.join(', ')}</>
                          )}
                        </p>

                        {item.question.options.length > 0 && (
                          <div className="pl-8 grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                            {item.question.options.map((opt) => (
                              <div
                                key={opt.id}
                                className={`text-sm px-3 py-1.5 rounded-lg ${
                                  showSolutions && opt.isCorrect
                                    ? 'bg-[#34C759]/12 text-[#1D7F38] dark:text-[#30D158] font-semibold'
                                    : 'text-[#3A3A3C] dark:text-[#D1D1D6]'
                                }`}
                              >
                                <span className="font-mono text-xs mr-2">{opt.label})</span>
                                {opt.optionText}
                              </div>
                            ))}
                          </div>
                        )}

                        {showSolutions && (
                          <div className="ml-8 mt-2 p-3.5 rounded-2xl liquid-glass-control space-y-1.5">
                            <p className="text-xs font-semibold text-[#0066CC] dark:text-[#64B5FF]">
                              Answer Key: {item.question.answerKey}
                            </p>
                            {item.question.solutionSteps && (
                              <p className="text-xs text-[#334155] dark:text-[#E2E8F0] whitespace-pre-line leading-relaxed">
                                {item.question.solutionSteps}
                              </p>
                            )}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
