import type { ExamPatternSection } from '../db/schema.ts';

export interface EducationLevel {
  id: number;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

export interface BoardUniversity {
  id: number;
  educationLevelId: number;
  name: string;
  shortCode: string;
  kind: string;
}

export interface Curriculum {
  id: number;
  boardUniversityId: number;
  name: string;
  code: string;
  effectiveYear: number;
}

export interface Program {
  id: number;
  curriculumId: number;
  name: string;
  classOrYearLabel: string;
  levelType: string;
}

export interface Department {
  id: number;
  programId: number;
  name: string;
  shortCode: string;
}

export interface Semester {
  id: number;
  departmentId: number;
  number: number;
  label: string;
}

export interface Subject {
  id: number;
  semesterId: number;
  code: string;
  name: string;
  credits: number;
  description: string;
}

export interface Unit {
  id: number;
  subjectId: number;
  number: number;
  title: string;
  description: string;
}

export interface Topic {
  id: number;
  unitId: number;
  name: string;
  summary: string;
}

export interface AcademicHierarchy {
  educationLevels: EducationLevel[];
  boardsUniversities: BoardUniversity[];
  curricula: Curriculum[];
  programs: Program[];
  departments: Department[];
  semesters: Semester[];
  subjects: Subject[];
  units: Unit[];
  topics: Topic[];
}

export interface AnswerOption {
  id: number;
  questionId: number;
  label: string;
  optionText: string;
  isCorrect: boolean;
}

export interface StructuredQuestion {
  id: number;
  code: string;
  subjectId: number;
  subjectName: string;
  subjectCode: string;
  unitId: number;
  unitTitle: string;
  topicId: number;
  topicName: string;
  questionText: string;
  questionType: 'mcq' | 'numerical' | 'descriptive';
  marks: number;
  difficulty: 'easy' | 'medium' | 'hard';
  answerKey: string;
  numericalTolerance: number;
  solutionSteps: string;
  isPublished: boolean;
  options: AnswerOption[];
  yearsAppeared: number[];
  appearanceCount: number;
  paperReferences: Array<{ paperId: number; paperCode: string; title: string; examYear: number; sectionName: string }>;
}

export interface QuestionPaper {
  id: number;
  subjectId: number;
  subjectName: string;
  subjectCode: string;
  paperCode: string;
  title: string;
  examYear: number;
  examSession: string;
  examType: string;
  durationMinutes: number;
  totalMarks: number;
  patternJson: ExamPatternSection[];
  instructions: string;
  isPublished: boolean;
  questionCount: number;
}

export interface StudentProfile {
  id: number;
  userId: number;
  educationLevelId: number | null;
  boardUniversityId: number | null;
  curriculumId: number | null;
  programId: number | null;
  departmentId: number | null;
  semesterId: number | null;
  selectedSubjectIds: number[];
  dailyGoalQuestions: number;
  streakDays: number;
  longestStreak: number;
  lastStudyDate: string | null;
  totalXp: number;
  thresholdHighPriority: number;
  thresholdGuidedPractice: number;
  thresholdModerateRevision: number;
  onboardingCompleted: boolean;
}

export interface MePayload {
  user: {
    id: number;
    uid: string;
    email: string;
    name: string;
    role: 'student' | 'admin';
  };
  profile: StudentProfile;
  badges: Array<{ id: number; badgeCode: string; badgeTitle: string; badgeDescription: string; earnedAt: string }>;
  todayAnsweredCount: number;
  mistakeCount: number;
  bookmarkCount: number;
}

export interface CatalogOverview {
  boardsCount: number;
  subjectsCount: number;
  papersCount: number;
  questionsCount: number;
  yearsCovered: number[];
  repeatedQuestionsCount: number;
}

export interface TrendsPayload {
  repeatedQuestions: Array<{
    questionId: number;
    code: string;
    questionText: string;
    subjectCode: string;
    subjectName: string;
    topicName: string;
    marks: number;
    difficulty: string;
    appearanceCount: number;
    years: number[];
  }>;
  topicFrequency: Array<{
    topicId: number;
    topicName: string;
    subjectCode: string;
    appearances: number;
    totalMarks: number;
    questionCount: number;
  }>;
  yearDistribution: Array<{ year: number; questionCount: number; paperCount: number; totalMarks: number }>;
  examTypeDistribution: Array<{ examType: string; paperCount: number }>;
}

export interface TestSummary {
  id: number;
  title: string;
  testType: string;
  subjectId: number | null;
  subjectName: string | null;
  durationMinutes: number;
  totalMarks: number;
  negativeMarkingPerWrong: number;
  status: 'in_progress' | 'submitted';
  startedAt: string;
  submittedAt: string | null;
  result: {
    totalQuestions: number;
    attemptedCount: number;
    correctCount: number;
    incorrectCount: number;
    unattemptedCount: number;
    marksObtained: number;
    maxMarks: number;
    accuracyPercent: number;
    avgTimeSeconds: number;
  } | null;
}

export interface ActiveTestPayload {
  test: TestSummary & {
    patternJson: ExamPatternSection[];
  };
  items: Array<{
    testQuestionId: number;
    questionId: number;
    sectionName: string;
    questionOrder: number;
    marks: number;
    negativeMarks: number;
    question: StructuredQuestion;
    response: {
      selectedOptionId: number | null;
      responseText: string;
      isCorrect: boolean | null;
      marksAwarded: number;
      manualEvaluationStatus: string;
      timeSpentSeconds: number;
      markedForReview: boolean;
    } | null;
  }>;
  shortfalls?: Array<{ sectionName: string; requested: number; fulfilled: number }>;
}

export interface AnalyticsPayload {
  overallAccuracy: number;
  totalAttempted: number;
  totalCorrect: number;
  totalIncorrect: number;
  totalUnattempted: number;
  avgTimeSeconds: number;
  submittedTestsCount: number;
  subjectBreakdown: Array<{
    subjectId: number;
    subjectCode: string;
    subjectName: string;
    attempted: number;
    correct: number;
    accuracyPercent: number;
    priorityLabel: string;
    priorityLevel: string;
  }>;
  unitBreakdown: Array<{
    unitId: number;
    unitTitle: string;
    subjectName: string;
    attempted: number;
    correct: number;
    accuracyPercent: number;
  }>;
  topicBreakdown: Array<{
    topicId: number;
    topicName: string;
    subjectId: number;
    subjectName: string;
    attempted: number;
    correct: number;
    incorrect: number;
    accuracyPercent: number;
    priorityLabel: string;
    priorityLevel: string;
    actionSummary: string;
  }>;
  mockHistory: Array<{
    testId: number;
    title: string;
    testType: string;
    accuracyPercent: number;
    marksObtained: number;
    maxMarks: number;
    completedAt: string;
  }>;
  thresholds: {
    highPriorityBelow: number;
    guidedPracticeBelow: number;
    moderateRevisionBelow: number;
  };
}

export interface PlannerPayload {
  activePlan: {
    id: number;
    title: string;
    generatedFromAccuracy: number;
    startDate: string;
    endDate: string;
    status: string;
  } | null;
  tasks: Array<{
    id: number;
    dayNumber: number;
    dueDate: string;
    subjectId: number | null;
    topicId: number | null;
    priority: 'high' | 'medium' | 'low';
    taskType: string;
    title: string;
    description: string;
    targetCount: number;
    isCompleted: boolean;
    completedAt: string | null;
  }>;
  schedules: Array<{
    id: number;
    topicId: number;
    topicName: string;
    subjectName: string;
    scheduledDate: string;
    intervalDays: number;
    status: string;
    notes: string;
  }>;
  thresholds: {
    highPriorityBelow: number;
    guidedPracticeBelow: number;
    moderateRevisionBelow: number;
  };
  weakTopics: Array<{
    topicId: number;
    topicName: string;
    subjectName: string;
    accuracyPercent: number;
    attempted: number;
    priorityLabel: string;
    priorityLevel: string;
  }>;
}

export interface RevisionPayload {
  bookmarks: Array<{
    id: number;
    questionId: number;
    isDifficult: boolean;
    note: string;
    createdAt: string;
    question: StructuredQuestion;
  }>;
  mistakes: Array<{
    id: number;
    questionId: number;
    timesWrong: number;
    timesCorrected: number;
    status: 'needs_review' | 'improving' | 'mastered';
    lastWrongAt: string;
    question: StructuredQuestion;
  }>;
  collections: Array<{
    id: number;
    name: string;
    description: string;
    itemQuestionIds: number[];
    createdAt: string;
  }>;
}

export interface GamificationPayload {
  streakDays: number;
  longestStreak: number;
  totalXp: number;
  dailyGoalQuestions: number;
  todayAnsweredCount: number;
  weeklyAnsweredCount: number;
  weeklyTarget: number;
  personalBestMockAccuracy: number;
  badges: Array<{ badgeCode: string; badgeTitle: string; badgeDescription: string; earnedAt: string | null; unlocked: boolean }>;
  recentXp: Array<{ id: number; amount: number; reason: string; sourceType: string; createdAt: string }>;
  leaderboard: Array<{ rank: number; displayName: string; totalXp: number; streakDays: number; isCurrentUser: boolean }>;
}
