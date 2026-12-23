import { useCallback, useEffect, useState } from 'react';
import { Clock, Play, Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type { AcademicHierarchy, QuestionPaper, TestSummary } from '../types/api';

interface PatternRow {
  sectionName: string;
  questionCount: number;
  marksEach: number;
  questionTypes: Array<'mcq' | 'numerical' | 'descriptive'>;
}

interface MockExamsViewProps {
  hierarchy: AcademicHierarchy | null;
  papers: QuestionPaper[];
  isSignedIn: boolean;
  onStartMock: (config: Record<string, unknown>) => Promise<void>;
  onOpenTest: (testId: number) => void;
  onRequireSignIn: () => void;
}

export function MockExamsView({
  hierarchy,
  papers,
  isSignedIn,
  onStartMock,
  onOpenTest,
  onRequireSignIn,
}: MockExamsViewProps) {
  const [subTab, setSubTab] = useState<'templates' | 'custom' | 'history'>('templates');
  const [history, setHistory] = useState<TestSummary[]>([]);
  const [title, setTitle] = useState('Pattern Mock Examination');
  const [subjectId, setSubjectId] = useState<string>('');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [negativeMarks, setNegativeMarks] = useState(0);
  const [sections, setSections] = useState<PatternRow[]>([
    { sectionName: 'Section A', questionCount: 5, marksEach: 2, questionTypes: ['mcq', 'numerical'] },
    { sectionName: 'Section B', questionCount: 2, marksEach: 10, questionTypes: ['descriptive'] },
  ]);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!isSignedIn) return;
    const res = await authFetch('/api/tests');
    if (res.ok) {
      const d = await res.json();
      setHistory((d.tests ?? []).filter((t: TestSummary) => t.testType !== 'practice'));
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (subTab === 'history') void loadHistory();
  }, [subTab, loadHistory]);

  const totalPatternMarks = sections.reduce((sum, s) => sum + s.questionCount * s.marksEach, 0);
  const totalPatternQuestions = sections.reduce((sum, s) => sum + s.questionCount, 0);

  const handleLaunchCustom = async () => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setError('');
    setStarting(true);
    try {
      await onStartMock({
        title: title.trim() || 'Custom Mock Examination',
        testType: 'custom',
        subjectId: subjectId ? Number(subjectId) : null,
        durationMinutes,
        negativeMarkingPerWrong: negativeMarks,
        pattern: sections,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start mock exam.');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.015em] text-[#1C1C1E] dark:text-white">
            Mock Examination Centre
          </h1>
          <p className="text-sm text-[#6E6E73] dark:text-[#98989D] mt-1">
            Timed exams, previous-year simulations, negative marking, and pattern-based selection.
          </p>
        </div>

        <div data-glass-group="mock-tabs" className="liquid-glass-segment flex items-center p-1 rounded-full self-start">
          {[
            { id: 'templates' as const, label: 'Simulations' },
            { id: 'custom' as const, label: 'Pattern Builder' },
            { id: 'history' as const, label: 'History' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`glass-press h-9 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                subTab === tab.id
                  ? 'liquid-glass-active-lens text-[#0066CC] dark:text-[#64B5FF]'
                  : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'templates' && (
        <div data-glass-group="mock-templates" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {papers.map((paper) => (
            <div key={paper.id} data-glass-scroll className="ios-card p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-mono text-[#475569] dark:text-[#CBD5E1]">
                  {paper.subjectCode} · {paper.examType} · {paper.examYear}
                </p>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-white leading-snug">
                  {paper.title}
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#CBD5E1] tabular-nums inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  {paper.durationMinutes} min · {paper.totalMarks} marks · {paper.questionCount} questions
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isSignedIn) {
                    onRequireSignIn();
                    return;
                  }
                  void onStartMock({
                    title: `${paper.title} Simulation`,
                    testType: 'pyq_sim',
                    questionPaperId: paper.id,
                    durationMinutes: paper.durationMinutes,
                  });
                }}
                className="glass-press liquid-glass-primary h-10 w-full rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Begin Timed Simulation
              </button>
            </div>
          ))}
        </div>
      )}

      {subTab === 'custom' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 ios-card p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Exam Title</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Subject Scope</span>
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
                >
                  <option value="">All subjects</option>
                  {(hierarchy?.subjects ?? []).map((s) => (
                    <option key={s.id} value={s.id}>{s.code} · {s.name}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Duration (minutes)</span>
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Math.max(5, Number(e.target.value) || 45))}
                  className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm font-mono tabular-nums text-[#0F172A] dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Negative Marks / Wrong</span>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={5}
                  value={negativeMarks}
                  onChange={(e) => setNegativeMarks(Math.max(0, Number(e.target.value) || 0))}
                  className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm font-mono tabular-nums text-[#0F172A] dark:text-white"
                />
              </label>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#1C1C1E] dark:text-white">Section Pattern Distribution</p>
                <button
                  type="button"
                  onClick={() =>
                    setSections((prev) => [
                      ...prev,
                      {
                        sectionName: `Section ${String.fromCharCode(65 + prev.length)}`,
                        questionCount: 3,
                        marksEach: 5,
                        questionTypes: ['mcq', 'numerical', 'descriptive'],
                      },
                    ])
                  }
                  className="text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Section
                </button>
              </div>

              <div className="space-y-2.5">
                {sections.map((sec, idx) => (
                  <div
                    key={idx}
                    className="liquid-glass-control p-3.5 rounded-2xl grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                  >
                    <input
                      value={sec.sectionName}
                      onChange={(e) =>
                        setSections((prev) => prev.map((s, i) => (i === idx ? { ...s, sectionName: e.target.value } : s)))
                      }
                      className="liquid-glass-input sm:col-span-4 h-9 px-3 rounded-lg text-xs font-semibold text-[#0F172A] dark:text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={sec.questionCount}
                      aria-label={`${sec.sectionName} question count`}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, questionCount: Math.max(1, Number(e.target.value) || 1) } : s)),
                        )
                      }
                      className="liquid-glass-input sm:col-span-3 h-9 px-3 rounded-lg text-xs font-mono tabular-nums text-[#0F172A] dark:text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={sec.marksEach}
                      aria-label={`${sec.sectionName} marks each`}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, marksEach: Math.max(1, Number(e.target.value) || 1) } : s)),
                        )
                      }
                      className="liquid-glass-input sm:col-span-3 h-9 px-3 rounded-lg text-xs font-mono tabular-nums text-[#0F172A] dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={sections.length <= 1}
                      onClick={() => setSections((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove ${sec.sectionName}`}
                      className="glass-press sm:col-span-2 h-9 rounded-lg flex items-center justify-center text-[#FF3B30] disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {error && <p className="text-xs text-[#FF3B30] dark:text-[#FF453A]">{error}</p>}

            <button
              type="button"
              disabled={starting}
              onClick={handleLaunchCustom}
              className="glass-press liquid-glass-primary h-12 px-6 rounded-full text-white text-sm font-semibold inline-flex items-center justify-center gap-2 w-full sm:w-auto cursor-pointer disabled:opacity-60"
            >
              <Play className="w-4 h-4" />
              {starting ? 'Building Exam…' : 'Start Custom Mock Exam'}
            </button>
          </div>

          <div className="ios-card p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Examination Instructions</h2>
            <div className="space-y-2 text-xs text-[#6E6E73] dark:text-[#98989D] tabular-nums leading-relaxed">
              <p>Total Questions: <strong className="text-[#1C1C1E] dark:text-white">{totalPatternQuestions}</strong></p>
              <p>Maximum Marks: <strong className="text-[#1C1C1E] dark:text-white">{totalPatternMarks}</strong></p>
              <p>Duration: <strong className="text-[#1C1C1E] dark:text-white">{durationMinutes} minutes</strong></p>
              <p>Negative Marking: <strong className="text-[#1C1C1E] dark:text-white">{negativeMarks > 0 ? `-${negativeMarks} per wrong MCQ/numerical` : 'None'}</strong></p>
              <p className="pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                Your examination submits automatically when the timer reaches 00:00. You may flag questions for review and navigate freely across sections before submitting.
              </p>
            </div>
          </div>
        </div>
      )}

      {subTab === 'history' && (
        <div className="ios-card overflow-hidden">
          {!isSignedIn ? (
            <div className="p-10 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
              Sign in to view your mock examination history and scorecards.
            </div>
          ) : history.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
              No mock examinations completed yet.
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {history.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onOpenTest(t.id)}
                  className="w-full p-4 sm:px-5 text-left flex items-center justify-between gap-4 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#1C1C1E] dark:text-white">{t.title}</p>
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989D] tabular-nums mt-0.5">
                      {new Date(t.startedAt).toLocaleDateString()} · {t.durationMinutes} min · {t.status === 'submitted' ? 'Submitted' : 'In Progress'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                    {t.result ? `${t.result.marksObtained}/${t.result.maxMarks} (${t.result.accuracyPercent}%)` : 'Resume'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
