import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

const CHAPTER_METADATA = {
  'EMTE-101': {
    4: { title: 'Internet of Things (IoT)', description: 'IoT overview, architecture, sensors/actuators, tools, platforms, and real-world applications.' },
    5: { title: 'Augmented Reality (AR)', description: 'AR vs. VR vs. MR, AR system architecture, tracking, visualization devices, and applications.' },
    6: { title: 'Ethics and Professionalism of Emerging Technologies', description: 'Digital privacy, ethical principles, accountability, trust, AI ethics, and security.' },
    7: { title: 'Other Emerging Technologies', description: 'Nanotechnology, biotechnology, blockchain, cloud & quantum computing, autonomic computing, computer vision, embedded systems, cybersecurity, and 3D printing.' },
  },
  'ECON-101': {
    3: { title: 'Theory of Consumer Behaviour', description: 'Consumer preferences, utility, indifference curves, marginal rate of substitution, budget lines, and consumer equilibrium.' },
    4: { title: 'Theory of Production and Cost', description: 'Production function, diminishing returns, three stages of production, accounting vs. economic profit, and short-run costs.' },
    5: { title: 'Market Structure', description: 'Perfect competition, price-taking behaviour, shutdown rule, monopoly, monopolistic competition, and oligopoly.' },
    6: { title: 'Fundamental Concepts of Macroeconomics', description: 'National income accounting, GDP/GNP, inflation, unemployment, business cycles, and monetary & fiscal policy.' },
  },
  'GEOG-101': {
    1: { title: 'Introduction to Geography of Ethiopia and the Horn', description: 'Scope, five themes, systematic vs. regional approaches, location, and map reading.' },
    2: { title: 'The Geology of Ethiopia and the Horn', description: 'Continental drift, geological processes, time scale, dating methods, Ethiopian geological eras, and mineral resources.' },
    3: { title: 'The Topography of Ethiopia and the Horn', description: 'Highlands and lowlands, Western and Southeastern physiographic units, the Rift Valley, and relief impacts.' },
    4: { title: 'Drainage Systems and Water Resources', description: 'Major drainage basins, rivers, lakes, subsurface groundwater, and water resource development.' },
    5: { title: 'The Climate of Ethiopia and the Horn', description: 'Weather vs. climate, controls of climate, ITCZ, spatial/temporal rainfall, agroecological zones, and climate change.' },
    6: { title: 'Soils, Natural Vegetation and Wildlife', description: 'Soil properties, major Ethiopian soil types, degradation, conservation, vegetation zones, and wildlife.' },
    7: { title: 'Population of Ethiopia and the Horn', description: 'Demographic data, fertility, mortality, migration, age-sex structure, distribution, and settlements.' },
    8: { title: 'Economic Activities in Ethiopia', description: 'Mining, forestry, fishery, agricultural systems, manufacturing, and services/transport/tourism.' },
  },
  'PSYC-101': {
    3: { title: 'Learning and Theories of Learning', description: 'Definition and principles of learning, classical & operant conditioning, and observational/cognitive learning.' },
    4: { title: 'Memory and Forgetting', description: 'Encoding, storage, retrieval, memory stages, forgetting theories, and memory improvement.' },
    5: { title: 'Motivation and Emotions', description: 'Intrinsic/extrinsic motivation, Maslow hierarchy, motivational conflicts, and theories of emotion.' },
    6: { title: 'Personality', description: 'Temperament, character, psychoanalytic theory, defense mechanisms, trait theory, and humanistic approaches.' },
    7: { title: 'Psychological Disorders and Treatment Techniques', description: 'Criteria of abnormality, mood/anxiety/personality disorders, and treatment modalities.' },
    8: { title: 'Introduction to Life Skills', description: 'Nature, components, and goals of life skills in academic and everyday decision-making.' },
    9: { title: 'Intra-personal and Personal Skills', description: 'Self-concept, self-esteem, self-control, emotional intelligence, stress coping, resilience, and critical/creative thinking.' },
    10: { title: 'Academic Skills', description: 'Time management, note-taking, study strategies, test-taking, goal setting, and career exploration.' },
    11: { title: 'Social Skills', description: 'Cultural diversity, gender inclusion, interpersonal communication, peer pressure resistance, teamwork, and conflict resolution.' },
  },
};

const DEFAULT_MOCK_CONFIGS = {
  'EMTE-101': [
    {
      title: 'Midterm Mock Examination (Chapters 4–5)',
      formatType: 'MIDTERM',
      instructions: 'Covers IoT (Chapter 4) and Augmented Reality (Chapter 5). Time limit: 45 minutes. Answers remain hidden until final submission.',
      totalQuestions: 25,
      mcqCount: 15,
      tfCount: 6,
      saCount: 4,
      durationMinutes: 45,
      chapterNumbers: [4, 5],
    },
    {
      title: 'Final University Mock Examination (Chapters 4–7)',
      formatType: 'FINAL',
      instructions: 'Comprehensive Emerging Technologies final simulation across Chapters 4–7 including cross-chapter system integration.',
      totalQuestions: 40,
      mcqCount: 22,
      tfCount: 10,
      saCount: 8,
      durationMinutes: 60,
      chapterNumbers: null,
    },
  ],
  'ECON-101': [
    {
      title: 'Midterm Mock Examination (Chapters 3–4)',
      formatType: 'MIDTERM',
      instructions: 'Covers Consumer Behaviour (Chapter 3) and Production & Cost (Chapter 4). Manage your time carefully; explanations unlock on submission.',
      totalQuestions: 25,
      mcqCount: 15,
      tfCount: 6,
      saCount: 4,
      durationMinutes: 45,
      chapterNumbers: [3, 4],
    },
    {
      title: 'Final University Mock Examination (Chapters 3–6)',
      formatType: 'FINAL',
      instructions: 'Full Freshman Economics mock final covering Consumer Choice, Production, Market Structure, and Macroeconomics.',
      totalQuestions: 40,
      mcqCount: 22,
      tfCount: 10,
      saCount: 8,
      durationMinutes: 60,
      chapterNumbers: null,
    },
  ],
  'GEOG-101': [
    {
      title: 'Midterm Mock Examination (Chapters 1–4)',
      formatType: 'MIDTERM',
      instructions: 'Covers Introduction, Geology, Topography, and Drainage Systems of Ethiopia and the Horn. 45-minute timed simulation.',
      totalQuestions: 30,
      mcqCount: 20,
      tfCount: 7,
      saCount: 3,
      durationMinutes: 45,
      chapterNumbers: [1, 2, 3, 4],
    },
    {
      title: 'Final University Mock Examination (Chapters 1–8)',
      formatType: 'FINAL',
      instructions: 'Complete Geography of Ethiopia and the Horn (GeES 1011) mock final spanning Chapters 1 through 8.',
      totalQuestions: 40,
      mcqCount: 25,
      tfCount: 10,
      saCount: 5,
      durationMinutes: 60,
      chapterNumbers: null,
    },
  ],
  'PSYC-101': [
    {
      title: 'Midterm Mock Examination (Chapters 3–6)',
      formatType: 'MIDTERM',
      instructions: 'Covers Learning, Memory, Motivation & Emotion, and Personality. 45-minute realistic university exam simulation.',
      totalQuestions: 30,
      mcqCount: 18,
      tfCount: 8,
      saCount: 4,
      durationMinutes: 45,
      chapterNumbers: [3, 4, 5, 6],
    },
    {
      title: 'Final University Mock Examination (Chapters 3–11)',
      formatType: 'FINAL',
      instructions: 'Comprehensive General Psychology & Life Skills mock final across Chapters 3–11 including cross-chapter synthesis.',
      totalQuestions: 45,
      mcqCount: 25,
      tfCount: 12,
      saCount: 8,
      durationMinutes: 60,
      chapterNumbers: null,
    },
  ],
};

function cleanTokens(str) {
  return new Set(
    String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !['topic', 'chapter', 'section', 'meaning', 'overview', 'concept', 'concepts'].includes(w))
  );
}

function findBestMatchingTopic(topicsInChapter, text, chapterNumber) {
  if (!topicsInChapter || topicsInChapter.length === 0) return null;
  // 1. Check explicit Topic X.Y or Lesson/Topic number match
  const mNum = String(text || '').match(/(?:Topic|Section)\s+(?:\d+\.)?(\d+)/i);
  if (mNum) {
    const idx = Number(mNum[1]) - 1;
    if (idx >= 0 && idx < topicsInChapter.length) {
      return topicsInChapter[idx];
    }
  }
  const tokens = cleanTokens(text);
  let best = topicsInChapter[0];
  let bestScore = -1;
  for (const t of topicsInChapter) {
    const tTokens = cleanTokens(t.title);
    let score = 0;
    for (const w of tokens) {
      if (tTokens.has(w)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return bestScore > 0 ? best : topicsInChapter[0];
}

export async function importExpandedCoursesAndRevision(prisma, coursesByCode, adminUser) {
  const qJsonPath = path.join(__dirname, 'all_course_questions.json');
  const revJsonPath = path.join(__dirname, 'all_revision_notes.json');

  if (!fs.existsSync(qJsonPath) || !fs.existsSync(revJsonPath)) {
    console.log('Expanded JSON files not found; skipping expanded course import.');
    return;
  }

  const allQuestions = JSON.parse(fs.readFileSync(qJsonPath, 'utf-8'));
  const allRevisionNotes = JSON.parse(fs.readFileSync(revJsonPath, 'utf-8'));

  // Group questions by courseCode
  const qByCourse = new Map();
  for (const q of allQuestions) {
    if (!qByCourse.has(q.courseCode)) qByCourse.set(q.courseCode, []);
    qByCourse.get(q.courseCode).push(q);
  }

  // Ensure chapters and topics for new courses and import questions idempotently
  for (const [courseCode, qs] of qByCourse.entries()) {
    const course = coursesByCode[courseCode];
    if (!course) continue;

    const existingQCount = await prisma.question.count({ where: { courseId: course.id } });
    const chapterMetaMap = CHAPTER_METADATA[courseCode] || {};
    const chapterNums = new Set([
      ...Object.keys(chapterMetaMap).map(Number),
      ...qs.map((q) => q.chapterNumber).filter(Boolean),
    ]);

    const chaptersByNum = {};
    for (const chNum of [...chapterNums].sort((a, b) => a - b)) {
      const meta = chapterMetaMap[chNum] || { title: `Chapter ${chNum}`, description: null };
      chaptersByNum[chNum] = await prisma.chapter.upsert({
        where: { courseId_chapterNumber: { courseId: course.id, chapterNumber: chNum } },
        create: {
          courseId: course.id,
          chapterNumber: chNum,
          title: meta.title,
          description: meta.description,
          sortOrder: chNum,
          isPublished: true,
        },
        update: { title: meta.title, description: meta.description },
      });
    }

    if (existingQCount >= qs.length) {
      console.log(`${courseCode} already has ${existingQCount} questions. Skipping question import.`);
    } else {
      if (existingQCount > 0) {
        await prisma.question.deleteMany({ where: { courseId: course.id } });
      }

      // 1. Pre-create all Topics per chapter
      const topicsByKey = new Map();
      const topicsByChapterNum = new Map();
      for (const q of qs) {
        if (!q.chapterNumber || q.isCrossChapter) continue;
        const ch = chaptersByNum[q.chapterNumber];
        if (!ch) continue;
        const tTitle = (q.lesson || `Chapter ${q.chapterNumber} Core Concepts`).trim().slice(0, 180);
        const key = `${q.chapterNumber}::${tTitle}`;
        if (!topicsByKey.has(key)) {
          const slug = slugify(tTitle).slice(0, 120) || `topic-${topicsByKey.size + 1}`;
          const topic = await prisma.topic.upsert({
            where: { chapterId_slug: { chapterId: ch.id, slug } },
            create: {
              chapterId: ch.id,
              title: tTitle,
              slug,
              sortOrder: (topicsByChapterNum.get(q.chapterNumber)?.length || 0) + 1,
            },
            update: { title: tTitle },
          });
          topicsByKey.set(key, topic);
          if (!topicsByChapterNum.has(q.chapterNumber)) topicsByChapterNum.set(q.chapterNumber, []);
          topicsByChapterNum.get(q.chapterNumber).push(topic);
        }
      }

      // 2. Bulk create Concepts
      const allConceptNames = [
        ...new Set(
          qs
            .flatMap((q) => q.concepts || [])
            .map((c) => c.trim().slice(0, 140))
            .filter(Boolean)
        ),
      ];
      if (allConceptNames.length > 0) {
        await prisma.concept.createMany({
          data: allConceptNames.map((name) => ({ name })),
          skipDuplicates: true,
        });
      }
      const conceptRows = await prisma.concept.findMany({
        where: { name: { in: allConceptNames } },
        select: { id: true, name: true },
      });
      const conceptMap = new Map(conceptRows.map((c) => [c.name, c.id]));

      // 3. Insert Questions in batches of 25
      let imported = 0;
      const BATCH_SIZE = 25;
      for (let i = 0; i < qs.length; i += BATCH_SIZE) {
        const batch = qs.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async (rq) => {
            const connNums = (rq.connectedChapters?.length ? rq.connectedChapters : [rq.chapterNumber]).filter(
              (n) => chaptersByNum[n]
            );
            const primaryNum = chaptersByNum[rq.chapterNumber] ? rq.chapterNumber : connNums[0];
            const primaryChapter = chaptersByNum[primaryNum];
            const chapterIds = [...new Set(connNums.map((n) => chaptersByNum[n].id))];

            const topicIds = [];
            if (!rq.isCrossChapter) {
              const tKey = `${primaryNum}::${(rq.lesson || `Chapter ${primaryNum} Core Concepts`).trim().slice(0, 180)}`;
              const t = topicsByKey.get(tKey);
              if (t) topicIds.push(t.id);
            } else {
              for (const cNum of connNums) {
                const matched = findBestMatchingTopic(topicsByChapterNum.get(cNum), `${rq.chapterConnectionsRaw || ''} ${(rq.concepts || []).join(' ')}`, cNum);
                if (matched) topicIds.push(matched.id);
              }
            }

            const createdQ = await prisma.question.create({
              data: {
                courseId: course.id,
                primaryChapterId: primaryChapter?.id || null,
                questionNumberRef: rq.questionNumberRef || null,
                title: rq.title || null,
                prompt: rq.prompt,
                questionType: rq.questionType,
                difficulty: rq.difficulty || 'MEDIUM',
                cognitiveLevel: rq.cognitiveLevel || 'UNDERSTANDING',
                marks: rq.marks || 1,
                sourceRef: rq.sourceRef || null,
                correctBool: rq.correctBool ?? null,
                correctedStatement: rq.correctedStatement || null,
                modelAnswer: rq.modelAnswer || null,
                essentialPoints: rq.essentialPoints?.length ? rq.essentialPoints : null,
                markingRubric: rq.markingRubric || null,
                explanation: rq.explanation || rq.correctedStatement || 'See model explanation above.',
                isIntegrated: Boolean(rq.isIntegrated),
                isCrossChapter: Boolean(rq.isCrossChapter),
                status: 'PUBLISHED',
                flagForReview: false,
                createdById: adminUser?.id || null,
                reviewedById: adminUser?.id || null,
                options: rq.options?.length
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

            if (chapterIds.length > 0) {
              await prisma.questionChapter.createMany({
                data: chapterIds.map((chapterId) => ({ questionId: createdQ.id, chapterId })),
                skipDuplicates: true,
              });
            }
            if (topicIds.length > 0) {
              await prisma.questionTopic.createMany({
                data: [...new Set(topicIds)].map((topicId, idx) => ({
                  questionId: createdQ.id,
                  topicId,
                  isPrimary: idx === 0,
                })),
                skipDuplicates: true,
              });
            }
            const cIds = [...new Set((rq.concepts || []).map((c) => conceptMap.get(c.trim().slice(0, 140))).filter(Boolean))];
            if (cIds.length > 0) {
              await prisma.questionConcept.createMany({
                data: cIds.map((conceptId) => ({ questionId: createdQ.id, conceptId })),
                skipDuplicates: true,
              });
            }
          })
        );
        imported += batch.length;
      }
      console.log(`Imported ${imported} questions for ${courseCode}.`);
    }

    // 4. Seed Mock Exam Configs if none exist
    const existingConfigs = await prisma.examConfiguration.count({ where: { courseId: course.id } });
    if (existingConfigs === 0 && DEFAULT_MOCK_CONFIGS[courseCode]) {
      await prisma.examConfiguration.createMany({
        data: DEFAULT_MOCK_CONFIGS[courseCode].map((cfg) => ({
          courseId: course.id,
          title: cfg.title,
          formatType: cfg.formatType,
          instructions: cfg.instructions,
          totalQuestions: cfg.totalQuestions,
          mcqCount: cfg.mcqCount,
          tfCount: cfg.tfCount,
          saCount: cfg.saCount,
          durationMinutes: cfg.durationMinutes,
          chapterIds: cfg.chapterNumbers
            ? cfg.chapterNumbers.map((n) => chaptersByNum[n]?.id).filter(Boolean)
            : null,
          createdById: adminUser?.id || null,
        })),
      });
    }
  }

  // 5. Import Revision Notes across all 5 courses (idempotent via upsert on [courseId, slug])
  const revByCourse = new Map();
  for (const rn of allRevisionNotes) {
    if (!revByCourse.has(rn.courseCode)) revByCourse.set(rn.courseCode, []);
    revByCourse.get(rn.courseCode).push(rn);
  }

  for (const [courseCode, notes] of revByCourse.entries()) {
    const course = coursesByCode[courseCode];
    if (!course) continue;

    const existingRevCount = await prisma.revisionNote.count({ where: { courseId: course.id } });
    // Remove accidental duplicate overview slug if present
    await prisma.revisionNote.deleteMany({
      where: { courseId: course.id, slug: 'ch4-chapter-4-overview-learning-objectives-2' },
    });
    if (existingRevCount >= notes.length) {
      console.log(`${courseCode} already has ${existingRevCount} revision notes. Skipping revision import.`);
      continue;
    }

    const chapters = await prisma.chapter.findMany({
      where: { courseId: course.id },
      include: { topics: { orderBy: { sortOrder: 'asc' } } },
    });
    const chapterMap = new Map(chapters.map((c) => [c.chapterNumber, c]));

    for (let idx = 0; idx < notes.length; idx++) {
      const rn = notes[idx];
      const ch = rn.chapterNumber != null ? chapterMap.get(rn.chapterNumber) : null;
      let matchedTopicId = null;
      if (ch && rn.noteType === 'TOPIC_NOTE') {
        const bestTopic = findBestMatchingTopic(ch.topics, rn.title, rn.chapterNumber);
        if (bestTopic) matchedTopicId = bestTopic.id;
      }

      // Extract plain summary snippet from first non-subheading text block
      const firstPara = (rn.blocks || []).find((b) =>
        ['paragraph', 'definition', 'callout'].includes(b.type)
      );
      const summary = firstPara ? String(firstPara.content || '').slice(0, 220) : null;

      await prisma.revisionNote.upsert({
        where: { courseId_slug: { courseId: course.id, slug: rn.slug } },
        create: {
          courseId: course.id,
          chapterId: ch?.id || null,
          topicId: matchedTopicId,
          noteType: rn.noteType,
          title: rn.title,
          slug: rn.slug,
          summary,
          readingMinutes: rn.readingMinutes || 3,
          sortOrder: idx + 1,
          blocks: rn.blocks,
          isPublished: true,
        },
        update: {
          chapterId: ch?.id || null,
          topicId: matchedTopicId,
          noteType: rn.noteType,
          title: rn.title,
          summary,
          readingMinutes: rn.readingMinutes || 3,
          sortOrder: idx + 1,
          blocks: rn.blocks,
        },
      });
    }
    console.log(`Imported ${notes.length} revision notes for ${courseCode}.`);
  }
}
