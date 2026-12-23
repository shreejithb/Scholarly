import { useEffect, useMemo, useState } from 'react';
import { Bookmark, FileText, Play, Search } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type { AcademicHierarchy, QuestionPaper, StructuredQuestion, TrendsPayload } from '../types/api';
import { ChartCanvas } from './ChartCanvas';

interface ExploreViewProps {
  hierarchy: AcademicHierarchy | null;
  initialSubTab?: 'papers' | 'questions' | 'trends';
  isSignedIn: boolean;
  onOpenPaper: (paperId: number) => void;
  onStartPaperSimulation: (paperId: number, title: string) => void;
  onRequireSignIn: () => void;
}

export function ExploreView({
  hierarchy,
  initialSubTab = 'papers',
  isSignedIn,
  onOpenPaper,
  onStartPaperSimulation,
  onRequireSignIn,
}: ExploreViewProps) {
  const [subTab, setSubTab] = useState<'papers' | 'questions' | 'trends'>(initialSubTab);
  const [search, setSearch] = useState('');
  const [levelId, setLevelId] = useState<string>('');
  const [subjectId, setSubjectId] = useState<string>('');
  const [unitId, setUnitId] = useState<string>('');
  const [topicId, setTopicId] = useState<string>('');
  const [year, setYear] = useState<string>('');
  const [examType, setExamType] = useState<string>('');
  const [difficulty, setDifficulty] = useState<string>('');
  const [qType, setQType] = useState<string>('');

  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [questions, setQuestions] = useState<StructuredQuestion[]>([]);
  const [trends, setTrends] = useState<TrendsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [bookmarked, setBookmarked] = useState<Set<number>>(new Set());
  const [expandedQ, setExpandedQ] = useState<number | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Filter subjects cascading by education level if chosen
  const filteredSubjects = useMemo(() => {
    if (!hierarchy) return [];
    if (!levelId) return hierarchy.subjects;
    const boardIds = new Set(
      hierarchy.boardsUniversities.filter((b) => b.educationLevelId === Number(levelId)).map((b) => b.id),
    );
    const curIds = new Set(hierarchy.curricula.filter((c) => boardIds.has(c.boardUniversityId)).map((c) => c.id));
    const progIds = new Set(hierarchy.programs.filter((p) => curIds.has(p.curriculumId)).map((p) => p.id));
    const deptIds = new Set(hierarchy.departments.filter((d) => progIds.has(d.programId)).map((d) => d.id));
    const semIds = new Set(hierarchy.semesters.filter((s) => deptIds.has(s.departmentId)).map((s) => s.id));
    return hierarchy.subjects.filter((s) => semIds.has(s.semesterId));
  }, [hierarchy, levelId]);

  const filteredUnits = useMemo(
    () => (hierarchy?.units ?? []).filter((u) => !subjectId || u.subjectId === Number(subjectId)),
    [hierarchy, subjectId],
  );
  const filteredTopics = useMemo(
    () => (hierarchy?.topics ?? []).filter((t) => !unitId || t.unitId === Number(unitId)),
    [hierarchy, unitId],
  );

  // Fetch Papers
  useEffect(() => {
    if (subTab !== 'papers') return;
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (subjectId) params.set('subjectId', subjectId);
    if (year) params.set('year', year);
    if (examType) params.set('examType', examType);
    if (search.trim()) params.set('q', search.trim());

    fetch(`/api/papers?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (active) setPapers(d.papers ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subTab, subjectId, year, examType, search]);

  // Fetch Questions
  useEffect(() => {
    if (subTab !== 'questions') return;
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (subjectId) params.set('subjectId', subjectId);
    if (unitId) params.set('unitId', unitId);
    if (topicId) params.set('topicId', topicId);
    if (year) params.set('year', year);
    if (difficulty) params.set('difficulty', difficulty);
    if (qType) params.set('questionType', qType);
    if (search.trim()) params.set('q', search.trim());

    fetch(`/api/questions?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (active) setQuestions(d.questions ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subTab, subjectId, unitId, topicId, year, difficulty, qType, search]);

  // Fetch Trends
  useEffect(() => {
    if (subTab !== 'trends') return;
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (subjectId) params.set('subjectId', subjectId);
    fetch(`/api/trends?${params.toString()}`)
      .then((r) => r.json())
      .then((d: TrendsPayload) => {
        if (active) setTrends(d);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subTab, subjectId]);

  const handleToggleBookmark = async (questionId: number) => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    const res = await authFetch('/api/revision/bookmarks', {
      method: 'POST',
      body: JSON.stringify({ questionId, action: 'toggle' }),
    });
    const d = await res.json();
    setBookmarked((prev) => {
      const next = new Set(prev);
      if (d.bookmarked) next.add(questionId);
      else next.delete(questionId);
      return next;
    });
  };

  const yearChartData = useMemo(
    () => ({
      labels: (trends?.yearDistribution ?? []).map((y) => String(y.year)),
      datasets: [
        {
          label: 'Questions Indexed',
          data: (trends?.yearDistribution ?? []).map((y) => y.questionCount),
          backgroundColor: '#007AFF',
          borderRadius: 8,
        },
      ],
    }),
    [trends],
  );

  const topicChartData = useMemo(
    () => ({
      labels: (trends?.topicFrequency ?? []).slice(0, 8).map((t) => t.topicName),
      datasets: [
        {
          label: 'Total Marks Across Past Papers',
          data: (trends?.topicFrequency ?? []).slice(0, 8).map((t) => t.totalMarks),
          backgroundColor: '#5856D6',
          borderRadius: 8,
        },
      ],
    }),
    [trends],
  );

  return (
    <div className="space-y-5">
      {/* Header + iOS Segmented Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.015em] text-[#1C1C1E] dark:text-white">
            Explore Repository
          </h1>
          <p className="text-sm text-[#6E6E73] dark:text-[#98989D] mt-1">
            Education Level → Board → Subject → Unit → Topic → Questions
          </p>
        </div>

        <div data-glass-group="explore-tabs" className="liquid-glass-segment flex items-center p-1 rounded-full self-start">
          {[
            { id: 'papers' as const, label: 'Question Papers' },
            { id: 'questions' as const, label: 'Question Bank' },
            { id: 'trends' as const, label: 'Exam Trends' },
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

      {/* Filter Bar */}
      <div data-glass-scroll className="ios-card p-4 space-y-3">
        {subTab !== 'trends' && (
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={subTab === 'papers' ? 'Search papers by title, subject, or code…' : 'Search specific questions or question code…'}
              aria-label="Search repository"
              className="liquid-glass-input w-full h-11 pl-10 pr-4 rounded-2xl text-sm text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8]"
            />
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <select
            aria-label="Filter by education level"
            value={levelId}
            onChange={(e) => {
              setLevelId(e.target.value);
              setSubjectId('');
              setUnitId('');
              setTopicId('');
            }}
            className="liquid-glass-input h-10 px-3 rounded-xl text-xs font-medium text-[#0F172A] dark:text-white"
          >
            <option value="">All Levels</option>
            {(hierarchy?.educationLevels ?? []).map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>

          <select
            aria-label="Filter by subject"
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setUnitId('');
              setTopicId('');
            }}
            className="liquid-glass-input h-10 px-3 rounded-xl text-xs font-medium text-[#0F172A] dark:text-white"
          >
            <option value="">All Subjects</option>
            {filteredSubjects.map((s) => (
              <option key={s.id} value={s.id}>{s.code} · {s.name}</option>
            ))}
          </select>

          {subTab !== 'trends' && (
            <select
              aria-label="Filter by exam year"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="liquid-glass-input h-10 px-3 rounded-xl text-xs font-medium text-[#0F172A] dark:text-white"
            >
              <option value="">All Years</option>
              {[2025, 2024, 2023, 2022].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          )}

          {subTab === 'papers' && (
            <select
              aria-label="Filter by exam type"
              value={examType}
              onChange={(e) => setExamType(e.target.value)}
              className="liquid-glass-input h-10 px-3 rounded-xl text-xs font-medium text-[#0F172A] dark:text-white"
            >
              <option value="">All Exam Types</option>
              {['End-Sem', 'Mid-Sem', 'Board', 'Supplementary', 'Model'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          )}

          {subTab === 'questions' && (
            <>
              <select
                aria-label="Filter by unit"
                value={unitId}
                onChange={(e) => {
                  setUnitId(e.target.value);
                  setTopicId('');
                }}
                className="liquid-glass-input h-10 px-3 rounded-xl text-xs font-medium text-[#0F172A] dark:text-white"
              >
                <option value="">All Units</option>
                {filteredUnits.map((u) => (
                  <option key={u.id} value={u.id}>Unit {u.number}: {u.title}</option>
                ))}
              </select>
              <select
                aria-label="Filter by topic"
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                className="liquid-glass-input h-10 px-3 rounded-xl text-xs font-medium text-[#0F172A] dark:text-white"
              >
                <option value="">All Topics</option>
                {filteredTopics.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <select
                aria-label="Filter by difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="liquid-glass-input h-10 px-3 rounded-xl text-xs font-medium text-[#0F172A] dark:text-white"
              >
                <option value="">All Difficulties</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <select
                aria-label="Filter by question type"
                value={qType}
                onChange={(e) => setQType(e.target.value)}
                className="liquid-glass-input h-10 px-3 rounded-xl text-xs font-medium text-[#0F172A] dark:text-white"
              >
                <option value="">All Types</option>
                <option value="mcq">MCQ</option>
                <option value="numerical">Numerical</option>
                <option value="descriptive">Descriptive</option>
              </select>
            </>
          )}
        </div>
      </div>

      {/* Papers Tab */}
      {subTab === 'papers' && (
        <div className="ios-card overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">Loading papers…</div>
          ) : papers.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
              No question papers match those filters.
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {papers.map((paper) => (
                <div
                  key={paper.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-black/[0.015] dark:hover:bg-white/[0.025] transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-[15px] font-bold text-[#1C1C1E] dark:text-white truncate">{paper.title}</p>
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989D] tabular-nums">
                      {paper.paperCode} · {paper.subjectCode} · {paper.examType} · {paper.examSession} {paper.examYear} · {paper.durationMinutes} min · {paper.totalMarks} marks · {paper.questionCount} questions
                    </p>
                  </div>
                  <div data-glass-group={`paper-actions-${paper.id}`} className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenPaper(paper.id)}
                      className="glass-press liquid-glass-control h-9 px-3.5 rounded-full text-xs font-semibold text-[#0F172A] dark:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      View / PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartPaperSimulation(paper.id, paper.title)}
                      className="glass-press liquid-glass-primary h-9 px-3.5 rounded-full text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Simulate
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Question Bank Tab */}
      {subTab === 'questions' && (
        <div className="ios-card overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">Loading questions…</div>
          ) : questions.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
              No questions match those filters.
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {questions.map((q) => {
                const isOpen = expandedQ === q.id;
                return (
                  <article key={q.id} className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 space-y-1.5 flex-1">
                        <p className="text-xs text-[#6E6E73] dark:text-[#98989D] tabular-nums">
                          <span className="font-mono font-semibold text-[#1C1C1E] dark:text-white">{q.code}</span>
                          {' · '}{q.subjectCode} · {q.unitTitle} · {q.topicName} · {q.marks} marks · {q.difficulty} · {q.questionType.toUpperCase()}
                        </p>
                        <p className="text-[15px] leading-relaxed font-medium text-[#1C1C1E] dark:text-white">
                          {q.questionText}
                        </p>
                        {q.yearsAppeared.length > 0 && (
                          <p className="text-xs text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                            Appeared in {q.yearsAppeared.length} {q.yearsAppeared.length === 1 ? 'year' : 'years'}: {q.yearsAppeared.join(', ')}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(q.id)}
                        aria-label={`Bookmark question ${q.code}`}
                        className={`glass-press h-9 w-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                          bookmarked.has(q.id)
                            ? 'liquid-glass-active-lens text-[#0066CC] dark:text-[#64B5FF]'
                            : 'liquid-glass-control text-[#475569] dark:text-[#CBD5E1]'
                        }`}
                      >
                        <Bookmark className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedQ(isOpen ? null : q.id)}
                      className="glass-press px-3 py-1 rounded-full liquid-glass-control text-xs font-semibold text-[#0066CC] dark:text-[#64B5FF] cursor-pointer"
                    >
                      {isOpen ? 'Hide Answer Key' : 'Show Answer Key & Solution'}
                    </button>

                    {isOpen && (
                      <div className="p-3.5 rounded-2xl liquid-glass-control space-y-1.5">
                        <p className="text-xs font-semibold text-[#0F172A] dark:text-white">
                          Answer Key: <span className="font-mono text-[#0066CC] dark:text-[#64B5FF]">{q.answerKey}</span>
                        </p>
                        {q.solutionSteps && (
                          <p className="text-xs text-[#334155] dark:text-[#E2E8F0] whitespace-pre-line leading-relaxed">
                            {q.solutionSteps}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Historical Trends Tab */}
      {subTab === 'trends' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="ios-card p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Year-wise Question Distribution</h2>
                <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Count of indexed questions across examination years</p>
              </div>
              <ChartCanvas type="bar" data={yearChartData} height={240} ariaLabel="Year-wise question distribution chart" />
            </div>

            <div className="ios-card p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Marks Weightage by Topic</h2>
                <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Cumulative marks allocated across historical papers</p>
              </div>
              <ChartCanvas type="bar" data={topicChartData} height={240} ariaLabel="Marks distribution by topic chart" />
            </div>
          </div>

          <div className="ios-card overflow-hidden">
            <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08]">
              <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Frequently Repeated Historical Questions</h2>
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-0.5">
                Historical frequency reflects past papers only and does not guarantee future exam appearances.
              </p>
            </div>
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {(trends?.repeatedQuestions ?? []).map((rq) => (
                <div key={rq.questionId} className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-medium text-[#1C1C1E] dark:text-white">{rq.questionText}</p>
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989D] tabular-nums">
                      {rq.subjectCode} · {rq.topicName} · {rq.marks} marks · {rq.difficulty}
                    </p>
                  </div>
                  <div className="text-left sm:text-right shrink-0 tabular-nums">
                    <p className="text-xs font-bold text-[#007AFF] dark:text-[#0A84FF]">
                      {rq.appearanceCount} appearances
                    </p>
                    <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D]">{rq.years.join(', ')}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
