import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Calendar, Check, Flame, RefreshCw } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type {
  AcademicHierarchy,
  AnalyticsPayload,
  GamificationPayload,
  PlannerPayload,
} from '../types/api';
import { ChartCanvas } from './ChartCanvas';

interface ProgressViewProps {
  hierarchy: AcademicHierarchy | null;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
  onOpenSettings: () => void;
}

export function ProgressView({
  hierarchy,
  isSignedIn,
  onRequireSignIn,
  onOpenSettings,
}: ProgressViewProps) {
  const [subTab, setSubTab] = useState<'analytics' | 'planner' | 'achievements'>('analytics');
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [planner, setPlanner] = useState<PlannerPayload | null>(null);
  const [gamification, setGamification] = useState<GamificationPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  const [schedTopicId, setSchedTopicId] = useState<string>('');
  const [schedDate, setSchedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [schedNotes, setSchedNotes] = useState('');

  const loadAll = useCallback(async () => {
    if (!isSignedIn) return;
    setLoading(true);
    try {
      const [aRes, pRes, gRes] = await Promise.all([
        authFetch('/api/analytics'),
        authFetch('/api/planner'),
        authFetch('/api/gamification'),
      ]);
      if (aRes.ok) setAnalytics(await aRes.json());
      if (pRes.ok) setPlanner(await pRes.json());
      if (gRes.ok) setGamification(await gRes.json());
    } finally {
      setLoading(false);
    }
  }, [isSignedIn]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleGeneratePlan = async () => {
    setGenerating(true);
    try {
      const res = await authFetch('/api/planner/generate', { method: 'POST' });
      if (res.ok) await loadAll();
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleTask = async (taskId: number, current: boolean) => {
    const res = await authFetch(`/api/planner/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isCompleted: !current }),
    });
    if (res.ok) await loadAll();
  };

  const handleAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedTopicId || !schedDate) return;
    const res = await authFetch('/api/planner/schedules', {
      method: 'POST',
      body: JSON.stringify({
        topicId: Number(schedTopicId),
        scheduledDate: schedDate,
        notes: schedNotes.trim(),
      }),
    });
    if (res.ok) {
      setSchedNotes('');
      await loadAll();
    }
  };

  const subjectChart = useMemo(
    () => ({
      labels: (analytics?.subjectBreakdown ?? []).map((s) => s.subjectCode),
      datasets: [
        {
          label: 'Accuracy %',
          data: (analytics?.subjectBreakdown ?? []).map((s) => s.accuracyPercent),
          backgroundColor: '#007AFF',
          borderRadius: 8,
        },
      ],
    }),
    [analytics],
  );

  const mockTrendChart = useMemo(
    () => ({
      labels: (analytics?.mockHistory ?? []).map((m, i) => `#${i + 1}`),
      datasets: [
        {
          label: 'Score Accuracy %',
          data: (analytics?.mockHistory ?? []).map((m) => m.accuracyPercent),
          borderColor: '#34C759',
          backgroundColor: 'rgba(52,199,89,0.12)',
          fill: true,
          tension: 0.3,
        },
      ],
    }),
    [analytics],
  );

  const outcomeDoughnut = useMemo(
    () => ({
      labels: ['Correct', 'Incorrect', 'Unattempted'],
      datasets: [
        {
          data: [
            analytics?.totalCorrect ?? 0,
            analytics?.totalIncorrect ?? 0,
            analytics?.totalUnattempted ?? 0,
          ],
          backgroundColor: ['#34C759', '#FF3B30', '#C7C7CC'],
          borderWidth: 0,
        },
      ],
    }),
    [analytics],
  );

  if (!isSignedIn) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.015em] text-[#1C1C1E] dark:text-white">
            Progress & Improvement
          </h1>
          <p className="text-sm text-[#6E6E73] dark:text-[#98989D] mt-1">
            Real performance analytics, rule-based 7-day study plans, and earned achievements.
          </p>
        </div>
        <div data-glass-scroll className="ios-card p-10 sm:p-14 text-center space-y-4">
          <Award className="w-10 h-10 mx-auto text-[#007AFF] dark:text-[#64B5FF]" />
          <h2 className="text-xl font-bold text-[#0F172A] dark:text-white">
            Your Analytics Come Strictly From Real Activity
          </h2>
          <p className="text-sm text-[#475569] dark:text-[#CBD5E1] max-w-md mx-auto leading-relaxed">
            Sign in to record practice sessions and mock exams. Scholarly never displays fabricated percentages, fake streaks, or simulated student scores.
          </p>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="glass-press liquid-glass-primary h-11 px-6 rounded-full text-white text-sm font-semibold cursor-pointer"
          >
            Sign In to Track Progress
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.015em] text-[#1C1C1E] dark:text-white">
            Progress & Improvement
          </h1>
          <p className="text-sm text-[#6E6E73] dark:text-[#98989D] mt-1">
            Calculated live from stored answers, mock scores, and configurable revision rules.
          </p>
        </div>

        <div data-glass-group="progress-tabs" className="liquid-glass-segment flex items-center p-1 rounded-full self-start">
          {[
            { id: 'analytics' as const, label: 'Analytics' },
            { id: 'planner' as const, label: '7-Day Plan' },
            { id: 'achievements' as const, label: 'Achievements' },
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

      {loading && !analytics && (
        <div className="ios-card p-12 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
          Calculating analytics…
        </div>
      )}

      {/* Analytics Sub-Tab */}
      {subTab === 'analytics' && analytics && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="ios-card p-5">
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Overall Accuracy</p>
              <p className="text-3xl font-bold text-[#1C1C1E] dark:text-white mt-1">{analytics.overallAccuracy}%</p>
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-1">{analytics.totalAttempted} graded answers</p>
            </div>
            <div className="ios-card p-5">
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Correct / Incorrect</p>
              <p className="text-3xl font-bold text-[#1C1C1E] dark:text-white mt-1">
                {analytics.totalCorrect} / {analytics.totalIncorrect}
              </p>
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-1">{analytics.totalUnattempted} skipped in tests</p>
            </div>
            <div className="ios-card p-5">
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Avg Time / Question</p>
              <p className="text-3xl font-bold text-[#1C1C1E] dark:text-white mt-1">{analytics.avgTimeSeconds}s</p>
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-1">Measured across attempts</p>
            </div>
            <div className="ios-card p-5">
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Completed Sessions</p>
              <p className="text-3xl font-bold text-[#1C1C1E] dark:text-white mt-1">{analytics.submittedTestsCount}</p>
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-1">Practice & mock tests</p>
            </div>
          </div>

          {analytics.totalAttempted === 0 ? (
            <div className="ios-card p-10 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
              Complete at least one practice or mock session to populate your accuracy charts and topic priorities.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="ios-card p-5 space-y-2">
                  <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Subject Accuracy</h2>
                  <ChartCanvas type="bar" data={subjectChart} height={220} ariaLabel="Subject accuracy chart" />
                </div>
                <div className="ios-card p-5 space-y-2">
                  <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Performance Trend</h2>
                  <ChartCanvas type="line" data={mockTrendChart} height={220} ariaLabel="Historical test score trend chart" />
                </div>
                <div className="ios-card p-5 space-y-2">
                  <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Response Breakdown</h2>
                  <ChartCanvas type="doughnut" data={outcomeDoughnut} height={220} ariaLabel="Answer outcome distribution chart" />
                </div>
              </div>

              <div className="ios-card overflow-hidden">
                <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Topic Accuracy & Revision Priorities</h2>
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989D] tabular-nums">
                      Rules: &lt;{analytics.thresholds.highPriorityBelow}% High Priority · &lt;{analytics.thresholds.guidedPracticeBelow}% Guided · &lt;{analytics.thresholds.moderateRevisionBelow}% Moderate
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF] cursor-pointer"
                  >
                    Edit Thresholds
                  </button>
                </div>
                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                  {analytics.topicBreakdown.map((t) => (
                    <div key={t.topicId} className="p-4 sm:px-5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[#1C1C1E] dark:text-white">{t.topicName}</p>
                          <p className="text-xs text-[#6E6E73] dark:text-[#98989D] tabular-nums">
                            {t.subjectName} · {t.correct}/{t.attempted} correct · {t.priorityLabel}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-bold text-[#1C1C1E] dark:text-white tabular-nums">
                          {t.accuracyPercent}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E5E5EA] dark:bg-[#2C2C2E] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            t.priorityLevel === 'high_priority'
                              ? 'bg-[#FF3B30]'
                              : t.priorityLevel === 'guided_practice'
                                ? 'bg-[#FF9500]'
                                : t.priorityLevel === 'moderate_revision'
                                  ? 'bg-[#007AFF]'
                                  : 'bg-[#34C759]'
                          }`}
                          style={{ width: `${Math.min(100, t.accuracyPercent)}%` }}
                        />
                      </div>
                      <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">{t.actionSummary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* 7-Day Improvement Planner */}
      {subTab === 'planner' && planner && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 ios-card overflow-hidden">
            <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">
                  {planner.activePlan?.title || 'Seven-Day Improvement Plan'}
                </h2>
                <p className="text-xs text-[#6E6E73] dark:text-[#98989D] tabular-nums">
                  {planner.activePlan
                    ? `${planner.activePlan.startDate} to ${planner.activePlan.endDate} · Baseline ${planner.activePlan.generatedFromAccuracy}%`
                    : 'Generated deterministically from your topic accuracy rankings'}
                </p>
              </div>
              <button
                type="button"
                disabled={generating}
                onClick={handleGeneratePlan}
                className="ios-tap h-9 px-4 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {generating ? 'Building…' : planner.activePlan ? 'Re-evaluate & Update Plan' : 'Generate 7-Day Plan'}
              </button>
            </div>

            {planner.tasks.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#6E6E73] dark:text-[#98989D]">
                Click “Generate 7-Day Plan” to build a rule-based study sequence tailored to your weak topics.
              </div>
            ) : (
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                {planner.tasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => handleToggleTask(task.id, task.isCompleted)}
                    className="w-full p-4 sm:px-5 text-left flex items-start gap-3.5 hover:bg-black/[0.015] dark:hover:bg-white/[0.025] cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                        task.isCompleted
                          ? 'bg-[#34C759] text-white'
                          : 'border border-black/20 dark:border-white/25'
                      }`}
                    >
                      {task.isCompleted && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className={`text-sm font-semibold ${task.isCompleted ? 'line-through text-[#8E8E93]' : 'text-[#1C1C1E] dark:text-white'}`}>
                        Day {task.dayNumber}: {task.title}
                      </p>
                      <p className="text-xs text-[#6E6E73] dark:text-[#98989D] leading-relaxed">
                        {task.description}
                      </p>
                      <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] tabular-nums">
                        Due {task.dueDate} · Priority: {task.priority}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Revision Schedule Calendar */}
          <div className="ios-card p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#007AFF]" />
              Revision Schedule
            </h2>
            <form onSubmit={handleAddSchedule} className="space-y-2.5">
              <select
                value={schedTopicId}
                onChange={(e) => setSchedTopicId(e.target.value)}
                aria-label="Select topic to schedule"
                className="liquid-glass-input w-full h-10 px-3 rounded-xl text-xs text-[#0F172A] dark:text-white"
              >
                <option value="">Select topic…</option>
                {(hierarchy?.topics ?? []).map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <input
                type="date"
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
                className="liquid-glass-input w-full h-10 px-3 rounded-xl text-xs text-[#0F172A] dark:text-white"
              />
              <input
                value={schedNotes}
                onChange={(e) => setSchedNotes(e.target.value)}
                placeholder="Reminder note"
                className="liquid-glass-input w-full h-10 px-3 rounded-xl text-xs text-[#0F172A] dark:text-white"
              />
              <button
                type="submit"
                className="glass-press liquid-glass-control w-full h-10 rounded-full text-xs font-semibold text-[#0066CC] dark:text-[#64B5FF] cursor-pointer"
              >
                Schedule Revision
              </button>
            </form>

            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {planner.schedules.map((sc) => (
                <div key={sc.id} className="py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className={`text-xs font-semibold truncate ${sc.status === 'done' ? 'line-through text-[#8E8E93]' : 'text-[#1C1C1E] dark:text-white'}`}>
                      {sc.topicName}
                    </p>
                    <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] tabular-nums">{sc.scheduledDate}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await authFetch(`/api/planner/schedules/${sc.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: sc.status === 'done' ? 'pending' : 'done' }),
                      });
                      await loadAll();
                    }}
                    className="text-xs font-semibold text-[#007AFF] cursor-pointer shrink-0"
                  >
                    {sc.status === 'done' ? 'Undo' : 'Done'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Achievements & Streaks */}
      {subTab === 'achievements' && gamification && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="ios-card p-5">
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Current Streak</p>
              <p className="text-3xl font-bold text-[#1C1C1E] dark:text-white mt-1 inline-flex items-center gap-1.5">
                <Flame className="w-6 h-6 text-[#FF9500]" />
                {gamification.streakDays}d
              </p>
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-1">Best: {gamification.longestStreak} days</p>
            </div>
            <div className="ios-card p-5">
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Total XP</p>
              <p className="text-3xl font-bold text-[#1C1C1E] dark:text-white mt-1">{gamification.totalXp}</p>
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-1">Earned from practice & exams</p>
            </div>
            <div className="ios-card p-5">
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Weekly Challenge</p>
              <p className="text-3xl font-bold text-[#1C1C1E] dark:text-white mt-1">
                {gamification.weeklyAnsweredCount}/{gamification.weeklyTarget}
              </p>
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-1">Questions past 7 days</p>
            </div>
            <div className="ios-card p-5">
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">Personal Best Mock</p>
              <p className="text-3xl font-bold text-[#1C1C1E] dark:text-white mt-1">
                {gamification.personalBestMockAccuracy}%
              </p>
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-1">Highest timed score</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 ios-card p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Achievement Milestones</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {gamification.badges.map((b) => (
                  <div
                    key={b.badgeCode}
                    className={`p-4 rounded-2xl ${
                      b.unlocked
                        ? 'bg-[#007AFF]/10 dark:bg-[#0A84FF]/15'
                        : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] opacity-70'
                    }`}
                  >
                    <p className={`text-sm font-bold ${b.unlocked ? 'text-[#007AFF] dark:text-[#0A84FF]' : 'text-[#1C1C1E] dark:text-white'}`}>
                      {b.badgeTitle}
                    </p>
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-1">{b.badgeDescription}</p>
                    <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] mt-2">
                      {b.unlocked && b.earnedAt ? `Earned ${new Date(b.earnedAt).toLocaleDateString()}` : 'Locked'}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="ios-card p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Leaderboard</h2>
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                {gamification.leaderboard.map((row) => (
                  <div key={row.rank} className="py-2.5 flex items-center justify-between gap-2 tabular-nums">
                    <div className="min-w-0">
                      <p className={`text-sm font-semibold truncate ${row.isCurrentUser ? 'text-[#007AFF] dark:text-[#0A84FF]' : 'text-[#1C1C1E] dark:text-white'}`}>
                        {row.rank}. {row.displayName} {row.isCurrentUser && '(You)'}
                      </p>
                      <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D]">{row.streakDays}-day streak</p>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#1C1C1E] dark:text-white">{row.totalXp} XP</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
