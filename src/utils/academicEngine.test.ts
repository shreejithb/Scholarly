import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAccuracyPriority,
  computeUpdatedStreak,
  evaluateQuestionResponse,
  evaluateUnlockedBadges,
  generateSevenDayPlan,
  roundPercent,
  selectQuestionsForPattern,
  type SelectableQuestion,
} from './academicEngine';

test('evaluateQuestionResponse grades MCQ correctly with and without negative marking', () => {
  const options = [
    { id: 1, isCorrect: false },
    { id: 2, isCorrect: true },
  ];

  const correct = evaluateQuestionResponse({
    questionType: 'mcq',
    marks: 2,
    negativeMarks: 0.5,
    selectedOptionId: 2,
    options,
  });
  assert.equal(correct.isCorrect, true);
  assert.equal(correct.marksAwarded, 2);
  assert.equal(correct.manualEvaluationStatus, 'auto');

  const wrong = evaluateQuestionResponse({
    questionType: 'mcq',
    marks: 2,
    negativeMarks: 0.5,
    selectedOptionId: 1,
    options,
  });
  assert.equal(wrong.isCorrect, false);
  assert.equal(wrong.marksAwarded, -0.5);

  const blank = evaluateQuestionResponse({
    questionType: 'mcq',
    marks: 2,
    negativeMarks: 0.5,
    selectedOptionId: null,
    options,
  });
  assert.equal(blank.isCorrect, null);
  assert.equal(blank.marksAwarded, 0);
});

test('evaluateQuestionResponse handles numerical tolerance and descriptive self-eval', () => {
  const withinTol = evaluateQuestionResponse({
    questionType: 'numerical',
    marks: 4,
    responseText: '9.81 m/s^2',
    answerKey: '9.8',
    numericalTolerance: 0.05,
  });
  assert.equal(withinTol.isCorrect, true);
  assert.equal(withinTol.marksAwarded, 4);

  const outsideTol = evaluateQuestionResponse({
    questionType: 'numerical',
    marks: 4,
    responseText: '12.5',
    answerKey: '9.8',
    numericalTolerance: 0.05,
  });
  assert.equal(outsideTol.isCorrect, false);
  assert.equal(outsideTol.marksAwarded, 0);

  const descPending = evaluateQuestionResponse({
    questionType: 'descriptive',
    marks: 10,
    responseText: 'Newton second law relates force and acceleration.',
  });
  assert.equal(descPending.isCorrect, null);
  assert.equal(descPending.manualEvaluationStatus, 'pending');

  const descPartial = evaluateQuestionResponse({
    questionType: 'descriptive',
    marks: 10,
    responseText: 'Partial answer',
    manualOverride: 'self_partial',
  });
  assert.equal(descPartial.marksAwarded, 5);
  assert.equal(descPartial.manualEvaluationStatus, 'self_partial');
});

test('selectQuestionsForPattern respects sections, marks, and deduplication', () => {
  const pool: SelectableQuestion[] = [
    { id: 1, subjectId: 1, unitId: 1, topicId: 1, questionType: 'mcq', marks: 2, difficulty: 'easy', answerKey: 'A' },
    { id: 2, subjectId: 1, unitId: 1, topicId: 1, questionType: 'mcq', marks: 2, difficulty: 'medium', answerKey: 'B' },
    { id: 3, subjectId: 1, unitId: 1, topicId: 2, questionType: 'numerical', marks: 2, difficulty: 'medium', answerKey: '42' },
    { id: 4, subjectId: 1, unitId: 2, topicId: 3, questionType: 'descriptive', marks: 13, difficulty: 'hard', answerKey: 'Essay' },
    { id: 5, subjectId: 1, unitId: 2, topicId: 4, questionType: 'descriptive', marks: 13, difficulty: 'medium', answerKey: 'Proof' },
  ];

  const result = selectQuestionsForPattern(
    pool,
    [
      { sectionName: 'Section A', questionCount: 2, marksEach: 2, questionTypes: ['mcq'] },
      { sectionName: 'Section B', questionCount: 2, marksEach: 13, questionTypes: ['descriptive'] },
    ],
    42,
  );

  assert.equal(result.selected.length, 4);
  assert.equal(result.shortfalls.length, 0);
  assert.equal(result.totalMarks, 30);
  const ids = new Set(result.selected.map((s) => s.question.id));
  assert.equal(ids.size, 4);
});

test('classifyAccuracyPriority applies configurable thresholds', () => {
  assert.equal(classifyAccuracyPriority(35).level, 'high_priority');
  assert.equal(classifyAccuracyPriority(50).level, 'guided_practice');
  assert.equal(classifyAccuracyPriority(70).level, 'moderate_revision');
  assert.equal(classifyAccuracyPriority(85).level, 'advanced');

  // Custom thresholds
  const custom = { highPriorityBelow: 50, guidedPracticeBelow: 70, moderateRevisionBelow: 90 };
  assert.equal(classifyAccuracyPriority(45, custom).level, 'high_priority');
  assert.equal(classifyAccuracyPriority(85, custom).level, 'moderate_revision');
});

test('generateSevenDayPlan creates 7 ordered tasks targeting weakest topics', () => {
  const plan = generateSevenDayPlan(
    [
      { topicId: 10, topicName: 'Dynamic Programming', subjectId: 1, subjectName: 'Algorithms', attempted: 5, correct: 1, accuracyPercent: 20 },
      { topicId: 11, topicName: 'Binary Heaps', subjectId: 1, subjectName: 'Algorithms', attempted: 4, correct: 3, accuracyPercent: 75 },
    ],
    '2026-12-22',
  );

  assert.equal(plan.tasks.length, 7);
  assert.equal(plan.tasks[0].topicId, 10);
  assert.equal(plan.tasks[0].priority, 'high');
  assert.equal(plan.tasks[6].dueDate, '2026-12-28');
  assert.equal(plan.baselineAccuracy, roundPercent(4, 9));
});

test('computeUpdatedStreak increments on consecutive days and resets on gap', () => {
  assert.deepEqual(computeUpdatedStreak('2026-12-21', 4, 6, '2026-12-22'), {
    streakDays: 5,
    longestStreak: 6,
    incremented: true,
  });
  assert.deepEqual(computeUpdatedStreak('2026-12-22', 5, 6, '2026-12-22'), {
    streakDays: 5,
    longestStreak: 6,
    incremented: false,
  });
  assert.deepEqual(computeUpdatedStreak('2026-12-18', 5, 6, '2026-12-22'), {
    streakDays: 1,
    longestStreak: 6,
    incremented: true,
  });
});

test('evaluateUnlockedBadges unlocks strictly based on actual thresholds', () => {
  const badges = evaluateUnlockedBadges({
    totalResponses: 22,
    correctResponses: 18,
    submittedMocks: 1,
    streakDays: 7,
    mistakesMastered: 3,
    completedTasks: 5,
    bestMockAccuracy: 84,
  });
  assert.equal(badges.length, 8);

  const empty = evaluateUnlockedBadges({
    totalResponses: 0,
    correctResponses: 0,
    submittedMocks: 0,
    streakDays: 0,
    mistakesMastered: 0,
    completedTasks: 0,
    bestMockAccuracy: 0,
  });
  assert.equal(empty.length, 0);
});
