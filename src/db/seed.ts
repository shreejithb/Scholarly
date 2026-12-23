import * as dotenv from 'dotenv';
dotenv.config();

import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  answerOptions,
  boardsUniversities,
  curricula,
  departments,
  educationLevels,
  programs,
  questionPaperQuestions,
  questionPapers,
  questions,
  semesters,
  subjects,
  topics,
  units,
  type ExamPatternSection,
} from './schema.ts';

interface SeedQuestion {
  code: string;
  subjectCode: string;
  unitNumber: number;
  topicName: string;
  questionText: string;
  questionType: 'mcq' | 'numerical' | 'descriptive';
  marks: number;
  difficulty: 'easy' | 'medium' | 'hard';
  answerKey: string;
  numericalTolerance?: number;
  solutionSteps: string;
  options?: Array<{ label: string; text: string; isCorrect: boolean }>;
  appearances: Array<{ paperCode: string; sectionName: string; order: number; year: number }>;
}

export async function runSeed() {
  const existingLevels = await db.select().from(educationLevels).limit(1);
  if (existingLevels.length > 0) {
    console.log('Database already seeded with academic catalog. Skipping duplicate seed.');
    return { seeded: false };
  }

  console.log('Seeding normalized academic catalog...');

  // 1. Education Levels
  const [school, higherSec, undergrad, engineering] = await db
    .insert(educationLevels)
    .values([
      { name: 'School (Classes 6–10)', slug: 'school', description: 'Foundation and secondary board curricula.', sortOrder: 1 },
      { name: 'Higher Secondary (11–12)', slug: 'higher-secondary', description: 'Senior secondary board exam preparation.', sortOrder: 2 },
      { name: 'Undergraduate', slug: 'undergraduate', description: 'Arts, Science, and Commerce university degrees.', sortOrder: 3 },
      { name: 'Engineering', slug: 'engineering', description: 'B.E. / B.Tech semester-based engineering regulations.', sortOrder: 4 },
    ])
    .returning();

  // 2. Boards & Universities
  const [cbseSchool, cbseHS, du, anna] = await db
    .insert(boardsUniversities)
    .values([
      { educationLevelId: school.id, name: 'Central Board of Secondary Education', shortCode: 'CBSE', kind: 'board' },
      { educationLevelId: higherSec.id, name: 'Central Board of Secondary Education', shortCode: 'CBSE', kind: 'board' },
      { educationLevelId: undergrad.id, name: 'University of Delhi', shortCode: 'DU', kind: 'university' },
      { educationLevelId: engineering.id, name: 'Anna University', shortCode: 'AU', kind: 'university' },
    ])
    .returning();

  // 3. Curricula / Regulations
  const [curSchool, curHS, curDU, curAU] = await db
    .insert(curricula)
    .values([
      { boardUniversityId: cbseSchool.id, name: 'CBSE Secondary Curriculum', code: 'CBSE-SEC-2024', effectiveYear: 2024 },
      { boardUniversityId: cbseHS.id, name: 'CBSE Senior Secondary Curriculum', code: 'CBSE-SR-2024', effectiveYear: 2024 },
      { boardUniversityId: du.id, name: 'UGCF NEP Curriculum', code: 'DU-UGCF-2023', effectiveYear: 2023 },
      { boardUniversityId: anna.id, name: 'Regulation 2021', code: 'AU-R2021', effectiveYear: 2021 },
    ])
    .returning();

  // 4. Programs / Classes
  const [prog10, prog12, progBsc, progBe] = await db
    .insert(programs)
    .values([
      { curriculumId: curSchool.id, name: 'Class 10 Secondary', classOrYearLabel: 'Class 10', levelType: 'school' },
      { curriculumId: curHS.id, name: 'Class 12 Senior Secondary', classOrYearLabel: 'Class 12', levelType: 'higher_secondary' },
      { curriculumId: curDU.id, name: 'B.Sc. (Hons) Mathematics', classOrYearLabel: 'Year 2', levelType: 'undergraduate' },
      { curriculumId: curAU.id, name: 'B.E. Engineering', classOrYearLabel: 'Year 2', levelType: 'engineering' },
    ])
    .returning();

  // 5. Departments / Streams
  const [deptGen10, deptSci12, deptMathDU, deptCSE] = await db
    .insert(departments)
    .values([
      { programId: prog10.id, name: 'General Science & Mathematics', shortCode: 'GEN' },
      { programId: prog12.id, name: 'Science Stream (PCM)', shortCode: 'PCM' },
      { programId: progBsc.id, name: 'Department of Mathematics', shortCode: 'MATH' },
      { programId: progBe.id, name: 'Computer Science & Engineering', shortCode: 'CSE' },
    ])
    .returning();

  // 6. Semesters
  const [sem10, sem12, semDU3, semCSE3] = await db
    .insert(semesters)
    .values([
      { departmentId: deptGen10.id, number: 1, label: 'Annual Board Term' },
      { departmentId: deptSci12.id, number: 1, label: 'Annual Board Term' },
      { departmentId: deptMathDU.id, number: 3, label: 'Semester 3' },
      { departmentId: deptCSE.id, number: 3, label: 'Semester 3' },
    ])
    .returning();

  // 7. Subjects
  const subjectRows = await db
    .insert(subjects)
    .values([
      { semesterId: semCSE3.id, code: 'CS3301', name: 'Data Structures', credits: 3, description: 'Stacks, queues, trees, graphs, sorting, searching, and hashing.' },
      { semesterId: semCSE3.id, code: 'MA3354', name: 'Discrete Mathematics', credits: 4, description: 'Propositional logic, combinatorics, algebraic structures, and graph theory.' },
      { semesterId: sem12.id, code: 'PHY12', name: 'Physics', credits: 4, description: 'Electrostatics, current electricity, electromagnetism, and wave optics.' },
      { semesterId: sem12.id, code: 'MAT12', name: 'Mathematics', credits: 4, description: 'Differential calculus, integral applications, and probability.' },
      { semesterId: sem10.id, code: 'SCI10', name: 'Science', credits: 4, description: 'Chemical reactions, electricity, magnetic effects, and light.' },
      { semesterId: semDU3.id, code: 'MATH201', name: 'Real Analysis', credits: 4, description: 'Sequences, series, limits, continuity, and convergence tests.' },
    ])
    .returning();

  const subjectByCode = new Map(subjectRows.map((s) => [s.code, s]));

  // 8. Units & Topics
  const unitDefs: Array<{ subjectCode: string; number: number; title: string; description: string; topics: Array<{ name: string; summary: string }> }> = [
    {
      subjectCode: 'CS3301',
      number: 1,
      title: 'Linear Data Structures',
      description: 'Arrays, linked lists, stacks, queues, and expression evaluation.',
      topics: [
        { name: 'Stacks & Applications', summary: 'LIFO operations, postfix evaluation, and recursion frames.' },
        { name: 'Linked Lists', summary: 'Singly, doubly, and circular pointer-based lists.' },
        { name: 'Queues', summary: 'FIFO circular queues and priority queue mechanics.' },
      ],
    },
    {
      subjectCode: 'CS3301',
      number: 2,
      title: 'Trees & Graphs',
      description: 'Binary trees, AVL balancing, traversals, BFS/DFS, and shortest paths.',
      topics: [
        { name: 'Binary Search Trees', summary: 'Insertion, deletion, inorder properties, and time bounds.' },
        { name: 'AVL Trees', summary: 'Height-balance factors and LL/RR/LR/RL rotations.' },
        { name: 'Graph Traversals & MST', summary: 'BFS, DFS, Kruskal, Prim, and Dijkstra algorithms.' },
      ],
    },
    {
      subjectCode: 'CS3301',
      number: 3,
      title: 'Sorting & Hashing',
      description: 'Divide-and-conquer sorts and collision resolution strategies.',
      topics: [
        { name: 'Sorting Algorithms', summary: 'Merge sort, quick sort, heap sort, and asymptotic bounds.' },
        { name: 'Hash Tables', summary: 'Separate chaining, linear probing, and load factors.' },
      ],
    },
    {
      subjectCode: 'MA3354',
      number: 1,
      title: 'Logic & Combinatorics',
      description: 'Propositional equivalences, inference rules, and pigeonhole principle.',
      topics: [
        { name: 'Propositional Logic', summary: 'Truth tables, tautologies, and logical equivalence.' },
        { name: 'Permutations & Pigeonhole', summary: 'Counting arrangements and Dirichlet box principle.' },
      ],
    },
    {
      subjectCode: 'MA3354',
      number: 2,
      title: 'Graph Theory',
      description: 'Connectivity, Eulerian/Hamiltonian paths, and planar graphs.',
      topics: [
        { name: 'Handshaking & Planar Graphs', summary: 'Vertex degrees, Euler formula V - E + F = 2.' },
        { name: 'Eulerian & Hamiltonian Paths', summary: 'Traversal criteria and cycle characterizations.' },
      ],
    },
    {
      subjectCode: 'PHY12',
      number: 1,
      title: 'Electrostatics & Capacitance',
      description: 'Coulomb law, Gauss law, electric potential, and capacitors.',
      topics: [
        { name: 'Coulomb & Gauss Law', summary: 'Field intensity, electric flux, and symmetric shells.' },
        { name: 'Capacitors & Energy', summary: 'Series/parallel combinations and stored electrostatic energy.' },
      ],
    },
    {
      subjectCode: 'PHY12',
      number: 2,
      title: 'Current Electricity & Optics',
      description: 'Ohm law, Kirchhoff rules, resistance networks, and interference.',
      topics: [
        { name: 'Kirchhoff & Circuits', summary: 'Equivalent resistance, wheatstone bridge, and drift velocity.' },
        { name: 'Wave Optics', summary: 'Young double-slit fringe width and diffraction minima.' },
      ],
    },
    {
      subjectCode: 'MAT12',
      number: 1,
      title: 'Calculus & Probability',
      description: 'Differentiation, definite integrals, and Bayes theorem.',
      topics: [
        { name: 'Derivatives & Extrema', summary: 'Critical points, rate of change, and second derivative test.' },
        { name: 'Conditional Probability', summary: 'Independence and Bayes theorem calculations.' },
      ],
    },
    {
      subjectCode: 'SCI10',
      number: 1,
      title: 'Electricity & Light',
      description: 'Ohmic circuits, lens formulas, and chemical balancing.',
      topics: [
        { name: 'Ohm Law & Power', summary: 'V = IR, Joule heating, and power dissipation.' },
        { name: 'Mirrors & Lenses', summary: 'Mirror equation, magnification, and refraction.' },
      ],
    },
    {
      subjectCode: 'MATH201',
      number: 1,
      title: 'Sequences & Infinite Series',
      description: 'Convergence criteria, monotonic sequences, and Cauchy tests.',
      topics: [
        { name: 'Limit & Convergence', summary: 'Epsilon-N definition, Bolzano-Weierstrass theorem.' },
        { name: 'Ratio & p-Series Tests', summary: 'Absolute convergence and harmonic series divergence.' },
      ],
    },
  ];

  const unitMap = new Map<string, number>();
  const topicMap = new Map<string, number>();

  for (const def of unitDefs) {
    const subj = subjectByCode.get(def.subjectCode)!;
    const [u] = await db
      .insert(units)
      .values({ subjectId: subj.id, number: def.number, title: def.title, description: def.description })
      .returning();
    unitMap.set(`${def.subjectCode}:${def.number}`, u.id);

    const insertedTopics = await db
      .insert(topics)
      .values(def.topics.map((t) => ({ unitId: u.id, name: t.name, summary: t.summary })))
      .returning();
    for (const tp of insertedTopics) {
      topicMap.set(`${def.subjectCode}:${tp.name}`, tp.id);
    }
  }

  // 9. Previous-Year Question Papers
  const csPattern: ExamPatternSection[] = [
    { sectionName: 'Section A', questionCount: 5, marksEach: 2, questionTypes: ['mcq', 'numerical'], description: 'Short objective and numerical questions.' },
    { sectionName: 'Section B', questionCount: 2, marksEach: 10, questionTypes: ['descriptive'], description: 'Long analytical derivations and algorithm traces.' },
  ];

  const boardPattern: ExamPatternSection[] = [
    { sectionName: 'Section A', questionCount: 4, marksEach: 2, questionTypes: ['mcq', 'numerical'], description: 'Concept check and direct numerical problems.' },
    { sectionName: 'Section B', questionCount: 1, marksEach: 5, questionTypes: ['descriptive'], description: 'Structured derivation or reasoning response.' },
  ];

  const midSemPattern: ExamPatternSection[] = [
    { sectionName: 'Section A', questionCount: 4, marksEach: 2, questionTypes: ['mcq', 'numerical'] },
    { sectionName: 'Section B', questionCount: 1, marksEach: 10, questionTypes: ['descriptive'] },
  ];

  const paperDefs = [
    { subjectCode: 'CS3301', paperCode: 'AU-CS3301-2025-END', title: 'Data Structures — End Semester 2025', examYear: 2025, examSession: 'Nov/Dec', examType: 'End-Sem', durationMinutes: 180, totalMarks: 30, patternJson: csPattern },
    { subjectCode: 'CS3301', paperCode: 'AU-CS3301-2024-END', title: 'Data Structures — End Semester 2024', examYear: 2024, examSession: 'Nov/Dec', examType: 'End-Sem', durationMinutes: 180, totalMarks: 30, patternJson: csPattern },
    { subjectCode: 'CS3301', paperCode: 'AU-CS3301-2023-END', title: 'Data Structures — End Semester 2023', examYear: 2023, examSession: 'Apr/May', examType: 'End-Sem', durationMinutes: 180, totalMarks: 30, patternJson: csPattern },
    { subjectCode: 'CS3301', paperCode: 'AU-CS3301-2022-MID', title: 'Data Structures — Mid Semester 2022', examYear: 2022, examSession: 'Internal', examType: 'Mid-Sem', durationMinutes: 90, totalMarks: 20, patternJson: midSemPattern },
    { subjectCode: 'MA3354', paperCode: 'AU-MA3354-2024-END', title: 'Discrete Mathematics — End Semester 2024', examYear: 2024, examSession: 'Nov/Dec', examType: 'End-Sem', durationMinutes: 180, totalMarks: 20, patternJson: boardPattern },
    { subjectCode: 'MA3354', paperCode: 'AU-MA3354-2023-END', title: 'Discrete Mathematics — End Semester 2023', examYear: 2023, examSession: 'Apr/May', examType: 'End-Sem', durationMinutes: 180, totalMarks: 20, patternJson: boardPattern },
    { subjectCode: 'PHY12', paperCode: 'CBSE-PHY12-2025-BRD', title: 'Class 12 Physics — Board Paper 2025', examYear: 2025, examSession: 'March', examType: 'Board', durationMinutes: 180, totalMarks: 15, patternJson: boardPattern },
    { subjectCode: 'PHY12', paperCode: 'CBSE-PHY12-2024-BRD', title: 'Class 12 Physics — Board Paper 2024', examYear: 2024, examSession: 'March', examType: 'Board', durationMinutes: 180, totalMarks: 15, patternJson: boardPattern },
    { subjectCode: 'MAT12', paperCode: 'CBSE-MAT12-2024-BRD', title: 'Class 12 Mathematics — Board Paper 2024', examYear: 2024, examSession: 'March', examType: 'Board', durationMinutes: 180, totalMarks: 12, patternJson: boardPattern },
    { subjectCode: 'SCI10', paperCode: 'CBSE-SCI10-2024-BRD', title: 'Class 10 Science — Board Paper 2024', examYear: 2024, examSession: 'March', examType: 'Board', durationMinutes: 180, totalMarks: 12, patternJson: boardPattern },
    { subjectCode: 'MATH201', paperCode: 'DU-MATH201-2024-END', title: 'Real Analysis — Semester 3 Exam 2024', examYear: 2024, examSession: 'Dec', examType: 'End-Sem', durationMinutes: 180, totalMarks: 15, patternJson: boardPattern },
  ];

  const paperRows = await db
    .insert(questionPapers)
    .values(
      paperDefs.map((p) => ({
        subjectId: subjectByCode.get(p.subjectCode)!.id,
        paperCode: p.paperCode,
        title: p.title,
        examYear: p.examYear,
        examSession: p.examSession,
        examType: p.examType,
        durationMinutes: p.durationMinutes,
        totalMarks: p.totalMarks,
        patternJson: p.patternJson,
      })),
    )
    .returning();

  const paperByCode = new Map(paperRows.map((p) => [p.paperCode, p]));

  // 10. Structured Individual Questions with Multiple Historical Appearances
  const qDefs: SeedQuestion[] = [
    // ── Data Structures (CS3301) ─────────────────────────────────
    {
      code: 'DS-001', subjectCode: 'CS3301', unitNumber: 1, topicName: 'Stacks & Applications',
      questionText: 'Evaluate the postfix expression: 6 2 3 + - 3 8 2 / + *',
      questionType: 'numerical', marks: 2, difficulty: 'medium', answerKey: '7', numericalTolerance: 0.01,
      solutionSteps: '1. 2 + 3 = 5\n2. 6 - 5 = 1\n3. 8 / 2 = 4\n4. 3 + 4 = 7\n5. 1 * 7 = 7.',
      appearances: [
        { paperCode: 'AU-CS3301-2025-END', sectionName: 'Section A', order: 1, year: 2025 },
        { paperCode: 'AU-CS3301-2023-END', sectionName: 'Section A', order: 2, year: 2023 },
        { paperCode: 'AU-CS3301-2022-MID', sectionName: 'Section A', order: 1, year: 2022 },
      ],
    },
    {
      code: 'DS-002', subjectCode: 'CS3301', unitNumber: 1, topicName: 'Stacks & Applications',
      questionText: 'Which data structure is used internally to manage function call frames and recursion?',
      questionType: 'mcq', marks: 2, difficulty: 'easy', answerKey: 'B',
      solutionSteps: 'The most recently called function returns first (Last-In, First-Out), which directly matches a stack.',
      options: [
        { label: 'A', text: 'Circular Queue', isCorrect: false },
        { label: 'B', text: 'Stack', isCorrect: true },
        { label: 'C', text: 'Adjacency Matrix', isCorrect: false },
        { label: 'D', text: 'Hash Table', isCorrect: false },
      ],
      appearances: [
        { paperCode: 'AU-CS3301-2024-END', sectionName: 'Section A', order: 1, year: 2024 },
        { paperCode: 'AU-CS3301-2022-MID', sectionName: 'Section A', order: 2, year: 2022 },
      ],
    },
    {
      code: 'DS-003', subjectCode: 'CS3301', unitNumber: 1, topicName: 'Linked Lists',
      questionText: 'What is the time complexity of inserting a new node at the head of a singly linked list?',
      questionType: 'mcq', marks: 2, difficulty: 'easy', answerKey: 'A',
      solutionSteps: 'Only two pointer assignments are required: newNode.next = head; head = newNode. That runs in O(1) time.',
      options: [
        { label: 'A', text: 'O(1)', isCorrect: true },
        { label: 'B', text: 'O(log n)', isCorrect: false },
        { label: 'C', text: 'O(n)', isCorrect: false },
        { label: 'D', text: 'O(n log n)', isCorrect: false },
      ],
      appearances: [
        { paperCode: 'AU-CS3301-2025-END', sectionName: 'Section A', order: 2, year: 2025 },
        { paperCode: 'AU-CS3301-2024-END', sectionName: 'Section A', order: 2, year: 2024 },
      ],
    },
    {
      code: 'DS-004', subjectCode: 'CS3301', unitNumber: 1, topicName: 'Queues',
      questionText: 'In a circular array queue of capacity N = 8 using one empty slot to distinguish full vs empty, what is the maximum number of elements it can hold?',
      questionType: 'numerical', marks: 2, difficulty: 'easy', answerKey: '7', numericalTolerance: 0.01,
      solutionSteps: 'Reserving one slot for the full condition (rear + 1) % N == front leaves N - 1 = 7 usable slots.',
      appearances: [
        { paperCode: 'AU-CS3301-2023-END', sectionName: 'Section A', order: 1, year: 2023 },
        { paperCode: 'AU-CS3301-2022-MID', sectionName: 'Section A', order: 3, year: 2022 },
      ],
    },
    {
      code: 'DS-005', subjectCode: 'CS3301', unitNumber: 2, topicName: 'Binary Search Trees',
      questionText: 'Which traversal of a Binary Search Tree always visits keys in strictly non-decreasing sorted order?',
      questionType: 'mcq', marks: 2, difficulty: 'easy', answerKey: 'C',
      solutionSteps: 'Inorder traversal visits Left subtree, Root, then Right subtree. By the BST invariant (Left < Root < Right), this yields sorted order.',
      options: [
        { label: 'A', text: 'Preorder traversal', isCorrect: false },
        { label: 'B', text: 'Postorder traversal', isCorrect: false },
        { label: 'C', text: 'Inorder traversal', isCorrect: true },
        { label: 'D', text: 'Level-order traversal', isCorrect: false },
      ],
      appearances: [
        { paperCode: 'AU-CS3301-2025-END', sectionName: 'Section A', order: 3, year: 2025 },
        { paperCode: 'AU-CS3301-2023-END', sectionName: 'Section A', order: 3, year: 2023 },
      ],
    },
    {
      code: 'DS-006', subjectCode: 'CS3301', unitNumber: 2, topicName: 'AVL Trees',
      questionText: 'An AVL tree has height h = 3 (root at height 0). What is the minimum number of nodes it must contain?',
      questionType: 'numerical', marks: 2, difficulty: 'hard', answerKey: '7', numericalTolerance: 0.01,
      solutionSteps: 'Using recurrence N(h) = 1 + N(h-1) + N(h-2) with N(0)=1, N(1)=2: N(2)=4, N(3)=1 + 4 + 2 = 7.',
      appearances: [
        { paperCode: 'AU-CS3301-2024-END', sectionName: 'Section A', order: 3, year: 2024 },
        { paperCode: 'AU-CS3301-2025-END', sectionName: 'Section A', order: 4, year: 2025 },
      ],
    },
    {
      code: 'DS-007', subjectCode: 'CS3301', unitNumber: 2, topicName: 'AVL Trees',
      questionText: 'Explain the four AVL tree rotation cases (LL, RR, LR, RL) and construct the balanced AVL tree obtained by inserting the keys 30, 20, 10, 25, 40, 50, 45 in order.',
      questionType: 'descriptive', marks: 10, difficulty: 'hard',
      answerKey: 'Balance factor = height(left) - height(right) in {-1, 0, +1}. LL uses single right rotation; RR uses single left rotation; LR uses left-then-right; RL uses right-then-left. Final root is 25 with left child 20 (left 10) and right child 40 (left 30, right 45->50).',
      solutionSteps: '1. Insert 30, 20, 10 -> LL imbalance at 30 -> Right rotate -> root 20(10,30).\n2. Insert 25 -> balanced.\n3. Insert 40, 50 -> RR imbalance at 30 -> Left rotate -> 20(10, 40(30(25), 50)).\n4. Insert 45 -> RL imbalance at 40/50 -> double rotation restores |BF| <= 1 at all nodes.',
      appearances: [
        { paperCode: 'AU-CS3301-2025-END', sectionName: 'Section B', order: 6, year: 2025 },
        { paperCode: 'AU-CS3301-2024-END', sectionName: 'Section B', order: 6, year: 2024 },
        { paperCode: 'AU-CS3301-2023-END', sectionName: 'Section B', order: 6, year: 2023 },
      ],
    },
    {
      code: 'DS-008', subjectCode: 'CS3301', unitNumber: 2, topicName: 'Graph Traversals & MST',
      questionText: 'Compare Prim’s and Kruskal’s algorithms for finding a Minimum Spanning Tree. State their time complexities using binary heaps / union-find and show when each is preferable.',
      questionType: 'descriptive', marks: 10, difficulty: 'medium',
      answerKey: 'Prim grows a single connected tree (O(E log V) with binary heap, good for dense graphs). Kruskal sorts edges and merges components with disjoint-set union-find (O(E log E), good for sparse graphs).',
      solutionSteps: '1. Core greedy property: cut property for Prim, cycle avoidance for Kruskal.\n2. Data structures: Min-priority queue vs Disjoint Set Union (path compression + union by rank).\n3. Complexity comparison and worked 5-vertex edge example.',
      appearances: [
        { paperCode: 'AU-CS3301-2025-END', sectionName: 'Section B', order: 7, year: 2025 },
        { paperCode: 'AU-CS3301-2022-MID', sectionName: 'Section B', order: 5, year: 2022 },
      ],
    },
    {
      code: 'DS-009', subjectCode: 'CS3301', unitNumber: 3, topicName: 'Sorting Algorithms',
      questionText: 'Which comparison-based sorting algorithm guarantees O(n log n) worst-case time complexity AND is stable?',
      questionType: 'mcq', marks: 2, difficulty: 'medium', answerKey: 'B',
      solutionSteps: 'Merge sort always divides in half and merges in linear time (O(n log n) worst case) while preserving relative order of equal keys.',
      options: [
        { label: 'A', text: 'Quick Sort', isCorrect: false },
        { label: 'B', text: 'Merge Sort', isCorrect: true },
        { label: 'C', text: 'Heap Sort', isCorrect: false },
        { label: 'D', text: 'Selection Sort', isCorrect: false },
      ],
      appearances: [
        { paperCode: 'AU-CS3301-2024-END', sectionName: 'Section A', order: 4, year: 2024 },
        { paperCode: 'AU-CS3301-2023-END', sectionName: 'Section A', order: 4, year: 2023 },
      ],
    },
    {
      code: 'DS-010', subjectCode: 'CS3301', unitNumber: 3, topicName: 'Hash Tables',
      questionText: 'Using hash function h(k) = k mod 11 and linear probing, what slot index receives key 34 if slots 1 and 2 are already occupied?',
      questionType: 'numerical', marks: 2, difficulty: 'medium', answerKey: '3', numericalTolerance: 0.01,
      solutionSteps: 'h(34) = 34 mod 11 = 1 (occupied). Probe (1+1) mod 11 = 2 (occupied). Probe (1+2) mod 11 = 3 (empty). Assigned index is 3.',
      appearances: [
        { paperCode: 'AU-CS3301-2025-END', sectionName: 'Section A', order: 5, year: 2025 },
        { paperCode: 'AU-CS3301-2024-END', sectionName: 'Section A', order: 5, year: 2024 },
      ],
    },
    {
      code: 'DS-011', subjectCode: 'CS3301', unitNumber: 3, topicName: 'Hash Tables',
      questionText: 'Define primary clustering in open addressing. Compare separate chaining, linear probing, quadratic probing, and double hashing with load-factor analysis.',
      questionType: 'descriptive', marks: 10, difficulty: 'medium',
      answerKey: 'Primary clustering is the tendency of linear probing to form long contiguous runs of occupied slots. Double hashing eliminates both primary and secondary clustering.',
      solutionSteps: '1. Define load factor alpha = n / m.\n2. Expected probe count under uniform hashing.\n3. Table comparing collision formula, clustering risk, and cache locality.',
      appearances: [
        { paperCode: 'AU-CS3301-2024-END', sectionName: 'Section B', order: 7, year: 2024 },
        { paperCode: 'AU-CS3301-2023-END', sectionName: 'Section B', order: 7, year: 2023 },
      ],
    },
    {
      code: 'DS-012', subjectCode: 'CS3301', unitNumber: 2, topicName: 'Graph Traversals & MST',
      questionText: 'Which data structure drives Breadth-First Search (BFS) traversal on an unweighted graph?',
      questionType: 'mcq', marks: 2, difficulty: 'easy', answerKey: 'A',
      solutionSteps: 'BFS explores all neighbors at distance d before distance d+1, requiring FIFO queue ordering.',
      options: [
        { label: 'A', text: 'Queue', isCorrect: true },
        { label: 'B', text: 'Stack', isCorrect: false },
        { label: 'C', text: 'Binary Heap', isCorrect: false },
        { label: 'D', text: 'Red-Black Tree', isCorrect: false },
      ],
      appearances: [
        { paperCode: 'AU-CS3301-2023-END', sectionName: 'Section A', order: 5, year: 2023 },
        { paperCode: 'AU-CS3301-2022-MID', sectionName: 'Section A', order: 4, year: 2022 },
      ],
    },

    // ── Discrete Mathematics (MA3354) ───────────────────────────
    {
      code: 'DM-001', subjectCode: 'MA3354', unitNumber: 1, topicName: 'Propositional Logic',
      questionText: 'Which expression is logically equivalent to the implication p → q?',
      questionType: 'mcq', marks: 2, difficulty: 'easy', answerKey: 'B',
      solutionSteps: 'By truth table evaluation, p → q is false only when p is true and q is false, identical to ¬p ∨ q.',
      options: [
        { label: 'A', text: 'p ∧ ¬q', isCorrect: false },
        { label: 'B', text: '¬p ∨ q', isCorrect: true },
        { label: 'C', text: '¬p ∧ q', isCorrect: false },
        { label: 'D', text: 'p ∨ ¬q', isCorrect: false },
      ],
      appearances: [
        { paperCode: 'AU-MA3354-2024-END', sectionName: 'Section A', order: 1, year: 2024 },
        { paperCode: 'AU-MA3354-2023-END', sectionName: 'Section A', order: 1, year: 2023 },
      ],
    },
    {
      code: 'DM-002', subjectCode: 'MA3354', unitNumber: 1, topicName: 'Permutations & Pigeonhole',
      questionText: 'By the Generalized Pigeonhole Principle, what is the minimum number of students needed to guarantee at least 3 were born in the same month?',
      questionType: 'numerical', marks: 2, difficulty: 'medium', answerKey: '25', numericalTolerance: 0.01,
      solutionSteps: 'With 12 months (pigeonholes), worst case is 2 students per month = 24. Adding 1 forces a month with 3: 12 × 2 + 1 = 25.',
      appearances: [
        { paperCode: 'AU-MA3354-2024-END', sectionName: 'Section A', order: 2, year: 2024 },
        { paperCode: 'AU-MA3354-2023-END', sectionName: 'Section A', order: 2, year: 2023 },
      ],
    },
    {
      code: 'DM-003', subjectCode: 'MA3354', unitNumber: 2, topicName: 'Handshaking & Planar Graphs',
      questionText: 'A connected planar graph has 6 vertices and 10 edges. How many faces (regions) does its planar embedding divide the plane into?',
      questionType: 'numerical', marks: 2, difficulty: 'easy', answerKey: '6', numericalTolerance: 0.01,
      solutionSteps: 'By Euler’s formula: V - E + F = 2 => 6 - 10 + F = 2 => F = 6.',
      appearances: [
        { paperCode: 'AU-MA3354-2024-END', sectionName: 'Section A', order: 3, year: 2024 },
        { paperCode: 'AU-MA3354-2023-END', sectionName: 'Section A', order: 3, year: 2023 },
      ],
    },
    {
      code: 'DM-004', subjectCode: 'MA3354', unitNumber: 2, topicName: 'Eulerian & Hamiltonian Paths',
      questionText: 'A connected undirected graph has an Eulerian circuit if and only if:',
      questionType: 'mcq', marks: 2, difficulty: 'medium', answerKey: 'C',
      solutionSteps: 'Every time an Eulerian circuit enters a vertex it must leave along a distinct edge, so every vertex must have even degree.',
      options: [
        { label: 'A', text: 'Every vertex has odd degree', isCorrect: false },
        { label: 'B', text: 'Exactly two vertices have even degree', isCorrect: false },
        { label: 'C', text: 'Every vertex has even degree', isCorrect: true },
        { label: 'D', text: 'The graph is complete', isCorrect: false },
      ],
      appearances: [
        { paperCode: 'AU-MA3354-2024-END', sectionName: 'Section A', order: 4, year: 2024 },
      ],
    },
    {
      code: 'DM-005', subjectCode: 'MA3354', unitNumber: 2, topicName: 'Handshaking & Planar Graphs',
      questionText: 'State and prove the Handshaking Lemma. Deduce that in any simple graph the number of vertices of odd degree is always even.',
      questionType: 'descriptive', marks: 5, difficulty: 'medium',
      answerKey: 'Sum of deg(v) = 2|E|. Partition vertices into even and odd degree sets; since 2|E| and sum of even degrees are even, sum of odd degrees must be even, forcing an even count of odd-degree vertices.',
      solutionSteps: '1. Each edge contributes 1 to the degree of each endpoint, totaling 2 per edge.\n2. Split ∑deg(v) = ∑even + ∑odd = 2|E|.\n3. Hence ∑odd is even, so count of odd-degree vertices must be even.',
      appearances: [
        { paperCode: 'AU-MA3354-2024-END', sectionName: 'Section B', order: 5, year: 2024 },
        { paperCode: 'AU-MA3354-2023-END', sectionName: 'Section B', order: 5, year: 2023 },
      ],
    },

    // ── Physics Class 12 (PHY12) ─────────────────────────────────
    {
      code: 'PHY-001', subjectCode: 'PHY12', unitNumber: 1, topicName: 'Capacitors & Energy',
      questionText: 'Two capacitors of 4 µF and 4 µF are connected in series. What is their equivalent capacitance in µF?',
      questionType: 'numerical', marks: 2, difficulty: 'easy', answerKey: '2', numericalTolerance: 0.01,
      solutionSteps: '1/C_eq = 1/4 + 1/4 = 2/4 = 1/2 => C_eq = 2 µF.',
      appearances: [
        { paperCode: 'CBSE-PHY12-2025-BRD', sectionName: 'Section A', order: 1, year: 2025 },
        { paperCode: 'CBSE-PHY12-2024-BRD', sectionName: 'Section A', order: 1, year: 2024 },
      ],
    },
    {
      code: 'PHY-002', subjectCode: 'PHY12', unitNumber: 1, topicName: 'Coulomb & Gauss Law',
      questionText: 'What is the net electric field strictly inside a uniformly charged hollow conducting spherical shell in electrostatic equilibrium?',
      questionType: 'mcq', marks: 2, difficulty: 'easy', answerKey: 'A',
      solutionSteps: 'By Gauss law, any spherical Gaussian surface inside the shell encloses zero net charge (q_enc = 0), so E = 0.',
      options: [
        { label: 'A', text: 'Zero everywhere inside', isCorrect: true },
        { label: 'B', text: 'Proportional to radius r', isCorrect: false },
        { label: 'C', text: 'Inversely proportional to r²', isCorrect: false },
        { label: 'D', text: 'Constant non-zero magnitude', isCorrect: false },
      ],
      appearances: [
        { paperCode: 'CBSE-PHY12-2025-BRD', sectionName: 'Section A', order: 2, year: 2025 },
        { paperCode: 'CBSE-PHY12-2024-BRD', sectionName: 'Section A', order: 2, year: 2024 },
      ],
    },
    {
      code: 'PHY-003', subjectCode: 'PHY12', unitNumber: 2, topicName: 'Kirchhoff & Circuits',
      questionText: 'Three resistors of 6 Ω, 6 Ω, and 6 Ω are connected in parallel across a 12 V source. Calculate the total current drawn from the source in Amperes.',
      questionType: 'numerical', marks: 2, difficulty: 'medium', answerKey: '6', numericalTolerance: 0.05,
      solutionSteps: 'R_eq = 6 / 3 = 2 Ω. By Ohm law: I = V / R_eq = 12 / 2 = 6 A.',
      appearances: [
        { paperCode: 'CBSE-PHY12-2025-BRD', sectionName: 'Section A', order: 3, year: 2025 },
      ],
    },
    {
      code: 'PHY-004', subjectCode: 'PHY12', unitNumber: 2, topicName: 'Wave Optics',
      questionText: 'In Young’s double-slit experiment, if the distance D between the slits and screen is doubled while keeping wavelength and slit separation constant, the fringe width:',
      questionType: 'mcq', marks: 2, difficulty: 'medium', answerKey: 'B',
      solutionSteps: 'Fringe width β = λD / d is directly proportional to D, so doubling D doubles β.',
      options: [
        { label: 'A', text: 'Is halved', isCorrect: false },
        { label: 'B', text: 'Is doubled', isCorrect: true },
        { label: 'C', text: 'Becomes four times', isCorrect: false },
        { label: 'D', text: 'Remains unchanged', isCorrect: false },
      ],
      appearances: [
        { paperCode: 'CBSE-PHY12-2024-BRD', sectionName: 'Section A', order: 3, year: 2024 },
        { paperCode: 'CBSE-PHY12-2025-BRD', sectionName: 'Section A', order: 4, year: 2025 },
      ],
    },
    {
      code: 'PHY-005', subjectCode: 'PHY12', unitNumber: 1, topicName: 'Coulomb & Gauss Law',
      questionText: 'State Gauss’s law in electrostatics. Derive the expression for the electric field due to an infinitely long straight uniformly charged wire of linear charge density λ.',
      questionType: 'descriptive', marks: 5, difficulty: 'medium',
      answerKey: 'E = λ / (2π ε0 r) directed radially outward for positive λ.',
      solutionSteps: '1. Choose a coaxial cylindrical Gaussian surface of radius r and length L.\n2. Flux through flat end caps is 0 (E perpendicular to area vector).\n3. Curved surface flux = E (2π r L) = λ L / ε0 => E = λ / (2π ε0 r).',
      appearances: [
        { paperCode: 'CBSE-PHY12-2025-BRD', sectionName: 'Section B', order: 5, year: 2025 },
        { paperCode: 'CBSE-PHY12-2024-BRD', sectionName: 'Section B', order: 5, year: 2024 },
      ],
    },

    // ── Mathematics Class 12 (MAT12) ─────────────────────────────
    {
      code: 'MAT-001', subjectCode: 'MAT12', unitNumber: 1, topicName: 'Derivatives & Extrema',
      questionText: 'Find the derivative of f(x) = x³ - 6x² + 9x at x = 2.',
      questionType: 'numerical', marks: 2, difficulty: 'easy', answerKey: '-3', numericalTolerance: 0.01,
      solutionSteps: "f'(x) = 3x² - 12x + 9. At x = 2: 3(4) - 24 + 9 = 12 - 24 + 9 = -3.",
      appearances: [{ paperCode: 'CBSE-MAT12-2024-BRD', sectionName: 'Section A', order: 1, year: 2024 }],
    },
    {
      code: 'MAT-002', subjectCode: 'MAT12', unitNumber: 1, topicName: 'Conditional Probability',
      questionText: 'If P(A) = 0.4, P(B) = 0.5, and A and B are independent events, what is P(A ∩ B)?',
      questionType: 'numerical', marks: 2, difficulty: 'easy', answerKey: '0.2', numericalTolerance: 0.005,
      solutionSteps: 'For independent events, P(A ∩ B) = P(A) × P(B) = 0.4 × 0.5 = 0.2.',
      appearances: [{ paperCode: 'CBSE-MAT12-2024-BRD', sectionName: 'Section A', order: 2, year: 2024 }],
    },
    {
      code: 'MAT-003', subjectCode: 'MAT12', unitNumber: 1, topicName: 'Derivatives & Extrema',
      questionText: 'At a local maximum point x = c where f is twice differentiable, which condition always holds?',
      questionType: 'mcq', marks: 2, difficulty: 'easy', answerKey: 'A',
      solutionSteps: "First derivative vanishes (f'(c) = 0) and concavity is downward (f''(c) ≤ 0).",
      options: [
        { label: 'A', text: "f'(c) = 0 and f''(c) ≤ 0", isCorrect: true },
        { label: 'B', text: "f'(c) = 0 and f''(c) > 0", isCorrect: false },
        { label: 'C', text: "f'(c) > 0 and f''(c) = 0", isCorrect: false },
        { label: 'D', text: "f(c) = 0", isCorrect: false },
      ],
      appearances: [{ paperCode: 'CBSE-MAT12-2024-BRD', sectionName: 'Section A', order: 3, year: 2024 }],
    },

    // ── Science Class 10 (SCI10) ─────────────────────────────────
    {
      code: 'SCI-001', subjectCode: 'SCI10', unitNumber: 1, topicName: 'Ohm Law & Power',
      questionText: 'An electric iron draws a current of 5 A from a 220 V supply. What is its power consumption in Watts?',
      questionType: 'numerical', marks: 2, difficulty: 'easy', answerKey: '1100', numericalTolerance: 1,
      solutionSteps: 'Power P = V × I = 220 × 5 = 1100 W.',
      appearances: [{ paperCode: 'CBSE-SCI10-2024-BRD', sectionName: 'Section A', order: 1, year: 2024 }],
    },
    {
      code: 'SCI-002', subjectCode: 'SCI10', unitNumber: 1, topicName: 'Mirrors & Lenses',
      questionText: 'Which type of mirror is preferred as a rear-view mirror in vehicles because it gives an erect, wide field of view?',
      questionType: 'mcq', marks: 2, difficulty: 'easy', answerKey: 'B',
      solutionSteps: 'A convex mirror always forms a virtual, erect, and diminished image, expanding the observable rear field.',
      options: [
        { label: 'A', text: 'Concave mirror', isCorrect: false },
        { label: 'B', text: 'Convex mirror', isCorrect: true },
        { label: 'C', text: 'Plane mirror', isCorrect: false },
        { label: 'D', text: 'Parabolic concave mirror', isCorrect: false },
      ],
      appearances: [{ paperCode: 'CBSE-SCI10-2024-BRD', sectionName: 'Section A', order: 2, year: 2024 }],
    },

    // ── Real Analysis DU (MATH201) ───────────────────────────────
    {
      code: 'RA-001', subjectCode: 'MATH201', unitNumber: 1, topicName: 'Ratio & p-Series Tests',
      questionText: 'For which values of p does the p-series ∑ (1 / n^p) converge?',
      questionType: 'mcq', marks: 2, difficulty: 'easy', answerKey: 'C',
      solutionSteps: 'By the integral test, ∑ 1/n^p converges if and only if p > 1. For p = 1 it is the divergent harmonic series.',
      options: [
        { label: 'A', text: 'p ≥ 1', isCorrect: false },
        { label: 'B', text: '0 < p < 1', isCorrect: false },
        { label: 'C', text: 'p > 1', isCorrect: true },
        { label: 'D', text: 'All real p', isCorrect: false },
      ],
      appearances: [{ paperCode: 'DU-MATH201-2024-END', sectionName: 'Section A', order: 1, year: 2024 }],
    },
    {
      code: 'RA-002', subjectCode: 'MATH201', unitNumber: 1, topicName: 'Limit & Convergence',
      questionText: 'State the Bolzano–Weierstrass Theorem and prove that every Cauchy sequence of real numbers is bounded.',
      questionType: 'descriptive', marks: 5, difficulty: 'hard',
      answerKey: 'Bolzano-Weierstrass: every bounded sequence in R has a convergent subsequence. Choose ε = 1 to find N such that |a_n - a_N| < 1 for all n ≥ N; then bound all terms by max(|a_1|..|a_{N-1}|, |a_N|+1).',
      solutionSteps: '1. Apply Cauchy definition with ε = 1.\n2. Triangle inequality gives |a_n| < |a_N| + 1 for n ≥ N.\n3. Take M = max(|a_1|, ..., |a_{N-1}|, |a_N| + 1). Then |a_n| ≤ M for all n.',
      appearances: [{ paperCode: 'DU-MATH201-2024-END', sectionName: 'Section B', order: 2, year: 2024 }],
    },
  ];

  for (const qd of qDefs) {
    const subj = subjectByCode.get(qd.subjectCode)!;
    const unitId = unitMap.get(`${qd.subjectCode}:${qd.unitNumber}`)!;
    const topicId = topicMap.get(`${qd.subjectCode}:${qd.topicName}`)!;

    const existingQ = await db.select().from(questions).where(eq(questions.code, qd.code)).limit(1);
    let qRow = existingQ[0];
    if (!qRow) {
      [qRow] = await db
        .insert(questions)
        .values({
          code: qd.code,
          subjectId: subj.id,
          unitId,
          topicId,
          questionText: qd.questionText,
          questionType: qd.questionType,
          marks: qd.marks,
          difficulty: qd.difficulty,
          answerKey: qd.answerKey,
          numericalTolerance: qd.numericalTolerance ?? 0.01,
          solutionSteps: qd.solutionSteps,
          isPublished: true,
        })
        .returning();

      if (qd.options && qd.options.length > 0) {
        await db.insert(answerOptions).values(
          qd.options.map((o) => ({
            questionId: qRow.id,
            label: o.label,
            optionText: o.text,
            isCorrect: o.isCorrect,
          })),
        );
      }
    }

    for (const app of qd.appearances) {
      const paper = paperByCode.get(app.paperCode);
      if (paper) {
        await db
          .insert(questionPaperQuestions)
          .values({
            questionPaperId: paper.id,
            questionId: qRow.id,
            sectionName: app.sectionName,
            questionOrder: app.order,
            examYear: app.year,
          })
          .onConflictDoNothing();
      }
    }
  }

  console.log('Seed complete: normalized curriculum, 11 papers, and 29 multi-year structured questions.');
  return { seeded: true };
}

// Allow running directly via `npx tsx src/db/seed.ts`
const isDirect = process.argv[1] && process.argv[1].endsWith('seed.ts');
if (isDirect) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
