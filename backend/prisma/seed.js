import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import prisma from '../src/lib/prisma.js';
import { DEFAULT_CONFIGS } from '../src/services/config.service.js';
import { importExpandedCoursesAndRevision } from './import_expanded_content.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

const CHAPTER_DEFS = [
  {
    chapterNumber: 3,
    title: 'Logic and Language',
    description:
      'Philosophy of language, cognitive and emotive meaning, vagueness and ambiguity, intension and extension, and types, techniques, and criteria of definitions.',
  },
  {
    chapterNumber: 4,
    title: 'Basic Concepts of Critical Thinking',
    description:
      'Definitions of critical thinking, intellectual standards, codes of intellectual conduct, characteristics of critical thinkers, and barriers to critical thinking.',
  },
  {
    chapterNumber: 5,
    title: 'Informal Fallacies',
    description:
      'Formal vs. informal fallacies, fallacies of relevance, weak induction, presumption, ambiguity, and grammatical analogy.',
  },
  {
    chapterNumber: 6,
    title: 'Categorical Propositions',
    description:
      'Standard-form categorical propositions (A, E, I, O), class inclusion and exclusion, conversion, contradiction, existential import, and Venn diagrams (cross-chapter integration).',
  },
];

const PREREQUISITE_PAIRS = [
  // Chapter 3 logical progression
  ['Lesson 2: Logic and Meaning', 'Lesson 1: Philosophy of Language'],
  ['Lesson 3: Meaning, Types, and Purposes of Definitions', 'Lesson 2: Logic and Meaning'],
  ['Lesson 4: Techniques of Definition', 'Lesson 3: Meaning, Types, and Purposes of Definitions'],
  ['Lesson 5: Criteria for Lexical Definitions', 'Lesson 4: Techniques of Definition'],
  ['Integrated: Logic and Language', 'Lesson 3: Meaning, Types, and Purposes of Definitions'],
  // Chapter 4 progression
  ['Lesson 2: Standards of Critical Thinking', 'Lesson 1: Meaning of Critical Thinking'],
  ['Lesson 3: Codes of Intellectual Conduct', 'Lesson 2: Standards of Critical Thinking'],
  ['Lesson 5: Barriers to Critical Thinking', 'Lesson 3: Codes of Intellectual Conduct'],
  ['Integrated: Critical Thinking', 'Lesson 3: Codes of Intellectual Conduct'],
  // Chapter 5 progression
  ['Fallacies of Relevance', 'Meaning and Types of Fallacies'],
  ['Fallacies of Weak Induction', 'Meaning and Types of Fallacies'],
  ['Fallacies of Presumption', 'Fallacies of Relevance'],
  ['Fallacies of Ambiguity', 'Fallacies of Presumption'],
  ['Fallacies of Grammatical Analogy', 'Fallacies of Ambiguity'],
  ['Integrated Fallacy Evaluation', 'Fallacies of Relevance'],
];

const ACHIEVEMENTS = [
  {
    code: 'FIRST_STEPS',
    name: 'First Steps',
    description: 'Answer your first 5 conceptual questions on ThinkPrep.',
    icon: 'Sparkles',
    category: 'MILESTONE',
    xpReward: 40,
  },
  {
    code: 'CONCEPT_MASTER',
    name: 'Concept Master',
    description: 'Achieve Strong mastery status in at least 3 distinct topics.',
    icon: 'Brain',
    category: 'MASTERY',
    xpReward: 120,
  },
  {
    code: 'ACCURACY_CHAMPION',
    name: 'Accuracy Champion',
    description: 'Maintain 80%+ overall accuracy across at least 25 answered questions.',
    icon: 'Target',
    category: 'ACCURACY',
    xpReward: 100,
  },
  {
    code: 'SPEED_THINKER',
    name: 'Speed Thinker',
    description: 'Score 80%+ in a Quick Challenge within 2 minutes.',
    icon: 'Zap',
    category: 'SPEED',
    xpReward: 80,
  },
  {
    code: 'SEVEN_DAY_STREAK',
    name: 'Seven-Day Streak',
    description: 'Practice consistently for 7 consecutive days.',
    icon: 'Flame',
    category: 'CONSISTENCY',
    xpReward: 150,
  },
  {
    code: 'CHAPTER_EXPLORER',
    name: 'Chapter Explorer',
    description: 'Practice questions across at least 3 different chapters.',
    icon: 'Compass',
    category: 'EXPLORATION',
    xpReward: 75,
  },
  {
    code: 'EXAM_CHAMPION',
    name: 'Exam Champion',
    description: 'Score 85% or higher on a Mock University Examination.',
    icon: 'Trophy',
    category: 'EXAM',
    xpReward: 150,
  },
  {
    code: 'CONSISTENCY_AWARD',
    name: 'Consistency Award',
    description: 'Complete at least 5 full practice or mock examinations.',
    icon: 'CalendarCheck',
    category: 'CONSISTENCY',
    xpReward: 100,
  },
  {
    code: 'COMEBACK_LEARNER',
    name: 'Comeback Learner',
    description: 'Correctly resolve 5 previously missed questions in Incorrect Questions Practice.',
    icon: 'TrendingUp',
    category: 'IMPROVEMENT',
    xpReward: 90,
  },
  {
    code: 'BRAIN_DETECTIVE',
    name: 'Brain Detective',
    description: 'Crack a Brain Detective case with 70%+ accuracy by unlocking conceptual clues.',
    icon: 'Search',
    category: 'GAME',
    xpReward: 85,
  },
  {
    code: 'QUIZ_RUSH_PRO',
    name: 'Quiz Rush Pro',
    description: 'Finish a Quiz Rush round with 80%+ accuracy while prioritizing understanding.',
    icon: 'Zap',
    category: 'GAME',
    xpReward: 85,
  },
  {
    code: 'CONCEPT_MATCHER',
    name: 'Concept Connector',
    description: 'Match conceptual pairs in Match the Concepts with 75%+ accuracy.',
    icon: 'Layers',
    category: 'GAME',
    xpReward: 85,
  },
  {
    code: 'BOSS_SLAYER',
    name: 'Boss Challenger',
    description: 'Defeat a Boss Battle conceptual challenge with 70%+ accuracy.',
    icon: 'Swords',
    category: 'GAME',
    xpReward: 120,
  },
];

async function main() {
  console.log('Seeding ThinkPrep / ExaBoost database...');

  // 1. Academic hierarchy
  const university = await prisma.university.upsert({
    where: { code: 'HU' },
    create: { name: 'Hawassa University', code: 'HU', country: 'Ethiopia' },
    update: {},
  });

  const department = await prisma.department.upsert({
    where: { universityId_code: { universityId: university.id, code: 'FRSH' } },
    create: {
      universityId: university.id,
      name: 'Freshman Common Courses',
      code: 'FRSH',
    },
    update: {},
  });

  const academicYear = await prisma.academicYear.upsert({
    where: { name: '2025/2026' },
    create: { name: '2025/2026', startYear: 2025, endYear: 2026, isCurrent: true },
    update: { isCurrent: true },
  });

  const semester1 = await prisma.semester.upsert({
    where: { academicYearId_number: { academicYearId: academicYear.id, number: 1 } },
    create: { academicYearId: academicYear.id, name: 'Semester I', number: 1 },
    update: {},
  });

  await prisma.semester.upsert({
    where: { academicYearId_number: { academicYearId: academicYear.id, number: 2 } },
    create: { academicYearId: academicYear.id, name: 'Semester II', number: 2 },
    update: {},
  });

  // 2. Platform configs
  for (const [key, value] of Object.entries(DEFAULT_CONFIGS)) {
    await prisma.platformConfig.upsert({
      where: { key },
      create: { key, value, description: `Default ${key}` },
      update: {},
    });
  }

  // 3. Achievements
  for (const ach of ACHIEVEMENTS) {
    await prisma.achievement.upsert({
      where: { code: ach.code },
      create: ach,
      update: ach,
    });
  }

  // 4. Default Admin account (username: wale)
  const adminPass = await bcrypt.hash('Wale@123', 10);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@thinkprep.edu' },
    create: {
      username: 'wale',
      fullName: 'Wale Solomon',
      firstName: 'Wale',
      lastName: 'Solomon',
      email: 'admin@thinkprep.edu',
      passwordHash: adminPass,
      role: 'ADMIN',
      universityId: university.id,
      departmentId: department.id,
      academicYearId: academicYear.id,
    },
    update: {
      username: 'wale',
      fullName: 'Wale Solomon',
      firstName: 'Wale',
      lastName: 'Solomon',
      passwordHash: adminPass,
    },
  });

  // 5. Initial 5 dynamic courses (only Logic has prepared content right now)
  const initialCourses = [
    {
      code: 'LOGIC-101',
      title: 'Logic and Critical Thinking',
      description:
        'Conceptual reasoning, philosophy of language, critical thinking standards, informal fallacies, and categorical propositions.',
      icon: 'Brain',
      color: 'indigo',
      sortOrder: 1,
    },
    {
      code: 'EMTE-101',
      title: 'Emerging Technologies',
      description:
        'Internet of Things (IoT), Augmented Reality (AR), ethics and privacy, blockchain, cloud & quantum computing, computer vision, cybersecurity, and additive manufacturing.',
      icon: 'Cpu',
      color: 'cyan',
      sortOrder: 2,
    },
    {
      code: 'GEOG-101',
      title: 'Geography',
      description:
        'Geography of Ethiopia and the Horn: geology, topography, drainage systems, climate, soils & vegetation, population dynamics, and economic activities.',
      icon: 'Globe',
      color: 'emerald',
      sortOrder: 3,
    },
    {
      code: 'ECON-101',
      title: 'Economics',
      description:
        'Consumer behaviour, theory of production and cost, market structures, and fundamental concepts of macroeconomics and fiscal/monetary policy.',
      icon: 'TrendingUp',
      color: 'amber',
      sortOrder: 4,
    },
    {
      code: 'PSYC-101',
      title: 'Psychology',
      description:
        'Learning theories, memory & forgetting, motivation & emotion, personality, psychological disorders, life skills, intra-personal, academic, and social skills.',
      icon: 'HeartHandshake',
      color: 'rose',
      sortOrder: 5,
    },
  ];

  const coursesByCode = {};
  for (const c of initialCourses) {
    coursesByCode[c.code] = await prisma.course.upsert({
      where: { code: c.code },
      create: {
        ...c,
        universityId: university.id,
        departmentId: department.id,
        semesterId: semester1.id,
        isPublished: true,
      },
      update: { description: c.description },
    });
  }

  const logicCourse = coursesByCode['LOGIC-101'];

  // Skip re-importing Logic if it already has all 282 questions
  const existingLogicCount = await prisma.question.count({
    where: { courseId: logicCourse.id },
  });

  if (existingLogicCount >= 282) {
    console.log(`Logic and Critical Thinking already has ${existingLogicCount} questions. Skipping Logic import.`);
  } else {

  // Clean partial import if any
  if (existingLogicCount > 0) {
    await prisma.question.deleteMany({ where: { courseId: logicCourse.id } });
  }

  // 6. Create Chapters for Logic and Critical Thinking
  const chaptersByNum = {};
  for (const ch of CHAPTER_DEFS) {
    chaptersByNum[ch.chapterNumber] = await prisma.chapter.upsert({
      where: {
        courseId_chapterNumber: { courseId: logicCourse.id, chapterNumber: ch.chapterNumber },
      },
      create: {
        courseId: logicCourse.id,
        chapterNumber: ch.chapterNumber,
        title: ch.title,
        description: ch.description,
        sortOrder: ch.chapterNumber,
        isPublished: true,
      },
      update: { title: ch.title, description: ch.description },
    });
  }

  // Normalize Lesson 3 title variants in Chapter 3
  function normalizeLessonName(chapterNum, lessonName) {
    if (chapterNum === 3 && lessonName === 'Lesson 3: Types and Purposes of Definitions') {
      return 'Lesson 3: Meaning, Types, and Purposes of Definitions';
    }
    return lessonName || `Chapter ${chapterNum} General`;
  }

  const rawPath = path.join(__dirname, 'logic_questions.json');
  const rawQuestions = JSON.parse(fs.readFileSync(rawPath, 'utf-8'));

  // Create topics cleanly first
  const topicsByKey = new Map(); // `${chapterNum}::${topicTitle}` -> Topic
  const topicsByTitle = new Map();

  async function ensureTopic(chapterNum, rawTitle) {
    const title = normalizeLessonName(chapterNum, rawTitle);
    const key = `${chapterNum}::${title}`;
    if (topicsByKey.has(key)) return topicsByKey.get(key);

    const chapter = chaptersByNum[chapterNum];
    const slug = slugify(title);
    const topic = await prisma.topic.upsert({
      where: { chapterId_slug: { chapterId: chapter.id, slug } },
      create: {
        chapterId: chapter.id,
        title,
        slug,
        sortOrder: topicsByKey.size + 1,
      },
      update: { title },
    });
    topicsByKey.set(key, topic);
    topicsByTitle.set(title, topic);
    return topic;
  }

  // Pre-seed Categorical Propositions topic under Chapter 6
  const ch6Topic = await ensureTopic(6, 'Categorical Propositions & Immediate Inferences');

  for (const rq of rawQuestions) {
    if (rq.chapterNumber > 0) {
      await ensureTopic(rq.chapterNumber, rq.lesson);
    }
  }

  // Link prerequisite topics
  for (const [childTitle, prereqTitle] of PREREQUISITE_PAIRS) {
    const child = topicsByTitle.get(childTitle);
    const prereq = topicsByTitle.get(prereqTitle);
    if (child && prereq) {
      await prisma.topic.update({
        where: { id: child.id },
        data: { prerequisiteTopicId: prereq.id },
      });
    }
  }

  function resolveCrossChapterLinks(rawConn) {
    const linkedChapterNums = new Set();
    const linkedTopicIds = [];
    const low = (rawConn || '').toLowerCase();

    if (low.includes('logic and language')) {
      linkedChapterNums.add(3);
      const t = topicsByTitle.get('Lesson 2: Logic and Meaning') || topicsByTitle.get('Lesson 3: Meaning, Types, and Purposes of Definitions');
      if (t) linkedTopicIds.push(t.id);
    }
    if (low.includes('critical thinking')) {
      linkedChapterNums.add(4);
      const t = topicsByTitle.get('Lesson 2: Standards of Critical Thinking') || topicsByTitle.get('Lesson 3: Codes of Intellectual Conduct');
      if (t) linkedTopicIds.push(t.id);
    }
    if (low.includes('fallacies') || low.includes('fallacy')) {
      linkedChapterNums.add(5);
      const t = topicsByTitle.get('Fallacies of Relevance') || topicsByTitle.get('Integrated Fallacy Evaluation');
      if (t) linkedTopicIds.push(t.id);
    }
    if (low.includes('categorical propositions') || low.includes('categorical')) {
      linkedChapterNums.add(6);
      linkedTopicIds.push(ch6Topic.id);
    }

    if (linkedChapterNums.size === 0) {
      linkedChapterNums.add(3);
      linkedChapterNums.add(4);
    }

    return {
      chapterIds: [...linkedChapterNums].map((n) => chaptersByNum[n].id),
      primaryChapterId: chaptersByNum[[...linkedChapterNums][0]].id,
      topicIds: [...new Set(linkedTopicIds)],
    };
  }

  let imported = 0;
  for (const rq of rawQuestions) {
    let primaryChapterId;
    let chapterIds = [];
    let topicIds = [];

    if (rq.isCrossChapter) {
      const resolved = resolveCrossChapterLinks(rq.chapterConnectionsRaw);
      primaryChapterId = resolved.primaryChapterId;
      chapterIds = resolved.chapterIds;
      topicIds = resolved.topicIds;
    } else {
      primaryChapterId = chaptersByNum[rq.chapterNumber].id;
      chapterIds = [primaryChapterId];
      const t = await ensureTopic(rq.chapterNumber, rq.lesson);
      topicIds = [t.id];
    }

    const explanation =
      rq.explanation && rq.explanation.trim().length > 0
        ? rq.explanation.trim()
        : rq.correctedStatement || 'See correct statement above.';

    const flagForReview = false;
    const reviewNote =
      rq.chapterNumber === 4 && rq.questionType === 'SHORT_ANSWER'
        ? 'Imported from logic .docx (Chapter 4 short answer uses Key concept + 2 marks)'
        : null;

    const createdQ = await prisma.question.create({
      data: {
        courseId: logicCourse.id,
        primaryChapterId,
        questionNumberRef: rq.questionNumberRef,
        title: rq.title,
        prompt: rq.prompt,
        questionType: rq.questionType,
        difficulty: rq.difficulty,
        cognitiveLevel: rq.cognitiveLevel,
        marks: rq.marks || 1,
        sourceRef: rq.isCrossChapter
          ? `logic .docx — Cross-Chapter Q${rq.questionNumberRef}`
          : `logic .docx — Chapter ${rq.chapterNumber} ${rq.isIntegrated ? 'Integrated ' : ''}Q${rq.questionNumberRef}`,
        correctBool: rq.correctBool ?? null,
        correctedStatement: rq.correctedStatement || null,
        modelAnswer: rq.modelAnswer || null,
        essentialPoints: rq.essentialPoints?.length ? rq.essentialPoints : null,
        keyConcept: rq.keyConcept || null,
        explanation,
        isIntegrated: Boolean(rq.isIntegrated),
        isCrossChapter: Boolean(rq.isCrossChapter),
        status: 'PUBLISHED',
        flagForReview,
        reviewNote,
        createdById: admin.id,
        reviewedById: admin.id,
        options: rq.options
          ? {
              create: rq.options.map((o, idx) => ({
                label: o.label,
                text: o.text,
                isCorrect: Boolean(o.isCorrect),
                distractorExplanation: o.distractorExplanation || null,
                sortOrder: idx,
              })),
            }
          : undefined,
      },
    });

    await prisma.questionChapter.createMany({
      data: chapterIds.map((chapterId) => ({ questionId: createdQ.id, chapterId })),
      skipDuplicates: true,
    });

    if (topicIds.length > 0) {
      await prisma.questionTopic.createMany({
        data: topicIds.map((topicId, idx) => ({
          questionId: createdQ.id,
          topicId,
          isPrimary: idx === 0,
        })),
        skipDuplicates: true,
      });
    }

    for (const cName of rq.concepts || []) {
      const cleanName = cName.trim();
      if (!cleanName) continue;
      const concept = await prisma.concept.upsert({
        where: { name: cleanName },
        create: { name: cleanName, topicId: topicIds[0] || null },
        update: {},
      });
      await prisma.questionConcept.createMany({
        data: [{ questionId: createdQ.id, conceptId: concept.id }],
        skipDuplicates: true,
      });
    }

    imported++;
  }

  // 7. Seed default Mock Exam Configurations for Logic and Critical Thinking
  const existingConfigs = await prisma.examConfiguration.count({
    where: { courseId: logicCourse.id },
  });
  if (existingConfigs === 0) {
    await prisma.examConfiguration.createMany({
      data: [
        {
          courseId: logicCourse.id,
          title: 'Midterm Mock Examination (Chapters 3–4)',
          formatType: 'MIDTERM',
          instructions:
            'This midterm simulation covers Logic & Language and Basic Concepts of Critical Thinking. Answer all questions within 45 minutes. Answers and detailed explanations are revealed after submission.',
          totalQuestions: 25,
          mcqCount: 15,
          tfCount: 6,
          saCount: 4,
          durationMinutes: 45,
          chapterIds: [chaptersByNum[3].id, chaptersByNum[4].id],
          createdById: admin.id,
        },
        {
          courseId: logicCourse.id,
          title: 'Final University Mock Examination (Full Course)',
          formatType: 'FINAL',
          instructions:
            'Realistic university final examination format covering Chapters 3–6 including Cross-Chapter conceptual reasoning. You have 60 minutes. When time expires, your attempt will be automatically submitted.',
          totalQuestions: 40,
          mcqCount: 20,
          tfCount: 10,
          saCount: 10,
          durationMinutes: 60,
          createdById: admin.id,
        },
      ],
    });
  }

    console.log(`Seed complete! Imported ${imported} Logic and Critical Thinking questions.`);
  }

  // Import remaining courses (Emerging Technologies, Geography, Economics, Psychology) & Revision Notes across all 5 courses
  await importExpandedCoursesAndRevision(prisma, coursesByCode, admin);
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
