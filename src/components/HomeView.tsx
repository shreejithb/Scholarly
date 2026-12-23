import { ArrowRight, BookOpen, ClipboardCheck, Compass, Flame, RotateCcw, TrendingUp } from 'lucide-react';
import type { CatalogOverview, MePayload, QuestionPaper, TestSummary } from '../types/api';
import type { NavTab } from './TopNavAndTabBar';

interface HomeViewProps {
  overview: CatalogOverview | null;
  me: MePayload | null;
  recentPapers: QuestionPaper[];
  recentTests: TestSummary[];
  onNavigate: (tab: NavTab, subTab?: string) => void;
  onOpenPaper: (paperId: number) => void;
  onOpenProfile: () => void;
  onResumeTest: (testId: number) => void;
}

export function HomeView({
  overview,
  me,
  recentPapers,
  recentTests,
  onNavigate,
  onOpenPaper,
  onOpenProfile,
  onResumeTest,
}: HomeViewProps) {
  const goalPct = me
    ? Math.min(100, Math.round((me.todayAnsweredCount / Math.max(1, me.profile.dailyGoalQuestions)) * 100))
    : 0;
  const ringRadius = 30;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (goalPct / 100) * ringCirc;

  const yearSpan =
    overview && overview.yearsCovered.length > 0
      ? `${Math.min(...overview.yearsCovered)}–${Math.max(...overview.yearsCovered)}`
      : '—';

  return (
    <div className="space-y-6">
      {/* Top Hero Split */}
      <section data-glass-group="home-hero" className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        <div data-glass-scroll className="lg:col-span-2 ios-card p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
              Learn · Practise · Evaluate · Improve · Repeat
            </p>
            <h1 className="text-[clamp(1.75rem,3vw,2.55rem)] leading-[1.15] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-white [text-wrap:balance]">
              {me ? `Welcome back, ${me.user.name.split(' ')[0]}` : 'Turn past exam papers into measurable mastery.'}
            </h1>
            <p className="text-[15px] leading-relaxed text-[#475569] dark:text-[#CBD5E1] max-w-2xl">
              {me
                ? 'Continue structured practice, attempt timed exam simulations, and review your rule-based improvement plan powered entirely by your real performance data.'
                : 'Structured previous-year question libraries across boards and universities, automated scoring, mock exam simulations, and deterministic improvement plans.'}
            </p>
          </div>

          <div data-glass-group="hero-ctas" className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('explore')}
              className="glass-press liquid-glass-primary h-11 px-5 rounded-full text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              Browse Question Papers
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('practice')}
              className="glass-press liquid-glass-control h-11 px-5 rounded-full text-[#0F172A] dark:text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              Start Practice
            </button>
          </div>
        </div>

        {/* Daily Focus Card */}
        <div data-glass-scroll className="ios-card p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">Daily Study Goal</p>
              <h2 className="text-xl font-bold text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                {me ? `${me.todayAnsweredCount} / ${me.profile.dailyGoalQuestions}` : 'Sign in to track'}
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#CBD5E1] mt-1">
                {me ? 'Questions answered today' : 'Personal goals, streaks & analytics'}
              </p>
            </div>
            <svg width="74" height="74" viewBox="0 0 74 74" className="shrink-0 -rotate-90" aria-label={`Daily goal ${goalPct}% complete`}>
              <circle
                cx="37"
                cy="37"
                r={ringRadius}
                fill="none"
                strokeWidth="7"
                className="stroke-slate-900/10 dark:stroke-white/15"
              />
              <circle
                cx="37"
                cy="37"
                r={ringRadius}
                fill="none"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                className="stroke-[#007AFF] dark:stroke-[#3B82F6] transition-all duration-300"
              />
            </svg>
          </div>

          {me ? (
            <div data-glass-group="home-daily-stats" className="grid grid-cols-3 gap-2.5 pt-3 border-t border-black/[0.06] dark:border-white/[0.10] tabular-nums">
              <div className="glass-press liquid-glass-control rounded-2xl p-2.5">
                <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1]">Streak</p>
                <p className="text-base font-bold text-[#0F172A] dark:text-white inline-flex items-center gap-1 mt-0.5">
                  <Flame className="w-3.5 h-3.5 text-[#FF9500]" />
                  {me.profile.streakDays}d
                </p>
              </div>
              <div className="glass-press liquid-glass-control rounded-2xl p-2.5">
                <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1]">XP</p>
                <p className="text-base font-bold text-[#0F172A] dark:text-white mt-0.5">{me.profile.totalXp}</p>
              </div>
              <div className="glass-press liquid-glass-control rounded-2xl p-2.5">
                <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1]">Mistakes</p>
                <p className="text-base font-bold text-[#0F172A] dark:text-white mt-0.5">{me.mistakeCount}</p>
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.10]">
              <div className="space-y-1.5 text-xs text-[#475569] dark:text-[#CBD5E1]">
                <p>Save board, curriculum & subject selections</p>
                <p>Log missed questions in your Mistake Notebook</p>
                <p>Generate deterministic 7-day improvement plans</p>
              </div>
              <button
                type="button"
                onClick={onOpenProfile}
                className="glass-press liquid-glass-control h-10 w-full rounded-full text-sm font-semibold text-[#0066CC] dark:text-[#64B5FF] cursor-pointer"
              >
                Configure Academic Profile
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Full-Width 4-Column Archive Overview Strip */}
      <section aria-label="Archive summary" data-glass-group="home-metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          data-glass-scroll
          onClick={() => onNavigate('explore', 'papers')}
          className="glass-press ios-card p-5 text-left cursor-pointer"
        >
          <p className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">Question Papers</p>
          <p className="text-3xl font-bold text-[#0F172A] dark:text-white tabular-nums mt-1">
            {overview?.papersCount ?? '—'}
          </p>
          <p className="text-xs text-[#475569] dark:text-[#CBD5E1] mt-1 tabular-nums">Years {yearSpan}</p>
        </button>
        <button
          type="button"
          data-glass-scroll
          onClick={() => onNavigate('explore', 'questions')}
          className="glass-press ios-card p-5 text-left cursor-pointer"
        >
          <p className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">Indexed Questions</p>
          <p className="text-3xl font-bold text-[#0F172A] dark:text-white tabular-nums mt-1">
            {overview?.questionsCount ?? '—'}
          </p>
          <p className="text-xs text-[#475569] dark:text-[#CBD5E1] mt-1">MCQ, numerical & descriptive</p>
        </button>
        <button
          type="button"
          data-glass-scroll
          onClick={() => onNavigate('explore', 'papers')}
          className="glass-press ios-card p-5 text-left cursor-pointer"
        >
          <p className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">Boards & Universities</p>
          <p className="text-3xl font-bold text-[#0F172A] dark:text-white tabular-nums mt-1">
            {overview?.boardsCount ?? '—'}
          </p>
          <p className="text-xs text-[#475569] dark:text-[#CBD5E1] mt-1">{overview?.subjectsCount ?? 0} subjects catalogued</p>
        </button>
        <button
          type="button"
          data-glass-scroll
          onClick={() => onNavigate('explore', 'trends')}
          className="glass-press ios-card p-5 text-left cursor-pointer"
        >
          <p className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">Multi-Year Repeats</p>
          <p className="text-3xl font-bold text-[#0F172A] dark:text-white tabular-nums mt-1">
            {overview?.repeatedQuestionsCount ?? '—'}
          </p>
          <p className="text-xs text-[#475569] dark:text-[#CBD5E1] mt-1">Verified across past exams</p>
        </button>
      </section>

      {/* Quick Study Actions */}
      <section data-glass-group="home-actions" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { title: 'Paper Library', desc: 'Filter by year, term & board', icon: Compass, tab: 'explore' as NavTab },
          { title: 'Mistake Notebook', desc: 'Revisit missed questions', icon: RotateCcw, tab: 'practice' as NavTab, sub: 'mistakes' },
          { title: 'Mock Exam Centre', desc: 'Timed pattern simulations', icon: ClipboardCheck, tab: 'mocks' as NavTab },
          { title: 'Question Trends', desc: 'Frequency & marks insights', icon: TrendingUp, tab: 'explore' as NavTab, sub: 'trends' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.title}
              type="button"
              data-glass-scroll
              onClick={() => onNavigate(item.tab, item.sub)}
              className="glass-press ios-card p-5 text-left flex flex-col gap-3 cursor-pointer"
            >
              <span className="w-10 h-10 rounded-2xl bg-[#007AFF]/14 dark:bg-[#0A84FF]/22 border border-white/60 dark:border-white/15 text-[#0066CC] dark:text-[#64B5FF] flex items-center justify-center shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.75)]">
                <Icon className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#0F172A] dark:text-white">{item.title}</p>
                <p className="text-xs text-[#475569] dark:text-[#CBD5E1] mt-0.5">{item.desc}</p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Two-Column Recent Papers & Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div data-glass-scroll className="ios-card overflow-hidden">
          <div className="px-5 py-4 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.10]">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">Recent Question Papers</h2>
            <button
              type="button"
              onClick={() => onNavigate('explore')}
              className="glass-press px-3 py-1.5 rounded-full liquid-glass-control text-xs font-semibold text-[#0066CC] dark:text-[#64B5FF] cursor-pointer"
            >
              View All
            </button>
          </div>
          <div data-glass-group="home-papers" className="divide-y divide-black/[0.06] dark:divide-white/[0.10]">
            {recentPapers.slice(0, 5).map((paper) => (
              <button
                key={paper.id}
                type="button"
                onClick={() => onOpenPaper(paper.id)}
                className="glass-press w-full px-5 py-3.5 text-left hover:bg-white/30 dark:hover:bg-white/[0.06] flex items-center justify-between gap-4 cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-white truncate">{paper.title}</p>
                  <p className="text-xs text-[#475569] dark:text-[#CBD5E1] mt-0.5 tabular-nums">
                    {paper.subjectCode} · {paper.examType} · {paper.examYear} · {paper.questionCount} questions
                  </p>
                </div>
                <span className="font-mono text-xs font-medium text-[#475569] dark:text-[#CBD5E1] shrink-0 tabular-nums">
                  {paper.totalMarks}m
                </span>
              </button>
            ))}
          </div>
        </div>

        <div data-glass-scroll className="ios-card overflow-hidden">
          <div className="px-5 py-4 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.10]">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">Recent Activity & Recommended Revision</h2>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="glass-press px-3 py-1.5 rounded-full liquid-glass-control text-xs font-semibold text-[#0066CC] dark:text-[#64B5FF] cursor-pointer"
            >
              Analytics
            </button>
          </div>

          {!me || recentTests.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <BookOpen className="w-8 h-8 mx-auto text-[#64748B] dark:text-[#94A3B8]" />
              <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                {me ? 'No completed sessions yet' : 'Sign in to record your activity'}
              </p>
              <p className="text-xs text-[#475569] dark:text-[#CBD5E1] max-w-xs mx-auto">
                Your accuracy, weak-topic priorities, and revision schedule are calculated strictly from real completed sessions.
              </p>
              <button
                type="button"
                onClick={() => (me ? onNavigate('practice') : onOpenProfile())}
                className="glass-press liquid-glass-primary h-10 px-5 rounded-full text-xs font-semibold cursor-pointer"
              >
                {me ? 'Start First Practice Session' : 'Sign In'}
              </button>
            </div>
          ) : (
            <div data-glass-group="home-activity" className="divide-y divide-black/[0.06] dark:divide-white/[0.10]">
              {recentTests.slice(0, 5).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onResumeTest(t.id)}
                  className="glass-press w-full px-5 py-3.5 text-left hover:bg-white/30 dark:hover:bg-white/[0.06] flex items-center justify-between gap-4 cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] dark:text-white truncate">{t.title}</p>
                    <p className="text-xs text-[#475569] dark:text-[#CBD5E1] mt-0.5 tabular-nums">
                      {t.testType === 'practice' ? 'Practice' : 'Mock Exam'} · {t.status === 'submitted' ? 'Completed' : 'In Progress'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#0066CC] dark:text-[#64B5FF] shrink-0 tabular-nums">
                    {t.result ? `${t.result.accuracyPercent}%` : 'Resume'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
