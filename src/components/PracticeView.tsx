import { useCallback, useEffect, useState } from 'react';
import { Bookmark, FolderPlus, Play, RotateCcw, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type { AcademicHierarchy, RevisionPayload, TestSummary } from '../types/api';

interface PracticeViewProps {
  hierarchy: AcademicHierarchy | null;
  initialSubTab?: 'new' | 'mistakes' | 'bookmarks' | 'history';
  isSignedIn: boolean;
  onStartSession: (config: Record<string, unknown>) => Promise<void>;
  onOpenTest: (testId: number) => void;
  onRequireSignIn: () => void;
}

const MODES = [
  { id: 'topic', label: 'Topic-wise' },
  { id: 'unit', label: 'Unit-wise' },
  { id: 'subject', label: 'Subject-wise' },
  { id: 'pyq', label: 'Previous-Year' },
  { id: 'random', label: 'Random Mix' },
  { id: 'difficulty', label: 'Difficulty-based' },
  { id: 'custom', label: 'Custom Rules' },
] as const;

export function PracticeView({
  hierarchy,
  initialSubTab = 'new',
  isSignedIn,
  onStartSession,
  onOpenTest,
  onRequireSignIn,
}: PracticeViewProps) {
  const [subTab, setSubTab] = useState<'new' | 'mistakes' | 'bookmarks' | 'history'>(initialSubTab);
  const [mode, setMode] = useState<string>('subject');
  const [subjectId, setSubjectId] = useState<string>('');
  const [unitId, setUnitId] = useState<string>('');
  const [topicId, setTopicId] = useState<string>('');
  const [difficulty, setDifficulty] = useState<string>('');
  const [questionType, setQuestionType] = useState<string>('');
  const [count, setCount] = useState(5);
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const [revision, setRevision] = useState<RevisionPayload | null>(null);
  const [history, setHistory] = useState<TestSummary[]>([]);
  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const loadRevision = useCallback(async () => {
    if (!isSignedIn) return;
    const res = await authFetch('/api/revision');
    if (res.ok) setRevision(await res.json());
  }, [isSignedIn]);

  const loadHistory = useCallback(async () => {
    if (!isSignedIn) return;
    const res = await authFetch('/api/tests');
    if (res.ok) {
      const d = await res.json();
      setHistory((d.tests ?? []).filter((t: TestSummary) => t.testType === 'practice'));
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (subTab === 'mistakes' || subTab === 'bookmarks') void loadRevision();
    if (subTab === 'history') void loadHistory();
  }, [subTab, loadRevision, loadHistory]);

  const filteredUnits = (hierarchy?.units ?? []).filter((u) => !subjectId || u.subjectId === Number(subjectId));
  const filteredTopics = (hierarchy?.topics ?? []).filter((t) => !unitId || t.unitId === Number(unitId));

  const handleLaunch = async () => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setError('');
    setStarting(true);
    try {
      await onStartSession({
        title: `${MODES.find((m) => m.id === mode)?.label || 'Custom'} Practice`,
        testType: 'practice',
        mode,
        subjectId: subjectId ? Number(subjectId) : null,
        unitId: unitId ? Number(unitId) : null,
        topicId: topicId ? Number(topicId) : null,
        difficulty: difficulty || null,
        questionType: questionType || null,
        count,
        durationMinutes,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start practice session.');
    } finally {
      setStarting(false);
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (!colName.trim()) return;
    const res = await authFetch('/api/revision/collections', {
      method: 'POST',
      body: JSON.stringify({ name: colName.trim(), description: colDesc.trim() }),
    });
    if (res.ok) {
      setColName('');
      setColDesc('');
      await loadRevision();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.015em] text-[#1C1C1E] dark:text-white">
            Practice & Revision
          </h1>
          <p className="text-sm text-[#6E6E73] dark:text-[#98989D] mt-1">
            Structured practice modes, Mistake Notebook, and personal revision collections.
          </p>
        </div>

        <div data-glass-group="practice-tabs" className="liquid-glass-segment flex items-center p-1 rounded-full overflow-x-auto no-scrollbar max-w-full">
          {[
            { id: 'new' as const, label: 'New Session' },
            { id: 'mistakes' as const, label: 'Mistakes' },
            { id: 'bookmarks' as const, label: 'Bookmarks' },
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

      {/* New Practice Session Builder */}
      {subTab === 'new' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div data-glass-scroll className="lg:col-span-2 ios-card p-5 sm:p-6 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#0F172A] dark:text-white">Select Practice Mode</p>
              <div data-glass-group="practice-modes" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`glass-press h-10 px-3 rounded-full text-xs font-semibold cursor-pointer ${
                      mode === m.id
                        ? 'liquid-glass-primary text-white'
                        : 'liquid-glass-control text-[#0F172A] dark:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Subject</span>
                <select
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    setUnitId('');
                    setTopicId('');
                  }}
                  className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
                >
                  <option value="">All subjects</option>
                  {(hierarchy?.subjects ?? []).map((s) => (
                    <option key={s.id} value={s.id}>{s.code} · {s.name}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Unit</span>
                <select
                  value={unitId}
                  onChange={(e) => {
                    setUnitId(e.target.value);
                    setTopicId('');
                  }}
                  className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
                >
                  <option value="">All units</option>
                  {filteredUnits.map((u) => (
                    <option key={u.id} value={u.id}>Unit {u.number}: {u.title}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Topic</span>
                <select
                  value={topicId}
                  onChange={(e) => setTopicId(e.target.value)}
                  className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
                >
                  <option value="">All topics</option>
                  {filteredTopics.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Difficulty</span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
                >
                  <option value="">Mixed difficulty</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Question Type</span>
                <select
                  value={questionType}
                  onChange={(e) => setQuestionType(e.target.value)}
                  className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
                >
                  <option value="">All question types</option>
                  <option value="mcq">Multiple Choice (MCQ)</option>
                  <option value="numerical">Numerical</option>
                  <option value="descriptive">Descriptive</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Questions</span>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={count}
                    onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 5))}
                    className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm font-mono tabular-nums text-[#0F172A] dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Timer (min)</span>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Math.max(1, Number(e.target.value) || 15))}
                    className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm font-mono tabular-nums text-[#0F172A] dark:text-white"
                  />
                </label>
              </div>
            </div>

            {error && <p className="text-xs text-[#FF3B30] dark:text-[#FF453A]">{error}</p>}

            <button
              type="button"
              disabled={starting}
              onClick={handleLaunch}
              className="glass-press liquid-glass-primary h-12 px-6 rounded-full text-white text-sm font-semibold inline-flex items-center justify-center gap-2 w-full sm:w-auto cursor-pointer disabled:opacity-60"
            >
              <Play className="w-4 h-4" />
              {starting ? 'Starting Session…' : 'Start Practice Session'}
            </button>
          </div>

          <div data-glass-scroll className="ios-card p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">Retry Incorrect Questions</h2>
            <p className="text-xs text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
              Every MCQ, numerical, or self-marked descriptive question you miss is automatically logged in your Mistake Notebook so you can reattempt until mastered.
            </p>
            <button
              type="button"
              onClick={() => {
                if (!isSignedIn) {
                  onRequireSignIn();
                  return;
                }
                void onStartSession({
                  title: 'Mistake Notebook Drill',
                  testType: 'practice',
                  mode: 'mistakes',
                  count: 10,
                  durationMinutes: 20,
                });
              }}
              className="glass-press liquid-glass-control w-full h-11 rounded-full text-sm font-semibold text-[#0F172A] dark:text-white inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Launch Mistake Drill
            </button>
          </div>
        </div>
      )}

      {/* Mistake Notebook */}
      {subTab === 'mistakes' && (
        <div className="ios-card overflow-hidden">
          {!isSignedIn ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-[#1C1C1E] dark:text-white">Sign in to access your Mistake Notebook</p>
              <button type="button" onClick={onRequireSignIn} className="ios-tap h-10 px-5 rounded-xl bg-[#007AFF] text-white text-xs font-semibold cursor-pointer">
                Sign In
              </button>
            </div>
          ) : (revision?.mistakes ?? []).length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
              No mistakes logged yet. Incorrect practice and mock answers appear here automatically.
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {revision!.mistakes.map((m) => (
                <div key={m.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-medium text-[#1C1C1E] dark:text-white">{m.question.questionText}</p>
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989D] tabular-nums">
                      {m.question.subjectCode} · {m.question.topicName} · Wrong {m.timesWrong}× · Corrected {m.timesCorrected}× ·{' '}
                      <span className={m.status === 'mastered' ? 'text-[#34C759]' : m.status === 'improving' ? 'text-[#FF9500]' : 'text-[#FF3B30]'}>
                        {m.status === 'mastered' ? 'Mastered' : m.status === 'improving' ? 'Improving' : 'Needs Review'}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onStartSession({
                        title: `Retry ${m.question.code}`,
                        testType: 'practice',
                        questionIds: [m.questionId],
                        durationMinutes: 5,
                      })
                    }
                    className="ios-tap h-9 px-3.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-xs font-semibold text-[#1C1C1E] dark:text-white shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bookmarks & Collections */}
      {subTab === 'bookmarks' && (
        <div className="space-y-5">
          {!isSignedIn ? (
            <div className="ios-card p-10 text-center space-y-3">
              <Bookmark className="w-7 h-7 mx-auto text-[#8E8E93]" />
              <p className="text-sm font-semibold text-[#1C1C1E] dark:text-white">Sign in to save bookmarks and custom collections</p>
              <button type="button" onClick={onRequireSignIn} className="ios-tap h-10 px-5 rounded-xl bg-[#007AFF] text-white text-xs font-semibold cursor-pointer">
                Sign In
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 ios-card overflow-hidden">
                <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08]">
                  <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Bookmarked Questions</h2>
                </div>
                {(revision?.bookmarks ?? []).length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
                    Bookmark questions from Explore or during Practice to build your revision list.
                  </div>
                ) : (
                  <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {revision!.bookmarks.map((b) => (
                      <div key={b.id} className="p-4 sm:px-5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#1C1C1E] dark:text-white">{b.question.questionText}</p>
                          <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-0.5">
                            {b.question.subjectCode} · {b.question.topicName} · {b.question.marks} marks
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await authFetch('/api/revision/bookmarks', {
                              method: 'POST',
                              body: JSON.stringify({ questionId: b.questionId, action: 'toggle' }),
                            });
                            await loadRevision();
                          }}
                          className="text-xs font-semibold text-[#FF3B30] dark:text-[#FF453A] cursor-pointer shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="ios-card p-5 space-y-4">
                <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Revision Collections</h2>
                <form onSubmit={handleCreateCollection} className="space-y-2.5">
                  <input
                    value={colName}
                    onChange={(e) => setColName(e.target.value)}
                    placeholder="Collection name (e.g. Finals Formulas)"
                    className="liquid-glass-input w-full h-10 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
                  />
                  <input
                    value={colDesc}
                    onChange={(e) => setColDesc(e.target.value)}
                    placeholder="Optional short note"
                    className="liquid-glass-input w-full h-10 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
                  />
                  <button
                    type="submit"
                    className="ios-tap w-full h-10 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    Create Collection
                  </button>
                </form>

                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                  {(revision?.collections ?? []).map((c) => (
                    <div key={c.id} className="py-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1C1C1E] dark:text-white truncate">{c.name}</p>
                        <p className="text-xs text-[#6E6E73] dark:text-[#98989D] tabular-nums">
                          {c.itemQuestionIds.length} saved questions
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete collection ${c.name}`}
                        onClick={async () => {
                          await authFetch(`/api/revision/collections/${c.id}`, { method: 'DELETE' });
                          await loadRevision();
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
          )}
        </div>
      )}

      {/* Practice History */}
      {subTab === 'history' && (
        <div className="ios-card overflow-hidden">
          {!isSignedIn ? (
            <div className="p-10 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
              Sign in to view your completed practice history.
            </div>
          ) : history.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
              No practice sessions recorded yet.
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
                      {new Date(t.startedAt).toLocaleDateString()} · {t.status === 'submitted' ? 'Submitted' : 'In Progress'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                    {t.result ? `${t.result.accuracyPercent}%` : 'Resume'}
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
