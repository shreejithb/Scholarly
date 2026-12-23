export interface PatternSectionInput {
  sectionName: string;
  questionCount: number;
  marksEach: number;
  questionTypes: Array<'mcq' | 'numerical' | 'descriptive'>;
  description?: string;
}

export interface SelectableQuestion {
  id: number;
  subjectId: number;
  unitId: number;
  topicId: number;
  questionType: 'mcq' | 'numerical' | 'descriptive';
  marks: number;
  difficulty: 'easy' | 'medium' | 'hard';
  answerKey: string;
  numericalTolerance?: number;
  options?: Array<{ id: number; label: string; optionText: string; isCorrect: boolean }>;
}

export interface ResponseEvaluation {
  isCorrect: boolean | null;
  marksAwarded: number;
  manualEvaluationStatus: 'auto' | 'pending' | 'self_correct' | 'self_partial' | 'self_incorrect';
}

export interface ThresholdConfig {
  highPriorityBelow: number;
  guidedPracticeBelow: number;
  moderateRevisionBelow: number;
}

export const DEFAULT_THRESHOLDS: ThresholdConfig = {
  highPriorityBelow: 40,
  guidedPracticeBelow: 60,
  moderateRevisionBelow: 80,
};

export type PriorityLevel = 'high_priority' | 'guided_practice' | 'moderate_revision' | 'advanced';

export interface PriorityClassification {
  level: PriorityLevel;
  label: string;
  actionSummary: string;
  rank: number;
}

/**
 * Deterministic scoring engine for MCQ, Numerical, and Descriptive answers.
 * Zero AI/ML — relies strictly on exact option matching, numeric tolerance math,
 * and explicit student self-evaluation for descriptive responses.
 */
export function evaluateQuestionResponse(params: {
  questionType: 'mcq' | 'numerical' | 'descriptive';
  marks: number;
  negativeMarks?: number;
  selectedOptionId?: number | null;
  responseText?: string;
  answerKey?: string;
  numericalTolerance?: number;
  options?: Array<{ id: number; isCorrect: boolean }>;
  manualOverride?: 'self_correct' | 'self_partial' | 'self_incorrect';
}): ResponseEvaluation {
  const maxMarks = Math.max(0, Number(params.marks) || 0);
  const negMarks = Math.max(0, Number(params.negativeMarks) || 0);
  const text = (params.responseText ?? '').trim();

  if (params.questionType === 'mcq') {
    if (!params.selectedOptionId) {
      return { isCorrect: null, marksAwarded: 0, manualEvaluationStatus: 'auto' };
    }
    const chosen = (params.options ?? []).find((o) => o.id === params.selectedOptionId);
    if (chosen && chosen.isCorrect) {
      return { isCorrect: true, marksAwarded: maxMarks, manualEvaluationStatus: 'auto' };
    }
    return {
      isCorrect: false,
      marksAwarded: negMarks > 0 ? -negMarks : 0,
      manualEvaluationStatus: 'auto',
    };
  }

  if (params.questionType === 'numerical') {
    if (!text) {
      return { isCorrect: null, marksAwarded: 0, manualEvaluationStatus: 'auto' };
    }
    const cleanedAnswer = text.replace(/,/g, '').replace(/[^0-9eE.+-]/g, '');
    const cleanedKey = (params.answerKey ?? '').replace(/,/g, '').replace(/[^0-9eE.+-]/g, '');
    const userVal = Number(cleanedAnswer);
    const keyVal = Number(cleanedKey);
    const tol = typeof params.numericalTolerance === 'number' && params.numericalTolerance >= 0
      ? params.numericalTolerance
      : 0.01;

    if (!Number.isNaN(userVal) && !Number.isNaN(keyVal) && cleanedAnswer.length > 0 && cleanedKey.length > 0) {
      if (Math.abs(userVal - keyVal) <= tol) {
        return { isCorrect: true, marksAwarded: maxMarks, manualEvaluationStatus: 'auto' };
      }
      return {
        isCorrect: false,
        marksAwarded: negMarks > 0 ? -negMarks : 0,
        manualEvaluationStatus: 'auto',
      };
    }

    // Fallback exact normalized string compare if key contains units/fractions
    const normalizedUser = text.toLowerCase().replace(/\s+/g, '');
    const normalizedKey = (params.answerKey ?? '').toLowerCase().replace(/\s+/g, '');
    const isMatch = normalizedKey.length > 0 && normalizedUser === normalizedKey;
    return {
      isCorrect: isMatch,
      marksAwarded: isMatch ? maxMarks : negMarks > 0 ? -negMarks : 0,
      manualEvaluationStatus: 'auto',
    };
  }

  // Descriptive question: manual / self-evaluation workflow
  if (params.manualOverride === 'self_correct') {
    return { isCorrect: true, marksAwarded: maxMarks, manualEvaluationStatus: 'self_correct' };
  }
  if (params.manualOverride === 'self_partial') {
    const partial = Math.round(maxMarks * 0.5 * 100) / 100;
    return { isCorrect: true, marksAwarded: partial, manualEvaluationStatus: 'self_partial' };
  }
  if (params.manualOverride === 'self_incorrect') {
    return { isCorrect: false, marksAwarded: 0, manualEvaluationStatus: 'self_incorrect' };
  }
  if (!text) {
    return { isCorrect: null, marksAwarded: 0, manualEvaluationStatus: 'auto' };
  }
  return { isCorrect: null, marksAwarded: 0, manualEvaluationStatus: 'pending' };
}

/**
 * Rule-based exam pattern selection algorithm.
 * Matches section question types and marks distribution strictly without duplicating questions.
 */
export function selectQuestionsForPattern<T extends SelectableQuestion>(
  pool: T[],
  pattern: PatternSectionInput[],
  seed = 1,
): {
  selected: Array<{ question: T; sectionName: string; questionOrder: number; marks: number }>;
  shortfalls: Array<{ sectionName: string; requested: number; fulfilled: number }>;
  totalMarks: number;
} {
  const usedIds = new Set<number>();
  const selected: Array<{ question: T; sectionName: string; questionOrder: number; marks: number }> = [];
  const shortfalls: Array<{ sectionName: string; requested: number; fulfilled: number }> = [];

  // Deterministic pseudo-random shuffle using LCG so results are reproducible
  let state = Math.abs(seed || 1) % 2147483647;
  const nextRand = () => {
    state = (state * 48271) % 2147483647;
    return (state - 1) / 2147483646;
  };

  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  let order = 1;
  let totalMarks = 0;

  for (const section of pattern) {
    const count = Math.max(0, section.questionCount);
    const allowedTypes = new Set(section.questionTypes);

    // Priority 1: exact type AND exact marks match
    const exactMatches = shuffled.filter(
      (q) => !usedIds.has(q.id) && allowedTypes.has(q.questionType) && q.marks === section.marksEach,
    );
    // Priority 2: matching question type regardless of marks
    const typeMatches = shuffled.filter(
      (q) => !usedIds.has(q.id) && allowedTypes.has(q.questionType) && q.marks !== section.marksEach,
    );
    // Priority 3: any remaining unused question in pool
    const fallbackMatches = shuffled.filter(
      (q) => !usedIds.has(q.id) && !allowedTypes.has(q.questionType),
    );

    const candidates = [...exactMatches, ...typeMatches, ...fallbackMatches].slice(0, count);

    for (const q of candidates) {
      usedIds.add(q.id);
      selected.push({
        question: q,
        sectionName: section.sectionName,
        questionOrder: order++,
        marks: section.marksEach,
      });
      totalMarks += section.marksEach;
    }

    if (candidates.length < count) {
      shortfalls.push({
        sectionName: section.sectionName,
        requested: count,
        fulfilled: candidates.length,
      });
    }
  }

  return { selected, shortfalls, totalMarks };
}

/**
 * Configurable rule-based accuracy priority classifier.
 */
export function classifyAccuracyPriority(
  accuracyPercent: number,
  thresholds: ThresholdConfig = DEFAULT_THRESHOLDS,
): PriorityClassification {
  const high = thresholds.highPriorityBelow;
  const guided = thresholds.guidedPracticeBelow;
  const moderate = thresholds.moderateRevisionBelow;

  if (accuracyPercent < high) {
    return {
      level: 'high_priority',
      label: 'High-priority revision',
      actionSummary: 'Rebuild core fundamentals and solve untimed examples before timed drills.',
      rank: 1,
    };
  }
  if (accuracyPercent < guided) {
    return {
      level: 'guided_practice',
      label: 'Guided practice',
      actionSummary: 'Work through structured previous-year questions and review step-by-step solutions.',
      rank: 2,
    };
  }
  if (accuracyPercent < moderate) {
    return {
      level: 'moderate_revision',
      label: 'Moderate revision',
      actionSummary: 'Target remaining mistakes and tighten accuracy with timed unit quizzes.',
      rank: 3,
    };
  }
  return {
    level: 'advanced',
    label: 'Advanced practice',
    actionSummary: 'Maintain mastery with harder problems and full-length mock examinations.',
    rank: 4,
  };
}

export interface TopicStatInput {
  topicId: number;
  topicName: string;
  subjectId: number;
  subjectName: string;
  attempted: number;
  correct: number;
  accuracyPercent: number;
}

export interface GeneratedStudyTask {
  dayNumber: number;
  dueDate: string;
  subjectId: number | null;
  topicId: number | null;
  priority: 'high' | 'medium' | 'low';
  taskType: 'revision' | 'basic_practice' | 'pyq_practice' | 'timed_test' | 'mistake_review' | 'mock_exam' | 'evaluation';
  title: string;
  description: string;
  targetCount: number;
}

function addDaysIso(baseDateIso: string, days: number): string {
  const d = new Date(`${baseDateIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Rule-based Seven-Day Improvement Plan generator derived from real topic accuracies.
 */
export function generateSevenDayPlan(
  topicStats: TopicStatInput[],
  startDateIso: string,
  thresholds: ThresholdConfig = DEFAULT_THRESHOLDS,
): {
  title: string;
  tasks: GeneratedStudyTask[];
  focusTopics: TopicStatInput[];
  baselineAccuracy: number;
} {
  const ranked = [...topicStats]
    .filter((t) => t.attempted > 0)
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent || b.attempted - a.attempted);

  const primary = ranked[0] ?? null;
  const secondary = ranked[1] ?? primary;
  const tertiary = ranked[2] ?? secondary;

  const totalAttempted = ranked.reduce((acc, t) => acc + t.attempted, 0);
  const totalCorrect = ranked.reduce((acc, t) => acc + t.correct, 0);
  const baselineAccuracy = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 1000) / 10 : 0;

  const toPriority = (stat: TopicStatInput | null): 'high' | 'medium' | 'low' => {
    if (!stat) return 'medium';
    const cls = classifyAccuracyPriority(stat.accuracyPercent, thresholds);
    if (cls.level === 'high_priority') return 'high';
    if (cls.level === 'guided_practice' || cls.level === 'moderate_revision') return 'medium';
    return 'low';
  };

  const primaryName = primary ? primary.topicName : 'Core syllabus topics';
  const secondaryName = secondary ? secondary.topicName : primaryName;
  const primarySubject = primary ? primary.subjectName : 'selected subjects';

  const tasks: GeneratedStudyTask[] = [
    {
      dayNumber: 1,
      dueDate: addDaysIso(startDateIso, 0),
      subjectId: primary?.subjectId ?? null,
      topicId: primary?.topicId ?? null,
      priority: toPriority(primary),
      taskType: 'revision',
      title: `Revise fundamentals: ${primaryName}`,
      description: primary
        ? `Current accuracy is ${primary.accuracyPercent}%. Review definitions, formulas, and key worked derivations in ${primarySubject}.`
        : 'Review core definitions and key formulas across your enrolled subjects.',
      targetCount: 1,
    },
    {
      dayNumber: 2,
      dueDate: addDaysIso(startDateIso, 1),
      subjectId: primary?.subjectId ?? null,
      topicId: primary?.topicId ?? null,
      priority: toPriority(primary),
      taskType: 'basic_practice',
      title: `Solve easy & medium questions: ${primaryName}`,
      description: 'Complete focused untimed practice questions to reinforce step-by-step recall.',
      targetCount: 6,
    },
    {
      dayNumber: 3,
      dueDate: addDaysIso(startDateIso, 2),
      subjectId: secondary?.subjectId ?? null,
      topicId: secondary?.topicId ?? null,
      priority: toPriority(secondary),
      taskType: 'pyq_practice',
      title: `Practise previous-year questions: ${secondaryName}`,
      description: 'Attempt historical examination questions and inspect mark allocations and solution steps.',
      targetCount: 6,
    },
    {
      dayNumber: 4,
      dueDate: addDaysIso(startDateIso, 3),
      subjectId: primary?.subjectId ?? null,
      topicId: primary?.topicId ?? null,
      priority: 'medium',
      taskType: 'timed_test',
      title: `Attempt a timed topic test: ${primaryName}`,
      description: 'Simulate exam pacing with a timed topic drill to measure speed and accuracy together.',
      targetCount: 5,
    },
    {
      dayNumber: 5,
      dueDate: addDaysIso(startDateIso, 4),
      subjectId: tertiary?.subjectId ?? null,
      topicId: tertiary?.topicId ?? null,
      priority: 'high',
      taskType: 'mistake_review',
      title: 'Revise Mistake Notebook entries',
      description: 'Reattempt every previously incorrect question until moved from Needs Review to Mastered.',
      targetCount: 5,
    },
    {
      dayNumber: 6,
      dueDate: addDaysIso(startDateIso, 5),
      subjectId: primary?.subjectId ?? null,
      topicId: null,
      priority: 'medium',
      taskType: 'mock_exam',
      title: `Attempt a mock examination (${primarySubject})`,
      description: 'Take a structured section-based mock examination under real duration and marking rules.',
      targetCount: 1,
    },
    {
      dayNumber: 7,
      dueDate: addDaysIso(startDateIso, 6),
      subjectId: null,
      topicId: null,
      priority: 'low',
      taskType: 'evaluation',
      title: 'Evaluate improvement and regenerate plan',
      description: 'Compare your post-revision accuracy against baseline and update next week’s priority queue.',
      targetCount: 1,
    },
  ];

  return {
    title: primary ? `7-Day Focus Plan: ${primaryName}` : '7-Day Foundation Plan',
    tasks,
    focusTopics: ranked.slice(0, 3),
    baselineAccuracy,
  };
}

/**
 * Pure achievement evaluator based strictly on authentic student activity counts.
 */
export interface AchievementInput {
  totalResponses: number;
  correctResponses: number;
  submittedMocks: number;
  streakDays: number;
  mistakesMastered: number;
  completedTasks: number;
  bestMockAccuracy: number;
}

export interface BadgeDefinition {
  badgeCode: string;
  badgeTitle: string;
  badgeDescription: string;
}

export function evaluateUnlockedBadges(stats: AchievementInput): BadgeDefinition[] {
  const badges: BadgeDefinition[] = [];

  if (stats.totalResponses >= 1) {
    badges.push({
      badgeCode: 'first_step',
      badgeTitle: 'First Answer',
      badgeDescription: 'Submitted your first practice question response.',
    });
  }
  if (stats.totalResponses >= 20) {
    badges.push({
      badgeCode: 'steady_practitioner',
      badgeTitle: 'Steady Practitioner',
      badgeDescription: 'Practised 20 or more structured questions.',
    });
  }
  if (stats.submittedMocks >= 1) {
    badges.push({
      badgeCode: 'mock_challenger',
      badgeTitle: 'Exam Ready',
      badgeDescription: 'Completed your first timed mock examination.',
    });
  }
  if (stats.bestMockAccuracy >= 80) {
    badges.push({
      badgeCode: 'high_scorer',
      badgeTitle: 'Distinction Pace',
      badgeDescription: 'Achieved 80% or higher accuracy in a mock test.',
    });
  }
  if (stats.streakDays >= 3) {
    badges.push({
      badgeCode: 'streak_3',
      badgeTitle: 'Three-Day Momentum',
      badgeDescription: 'Studied consistently for 3 consecutive days.',
    });
  }
  if (stats.streakDays >= 7) {
    badges.push({
      badgeCode: 'streak_7',
      badgeTitle: 'Weekly Consistency',
      badgeDescription: 'Maintained a 7-day study streak.',
    });
  }
  if (stats.mistakesMastered >= 3) {
    badges.push({
      badgeCode: 'mistake_turnaround',
      badgeTitle: 'Turnaround Scholar',
      badgeDescription: 'Mastered 3 questions from your Mistake Notebook.',
    });
  }
  if (stats.completedTasks >= 5) {
    badges.push({
      badgeCode: 'planner_executor',
      badgeTitle: 'Plan Executor',
      badgeDescription: 'Completed 5 tasks inside your Improvement Plan.',
    });
  }

  return badges;
}

/**
 * Pure date streak calculator.
 */
export function computeUpdatedStreak(
  lastStudyDateIso: string | null,
  currentStreak: number,
  longestStreak: number,
  todayIso: string,
): { streakDays: number; longestStreak: number; incremented: boolean } {
  if (lastStudyDateIso === todayIso) {
    return {
      streakDays: Math.max(1, currentStreak),
      longestStreak: Math.max(1, longestStreak, currentStreak),
      incremented: false,
    };
  }
  const yesterdayIso = addDaysIso(todayIso, -1);
  if (lastStudyDateIso === yesterdayIso) {
    const next = currentStreak + 1;
    return {
      streakDays: next,
      longestStreak: Math.max(longestStreak, next),
      incremented: true,
    };
  }
  return {
    streakDays: 1,
    longestStreak: Math.max(longestStreak, 1),
    incremented: true,
  };
}

/**
 * Calculates overall percentage and handles zero-division gracefully.
 */
export function roundPercent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}
