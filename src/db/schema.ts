import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ── 1. Users & Authentication ───────────────────────────────────────────────

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  name: text('name').notNull().default('Student'),
  role: text('role').notNull().default('student'), // 'student' | 'admin'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ── 2. Academic Hierarchy ───────────────────────────────────────────────────

export const educationLevels = pgTable('education_levels', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const boardsUniversities = pgTable('boards_universities', {
  id: serial('id').primaryKey(),
  educationLevelId: integer('education_level_id')
    .references(() => educationLevels.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  shortCode: text('short_code').notNull(),
  kind: text('kind').notNull().default('board'), // 'board' | 'university'
});

export const curricula = pgTable('curricula', {
  id: serial('id').primaryKey(),
  boardUniversityId: integer('board_university_id')
    .references(() => boardsUniversities.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  code: text('code').notNull(),
  effectiveYear: integer('effective_year').notNull().default(2024),
});

export const programs = pgTable('programs', {
  id: serial('id').primaryKey(),
  curriculumId: integer('curriculum_id')
    .references(() => curricula.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  classOrYearLabel: text('class_or_year_label').notNull(),
  levelType: text('level_type').notNull().default('degree'),
});

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  programId: integer('program_id')
    .references(() => programs.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  shortCode: text('short_code').notNull(),
});

export const semesters = pgTable('semesters', {
  id: serial('id').primaryKey(),
  departmentId: integer('department_id')
    .references(() => departments.id, { onDelete: 'cascade' })
    .notNull(),
  number: integer('number').notNull(),
  label: text('label').notNull(),
});

export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  semesterId: integer('semester_id')
    .references(() => semesters.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  credits: integer('credits').notNull().default(3),
  description: text('description').notNull().default(''),
});

export const units = pgTable('units', {
  id: serial('id').primaryKey(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  number: integer('number').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
});

export const topics = pgTable('topics', {
  id: serial('id').primaryKey(),
  unitId: integer('unit_id')
    .references(() => units.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  summary: text('summary').notNull().default(''),
});

// ── 3. Student Academic Profile ─────────────────────────────────────────────

export const studentProfiles = pgTable('student_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  educationLevelId: integer('education_level_id').references(() => educationLevels.id, { onDelete: 'set null' }),
  boardUniversityId: integer('board_university_id').references(() => boardsUniversities.id, { onDelete: 'set null' }),
  curriculumId: integer('curriculum_id').references(() => curricula.id, { onDelete: 'set null' }),
  programId: integer('program_id').references(() => programs.id, { onDelete: 'set null' }),
  departmentId: integer('department_id').references(() => departments.id, { onDelete: 'set null' }),
  semesterId: integer('semester_id').references(() => semesters.id, { onDelete: 'set null' }),
  selectedSubjectIds: jsonb('selected_subject_ids').$type<number[]>().notNull().default([]),
  dailyGoalQuestions: integer('daily_goal_questions').notNull().default(10),
  streakDays: integer('streak_days').notNull().default(0),
  longestStreak: integer('longest_streak').notNull().default(0),
  lastStudyDate: text('last_study_date'),
  totalXp: integer('total_xp').notNull().default(0),
  thresholdHighPriority: integer('threshold_high_priority').notNull().default(40),
  thresholdGuidedPractice: integer('threshold_guided_practice').notNull().default(60),
  thresholdModerateRevision: integer('threshold_moderate_revision').notNull().default(80),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ── 4. Question Papers & Structured Questions ───────────────────────────────

export interface ExamPatternSection {
  sectionName: string;
  questionCount: number;
  marksEach: number;
  questionTypes: Array<'mcq' | 'numerical' | 'descriptive'>;
  description?: string;
}

export const questionPapers = pgTable(
  'question_papers',
  {
    id: serial('id').primaryKey(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    paperCode: text('paper_code').notNull().unique(),
    title: text('title').notNull(),
    examYear: integer('exam_year').notNull(),
    examSession: text('exam_session').notNull().default('Annual'),
    examType: text('exam_type').notNull().default('End-Sem'), // 'Mid-Sem' | 'End-Sem' | 'Board' | 'Supplementary' | 'Model'
    durationMinutes: integer('duration_minutes').notNull().default(180),
    totalMarks: integer('total_marks').notNull().default(100),
    patternJson: jsonb('pattern_json').$type<ExamPatternSection[]>().notNull().default([]),
    instructions: text('instructions').notNull().default('Answer all questions clearly. Show steps for numerical derivations.'),
    isPublished: boolean('is_published').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_papers_subject_year').on(t.subjectId, t.examYear)],
);

export const questions = pgTable(
  'questions',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    unitId: integer('unit_id')
      .references(() => units.id, { onDelete: 'cascade' })
      .notNull(),
    topicId: integer('topic_id')
      .references(() => topics.id, { onDelete: 'cascade' })
      .notNull(),
    questionText: text('question_text').notNull(),
    questionType: text('question_type').notNull(), // 'mcq' | 'numerical' | 'descriptive'
    marks: integer('marks').notNull().default(2),
    difficulty: text('difficulty').notNull().default('medium'), // 'easy' | 'medium' | 'hard'
    answerKey: text('answer_key').notNull().default(''),
    numericalTolerance: real('numerical_tolerance').notNull().default(0.01),
    solutionSteps: text('solution_steps').notNull().default(''),
    isPublished: boolean('is_published').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_questions_subject_unit_topic').on(t.subjectId, t.unitId, t.topicId),
    index('idx_questions_type_difficulty').on(t.questionType, t.difficulty),
  ],
);

export const answerOptions = pgTable('answer_options', {
  id: serial('id').primaryKey(),
  questionId: integer('question_id')
    .references(() => questions.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull(), // 'A' | 'B' | 'C' | 'D'
  optionText: text('option_text').notNull(),
  isCorrect: boolean('is_correct').notNull().default(false),
});

// Many-to-many join supporting repeated questions across multiple historical papers
export const questionPaperQuestions = pgTable(
  'question_paper_questions',
  {
    id: serial('id').primaryKey(),
    questionPaperId: integer('question_paper_id')
      .references(() => questionPapers.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: integer('question_id')
      .references(() => questions.id, { onDelete: 'cascade' })
      .notNull(),
    sectionName: text('section_name').notNull().default('Section A'),
    questionOrder: integer('question_order').notNull().default(1),
    marksOverride: integer('marks_override'),
    examYear: integer('exam_year').notNull(),
  },
  (t) => [
    uniqueIndex('uq_paper_question').on(t.questionPaperId, t.questionId),
    index('idx_qpq_question').on(t.questionId),
  ],
);

// ── 5. Tests, Mock Examinations & Responses ─────────────────────────────────

export const tests = pgTable('tests', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  testType: text('test_type').notNull(), // 'practice' | 'full_mock' | 'subject' | 'unit' | 'topic' | 'custom' | 'pyq_sim'
  subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  unitId: integer('unit_id').references(() => units.id, { onDelete: 'set null' }),
  topicId: integer('topic_id').references(() => topics.id, { onDelete: 'set null' }),
  questionPaperId: integer('question_paper_id').references(() => questionPapers.id, { onDelete: 'set null' }),
  durationMinutes: integer('duration_minutes').notNull().default(30),
  totalMarks: real('total_marks').notNull().default(0),
  negativeMarkingPerWrong: real('negative_marking_per_wrong').notNull().default(0),
  patternJson: jsonb('pattern_json').$type<ExamPatternSection[]>().notNull().default([]),
  status: text('status').notNull().default('in_progress'), // 'in_progress' | 'submitted'
  startedAt: timestamp('started_at').defaultNow().notNull(),
  submittedAt: timestamp('submitted_at'),
});

export const testQuestions = pgTable(
  'test_questions',
  {
    id: serial('id').primaryKey(),
    testId: integer('test_id')
      .references(() => tests.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: integer('question_id')
      .references(() => questions.id, { onDelete: 'cascade' })
      .notNull(),
    sectionName: text('section_name').notNull().default('Section A'),
    questionOrder: integer('question_order').notNull().default(1),
    marks: real('marks').notNull().default(2),
    negativeMarks: real('negative_marks').notNull().default(0),
  },
  (t) => [uniqueIndex('uq_test_question').on(t.testId, t.questionId)],
);

export const studentResponses = pgTable(
  'student_responses',
  {
    id: serial('id').primaryKey(),
    testId: integer('test_id')
      .references(() => tests.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: integer('question_id')
      .references(() => questions.id, { onDelete: 'cascade' })
      .notNull(),
    selectedOptionId: integer('selected_option_id').references(() => answerOptions.id, { onDelete: 'set null' }),
    responseText: text('response_text').notNull().default(''),
    isCorrect: boolean('is_correct'),
    marksAwarded: real('marks_awarded').notNull().default(0),
    manualEvaluationStatus: text('manual_evaluation_status').notNull().default('auto'), // 'auto' | 'pending' | 'self_correct' | 'self_partial' | 'self_incorrect'
    timeSpentSeconds: integer('time_spent_seconds').notNull().default(0),
    markedForReview: boolean('marked_for_review').notNull().default(false),
    answeredAt: timestamp('answered_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_response_test_question').on(t.testId, t.questionId),
    index('idx_responses_user').on(t.userId),
  ],
);

export const testResults = pgTable('test_results', {
  id: serial('id').primaryKey(),
  testId: integer('test_id')
    .references(() => tests.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  totalQuestions: integer('total_questions').notNull().default(0),
  attemptedCount: integer('attempted_count').notNull().default(0),
  correctCount: integer('correct_count').notNull().default(0),
  incorrectCount: integer('incorrect_count').notNull().default(0),
  unattemptedCount: integer('unattempted_count').notNull().default(0),
  marksObtained: real('marks_obtained').notNull().default(0),
  maxMarks: real('max_marks').notNull().default(0),
  accuracyPercent: real('accuracy_percent').notNull().default(0),
  avgTimeSeconds: real('avg_time_seconds').notNull().default(0),
  completedAt: timestamp('completed_at').defaultNow().notNull(),
});

// ── 6. Revision Centre, Bookmarks & Mistake Notebook ────────────────────────

export const studentBookmarks = pgTable(
  'student_bookmarks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: integer('question_id')
      .references(() => questions.id, { onDelete: 'cascade' })
      .notNull(),
    isDifficult: boolean('is_difficult').notNull().default(false),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('uq_user_bookmark').on(t.userId, t.questionId)],
);

export const revisionCollections = pgTable('revision_collections', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const collectionItems = pgTable(
  'collection_items',
  {
    id: serial('id').primaryKey(),
    collectionId: integer('collection_id')
      .references(() => revisionCollections.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: integer('question_id')
      .references(() => questions.id, { onDelete: 'cascade' })
      .notNull(),
    addedAt: timestamp('added_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('uq_collection_question').on(t.collectionId, t.questionId)],
);

export const mistakeNotebook = pgTable(
  'mistake_notebook',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: integer('question_id')
      .references(() => questions.id, { onDelete: 'cascade' })
      .notNull(),
    timesWrong: integer('times_wrong').notNull().default(1),
    timesCorrected: integer('times_corrected').notNull().default(0),
    status: text('status').notNull().default('needs_review'), // 'needs_review' | 'improving' | 'mastered'
    lastWrongAt: timestamp('last_wrong_at').defaultNow().notNull(),
    lastReviewedAt: timestamp('last_reviewed_at'),
  },
  (t) => [uniqueIndex('uq_user_mistake').on(t.userId, t.questionId)],
);

// ── 7. Improvement Planner & Revision Schedules ─────────────────────────────

export const studyPlans = pgTable('study_plans', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  generatedFromAccuracy: real('generated_from_accuracy').notNull().default(0),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  status: text('status').notNull().default('active'), // 'active' | 'completed'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studyTasks = pgTable('study_tasks', {
  id: serial('id').primaryKey(),
  studyPlanId: integer('study_plan_id')
    .references(() => studyPlans.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  dayNumber: integer('day_number').notNull(),
  dueDate: text('due_date').notNull(),
  subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  topicId: integer('topic_id').references(() => topics.id, { onDelete: 'set null' }),
  priority: text('priority').notNull().default('medium'), // 'high' | 'medium' | 'low'
  taskType: text('task_type').notNull(), // 'revision' | 'basic_practice' | 'pyq_practice' | 'timed_test' | 'mistake_review' | 'mock_exam' | 'evaluation'
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  targetCount: integer('target_count').notNull().default(5),
  isCompleted: boolean('is_completed').notNull().default(false),
  completedAt: timestamp('completed_at'),
});

export const revisionSchedules = pgTable('revision_schedules', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  topicId: integer('topic_id')
    .references(() => topics.id, { onDelete: 'cascade' })
    .notNull(),
  scheduledDate: text('scheduled_date').notNull(),
  intervalDays: integer('interval_days').notNull().default(3),
  status: text('status').notNull().default('pending'), // 'pending' | 'done' | 'skipped'
  notes: text('notes').notNull().default(''),
});

// ── 8. Gamification (XP & Achievements) ─────────────────────────────────────

export const xpRecords = pgTable('xp_records', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  amount: integer('amount').notNull(),
  reason: text('reason').notNull(),
  sourceType: text('source_type').notNull(), // 'practice' | 'mock' | 'mistake_fix' | 'task' | 'streak'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userAchievements = pgTable(
  'user_achievements',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    badgeCode: text('badge_code').notNull(),
    badgeTitle: text('badge_title').notNull(),
    badgeDescription: text('badge_description').notNull(),
    earnedAt: timestamp('earned_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('uq_user_badge').on(t.userId, t.badgeCode)],
);

// ── Relations ───────────────────────────────────────────────────────────────

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(studentProfiles, { fields: [users.id], references: [studentProfiles.userId] }),
  tests: many(tests),
  xpRecords: many(xpRecords),
  achievements: many(userAchievements),
}));

export const questionsRelations = relations(questions, ({ one, many }) => ({
  subject: one(subjects, { fields: [questions.subjectId], references: [subjects.id] }),
  unit: one(units, { fields: [questions.unitId], references: [units.id] }),
  topic: one(topics, { fields: [questions.topicId], references: [topics.id] }),
  options: many(answerOptions),
  paperAppearances: many(questionPaperQuestions),
}));

export const answerOptionsRelations = relations(answerOptions, ({ one }) => ({
  question: one(questions, { fields: [answerOptions.questionId], references: [questions.id] }),
}));

export const questionPapersRelations = relations(questionPapers, ({ one, many }) => ({
  subject: one(subjects, { fields: [questionPapers.subjectId], references: [subjects.id] }),
  entries: many(questionPaperQuestions),
}));
