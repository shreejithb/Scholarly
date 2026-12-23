import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  answerOptions,
  boardsUniversities,
  collectionItems,
  mistakeNotebook,
  questionPaperQuestions,
  questionPapers,
  questions,
  revisionCollections,
  revisionSchedules,
  studentBookmarks,
  studentProfiles,
  studentResponses,
  studyPlans,
  studyTasks,
  subjects,
  testQuestions,
  testResults,
  tests,
  topics,
  units,
  userAchievements,
  users,
  xpRecords,
  type ExamPatternSection,
} from './src/db/schema.ts';
import {
  enrichQuestionsByIds,
  getAcademicHierarchy,
  getCatalogOverview,
  getOrCreateProfile,
  getStudentAnalytics,
  getTrendsData,
  getUserRevisionData,
  syncAchievementsForUser,
} from './src/db/queries.ts';
import { runSeed } from './src/db/seed.ts';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  computeUpdatedStreak,
  evaluateQuestionResponse,
  generateSevenDayPlan,
  roundPercent,
  selectQuestionsForPattern,
} from './src/utils/academicEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env['PORT'] || 3000);
const IS_PROD = process.env['NODE_ENV'] === 'production';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function handleError(res: express.Response, context: string, error: unknown) {
  console.error(`${context}:`, error);
  res.status(500).json({ error: 'Unable to complete this request right now. Please try again.' });
}

// ── Health & Public Catalog ─────────────────────────────────────────────────

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/catalog/overview', async (_req, res) => {
  try {
    const data = await getCatalogOverview();
    res.json(data);
  } catch (err) {
    handleError(res, 'catalog overview', err);
  }
});

app.get('/api/catalog/hierarchy', async (_req, res) => {
  try {
    const data = await getAcademicHierarchy();
    res.json(data);
  } catch (err) {
    handleError(res, 'catalog hierarchy', err);
  }
});

app.get('/api/papers', async (req, res) => {
  try {
    const subjectId = req.query.subjectId ? Number(req.query.subjectId) : null;
    const year = req.query.year ? Number(req.query.year) : null;
    const examType = typeof req.query.examType === 'string' && req.query.examType.trim() ? req.query.examType.trim() : null;
    const search = typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim() : null;

    const conds = [eq(questionPapers.isPublished, true)];
    if (subjectId && !Number.isNaN(subjectId)) conds.push(eq(questionPapers.subjectId, subjectId));
    if (year && !Number.isNaN(year)) conds.push(eq(questionPapers.examYear, year));
    if (examType) conds.push(eq(questionPapers.examType, examType));
    if (search) {
      conds.push(
        or(
          ilike(questionPapers.title, `%${search}%`),
          ilike(questionPapers.paperCode, `%${search}%`),
          ilike(subjects.name, `%${search}%`),
        )!,
      );
    }

    const rows = await db
      .select({
        id: questionPapers.id,
        subjectId: questionPapers.subjectId,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        paperCode: questionPapers.paperCode,
        title: questionPapers.title,
        examYear: questionPapers.examYear,
        examSession: questionPapers.examSession,
        examType: questionPapers.examType,
        durationMinutes: questionPapers.durationMinutes,
        totalMarks: questionPapers.totalMarks,
        patternJson: questionPapers.patternJson,
        instructions: questionPapers.instructions,
        isPublished: questionPapers.isPublished,
      })
      .from(questionPapers)
      .innerJoin(subjects, eq(questionPapers.subjectId, subjects.id))
      .where(and(...conds))
      .orderBy(desc(questionPapers.examYear), asc(questionPapers.title));

    const counts = await db
      .select({
        paperId: questionPaperQuestions.questionPaperId,
        count: sql<number>`count(*)::int`,
      })
      .from(questionPaperQuestions)
      .groupBy(questionPaperQuestions.questionPaperId);
    const countMap = new Map(counts.map((c) => [c.paperId, c.count]));

    res.json({
      papers: rows.map((r) => ({ ...r, questionCount: countMap.get(r.id) ?? 0 })),
    });
  } catch (err) {
    handleError(res, 'list papers', err);
  }
});

app.get('/api/papers/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid paper identifier.' });
      return;
    }

    const [paper] = await db
      .select({
        id: questionPapers.id,
        subjectId: questionPapers.subjectId,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        paperCode: questionPapers.paperCode,
        title: questionPapers.title,
        examYear: questionPapers.examYear,
        examSession: questionPapers.examSession,
        examType: questionPapers.examType,
        durationMinutes: questionPapers.durationMinutes,
        totalMarks: questionPapers.totalMarks,
        patternJson: questionPapers.patternJson,
        instructions: questionPapers.instructions,
        isPublished: questionPapers.isPublished,
      })
      .from(questionPapers)
      .innerJoin(subjects, eq(questionPapers.subjectId, subjects.id))
      .where(eq(questionPapers.id, id))
      .limit(1);

    if (!paper) {
      res.status(404).json({ error: 'Question paper not found.' });
      return;
    }

    const links = await db
      .select()
      .from(questionPaperQuestions)
      .where(eq(questionPaperQuestions.questionPaperId, paper.id))
      .orderBy(asc(questionPaperQuestions.sectionName), asc(questionPaperQuestions.questionOrder));

    const enriched = await enrichQuestionsByIds(links.map((l) => l.questionId));
    const qById = new Map(enriched.map((q) => [q.id, q]));

    res.json({
      paper: { ...paper, questionCount: links.length },
      items: links
        .map((l) => ({
          sectionName: l.sectionName,
          questionOrder: l.questionOrder,
          marks: l.marksOverride ?? qById.get(l.questionId)?.marks ?? 2,
          question: qById.get(l.questionId)!,
        }))
        .filter((x) => Boolean(x.question)),
    });
  } catch (err) {
    handleError(res, 'paper detail', err);
  }
});

app.get('/api/questions', async (req, res) => {
  try {
    const subjectId = req.query.subjectId ? Number(req.query.subjectId) : null;
    const unitId = req.query.unitId ? Number(req.query.unitId) : null;
    const topicId = req.query.topicId ? Number(req.query.topicId) : null;
    const difficulty = typeof req.query.difficulty === 'string' && req.query.difficulty.trim() ? req.query.difficulty.trim() : null;
    const questionType = typeof req.query.questionType === 'string' && req.query.questionType.trim() ? req.query.questionType.trim() : null;
    const year = req.query.year ? Number(req.query.year) : null;
    const search = typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim() : null;
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

    const conds = [eq(questions.isPublished, true)];
    if (subjectId && !Number.isNaN(subjectId)) conds.push(eq(questions.subjectId, subjectId));
    if (unitId && !Number.isNaN(unitId)) conds.push(eq(questions.unitId, unitId));
    if (topicId && !Number.isNaN(topicId)) conds.push(eq(questions.topicId, topicId));
    if (difficulty) conds.push(eq(questions.difficulty, difficulty));
    if (questionType) conds.push(eq(questions.questionType, questionType));
    if (search) {
      conds.push(
        or(
          ilike(questions.questionText, `%${search}%`),
          ilike(questions.code, `%${search}%`),
        )!,
      );
    }

    if (year && !Number.isNaN(year)) {
      const yearLinks = await db
        .select({ qid: questionPaperQuestions.questionId })
        .from(questionPaperQuestions)
        .where(eq(questionPaperQuestions.examYear, year));
      const ids = yearLinks.map((y) => y.qid);
      if (ids.length === 0) {
        res.json({ questions: [] });
        return;
      }
      conds.push(inArray(questions.id, ids));
    }

    const qRows = await db
      .select({ id: questions.id })
      .from(questions)
      .where(and(...conds))
      .orderBy(asc(questions.code))
      .limit(limit);

    const enriched = await enrichQuestionsByIds(qRows.map((r) => r.id));
    res.json({ questions: enriched });
  } catch (err) {
    handleError(res, 'list questions', err);
  }
});

app.get('/api/trends', async (req, res) => {
  try {
    const subjectId = req.query.subjectId ? Number(req.query.subjectId) : undefined;
    const data = await getTrendsData(subjectId && !Number.isNaN(subjectId) ? subjectId : undefined);
    res.json(data);
  } catch (err) {
    handleError(res, 'trends', err);
  }
});

// ── Authenticated Student Account & Academic Configuration ──────────────────

app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = req.dbUser!;
    const profile = await getOrCreateProfile(dbUser.id);
    const today = todayIso();

    const [badges, todayResp, mistakes, bookmarks] = await Promise.all([
      db.select().from(userAchievements).where(eq(userAchievements.userId, dbUser.id)).orderBy(desc(userAchievements.earnedAt)),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(studentResponses)
        .where(
          and(
            eq(studentResponses.userId, dbUser.id),
            sql`to_char(${studentResponses.answeredAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD') = ${today}`,
          ),
        ),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(mistakeNotebook)
        .where(and(eq(mistakeNotebook.userId, dbUser.id), sql`${mistakeNotebook.status} != 'mastered'`)),
      db.select({ c: sql<number>`count(*)::int` }).from(studentBookmarks).where(eq(studentBookmarks.userId, dbUser.id)),
    ]);

    res.json({
      user: {
        id: dbUser.id,
        uid: dbUser.uid,
        email: dbUser.email,
        name: dbUser.name,
        role: dbUser.role,
      },
      profile,
      badges: badges.map((b) => ({ ...b, earnedAt: b.earnedAt.toISOString() })),
      todayAnsweredCount: todayResp[0]?.c ?? 0,
      mistakeCount: mistakes[0]?.c ?? 0,
      bookmarkCount: bookmarks[0]?.c ?? 0,
    });
  } catch (err) {
    handleError(res, 'get me', err);
  }
});

const profileSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  educationLevelId: z.number().int().positive().nullable().optional(),
  boardUniversityId: z.number().int().positive().nullable().optional(),
  curriculumId: z.number().int().positive().nullable().optional(),
  programId: z.number().int().positive().nullable().optional(),
  departmentId: z.number().int().positive().nullable().optional(),
  semesterId: z.number().int().positive().nullable().optional(),
  selectedSubjectIds: z.array(z.number().int().positive()).max(30).optional(),
  dailyGoalQuestions: z.number().int().min(1).max(200).optional(),
  thresholdHighPriority: z.number().int().min(5).max(80).optional(),
  thresholdGuidedPractice: z.number().int().min(10).max(90).optional(),
  thresholdModerateRevision: z.number().int().min(15).max(98).optional(),
  onboardingCompleted: z.boolean().optional(),
});

app.put('/api/me/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile settings.', details: parsed.error.flatten() });
      return;
    }

    const data = parsed.data;
    const dbUser = req.dbUser!;
    await getOrCreateProfile(dbUser.id);

    if (data.name) {
      await db.update(users).set({ name: data.name }).where(eq(users.id, dbUser.id));
    }

    const updateValues: Partial<typeof studentProfiles.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (data.educationLevelId !== undefined) updateValues.educationLevelId = data.educationLevelId;
    if (data.boardUniversityId !== undefined) updateValues.boardUniversityId = data.boardUniversityId;
    if (data.curriculumId !== undefined) updateValues.curriculumId = data.curriculumId;
    if (data.programId !== undefined) updateValues.programId = data.programId;
    if (data.departmentId !== undefined) updateValues.departmentId = data.departmentId;
    if (data.semesterId !== undefined) updateValues.semesterId = data.semesterId;
    if (data.selectedSubjectIds !== undefined) updateValues.selectedSubjectIds = data.selectedSubjectIds;
    if (data.dailyGoalQuestions !== undefined) updateValues.dailyGoalQuestions = data.dailyGoalQuestions;
    if (data.onboardingCompleted !== undefined) updateValues.onboardingCompleted = data.onboardingCompleted;

    if (
      data.thresholdHighPriority !== undefined ||
      data.thresholdGuidedPractice !== undefined ||
      data.thresholdModerateRevision !== undefined
    ) {
      const high = data.thresholdHighPriority ?? 40;
      const guided = data.thresholdGuidedPractice ?? 60;
      const mod = data.thresholdModerateRevision ?? 80;
      if (!(high < guided && guided < mod)) {
        res.status(400).json({ error: 'Thresholds must follow strict order: High < Guided < Moderate.' });
        return;
      }
      updateValues.thresholdHighPriority = high;
      updateValues.thresholdGuidedPractice = guided;
      updateValues.thresholdModerateRevision = mod;
    }

    const [updated] = await db
      .update(studentProfiles)
      .set(updateValues)
      .where(eq(studentProfiles.userId, dbUser.id))
      .returning();

    res.json({ profile: updated });
  } catch (err) {
    handleError(res, 'update profile', err);
  }
});

// ── Practice & Mock Examination Engine ──────────────────────────────────────

const startTestSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  testType: z.enum(['practice', 'full_mock', 'subject', 'unit', 'topic', 'custom', 'pyq_sim']),
  mode: z.enum(['topic', 'unit', 'subject', 'pyq', 'random', 'difficulty', 'custom', 'mistakes']).optional(),
  subjectId: z.number().int().positive().nullable().optional(),
  unitId: z.number().int().positive().nullable().optional(),
  topicId: z.number().int().positive().nullable().optional(),
  questionPaperId: z.number().int().positive().nullable().optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).nullable().optional(),
  questionType: z.enum(['mcq', 'numerical', 'descriptive']).nullable().optional(),
  questionIds: z.array(z.number().int().positive()).max(100).optional(),
  count: z.number().int().min(1).max(50).optional(),
  durationMinutes: z.number().int().min(1).max(300).optional(),
  negativeMarkingPerWrong: z.number().min(0).max(5).optional(),
  pattern: z
    .array(
      z.object({
        sectionName: z.string().trim().min(1).max(40),
        questionCount: z.number().int().min(1).max(30),
        marksEach: z.number().positive().max(30),
        questionTypes: z.array(z.enum(['mcq', 'numerical', 'descriptive'])).min(1),
        description: z.string().max(160).optional(),
      }),
    )
    .optional(),
});

app.post('/api/tests/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = startTestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid test configuration.', details: parsed.error.flatten() });
      return;
    }

    const input = parsed.data;
    const dbUser = req.dbUser!;

    // Case 1: Previous-year paper simulation
    if (input.questionPaperId) {
      const [paper] = await db.select().from(questionPapers).where(eq(questionPapers.id, input.questionPaperId)).limit(1);
      if (!paper) {
        res.status(404).json({ error: 'Selected question paper was not found.' });
        return;
      }
      const links = await db
        .select()
        .from(questionPaperQuestions)
        .where(eq(questionPaperQuestions.questionPaperId, paper.id))
        .orderBy(asc(questionPaperQuestions.sectionName), asc(questionPaperQuestions.questionOrder));

      if (links.length === 0) {
        res.status(400).json({ error: 'This paper has no published questions yet.' });
        return;
      }

      const enriched = await enrichQuestionsByIds(links.map((l) => l.questionId));
      const qById = new Map(enriched.map((q) => [q.id, q]));

      const totalMarks = links.reduce((sum, l) => sum + (l.marksOverride ?? qById.get(l.questionId)?.marks ?? 2), 0);
      const [createdTest] = await db
        .insert(tests)
        .values({
          userId: dbUser.id,
          title: input.title || `${paper.title} Simulation`,
          testType: input.testType,
          subjectId: paper.subjectId,
          questionPaperId: paper.id,
          durationMinutes: input.durationMinutes ?? paper.durationMinutes,
          totalMarks,
          negativeMarkingPerWrong: input.negativeMarkingPerWrong ?? 0,
          patternJson: paper.patternJson,
          status: 'in_progress',
        })
        .returning();

      await db.insert(testQuestions).values(
        links.map((l, idx) => ({
          testId: createdTest.id,
          questionId: l.questionId,
          sectionName: l.sectionName,
          questionOrder: idx + 1,
          marks: l.marksOverride ?? qById.get(l.questionId)?.marks ?? 2,
          negativeMarks: input.negativeMarkingPerWrong ?? 0,
        })),
      );

      res.status(201).json({ testId: createdTest.id });
      return;
    }

    // Build candidate pool
    let candidateIds: number[] = [];
    if (input.questionIds && input.questionIds.length > 0) {
      candidateIds = input.questionIds;
    } else if (input.mode === 'mistakes') {
      const mRows = await db
        .select({ qid: mistakeNotebook.questionId })
        .from(mistakeNotebook)
        .where(and(eq(mistakeNotebook.userId, dbUser.id), sql`${mistakeNotebook.status} != 'mastered'`));
      candidateIds = mRows.map((m) => m.qid);
      if (candidateIds.length === 0) {
        res.status(400).json({ error: 'Your Mistake Notebook is currently empty. Complete a practice session first.' });
        return;
      }
    } else {
      const conds = [eq(questions.isPublished, true)];
      if (input.subjectId) conds.push(eq(questions.subjectId, input.subjectId));
      if (input.unitId) conds.push(eq(questions.unitId, input.unitId));
      if (input.topicId) conds.push(eq(questions.topicId, input.topicId));
      if (input.difficulty) conds.push(eq(questions.difficulty, input.difficulty));
      if (input.questionType) conds.push(eq(questions.questionType, input.questionType));
      const rows = await db.select({ id: questions.id }).from(questions).where(and(...conds));
      candidateIds = rows.map((r) => r.id);
    }

    if (candidateIds.length === 0) {
      res.status(400).json({ error: 'No published questions match those filters. Try widening your selection.' });
      return;
    }

    const pool = await enrichQuestionsByIds(candidateIds);
    const seed = Date.now() % 2147483647;

    let chosenItems: Array<{ question: (typeof pool)[number]; sectionName: string; questionOrder: number; marks: number }> = [];
    let shortfalls: Array<{ sectionName: string; requested: number; fulfilled: number }> = [];
    let totalMarks = 0;

    if (input.pattern && input.pattern.length > 0) {
      const sel = selectQuestionsForPattern(pool, input.pattern, seed);
      chosenItems = sel.selected;
      shortfalls = sel.shortfalls;
      totalMarks = sel.totalMarks;
    } else {
      const requestedCount = input.count ?? Math.min(10, pool.length);
      // Shuffle deterministically
      const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, requestedCount);
      chosenItems = shuffled.map((q, idx) => ({
        question: q,
        sectionName: input.testType === 'practice' ? 'Practice Set' : 'Section A',
        questionOrder: idx + 1,
        marks: q.marks,
      }));
      totalMarks = chosenItems.reduce((sum, item) => sum + item.marks, 0);
    }

    if (chosenItems.length === 0) {
      res.status(400).json({ error: 'Unable to build a session from the selected filters.' });
      return;
    }

    const [createdTest] = await db
      .insert(tests)
      .values({
        userId: dbUser.id,
        title: input.title || (input.testType === 'practice' ? 'Structured Practice Session' : 'Custom Mock Examination'),
        testType: input.testType,
        subjectId: input.subjectId ?? null,
        unitId: input.unitId ?? null,
        topicId: input.topicId ?? null,
        durationMinutes: input.durationMinutes ?? Math.max(10, chosenItems.length * 3),
        totalMarks,
        negativeMarkingPerWrong: input.negativeMarkingPerWrong ?? 0,
        patternJson: (input.pattern ?? []) as ExamPatternSection[],
        status: 'in_progress',
      })
      .returning();

    await db.insert(testQuestions).values(
      chosenItems.map((item) => ({
        testId: createdTest.id,
        questionId: item.question.id,
        sectionName: item.sectionName,
        questionOrder: item.questionOrder,
        marks: item.marks,
        negativeMarks: input.negativeMarkingPerWrong ?? 0,
      })),
    );

    res.status(201).json({ testId: createdTest.id, shortfalls });
  } catch (err) {
    handleError(res, 'start test', err);
  }
});

app.get('/api/tests', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = req.dbUser!;
    const rows = await db
      .select({
        id: tests.id,
        title: tests.title,
        testType: tests.testType,
        subjectId: tests.subjectId,
        subjectName: subjects.name,
        durationMinutes: tests.durationMinutes,
        totalMarks: tests.totalMarks,
        negativeMarkingPerWrong: tests.negativeMarkingPerWrong,
        status: tests.status,
        startedAt: tests.startedAt,
        submittedAt: tests.submittedAt,
      })
      .from(tests)
      .leftJoin(subjects, eq(tests.subjectId, subjects.id))
      .where(eq(tests.userId, dbUser.id))
      .orderBy(desc(tests.startedAt))
      .limit(50);

    const testIds = rows.map((r) => r.id);
    const resRows = testIds.length > 0
      ? await db.select().from(testResults).where(inArray(testResults.testId, testIds))
      : [];
    const resByTest = new Map(resRows.map((r) => [r.testId, r]));

    res.json({
      tests: rows.map((r) => ({
        ...r,
        startedAt: r.startedAt.toISOString(),
        submittedAt: r.submittedAt ? r.submittedAt.toISOString() : null,
        result: resByTest.get(r.id)
          ? {
              totalQuestions: resByTest.get(r.id)!.totalQuestions,
              attemptedCount: resByTest.get(r.id)!.attemptedCount,
              correctCount: resByTest.get(r.id)!.correctCount,
              incorrectCount: resByTest.get(r.id)!.incorrectCount,
              unattemptedCount: resByTest.get(r.id)!.unattemptedCount,
              marksObtained: resByTest.get(r.id)!.marksObtained,
              maxMarks: resByTest.get(r.id)!.maxMarks,
              accuracyPercent: resByTest.get(r.id)!.accuracyPercent,
              avgTimeSeconds: resByTest.get(r.id)!.avgTimeSeconds,
            }
          : null,
      })),
    });
  } catch (err) {
    handleError(res, 'list tests', err);
  }
});

app.get('/api/tests/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const dbUser = req.dbUser!;
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid test ID.' });
      return;
    }

    const [testRow] = await db
      .select({
        id: tests.id,
        title: tests.title,
        testType: tests.testType,
        subjectId: tests.subjectId,
        subjectName: subjects.name,
        durationMinutes: tests.durationMinutes,
        totalMarks: tests.totalMarks,
        negativeMarkingPerWrong: tests.negativeMarkingPerWrong,
        patternJson: tests.patternJson,
        status: tests.status,
        startedAt: tests.startedAt,
        submittedAt: tests.submittedAt,
      })
      .from(tests)
      .leftJoin(subjects, eq(tests.subjectId, subjects.id))
      .where(and(eq(tests.id, id), eq(tests.userId, dbUser.id)))
      .limit(1);

    if (!testRow) {
      res.status(404).json({ error: 'Test session not found.' });
      return;
    }

    const tqRows = await db
      .select()
      .from(testQuestions)
      .where(eq(testQuestions.testId, testRow.id))
      .orderBy(asc(testQuestions.questionOrder));

    const [enriched, respRows, resRow] = await Promise.all([
      enrichQuestionsByIds(tqRows.map((t) => t.questionId)),
      db.select().from(studentResponses).where(and(eq(studentResponses.testId, testRow.id), eq(studentResponses.userId, dbUser.id))),
      db.select().from(testResults).where(eq(testResults.testId, testRow.id)).limit(1),
    ]);

    const qById = new Map(enriched.map((q) => [q.id, q]));
    const rByQ = new Map(respRows.map((r) => [r.questionId, r]));

    res.json({
      test: {
        ...testRow,
        startedAt: testRow.startedAt.toISOString(),
        submittedAt: testRow.submittedAt ? testRow.submittedAt.toISOString() : null,
        result: resRow[0]
          ? {
              totalQuestions: resRow[0].totalQuestions,
              attemptedCount: resRow[0].attemptedCount,
              correctCount: resRow[0].correctCount,
              incorrectCount: resRow[0].incorrectCount,
              unattemptedCount: resRow[0].unattemptedCount,
              marksObtained: resRow[0].marksObtained,
              maxMarks: resRow[0].maxMarks,
              accuracyPercent: resRow[0].accuracyPercent,
              avgTimeSeconds: resRow[0].avgTimeSeconds,
            }
          : null,
      },
      items: tqRows
        .map((tq) => {
          const r = rByQ.get(tq.questionId);
          return {
            testQuestionId: tq.id,
            questionId: tq.questionId,
            sectionName: tq.sectionName,
            questionOrder: tq.questionOrder,
            marks: tq.marks,
            negativeMarks: tq.negativeMarks,
            question: qById.get(tq.questionId)!,
            response: r
              ? {
                  selectedOptionId: r.selectedOptionId,
                  responseText: r.responseText,
                  isCorrect: r.isCorrect,
                  marksAwarded: r.marksAwarded,
                  manualEvaluationStatus: r.manualEvaluationStatus,
                  timeSpentSeconds: r.timeSpentSeconds,
                  markedForReview: r.markedForReview,
                }
              : null,
          };
        })
        .filter((x) => Boolean(x.question)),
    });
  } catch (err) {
    handleError(res, 'get test', err);
  }
});

const responseSchema = z.object({
  questionId: z.number().int().positive(),
  selectedOptionId: z.number().int().positive().nullable().optional(),
  responseText: z.string().max(10000).optional(),
  timeSpentSeconds: z.number().int().min(0).max(18000).optional(),
  markedForReview: z.boolean().optional(),
  manualOverride: z.enum(['self_correct', 'self_partial', 'self_incorrect']).optional(),
});

app.put('/api/tests/:id/response', requireAuth, async (req: AuthRequest, res) => {
  try {
    const testId = Number(req.params.id);
    const dbUser = req.dbUser!;
    const parsed = responseSchema.safeParse(req.body);
    if (!parsed.success || !Number.isInteger(testId) || testId <= 0) {
      res.status(400).json({ error: 'Invalid response payload.' });
      return;
    }

    const [testRow] = await db
      .select()
      .from(tests)
      .where(and(eq(tests.id, testId), eq(tests.userId, dbUser.id)))
      .limit(1);
    if (!testRow) {
      res.status(404).json({ error: 'Test session not found.' });
      return;
    }

    const data = parsed.data;
    const [tqRow] = await db
      .select()
      .from(testQuestions)
      .where(and(eq(testQuestions.testId, testId), eq(testQuestions.questionId, data.questionId)))
      .limit(1);
    if (!tqRow) {
      res.status(404).json({ error: 'Question does not belong to this test.' });
      return;
    }

    const [qRow] = await db.select().from(questions).where(eq(questions.id, data.questionId)).limit(1);
    const optRows = await db.select().from(answerOptions).where(eq(answerOptions.questionId, data.questionId));

    const evalRes = evaluateQuestionResponse({
      questionType: qRow.questionType as 'mcq' | 'numerical' | 'descriptive',
      marks: tqRow.marks,
      negativeMarks: tqRow.negativeMarks,
      selectedOptionId: data.selectedOptionId ?? null,
      responseText: data.responseText ?? '',
      answerKey: qRow.answerKey,
      numericalTolerance: qRow.numericalTolerance,
      options: optRows,
      manualOverride: data.manualOverride,
    });

    const [saved] = await db
      .insert(studentResponses)
      .values({
        testId,
        userId: dbUser.id,
        questionId: data.questionId,
        selectedOptionId: data.selectedOptionId ?? null,
        responseText: data.responseText ?? '',
        isCorrect: evalRes.isCorrect,
        marksAwarded: evalRes.marksAwarded,
        manualEvaluationStatus: evalRes.manualEvaluationStatus,
        timeSpentSeconds: data.timeSpentSeconds ?? 0,
        markedForReview: data.markedForReview ?? false,
        answeredAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [studentResponses.testId, studentResponses.questionId],
        set: {
          selectedOptionId: data.selectedOptionId ?? null,
          responseText: data.responseText ?? '',
          isCorrect: evalRes.isCorrect,
          marksAwarded: evalRes.marksAwarded,
          manualEvaluationStatus: evalRes.manualEvaluationStatus,
          timeSpentSeconds: data.timeSpentSeconds ?? 0,
          markedForReview: data.markedForReview ?? false,
          answeredAt: new Date(),
        },
      })
      .returning();

    // Update Mistake Notebook automatically for graded answers
    if (evalRes.isCorrect === false) {
      const existingM = await db
        .select()
        .from(mistakeNotebook)
        .where(and(eq(mistakeNotebook.userId, dbUser.id), eq(mistakeNotebook.questionId, data.questionId)))
        .limit(1);
      if (existingM.length > 0) {
        await db
          .update(mistakeNotebook)
          .set({
            timesWrong: existingM[0].timesWrong + 1,
            status: 'needs_review',
            lastWrongAt: new Date(),
          })
          .where(eq(mistakeNotebook.id, existingM[0].id));
      } else {
        await db.insert(mistakeNotebook).values({
          userId: dbUser.id,
          questionId: data.questionId,
          timesWrong: 1,
          timesCorrected: 0,
          status: 'needs_review',
        });
      }
    } else if (evalRes.isCorrect === true) {
      const existingM = await db
        .select()
        .from(mistakeNotebook)
        .where(and(eq(mistakeNotebook.userId, dbUser.id), eq(mistakeNotebook.questionId, data.questionId)))
        .limit(1);
      if (existingM.length > 0) {
        const nextCorrected = existingM[0].timesCorrected + 1;
        await db
          .update(mistakeNotebook)
          .set({
            timesCorrected: nextCorrected,
            status: nextCorrected >= 2 ? 'mastered' : 'improving',
            lastReviewedAt: new Date(),
          })
          .where(eq(mistakeNotebook.id, existingM[0].id));
      }
    }

    // Recalculate test result if test already submitted (e.g. descriptive self-eval update)
    if (testRow.status === 'submitted') {
      await recalculateTestResult(testId, dbUser.id);
    }

    res.json({
      response: {
        selectedOptionId: saved.selectedOptionId,
        responseText: saved.responseText,
        isCorrect: saved.isCorrect,
        marksAwarded: saved.marksAwarded,
        manualEvaluationStatus: saved.manualEvaluationStatus,
        timeSpentSeconds: saved.timeSpentSeconds,
        markedForReview: saved.markedForReview,
      },
    });
  } catch (err) {
    handleError(res, 'save response', err);
  }
});

async function recalculateTestResult(testId: number, userId: number) {
  const [tqRows, respRows] = await Promise.all([
    db.select().from(testQuestions).where(eq(testQuestions.testId, testId)),
    db.select().from(studentResponses).where(and(eq(studentResponses.testId, testId), eq(studentResponses.userId, userId))),
  ]);

  const totalQuestions = tqRows.length;
  const maxMarks = tqRows.reduce((s, q) => s + q.marks, 0);
  const attempted = respRows.filter((r) => r.selectedOptionId !== null || r.responseText.trim().length > 0);
  const correctCount = respRows.filter((r) => r.isCorrect === true).length;
  const incorrectCount = respRows.filter((r) => r.isCorrect === false).length;
  const gradedCount = correctCount + incorrectCount;
  const marksObtained = Math.round(respRows.reduce((s, r) => s + r.marksAwarded, 0) * 100) / 100;
  const totalTime = respRows.reduce((s, r) => s + r.timeSpentSeconds, 0);
  const avgTimeSeconds = attempted.length > 0 ? Math.round((totalTime / attempted.length) * 10) / 10 : 0;
  const accuracyPercent = roundPercent(correctCount, gradedCount > 0 ? gradedCount : totalQuestions);

  const [saved] = await db
    .insert(testResults)
    .values({
      testId,
      userId,
      totalQuestions,
      attemptedCount: attempted.length,
      correctCount,
      incorrectCount,
      unattemptedCount: Math.max(0, totalQuestions - attempted.length),
      marksObtained,
      maxMarks,
      accuracyPercent,
      avgTimeSeconds,
      completedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: testResults.testId,
      set: {
        totalQuestions,
        attemptedCount: attempted.length,
        correctCount,
        incorrectCount,
        unattemptedCount: Math.max(0, totalQuestions - attempted.length),
        marksObtained,
        maxMarks,
        accuracyPercent,
        avgTimeSeconds,
        completedAt: new Date(),
      },
    })
    .returning();

  return saved;
}

app.post('/api/tests/:id/submit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const testId = Number(req.params.id);
    const dbUser = req.dbUser!;
    const [testRow] = await db
      .select()
      .from(tests)
      .where(and(eq(tests.id, testId), eq(tests.userId, dbUser.id)))
      .limit(1);
    if (!testRow) {
      res.status(404).json({ error: 'Test session not found.' });
      return;
    }

    const result = await recalculateTestResult(testId, dbUser.id);
    const wasAlreadySubmitted = testRow.status === 'submitted';

    if (!wasAlreadySubmitted) {
      await db.update(tests).set({ status: 'submitted', submittedAt: new Date() }).where(eq(tests.id, testId));

      const xpEarned = Math.max(10, result.correctCount * 10 + (testRow.testType !== 'practice' ? 25 : 0));
      const profile = await getOrCreateProfile(dbUser.id);
      const streak = computeUpdatedStreak(profile.lastStudyDate, profile.streakDays, profile.longestStreak, todayIso());

      await Promise.all([
        db.insert(xpRecords).values({
          userId: dbUser.id,
          amount: xpEarned,
          reason: `Completed ${testRow.title} (${result.accuracyPercent}%)`,
          sourceType: testRow.testType === 'practice' ? 'practice' : 'mock',
        }),
        db
          .update(studentProfiles)
          .set({
            totalXp: profile.totalXp + xpEarned,
            streakDays: streak.streakDays,
            longestStreak: streak.longestStreak,
            lastStudyDate: todayIso(),
            updatedAt: new Date(),
          })
          .where(eq(studentProfiles.userId, dbUser.id)),
      ]);
      await syncAchievementsForUser(dbUser.id);
    }

    res.json({ result });
  } catch (err) {
    handleError(res, 'submit test', err);
  }
});

// ── Analytics & Rule-Based Improvement Planner ──────────────────────────────

app.get('/api/analytics', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await getStudentAnalytics(req.dbUser!.id);
    res.json(data);
  } catch (err) {
    handleError(res, 'analytics', err);
  }
});

app.get('/api/planner', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const analytics = await getStudentAnalytics(userId);
    const [activePlan] = await db
      .select()
      .from(studyPlans)
      .where(and(eq(studyPlans.userId, userId), eq(studyPlans.status, 'active')))
      .orderBy(desc(studyPlans.createdAt))
      .limit(1);

    const tasks = activePlan
      ? await db
          .select()
          .from(studyTasks)
          .where(eq(studyTasks.studyPlanId, activePlan.id))
          .orderBy(asc(studyTasks.dayNumber))
      : [];

    const schedules = await db
      .select({
        id: revisionSchedules.id,
        topicId: revisionSchedules.topicId,
        topicName: topics.name,
        subjectName: subjects.name,
        scheduledDate: revisionSchedules.scheduledDate,
        intervalDays: revisionSchedules.intervalDays,
        status: revisionSchedules.status,
        notes: revisionSchedules.notes,
      })
      .from(revisionSchedules)
      .innerJoin(topics, eq(revisionSchedules.topicId, topics.id))
      .innerJoin(units, eq(topics.unitId, units.id))
      .innerJoin(subjects, eq(units.subjectId, subjects.id))
      .where(eq(revisionSchedules.userId, userId))
      .orderBy(asc(revisionSchedules.scheduledDate));

    res.json({
      activePlan: activePlan
        ? {
            id: activePlan.id,
            title: activePlan.title,
            generatedFromAccuracy: activePlan.generatedFromAccuracy,
            startDate: activePlan.startDate,
            endDate: activePlan.endDate,
            status: activePlan.status,
          }
        : null,
      tasks: tasks.map((t) => ({
        ...t,
        completedAt: t.completedAt ? t.completedAt.toISOString() : null,
      })),
      schedules,
      thresholds: analytics.thresholds,
      weakTopics: analytics.topicBreakdown.slice(0, 6),
    });
  } catch (err) {
    handleError(res, 'planner', err);
  }
});

app.post('/api/planner/generate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const analytics = await getStudentAnalytics(userId);
    const start = todayIso();
    const generated = generateSevenDayPlan(
      analytics.topicBreakdown.map((t) => ({
        topicId: t.topicId,
        topicName: t.topicName,
        subjectId: t.subjectId,
        subjectName: t.subjectName,
        attempted: t.attempted,
        correct: t.correct,
        accuracyPercent: t.accuracyPercent,
      })),
      start,
      analytics.thresholds,
    );

    await db.update(studyPlans).set({ status: 'completed' }).where(and(eq(studyPlans.userId, userId), eq(studyPlans.status, 'active')));

    const endDate = generated.tasks[generated.tasks.length - 1]?.dueDate ?? start;
    const [plan] = await db
      .insert(studyPlans)
      .values({
        userId,
        title: generated.title,
        generatedFromAccuracy: generated.baselineAccuracy,
        startDate: start,
        endDate,
        status: 'active',
      })
      .returning();

    const tasks = await db
      .insert(studyTasks)
      .values(
        generated.tasks.map((t) => ({
          studyPlanId: plan.id,
          userId,
          dayNumber: t.dayNumber,
          dueDate: t.dueDate,
          subjectId: t.subjectId,
          topicId: t.topicId,
          priority: t.priority,
          taskType: t.taskType,
          title: t.title,
          description: t.description,
          targetCount: t.targetCount,
          isCompleted: false,
        })),
      )
      .returning();

    res.status(201).json({ plan, tasks });
  } catch (err) {
    handleError(res, 'generate plan', err);
  }
});

app.patch('/api/planner/tasks/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const taskId = Number(req.params.id);
    const userId = req.dbUser!.id;
    const parsed = z.object({ isCompleted: z.boolean() }).safeParse(req.body);
    if (!parsed.success || !Number.isInteger(taskId) || taskId <= 0) {
      res.status(400).json({ error: 'Invalid task update.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(studyTasks)
      .where(and(eq(studyTasks.id, taskId), eq(studyTasks.userId, userId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const [updated] = await db
      .update(studyTasks)
      .set({
        isCompleted: parsed.data.isCompleted,
        completedAt: parsed.data.isCompleted ? new Date() : null,
      })
      .where(eq(studyTasks.id, taskId))
      .returning();

    if (parsed.data.isCompleted && !existing.isCompleted) {
      const profile = await getOrCreateProfile(userId);
      await db.insert(xpRecords).values({
        userId,
        amount: 15,
        reason: `Completed plan task: ${existing.title}`,
        sourceType: 'task',
      });
      await db.update(studentProfiles).set({ totalXp: profile.totalXp + 15 }).where(eq(studentProfiles.userId, userId));
      await syncAchievementsForUser(userId);
    }

    res.json({ task: updated });
  } catch (err) {
    handleError(res, 'toggle task', err);
  }
});

app.post('/api/planner/schedules', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        topicId: z.number().int().positive(),
        scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        intervalDays: z.number().int().min(1).max(60).optional(),
        notes: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid schedule details.' });
      return;
    }
    const [created] = await db
      .insert(revisionSchedules)
      .values({
        userId: req.dbUser!.id,
        topicId: parsed.data.topicId,
        scheduledDate: parsed.data.scheduledDate,
        intervalDays: parsed.data.intervalDays ?? 3,
        notes: parsed.data.notes ?? '',
      })
      .returning();
    res.status(201).json({ schedule: created });
  } catch (err) {
    handleError(res, 'create schedule', err);
  }
});

app.patch('/api/planner/schedules/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = z.object({ status: z.enum(['pending', 'done', 'skipped']) }).safeParse(req.body);
    if (!parsed.success || !Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid schedule status.' });
      return;
    }
    const [updated] = await db
      .update(revisionSchedules)
      .set({ status: parsed.data.status })
      .where(and(eq(revisionSchedules.id, id), eq(revisionSchedules.userId, req.dbUser!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Revision schedule not found.' });
      return;
    }
    res.json({ schedule: updated });
  } catch (err) {
    handleError(res, 'update schedule', err);
  }
});

// ── Bookmarks, Collections & Mistake Notebook ───────────────────────────────

app.get('/api/revision', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await getUserRevisionData(req.dbUser!.id);
    res.json(data);
  } catch (err) {
    handleError(res, 'revision', err);
  }
});

app.post('/api/revision/bookmarks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        questionId: z.number().int().positive(),
        action: z.enum(['toggle', 'update']).optional(),
        isDifficult: z.boolean().optional(),
        note: z.string().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid bookmark request.' });
      return;
    }

    const userId = req.dbUser!.id;
    const [existing] = await db
      .select()
      .from(studentBookmarks)
      .where(and(eq(studentBookmarks.userId, userId), eq(studentBookmarks.questionId, parsed.data.questionId)))
      .limit(1);

    if (parsed.data.action === 'toggle' && existing) {
      await db.delete(studentBookmarks).where(eq(studentBookmarks.id, existing.id));
      res.json({ bookmarked: false });
      return;
    }

    if (existing) {
      const [updated] = await db
        .update(studentBookmarks)
        .set({
          isDifficult: parsed.data.isDifficult ?? existing.isDifficult,
          note: parsed.data.note ?? existing.note,
        })
        .where(eq(studentBookmarks.id, existing.id))
        .returning();
      res.json({ bookmarked: true, bookmark: updated });
      return;
    }

    const [created] = await db
      .insert(studentBookmarks)
      .values({
        userId,
        questionId: parsed.data.questionId,
        isDifficult: parsed.data.isDifficult ?? false,
        note: parsed.data.note ?? '',
      })
      .returning();
    res.status(201).json({ bookmarked: true, bookmark: created });
  } catch (err) {
    handleError(res, 'bookmark toggle', err);
  }
});

app.post('/api/revision/collections', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(80),
        description: z.string().max(240).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a collection name.' });
      return;
    }
    const [created] = await db
      .insert(revisionCollections)
      .values({
        userId: req.dbUser!.id,
        name: parsed.data.name,
        description: parsed.data.description ?? '',
      })
      .returning();
    res.status(201).json({ collection: created });
  } catch (err) {
    handleError(res, 'create collection', err);
  }
});

app.delete('/api/revision/collections/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid collection ID.' });
      return;
    }
    await db
      .delete(revisionCollections)
      .where(and(eq(revisionCollections.id, id), eq(revisionCollections.userId, req.dbUser!.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, 'delete collection', err);
  }
});

app.post('/api/revision/collections/:id/items', requireAuth, async (req: AuthRequest, res) => {
  try {
    const collectionId = Number(req.params.id);
    const parsed = z.object({ questionId: z.number().int().positive(), remove: z.boolean().optional() }).safeParse(req.body);
    if (!parsed.success || !Number.isInteger(collectionId)) {
      res.status(400).json({ error: 'Invalid collection item request.' });
      return;
    }

    const [col] = await db
      .select()
      .from(revisionCollections)
      .where(and(eq(revisionCollections.id, collectionId), eq(revisionCollections.userId, req.dbUser!.id)))
      .limit(1);
    if (!col) {
      res.status(404).json({ error: 'Collection not found.' });
      return;
    }

    if (parsed.data.remove) {
      await db
        .delete(collectionItems)
        .where(and(eq(collectionItems.collectionId, collectionId), eq(collectionItems.questionId, parsed.data.questionId)));
      res.json({ removed: true });
      return;
    }

    await db
      .insert(collectionItems)
      .values({ collectionId, questionId: parsed.data.questionId })
      .onConflictDoNothing();
    res.status(201).json({ added: true });
  } catch (err) {
    handleError(res, 'collection item', err);
  }
});

// ── Gamification ────────────────────────────────────────────────────────────

const ALL_BADGES = [
  { badgeCode: 'first_step', badgeTitle: 'First Answer', badgeDescription: 'Submit your first practice question response.' },
  { badgeCode: 'steady_practitioner', badgeTitle: 'Steady Practitioner', badgeDescription: 'Practise 20 or more structured questions.' },
  { badgeCode: 'mock_challenger', badgeTitle: 'Exam Ready', badgeDescription: 'Complete your first timed mock examination.' },
  { badgeCode: 'high_scorer', badgeTitle: 'Distinction Pace', badgeDescription: 'Score 80% or higher accuracy in a mock test.' },
  { badgeCode: 'streak_3', badgeTitle: 'Three-Day Momentum', badgeDescription: 'Study consistently for 3 consecutive days.' },
  { badgeCode: 'streak_7', badgeTitle: 'Weekly Consistency', badgeDescription: 'Maintain a 7-day study streak.' },
  { badgeCode: 'mistake_turnaround', badgeTitle: 'Turnaround Scholar', badgeDescription: 'Master 3 questions from your Mistake Notebook.' },
  { badgeCode: 'planner_executor', badgeTitle: 'Plan Executor', badgeDescription: 'Complete 5 tasks inside your Improvement Plan.' },
];

app.get('/api/gamification', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const profile = await getOrCreateProfile(userId);
    await syncAchievementsForUser(userId);

    const today = todayIso();
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 7);

    const [earnedRows, xpRows, todayRow, weekRow, bestMockRow, leaderRows] = await Promise.all([
      db.select().from(userAchievements).where(eq(userAchievements.userId, userId)),
      db.select().from(xpRecords).where(eq(xpRecords.userId, userId)).orderBy(desc(xpRecords.createdAt)).limit(12),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(studentResponses)
        .where(and(eq(studentResponses.userId, userId), sql`to_char(${studentResponses.answeredAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD') = ${today}`)),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(studentResponses)
        .where(and(eq(studentResponses.userId, userId), sql`${studentResponses.answeredAt} >= ${sevenDaysAgo.toISOString()}`)),
      db
        .select({ best: sql<number>`coalesce(max(${testResults.accuracyPercent}), 0)::real` })
        .from(testResults)
        .innerJoin(tests, eq(testResults.testId, tests.id))
        .where(and(eq(testResults.userId, userId), sql`${tests.testType} != 'practice'`)),
      db
        .select({
          userId: users.id,
          name: users.name,
          totalXp: studentProfiles.totalXp,
          streakDays: studentProfiles.streakDays,
        })
        .from(studentProfiles)
        .innerJoin(users, eq(studentProfiles.userId, users.id))
        .orderBy(desc(studentProfiles.totalXp))
        .limit(10),
    ]);

    const earnedMap = new Map(earnedRows.map((e) => [e.badgeCode, e.earnedAt.toISOString()]));

    res.json({
      streakDays: profile.streakDays,
      longestStreak: profile.longestStreak,
      totalXp: profile.totalXp,
      dailyGoalQuestions: profile.dailyGoalQuestions,
      todayAnsweredCount: todayRow[0]?.c ?? 0,
      weeklyAnsweredCount: weekRow[0]?.c ?? 0,
      weeklyTarget: profile.dailyGoalQuestions * 5,
      personalBestMockAccuracy: Math.round((bestMockRow[0]?.best ?? 0) * 10) / 10,
      badges: ALL_BADGES.map((b) => ({
        ...b,
        earnedAt: earnedMap.get(b.badgeCode) ?? null,
        unlocked: earnedMap.has(b.badgeCode),
      })),
      recentXp: xpRows.map((x) => ({
        id: x.id,
        amount: x.amount,
        reason: x.reason,
        sourceType: x.sourceType,
        createdAt: x.createdAt.toISOString(),
      })),
      leaderboard: leaderRows.map((l, idx) => ({
        rank: idx + 1,
        displayName: l.name,
        totalXp: l.totalXp,
        streakDays: l.streakDays,
        isCurrentUser: l.userId === userId,
      })),
    });
  } catch (err) {
    handleError(res, 'gamification', err);
  }
});

// ── Administration Console Routes ───────────────────────────────────────────

app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
  try {
    const [catalog, userCount, testCount, recentUsers] = await Promise.all([
      getCatalogOverview(),
      db.select({ c: sql<number>`count(*)::int` }).from(users),
      db.select({ c: sql<number>`count(*)::int` }).from(testResults),
      db.select({ id: users.id, name: users.name, email: users.email, role: users.role, createdAt: users.createdAt }).from(users).orderBy(desc(users.createdAt)).limit(20),
    ]);
    res.json({
      catalog,
      usersCount: userCount[0]?.c ?? 0,
      completedTestsCount: testCount[0]?.c ?? 0,
      recentUsers: recentUsers.map((u) => ({ ...u, createdAt: u.createdAt.toISOString() })),
    });
  } catch (err) {
    handleError(res, 'admin overview', err);
  }
});

app.post('/api/admin/hierarchy/board', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        educationLevelId: z.number().int().positive(),
        name: z.string().trim().min(2).max(160),
        shortCode: z.string().trim().min(2).max(16),
        kind: z.enum(['board', 'university']),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid board/university fields.' });
      return;
    }
    const [created] = await db.insert(boardsUniversities).values(parsed.data).returning();
    res.status(201).json({ board: created });
  } catch (err) {
    handleError(res, 'admin add board', err);
  }
});

app.post('/api/admin/hierarchy/subject', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        semesterId: z.number().int().positive(),
        code: z.string().trim().min(2).max(20),
        name: z.string().trim().min(2).max(120),
        credits: z.number().int().min(1).max(10).optional(),
        description: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid subject fields.' });
      return;
    }
    const [created] = await db
      .insert(subjects)
      .values({
        semesterId: parsed.data.semesterId,
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        credits: parsed.data.credits ?? 3,
        description: parsed.data.description ?? '',
      })
      .returning();
    res.status(201).json({ subject: created });
  } catch (err) {
    handleError(res, 'admin add subject', err);
  }
});

app.post('/api/admin/hierarchy/unit', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        subjectId: z.number().int().positive(),
        number: z.number().int().min(1).max(20),
        title: z.string().trim().min(2).max(120),
        description: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid unit fields.' });
      return;
    }
    const [created] = await db.insert(units).values(parsed.data).returning();
    res.status(201).json({ unit: created });
  } catch (err) {
    handleError(res, 'admin add unit', err);
  }
});

app.post('/api/admin/hierarchy/topic', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        unitId: z.number().int().positive(),
        name: z.string().trim().min(2).max(120),
        summary: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid topic fields.' });
      return;
    }
    const [created] = await db.insert(topics).values(parsed.data).returning();
    res.status(201).json({ topic: created });
  } catch (err) {
    handleError(res, 'admin add topic', err);
  }
});

app.post('/api/admin/papers', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        subjectId: z.number().int().positive(),
        paperCode: z.string().trim().min(3).max(40),
        title: z.string().trim().min(3).max(160),
        examYear: z.number().int().min(1990).max(2035),
        examSession: z.string().trim().min(2).max(40).optional(),
        examType: z.enum(['Mid-Sem', 'End-Sem', 'Board', 'Supplementary', 'Model']),
        durationMinutes: z.number().int().min(15).max(300),
        totalMarks: z.number().int().min(5).max(300),
        instructions: z.string().max(1000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid paper details.' });
      return;
    }
    const [created] = await db
      .insert(questionPapers)
      .values({
        subjectId: parsed.data.subjectId,
        paperCode: parsed.data.paperCode.toUpperCase(),
        title: parsed.data.title,
        examYear: parsed.data.examYear,
        examSession: parsed.data.examSession ?? 'Annual',
        examType: parsed.data.examType,
        durationMinutes: parsed.data.durationMinutes,
        totalMarks: parsed.data.totalMarks,
        instructions: parsed.data.instructions ?? 'Answer all questions clearly.',
        isPublished: true,
      })
      .returning();
    res.status(201).json({ paper: created });
  } catch (err) {
    handleError(res, 'admin add paper', err);
  }
});

app.delete('/api/admin/papers/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid paper ID.' });
      return;
    }
    await db.delete(questionPapers).where(eq(questionPapers.id, id));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, 'admin delete paper', err);
  }
});

app.post('/api/admin/questions', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        code: z.string().trim().min(2).max(32),
        subjectId: z.number().int().positive(),
        unitId: z.number().int().positive(),
        topicId: z.number().int().positive(),
        questionText: z.string().trim().min(5).max(4000),
        questionType: z.enum(['mcq', 'numerical', 'descriptive']),
        marks: z.number().int().min(1).max(30),
        difficulty: z.enum(['easy', 'medium', 'hard']),
        answerKey: z.string().trim().min(1).max(2000),
        numericalTolerance: z.number().min(0).max(10).optional(),
        solutionSteps: z.string().max(4000).optional(),
        options: z
          .array(
            z.object({
              label: z.string().trim().min(1).max(4),
              optionText: z.string().trim().min(1).max(500),
              isCorrect: z.boolean(),
            }),
          )
          .optional(),
        paperId: z.number().int().positive().nullable().optional(),
        sectionName: z.string().trim().max(40).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question fields.' });
      return;
    }

    const d = parsed.data;
    if (d.questionType === 'mcq' && (!d.options || d.options.length < 2 || !d.options.some((o) => o.isCorrect))) {
      res.status(400).json({ error: 'MCQ questions require at least 2 options with one marked correct.' });
      return;
    }

    const [created] = await db
      .insert(questions)
      .values({
        code: d.code.toUpperCase(),
        subjectId: d.subjectId,
        unitId: d.unitId,
        topicId: d.topicId,
        questionText: d.questionText,
        questionType: d.questionType,
        marks: d.marks,
        difficulty: d.difficulty,
        answerKey: d.answerKey,
        numericalTolerance: d.numericalTolerance ?? 0.01,
        solutionSteps: d.solutionSteps ?? '',
        isPublished: true,
      })
      .returning();

    if (d.options && d.options.length > 0) {
      await db.insert(answerOptions).values(
        d.options.map((o) => ({
          questionId: created.id,
          label: o.label,
          optionText: o.optionText,
          isCorrect: o.isCorrect,
        })),
      );
    }

    if (d.paperId) {
      const [paper] = await db.select().from(questionPapers).where(eq(questionPapers.id, d.paperId)).limit(1);
      if (paper) {
        await db
          .insert(questionPaperQuestions)
          .values({
            questionPaperId: paper.id,
            questionId: created.id,
            sectionName: d.sectionName || 'Section A',
            questionOrder: 99,
            examYear: paper.examYear,
          })
          .onConflictDoNothing();
      }
    }

    res.status(201).json({ question: created });
  } catch (err) {
    handleError(res, 'admin add question', err);
  }
});

app.delete('/api/admin/questions/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid question ID.' });
      return;
    }
    await db.delete(questions).where(eq(questions.id, id));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, 'admin delete question', err);
  }
});

app.post('/api/admin/seed', requireAdmin, async (_req, res) => {
  try {
    const out = await runSeed();
    res.json(out);
  } catch (err) {
    handleError(res, 'admin seed', err);
  }
});

// ── Vite Dev Middleware / Static Production Assets ──────────────────────────

async function startServer() {
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Scholarly server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Scholarly server:', err);
  process.exit(1);
});
