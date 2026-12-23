import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  answerOptions,
  boardsUniversities,
  collectionItems,
  curricula,
  departments,
  educationLevels,
  mistakeNotebook,
  programs,
  questionPaperQuestions,
  questionPapers,
  questions,
  revisionCollections,
  revisionSchedules,
  semesters,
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
} from './schema.ts';
import {
  classifyAccuracyPriority,
  DEFAULT_THRESHOLDS,
  evaluateUnlockedBadges,
  roundPercent,
  type ThresholdConfig,
} from '../utils/academicEngine.ts';

export async function getOrCreateProfile(userId: number) {
  const existing = await db
    .select()
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, userId))
    .limit(1);
  if (existing.length > 0) return existing[0];

  const [created] = await db
    .insert(studentProfiles)
    .values({ userId })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  const [refetched] = await db
    .select()
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, userId))
    .limit(1);
  return refetched;
}

export async function getCatalogOverview() {
  const [boardsRow] = await db.select({ c: sql<number>`count(*)::int` }).from(boardsUniversities);
  const [subjRow] = await db.select({ c: sql<number>`count(*)::int` }).from(subjects);
  const [papersRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(questionPapers)
    .where(eq(questionPapers.isPublished, true));
  const [qRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(questions)
    .where(eq(questions.isPublished, true));
  const yearsRows = await db
    .selectDistinct({ year: questionPapers.examYear })
    .from(questionPapers)
    .where(eq(questionPapers.isPublished, true))
    .orderBy(desc(questionPapers.examYear));

  const repeatedRows = await db
    .select({ questionId: questionPaperQuestions.questionId, c: sql<number>`count(*)::int` })
    .from(questionPaperQuestions)
    .groupBy(questionPaperQuestions.questionId);
  const repeatedQuestionsCount = repeatedRows.filter((r) => r.c >= 2).length;

  return {
    boardsCount: boardsRow?.c ?? 0,
    subjectsCount: subjRow?.c ?? 0,
    papersCount: papersRow?.c ?? 0,
    questionsCount: qRow?.c ?? 0,
    yearsCovered: yearsRows.map((y) => y.year),
    repeatedQuestionsCount,
  };
}

export async function getAcademicHierarchy() {
  const [levels, boards, curr, progs, depts, sems, subjs, unitRows, topicRows] = await Promise.all([
    db.select().from(educationLevels).orderBy(asc(educationLevels.sortOrder)),
    db.select().from(boardsUniversities).orderBy(asc(boardsUniversities.name)),
    db.select().from(curricula).orderBy(desc(curricula.effectiveYear)),
    db.select().from(programs).orderBy(asc(programs.name)),
    db.select().from(departments).orderBy(asc(departments.name)),
    db.select().from(semesters).orderBy(asc(semesters.number)),
    db.select().from(subjects).orderBy(asc(subjects.code)),
    db.select().from(units).orderBy(asc(units.number)),
    db.select().from(topics).orderBy(asc(topics.name)),
  ]);
  return {
    educationLevels: levels,
    boardsUniversities: boards,
    curricula: curr,
    programs: progs,
    departments: depts,
    semesters: sems,
    subjects: subjs,
    units: unitRows,
    topics: topicRows,
  };
}

export async function enrichQuestionsByIds(questionIds: number[]) {
  if (questionIds.length === 0) return [];
  const qRows = await db
    .select({
      id: questions.id,
      code: questions.code,
      subjectId: questions.subjectId,
      subjectName: subjects.name,
      subjectCode: subjects.code,
      unitId: questions.unitId,
      unitTitle: units.title,
      topicId: questions.topicId,
      topicName: topics.name,
      questionText: questions.questionText,
      questionType: questions.questionType,
      marks: questions.marks,
      difficulty: questions.difficulty,
      answerKey: questions.answerKey,
      numericalTolerance: questions.numericalTolerance,
      solutionSteps: questions.solutionSteps,
      isPublished: questions.isPublished,
    })
    .from(questions)
    .innerJoin(subjects, eq(questions.subjectId, subjects.id))
    .innerJoin(units, eq(questions.unitId, units.id))
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .where(inArray(questions.id, questionIds));

  const [optRows, appRows] = await Promise.all([
    db
      .select()
      .from(answerOptions)
      .where(inArray(answerOptions.questionId, questionIds))
      .orderBy(asc(answerOptions.label)),
    db
      .select({
        questionId: questionPaperQuestions.questionId,
        paperId: questionPapers.id,
        paperCode: questionPapers.paperCode,
        title: questionPapers.title,
        examYear: questionPaperQuestions.examYear,
        sectionName: questionPaperQuestions.sectionName,
      })
      .from(questionPaperQuestions)
      .innerJoin(questionPapers, eq(questionPaperQuestions.questionPaperId, questionPapers.id))
      .where(inArray(questionPaperQuestions.questionId, questionIds))
      .orderBy(desc(questionPaperQuestions.examYear)),
  ]);

  const optsByQ = new Map<number, typeof optRows>();
  for (const o of optRows) {
    const arr = optsByQ.get(o.questionId) ?? [];
    arr.push(o);
    optsByQ.set(o.questionId, arr);
  }

  const appsByQ = new Map<number, typeof appRows>();
  for (const a of appRows) {
    const arr = appsByQ.get(a.questionId) ?? [];
    arr.push(a);
    appsByQ.set(a.questionId, arr);
  }

  const byId = new Map(
    qRows.map((q) => {
      const refs = appsByQ.get(q.id) ?? [];
      const years = Array.from(new Set(refs.map((r) => r.examYear))).sort((a, b) => b - a);
      return [
        q.id,
        {
          ...q,
          questionType: q.questionType as 'mcq' | 'numerical' | 'descriptive',
          difficulty: q.difficulty as 'easy' | 'medium' | 'hard',
          options: optsByQ.get(q.id) ?? [],
          yearsAppeared: years,
          appearanceCount: refs.length,
          paperReferences: refs.map((r) => ({
            paperId: r.paperId,
            paperCode: r.paperCode,
            title: r.title,
            examYear: r.examYear,
            sectionName: r.sectionName,
          })),
        },
      ];
    }),
  );

  return questionIds.map((id) => byId.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
}

export async function getTrendsData(subjectId?: number) {
  const allLinks = await db
    .select({
      questionId: questionPaperQuestions.questionId,
      examYear: questionPaperQuestions.examYear,
      paperId: questionPapers.id,
      examType: questionPapers.examType,
      subjectId: questions.subjectId,
      subjectCode: subjects.code,
      subjectName: subjects.name,
      topicId: questions.topicId,
      topicName: topics.name,
      code: questions.code,
      questionText: questions.questionText,
      marks: questions.marks,
      difficulty: questions.difficulty,
    })
    .from(questionPaperQuestions)
    .innerJoin(questionPapers, eq(questionPaperQuestions.questionPaperId, questionPapers.id))
    .innerJoin(questions, eq(questionPaperQuestions.questionId, questions.id))
    .innerJoin(subjects, eq(questions.subjectId, subjects.id))
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .where(subjectId ? eq(questions.subjectId, subjectId) : sql`true`);

  const qMap = new Map<
    number,
    {
      questionId: number;
      code: string;
      questionText: string;
      subjectCode: string;
      subjectName: string;
      topicName: string;
      marks: number;
      difficulty: string;
      years: Set<number>;
      appearanceCount: number;
    }
  >();

  const topicMap = new Map<
    number,
    {
      topicId: number;
      topicName: string;
      subjectCode: string;
      appearances: number;
      totalMarks: number;
      questionIds: Set<number>;
    }
  >();

  const yearMap = new Map<number, { year: number; questionCount: number; papers: Set<number>; totalMarks: number }>();

  for (const row of allLinks) {
    const qEntry = qMap.get(row.questionId) ?? {
      questionId: row.questionId,
      code: row.code,
      questionText: row.questionText,
      subjectCode: row.subjectCode,
      subjectName: row.subjectName,
      topicName: row.topicName,
      marks: row.marks,
      difficulty: row.difficulty,
      years: new Set<number>(),
      appearanceCount: 0,
    };
    qEntry.years.add(row.examYear);
    qEntry.appearanceCount += 1;
    qMap.set(row.questionId, qEntry);

    const tEntry = topicMap.get(row.topicId) ?? {
      topicId: row.topicId,
      topicName: row.topicName,
      subjectCode: row.subjectCode,
      appearances: 0,
      totalMarks: 0,
      questionIds: new Set<number>(),
    };
    tEntry.appearances += 1;
    tEntry.totalMarks += row.marks;
    tEntry.questionIds.add(row.questionId);
    topicMap.set(row.topicId, tEntry);

    const yEntry = yearMap.get(row.examYear) ?? {
      year: row.examYear,
      questionCount: 0,
      papers: new Set<number>(),
      totalMarks: 0,
    };
    yEntry.questionCount += 1;
    yEntry.papers.add(row.paperId);
    yEntry.totalMarks += row.marks;
    yearMap.set(row.examYear, yEntry);
  }

  const papersAll = await db
    .select({ examType: questionPapers.examType })
    .from(questionPapers)
    .where(subjectId ? eq(questionPapers.subjectId, subjectId) : sql`true`);
  const typeMap = new Map<string, number>();
  for (const p of papersAll) {
    typeMap.set(p.examType, (typeMap.get(p.examType) ?? 0) + 1);
  }

  return {
    repeatedQuestions: Array.from(qMap.values())
      .filter((q) => q.appearanceCount >= 2)
      .sort((a, b) => b.appearanceCount - a.appearanceCount || b.marks - a.marks)
      .map((q) => ({
        questionId: q.questionId,
        code: q.code,
        questionText: q.questionText,
        subjectCode: q.subjectCode,
        subjectName: q.subjectName,
        topicName: q.topicName,
        marks: q.marks,
        difficulty: q.difficulty,
        appearanceCount: q.appearanceCount,
        years: Array.from(q.years).sort((a, b) => b - a),
      })),
    topicFrequency: Array.from(topicMap.values())
      .map((t) => ({
        topicId: t.topicId,
        topicName: t.topicName,
        subjectCode: t.subjectCode,
        appearances: t.appearances,
        totalMarks: t.totalMarks,
        questionCount: t.questionIds.size,
      }))
      .sort((a, b) => b.appearances - a.appearances || b.totalMarks - a.totalMarks),
    yearDistribution: Array.from(yearMap.values())
      .map((y) => ({
        year: y.year,
        questionCount: y.questionCount,
        paperCount: y.papers.size,
        totalMarks: y.totalMarks,
      }))
      .sort((a, b) => a.year - b.year),
    examTypeDistribution: Array.from(typeMap.entries()).map(([examType, paperCount]) => ({
      examType,
      paperCount,
    })),
  };
}

export async function getStudentAnalytics(userId: number) {
  const profile = await getOrCreateProfile(userId);
  const thresholds: ThresholdConfig = {
    highPriorityBelow: profile.thresholdHighPriority ?? DEFAULT_THRESHOLDS.highPriorityBelow,
    guidedPracticeBelow: profile.thresholdGuidedPractice ?? DEFAULT_THRESHOLDS.guidedPracticeBelow,
    moderateRevisionBelow: profile.thresholdModerateRevision ?? DEFAULT_THRESHOLDS.moderateRevisionBelow,
  };

  const responses = await db
    .select({
      isCorrect: studentResponses.isCorrect,
      timeSpentSeconds: studentResponses.timeSpentSeconds,
      questionId: studentResponses.questionId,
      subjectId: subjects.id,
      subjectCode: subjects.code,
      subjectName: subjects.name,
      unitId: units.id,
      unitTitle: units.title,
      topicId: topics.id,
      topicName: topics.name,
    })
    .from(studentResponses)
    .innerJoin(questions, eq(studentResponses.questionId, questions.id))
    .innerJoin(subjects, eq(questions.subjectId, subjects.id))
    .innerJoin(units, eq(questions.unitId, units.id))
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .where(eq(studentResponses.userId, userId));

  const resultsRows = await db
    .select({
      testId: testResults.testId,
      title: tests.title,
      testType: tests.testType,
      accuracyPercent: testResults.accuracyPercent,
      marksObtained: testResults.marksObtained,
      maxMarks: testResults.maxMarks,
      unattemptedCount: testResults.unattemptedCount,
      completedAt: testResults.completedAt,
    })
    .from(testResults)
    .innerJoin(tests, eq(testResults.testId, tests.id))
    .where(eq(testResults.userId, userId))
    .orderBy(asc(testResults.completedAt));

  const graded = responses.filter((r) => r.isCorrect !== null);
  const totalAttempted = graded.length;
  const totalCorrect = graded.filter((r) => r.isCorrect === true).length;
  const totalIncorrect = graded.filter((r) => r.isCorrect === false).length;
  const totalUnattempted = resultsRows.reduce((s, r) => s + r.unattemptedCount, 0);
  const totalTime = responses.reduce((s, r) => s + (r.timeSpentSeconds || 0), 0);
  const avgTimeSeconds = responses.length > 0 ? Math.round((totalTime / responses.length) * 10) / 10 : 0;

  const subjMap = new Map<number, { subjectId: number; subjectCode: string; subjectName: string; attempted: number; correct: number }>();
  const unitMap = new Map<number, { unitId: number; unitTitle: string; subjectName: string; attempted: number; correct: number }>();
  const topicMap = new Map<number, { topicId: number; topicName: string; subjectId: number; subjectName: string; attempted: number; correct: number; incorrect: number }>();

  for (const r of graded) {
    const s = subjMap.get(r.subjectId) ?? { subjectId: r.subjectId, subjectCode: r.subjectCode, subjectName: r.subjectName, attempted: 0, correct: 0 };
    s.attempted += 1;
    if (r.isCorrect) s.correct += 1;
    subjMap.set(r.subjectId, s);

    const u = unitMap.get(r.unitId) ?? { unitId: r.unitId, unitTitle: r.unitTitle, subjectName: r.subjectName, attempted: 0, correct: 0 };
    u.attempted += 1;
    if (r.isCorrect) u.correct += 1;
    unitMap.set(r.unitId, u);

    const t = topicMap.get(r.topicId) ?? { topicId: r.topicId, topicName: r.topicName, subjectId: r.subjectId, subjectName: r.subjectName, attempted: 0, correct: 0, incorrect: 0 };
    t.attempted += 1;
    if (r.isCorrect) t.correct += 1;
    else t.incorrect += 1;
    topicMap.set(r.topicId, t);
  }

  const subjectBreakdown = Array.from(subjMap.values())
    .map((s) => {
      const accuracyPercent = roundPercent(s.correct, s.attempted);
      const cls = classifyAccuracyPriority(accuracyPercent, thresholds);
      return { ...s, accuracyPercent, priorityLabel: cls.label, priorityLevel: cls.level };
    })
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent);

  const unitBreakdown = Array.from(unitMap.values())
    .map((u) => ({ ...u, accuracyPercent: roundPercent(u.correct, u.attempted) }))
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent);

  const topicBreakdown = Array.from(topicMap.values())
    .map((t) => {
      const accuracyPercent = roundPercent(t.correct, t.attempted);
      const cls = classifyAccuracyPriority(accuracyPercent, thresholds);
      return { ...t, accuracyPercent, priorityLabel: cls.label, priorityLevel: cls.level, actionSummary: cls.actionSummary };
    })
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent || b.incorrect - a.incorrect);

  return {
    overallAccuracy: roundPercent(totalCorrect, totalAttempted),
    totalAttempted,
    totalCorrect,
    totalIncorrect,
    totalUnattempted,
    avgTimeSeconds,
    submittedTestsCount: resultsRows.length,
    subjectBreakdown,
    unitBreakdown,
    topicBreakdown,
    mockHistory: resultsRows.map((r) => ({
      testId: r.testId,
      title: r.title,
      testType: r.testType,
      accuracyPercent: r.accuracyPercent,
      marksObtained: r.marksObtained,
      maxMarks: r.maxMarks,
      completedAt: r.completedAt.toISOString(),
    })),
    thresholds,
  };
}

export async function syncAchievementsForUser(userId: number) {
  const [profile, respRows, resRows, mistakeRows, taskRows] = await Promise.all([
    getOrCreateProfile(userId),
    db.select({ isCorrect: studentResponses.isCorrect }).from(studentResponses).where(eq(studentResponses.userId, userId)),
    db.select({ accuracyPercent: testResults.accuracyPercent, testType: tests.testType }).from(testResults).innerJoin(tests, eq(testResults.testId, tests.id)).where(eq(testResults.userId, userId)),
    db.select({ status: mistakeNotebook.status }).from(mistakeNotebook).where(eq(mistakeNotebook.userId, userId)),
    db.select({ isCompleted: studyTasks.isCompleted }).from(studyTasks).where(eq(studyTasks.userId, userId)),
  ]);

  const mocks = resRows.filter((r) => r.testType !== 'practice');
  const bestMockAccuracy = mocks.reduce((m, r) => Math.max(m, r.accuracyPercent), 0);

  const unlocked = evaluateUnlockedBadges({
    totalResponses: respRows.length,
    correctResponses: respRows.filter((r) => r.isCorrect === true).length,
    submittedMocks: mocks.length,
    streakDays: profile.streakDays,
    mistakesMastered: mistakeRows.filter((m) => m.status === 'mastered').length,
    completedTasks: taskRows.filter((t) => t.isCompleted).length,
    bestMockAccuracy,
  });

  for (const b of unlocked) {
    await db
      .insert(userAchievements)
      .values({
        userId,
        badgeCode: b.badgeCode,
        badgeTitle: b.badgeTitle,
        badgeDescription: b.badgeDescription,
      })
      .onConflictDoNothing();
  }

  return unlocked;
}

export async function getUserRevisionData(userId: number) {
  const [bms, mistakes, cols] = await Promise.all([
    db.select().from(studentBookmarks).where(eq(studentBookmarks.userId, userId)).orderBy(desc(studentBookmarks.createdAt)),
    db.select().from(mistakeNotebook).where(eq(mistakeNotebook.userId, userId)).orderBy(desc(mistakeNotebook.lastWrongAt)),
    db.select().from(revisionCollections).where(eq(revisionCollections.userId, userId)).orderBy(desc(revisionCollections.createdAt)),
  ]);

  const qIds = Array.from(new Set([...bms.map((b) => b.questionId), ...mistakes.map((m) => m.questionId)]));
  const enriched = await enrichQuestionsByIds(qIds);
  const qById = new Map(enriched.map((q) => [q.id, q]));

  const colIds = cols.map((c) => c.id);
  const items = colIds.length > 0
    ? await db.select().from(collectionItems).where(inArray(collectionItems.collectionId, colIds))
    : [];
  const itemsByCol = new Map<number, number[]>();
  for (const it of items) {
    const arr = itemsByCol.get(it.collectionId) ?? [];
    arr.push(it.questionId);
    itemsByCol.set(it.collectionId, arr);
  }

  return {
    bookmarks: bms
      .map((b) => ({
        id: b.id,
        questionId: b.questionId,
        isDifficult: b.isDifficult,
        note: b.note,
        createdAt: b.createdAt.toISOString(),
        question: qById.get(b.questionId)!,
      }))
      .filter((x) => Boolean(x.question)),
    mistakes: mistakes
      .map((m) => ({
        id: m.id,
        questionId: m.questionId,
        timesWrong: m.timesWrong,
        timesCorrected: m.timesCorrected,
        status: m.status as 'needs_review' | 'improving' | 'mastered',
        lastWrongAt: m.lastWrongAt.toISOString(),
        question: qById.get(m.questionId)!,
      }))
      .filter((x) => Boolean(x.question)),
    collections: cols.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      itemQuestionIds: itemsByCol.get(c.id) ?? [],
      createdAt: c.createdAt.toISOString(),
    })),
  };
}
