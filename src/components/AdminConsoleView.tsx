import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type { AcademicHierarchy, CatalogOverview, QuestionPaper } from '../types/api';

interface AdminOverview {
  catalog: CatalogOverview;
  usersCount: number;
  completedTestsCount: number;
  recentUsers: Array<{ id: number; name: string; email: string; role: string; createdAt: string }>;
}

interface AdminConsoleViewProps {
  hierarchy: AcademicHierarchy | null;
  papers: QuestionPaper[];
  onRefreshCatalog: () => Promise<void>;
  onBack: () => void;
}

export function AdminConsoleView({ hierarchy, papers, onRefreshCatalog, onBack }: AdminConsoleViewProps) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Paper Form
  const [paperSubjectId, setPaperSubjectId] = useState('');
  const [paperCode, setPaperCode] = useState('');
  const [paperTitle, setPaperTitle] = useState('');
  const [paperYear, setPaperYear] = useState(2025);
  const [paperType, setPaperType] = useState<'End-Sem' | 'Mid-Sem' | 'Board' | 'Supplementary' | 'Model'>('End-Sem');

  // Question Form
  const [qCode, setQCode] = useState('');
  const [qSubjectId, setQSubjectId] = useState('');
  const [qUnitId, setQUnitId] = useState('');
  const [qTopicId, setQTopicId] = useState('');
  const [qText, setQText] = useState('');
  const [qType, setQType] = useState<'mcq' | 'numerical' | 'descriptive'>('mcq');
  const [qMarks, setQMarks] = useState(2);
  const [qDifficulty, setQDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [qAnswerKey, setQAnswerKey] = useState('');
  const [qSolution, setQSolution] = useState('');
  const [qPaperId, setQPaperId] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctOpt, setCorrectOpt] = useState<'A' | 'B' | 'C' | 'D'>('A');

  const loadAdmin = useCallback(async () => {
    const res = await authFetch('/api/admin/overview');
    if (res.ok) setOverview(await res.json());
  }, []);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  const units = (hierarchy?.units ?? []).filter((u) => !qSubjectId || u.subjectId === Number(qSubjectId));
  const topics = (hierarchy?.topics ?? []).filter((t) => !qUnitId || t.unitId === Number(qUnitId));

  const handleAddPaper = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    const res = await authFetch('/api/admin/papers', {
      method: 'POST',
      body: JSON.stringify({
        subjectId: Number(paperSubjectId),
        paperCode,
        title: paperTitle,
        examYear: Number(paperYear),
        examType: paperType,
        durationMinutes: 180,
        totalMarks: 100,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Could not publish paper.');
      return;
    }
    setPaperCode('');
    setPaperTitle('');
    setMessage('Question paper published successfully.');
    await onRefreshCatalog();
    await loadAdmin();
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    const options =
      qType === 'mcq'
        ? [
            { label: 'A', optionText: optA, isCorrect: correctOpt === 'A' },
            { label: 'B', optionText: optB, isCorrect: correctOpt === 'B' },
            { label: 'C', optionText: optC, isCorrect: correctOpt === 'C' },
            { label: 'D', optionText: optD, isCorrect: correctOpt === 'D' },
          ].filter((o) => o.optionText.trim().length > 0)
        : undefined;

    const res = await authFetch('/api/admin/questions', {
      method: 'POST',
      body: JSON.stringify({
        code: qCode,
        subjectId: Number(qSubjectId),
        unitId: Number(qUnitId),
        topicId: Number(qTopicId),
        questionText: qText,
        questionType: qType,
        marks: Number(qMarks),
        difficulty: qDifficulty,
        answerKey: qType === 'mcq' ? correctOpt : qAnswerKey,
        solutionSteps: qSolution,
        options,
        paperId: qPaperId ? Number(qPaperId) : null,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Could not add question.');
      return;
    }
    setQCode('');
    setQText('');
    setQAnswerKey('');
    setQSolution('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setMessage('Question added and linked to repository.');
    await onRefreshCatalog();
    await loadAdmin();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF] inline-flex items-center gap-1 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Workspace
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.015em] text-[#1C1C1E] dark:text-white">
            Administration Console
          </h1>
          <p className="text-sm text-[#6E6E73] dark:text-[#98989D] mt-0.5">
            Manage curriculum papers, structured questions, answer keys, and platform records.
          </p>
        </div>
      </div>

      {message && <div className="ios-card p-3.5 text-xs font-semibold text-[#34C759]">{message}</div>}
      {error && <div className="ios-card p-3.5 text-xs font-semibold text-[#FF3B30]">{error}</div>}

      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="ios-card p-5">
            <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Registered Users</p>
            <p className="text-2xl font-bold text-[#1C1C1E] dark:text-white mt-1">{overview.usersCount}</p>
          </div>
          <div className="ios-card p-5">
            <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Completed Tests</p>
            <p className="text-2xl font-bold text-[#1C1C1E] dark:text-white mt-1">{overview.completedTestsCount}</p>
          </div>
          <div className="ios-card p-5">
            <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Published Papers</p>
            <p className="text-2xl font-bold text-[#1C1C1E] dark:text-white mt-1">{overview.catalog.papersCount}</p>
          </div>
          <div className="ios-card p-5">
            <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Published Questions</p>
            <p className="text-2xl font-bold text-[#1C1C1E] dark:text-white mt-1">{overview.catalog.questionsCount}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Publish Question Paper */}
        <form onSubmit={handleAddPaper} className="ios-card p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Publish Question Paper</h2>
          <select
            required
            value={paperSubjectId}
            onChange={(e) => setPaperSubjectId(e.target.value)}
            className="liquid-glass-input w-full h-10 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
          >
            <option value="">Select subject…</option>
            {(hierarchy?.subjects ?? []).map((s) => (
              <option key={s.id} value={s.id}>{s.code} · {s.name}</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              required
              value={paperCode}
              onChange={(e) => setPaperCode(e.target.value)}
              placeholder="Paper code (e.g. AU-CS3301-2026)"
              className="liquid-glass-input h-10 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
            />
            <input
              required
              type="number"
              value={paperYear}
              onChange={(e) => setPaperYear(Number(e.target.value))}
              className="h-10 px-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-sm font-mono text-[#1C1C1E] dark:text-white"
            />
          </div>
          <input
            required
            value={paperTitle}
            onChange={(e) => setPaperTitle(e.target.value)}
            placeholder="Full paper title"
            className="liquid-glass-input w-full h-10 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
          />
          <select
            value={paperType}
            onChange={(e) => setPaperType(e.target.value as typeof paperType)}
            className="liquid-glass-input w-full h-10 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
          >
            {['End-Sem', 'Mid-Sem', 'Board', 'Supplementary', 'Model'].map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <button
            type="submit"
            className="glass-press liquid-glass-primary h-10 px-5 rounded-full text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Publish Paper
          </button>
        </form>

        {/* Add Structured Question */}
        <form onSubmit={handleAddQuestion} className="ios-card p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Add Structured Question</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              required
              value={qCode}
              onChange={(e) => setQCode(e.target.value)}
              placeholder="Code (e.g. DS-101)"
              className="liquid-glass-input h-10 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
            />
            <select
              value={qType}
              onChange={(e) => setQType(e.target.value as typeof qType)}
              className="liquid-glass-input h-10 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
            >
              <option value="mcq">MCQ</option>
              <option value="numerical">Numerical</option>
              <option value="descriptive">Descriptive</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              required
              value={qSubjectId}
              onChange={(e) => {
                setQSubjectId(e.target.value);
                setQUnitId('');
                setQTopicId('');
              }}
              className="liquid-glass-input h-10 px-2 rounded-xl text-xs text-[#0F172A] dark:text-white"
            >
              <option value="">Subject…</option>
              {(hierarchy?.subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.code}</option>
              ))}
            </select>
            <select
              required
              value={qUnitId}
              onChange={(e) => {
                setQUnitId(e.target.value);
                setQTopicId('');
              }}
              className="liquid-glass-input h-10 px-2 rounded-xl text-xs text-[#0F172A] dark:text-white"
            >
              <option value="">Unit…</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>U{u.number}: {u.title}</option>
              ))}
            </select>
            <select
              required
              value={qTopicId}
              onChange={(e) => setQTopicId(e.target.value)}
              className="liquid-glass-input h-10 px-2 rounded-xl text-xs text-[#0F172A] dark:text-white"
            >
              <option value="">Topic…</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <textarea
            required
            rows={2}
            value={qText}
            onChange={(e) => setQText(e.target.value)}
            placeholder="Question text…"
            className="liquid-glass-input w-full p-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              min={1}
              value={qMarks}
              onChange={(e) => setQMarks(Number(e.target.value) || 2)}
              aria-label="Marks"
              className="h-10 px-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-xs font-mono text-[#1C1C1E] dark:text-white"
            />
            <select
              value={qDifficulty}
              onChange={(e) => setQDifficulty(e.target.value as typeof qDifficulty)}
              className="liquid-glass-input h-10 px-2 rounded-xl text-xs text-[#0F172A] dark:text-white"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <select
              value={qPaperId}
              onChange={(e) => setQPaperId(e.target.value)}
              className="liquid-glass-input h-10 px-2 rounded-xl text-xs text-[#0F172A] dark:text-white"
            >
              <option value="">Link paper (opt)</option>
              {papers.map((p) => (
                <option key={p.id} value={p.id}>{p.paperCode}</option>
              ))}
            </select>
          </div>
          {qType === 'mcq' ? (
            <div className="grid grid-cols-2 gap-2">
              <input value={optA} onChange={(e) => setOptA(e.target.value)} placeholder="Option A" className="liquid-glass-input h-9 px-3 rounded-lg text-xs text-[#0F172A] dark:text-white" />
              <input value={optB} onChange={(e) => setOptB(e.target.value)} placeholder="Option B" className="liquid-glass-input h-9 px-3 rounded-lg text-xs text-[#0F172A] dark:text-white" />
              <input value={optC} onChange={(e) => setOptC(e.target.value)} placeholder="Option C" className="liquid-glass-input h-9 px-3 rounded-lg text-xs text-[#0F172A] dark:text-white" />
              <input value={optD} onChange={(e) => setOptD(e.target.value)} placeholder="Option D" className="liquid-glass-input h-9 px-3 rounded-lg text-xs text-[#0F172A] dark:text-white" />
              <select
                value={correctOpt}
                onChange={(e) => setCorrectOpt(e.target.value as typeof correctOpt)}
                className="col-span-2 liquid-glass-input h-9 px-3 rounded-lg text-xs text-[#0F172A] dark:text-white"
              >
                <option value="A">Correct Answer: A</option>
                <option value="B">Correct Answer: B</option>
                <option value="C">Correct Answer: C</option>
                <option value="D">Correct Answer: D</option>
              </select>
            </div>
          ) : (
            <input
              required
              value={qAnswerKey}
              onChange={(e) => setQAnswerKey(e.target.value)}
              placeholder="Official answer key"
              className="liquid-glass-input w-full h-10 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
            />
          )}
          <textarea
            rows={2}
            value={qSolution}
            onChange={(e) => setQSolution(e.target.value)}
            placeholder="Step-by-step worked solution (optional)"
            className="liquid-glass-input w-full p-3 rounded-xl text-xs text-[#0F172A] dark:text-white"
          />
          <button
            type="submit"
            className="glass-press liquid-glass-primary h-10 px-5 rounded-full text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Save Question
          </button>
        </form>
      </div>

      {/* Existing Papers Table */}
      <div className="ios-card overflow-hidden">
        <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08]">
          <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Manage Question Papers</h2>
        </div>
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {papers.map((p) => (
            <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1C1C1E] dark:text-white truncate">{p.title}</p>
                <p className="text-xs text-[#6E6E73] dark:text-[#98989D] tabular-nums">{p.paperCode} · {p.questionCount} Qs</p>
              </div>
              <button
                type="button"
                aria-label={`Delete paper ${p.paperCode}`}
                onClick={async () => {
                  await authFetch(`/api/admin/papers/${p.id}`, { method: 'DELETE' });
                  await onRefreshCatalog();
                  await loadAdmin();
                }}
                className="p-2 text-[#FF3B30] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
