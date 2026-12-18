import prisma from '../lib/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recalculateTopicMastery } from './analytics.service.js';
import { awardXp, evaluateAndAwardAchievements, updateDailyStreak } from './gamification.service.js';
import { getConfig } from './config.service.js';

const IMMEDIATE_FEEDBACK_MODES = new Set([
  'TOPIC_PRACTICE',
  'INCORRECT_PRACTICE',
  'QUICK_CHALLENGE',
  'SURVIVAL_CHALLENGE',
  'WEAKNESS_HUNTER',
]);

export const MASTERY_LEVELS = [
  { level: 1, cognitiveLevel: 'UNDERSTANDING', title: 'Level 1: Understanding', minPrevAccuracy: 0 },
  { level: 2, cognitiveLevel: 'APPLICATION', title: 'Level 2: Application', minPrevAccuracy: 60 },
  { level: 3, cognitiveLevel: 'ANALYSIS', title: 'Level 3: Analysis', minPrevAccuracy: 65 },
  { level: 4, cognitiveLevel: 'EVALUATION', title: 'Level 4: Evaluation', minPrevAccuracy: 70 },
  { level: 5, cognitiveLevel: 'INTEGRATION', title: 'Level 5: Advanced Conceptual Challenge', minPrevAccuracy: 75 },
];

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function serializeAttemptQuestion(item, { revealAnswer, isBookmarked = false }) {
  const q = item.question;
  const base = {
    attemptQuestionId: item.id,
    questionId: q.id,
    orderIndex: item.orderIndex,
    marksAllocated: item.marksAllocated,
    title: q.title,
    prompt: q.prompt,
    questionType: q.questionType,
    difficulty: q.difficulty,
    cognitiveLevel: q.cognitiveLevel,
    mediaUrl: q.mediaUrl,
    formulaLatex: q.formulaLatex,
    isIntegrated: q.isIntegrated,
    isCrossChapter: q.isCrossChapter,
    isAnswered: item.isAnswered,
    isFlagged: item.isFlagged,
    isBookmarked,
    studentOptionId: item.studentOptionId,
    studentBool: item.studentBool,
    studentText: item.studentText,
    selfAssessedCorrect: item.selfAssessedCorrect,
    selfAwardedMarks: item.selfAwardedMarks,
    options: (q.options || []).map((o) => ({
      id: o.id,
      label: o.label,
      text: o.text,
      ...(revealAnswer ? { isCorrect: o.isCorrect, distractorExplanation: o.distractorExplanation } : {}),
    })),
  };

  if (!revealAnswer) {
    return base;
  }

  return {
    ...base,
    isCorrect: item.isCorrect,
    correctBool: q.correctBool,
    correctedStatement: q.correctedStatement,
    modelAnswer: q.modelAnswer,
    essentialPoints: q.essentialPoints,
    markingRubric: q.markingRubric,
    keyConcept: q.keyConcept,
    explanation: q.explanation,
    sourceRef: q.sourceRef,
    topics: (q.topicLinks || []).map((t) => ({ id: t.topic.id, title: t.topic.title })),
    chapters: (q.chapterLinks || []).map((c) => ({
      id: c.chapter.id,
      chapterNumber: c.chapter.chapterNumber,
      title: c.chapter.title,
    })),
    concepts: (q.conceptLinks || []).map((c) => c.concept.name),
  };
}

async function expireAttemptIfTimedOut(attempt) {
  if (attempt.status === 'IN_PROGRESS' && attempt.expiresAt && new Date() > new Date(attempt.expiresAt)) {
    return finalizeExamAttempt(attempt.id, attempt.userId, { autoExpired: true });
  }
  return attempt;
}

export async function getConceptMasteryLevels(userId, courseId) {
  const levels = [];
  let prevUnlocked = true;
  let prevAccuracy = 100;

  for (const lvl of MASTERY_LEVELS) {
    const attempts = await prisma.examAttempt.findMany({
      where: {
        userId,
        courseId,
        mode: 'CONCEPT_MASTERY',
        status: { in: ['SUBMITTED', 'EXPIRED'] },
      },
      select: { percentage: true, metadata: true },
    });

    const levelAttempts = attempts.filter((a) => a.metadata?.masteryLevel === lvl.level);
    const bestScore = levelAttempts.length > 0 ? Math.max(...levelAttempts.map((a) => a.percentage)) : null;

    const unlocked = lvl.level === 1 || (prevUnlocked && prevAccuracy >= lvl.minPrevAccuracy);
    levels.push({
      ...lvl,
      unlocked,
      attemptsCount: levelAttempts.length,
      bestScore: bestScore !== null ? Math.round(bestScore) : null,
      passed: bestScore !== null && bestScore >= lvl.minPrevAccuracy,
    });

    prevUnlocked = unlocked;
    prevAccuracy = bestScore ?? 0;
  }

  return levels;
}

export async function createExamSession(userId, payload) {
  const {
    mode,
    courseId,
    chapterId,
    chapterIds,
    topicId,
    questionType = 'ALL',
    difficulty,
    limit = 10,
    mcqCount,
    tfCount,
    saCount,
    durationMinutes,
    configId,
    filter = 'incorrect',
    masteryLevel = 1,
  } = payload;

  let resolvedCourseId = courseId;
  let selectedQuestions = [];
  let title = '';
  let durationLimitSec = durationMinutes ? durationMinutes * 60 : null;
  let livesRemaining = mode === 'SURVIVAL_CHALLENGE' ? 3 : null;
  let metadata = {};

  const publishedFilter = { status: 'PUBLISHED' };

  if (mode === 'TOPIC_PRACTICE') {
    if (!topicId) throw new AppError('topicId is required for Topic Practice');
    const topic = await prisma.topic.findUnique({
      where: { id: topicId },
      include: { chapter: { include: { course: true } } },
    });
    if (!topic) throw new AppError('Topic not found', 404);
    resolvedCourseId = topic.chapter.courseId;
    title = `Topic Practice: ${topic.title}`;

    const candidates = await prisma.question.findMany({
      where: {
        ...publishedFilter,
        courseId: resolvedCourseId,
        topicLinks: { some: { topicId } },
        ...(questionType && questionType !== 'ALL' ? { questionType } : {}),
        ...(difficulty && difficulty !== 'ALL' ? { difficulty } : {}),
      },
      include: { options: true },
    });
    selectedQuestions = shuffleArray(candidates).slice(0, Math.min(limit, candidates.length));
  } else if (mode === 'INTER_TOPIC') {
    if (!chapterId) throw new AppError('chapterId is required for Inter-Topic Examination');
    const chapter = await prisma.chapter.findUnique({
      where: { id: chapterId },
      include: { course: true },
    });
    if (!chapter) throw new AppError('Chapter not found', 404);
    resolvedCourseId = chapter.courseId;
    title = `Inter-Topic Exam: Chapter ${chapter.chapterNumber} — ${chapter.title}`;

    // Prioritize integrated questions within the chapter (genuinely connecting topics), then multi-topic questions
    const integratedCandidates = await prisma.question.findMany({
      where: {
        ...publishedFilter,
        courseId: resolvedCourseId,
        OR: [{ primaryChapterId: chapterId }, { chapterLinks: { some: { chapterId } } }],
        isIntegrated: true,
        isCrossChapter: false,
      },
    });
    let pool = shuffleArray(integratedCandidates);
    if (pool.length < limit) {
      const otherInChapter = await prisma.question.findMany({
        where: {
          ...publishedFilter,
          courseId: resolvedCourseId,
          OR: [{ primaryChapterId: chapterId }, { chapterLinks: { some: { chapterId } } }],
          id: { notIn: pool.map((q) => q.id) },
          isCrossChapter: false,
        },
      });
      pool = [...pool, ...shuffleArray(otherInChapter)];
    }
    selectedQuestions = pool.slice(0, Math.min(limit, pool.length));
  } else if (mode === 'INTER_CHAPTER') {
    if (!courseId) throw new AppError('courseId is required');
    const chosenChapterIds = Array.isArray(chapterIds) ? chapterIds : [];
    if (chosenChapterIds.length < 2) {
      throw new AppError('Select at least two chapters for an Inter-Chapter Examination');
    }
    title = 'Inter-Chapter Conceptual Examination';

    // Select questions connecting multiple selected chapters (cross-chapter links >= 2)
    const crossCandidates = await prisma.question.findMany({
      where: {
        ...publishedFilter,
        courseId,
        ...(difficulty && difficulty !== 'ALL' ? { difficulty } : {}),
        chapterLinks: { some: { chapterId: { in: chosenChapterIds } } },
      },
      include: { chapterLinks: true },
    });

    const multiChapter = crossCandidates.filter(
      (q) =>
        q.chapterLinks.filter((cl) => chosenChapterIds.includes(cl.chapterId)).length >= 2 ||
        q.isCrossChapter
    );
    const ordered = [
      ...shuffleArray(multiChapter),
      ...shuffleArray(crossCandidates.filter((q) => !multiChapter.some((m) => m.id === q.id))),
    ];
    selectedQuestions = ordered.slice(0, Math.min(limit, ordered.length));
  } else if (mode === 'FULL_COURSE' || mode === 'MOCK_EXAM') {
    if (!courseId) throw new AppError('courseId is required');
    let cfg = null;
    if (configId) {
      cfg = await prisma.examConfiguration.findUnique({ where: { id: configId } });
      if (!cfg) throw new AppError('Exam configuration not found', 404);
    }

    const targetMcq = cfg ? cfg.mcqCount : mcqCount ?? Math.round(limit * 0.5);
    const targetTf = cfg ? cfg.tfCount : tfCount ?? Math.round(limit * 0.25);
    const targetSa = cfg ? cfg.saCount : saCount ?? Math.max(0, limit - targetMcq - targetTf);
    const effectiveDur = cfg ? cfg.durationMinutes : durationMinutes ?? (mode === 'MOCK_EXAM' ? 60 : null);
    if (effectiveDur) durationLimitSec = effectiveDur * 60;

    const filterChapters = cfg?.chapterIds?.length
      ? cfg.chapterIds
      : Array.isArray(chapterIds) && chapterIds.length
      ? chapterIds
      : null;

    const baseWhere = {
      ...publishedFilter,
      courseId,
      ...(difficulty && difficulty !== 'ALL' ? { difficulty } : {}),
      ...(filterChapters
        ? {
            OR: [
              { primaryChapterId: { in: filterChapters } },
              { chapterLinks: { some: { chapterId: { in: filterChapters } } } },
            ],
          }
        : {}),
    };

    const [mcqs, tfs, sas] = await Promise.all([
      targetMcq > 0 ? prisma.question.findMany({ where: { ...baseWhere, questionType: 'MCQ' } }) : [],
      targetTf > 0 ? prisma.question.findMany({ where: { ...baseWhere, questionType: 'TRUE_FALSE' } }) : [],
      targetSa > 0 ? prisma.question.findMany({ where: { ...baseWhere, questionType: 'SHORT_ANSWER' } }) : [],
    ]);

    selectedQuestions = [
      ...shuffleArray(mcqs).slice(0, targetMcq),
      ...shuffleArray(tfs).slice(0, targetTf),
      ...shuffleArray(sas).slice(0, targetSa),
    ];

    if (mode === 'FULL_COURSE') {
      selectedQuestions = shuffleArray(selectedQuestions);
    }

    const course = await prisma.course.findUnique({ where: { id: courseId }, select: { title: true } });
    title = cfg
      ? cfg.title
      : mode === 'MOCK_EXAM'
      ? `Mock University Exam — ${course?.title || 'Course'}`
      : `Full Course Exam — ${course?.title || 'Course'}`;
    if (cfg) {
      metadata.instructions = cfg.instructions;
      metadata.formatType = cfg.formatType;
    } else if (mode === 'MOCK_EXAM') {
      metadata.instructions =
        'Read every question carefully. Answers and explanations are withheld until you submit or time expires. You may flag questions and review before submitting.';
    }
  } else if (mode === 'INCORRECT_PRACTICE') {
    if (!courseId) throw new AppError('courseId is required');
    let candidateIds = [];

    if (filter === 'bookmarked') {
      title = 'Bookmarked Questions Practice';
      const rows = await prisma.bookmark.findMany({
        where: { userId, question: { courseId, status: 'PUBLISHED' } },
        select: { questionId: true },
      });
      candidateIds = rows.map((r) => r.questionId);
    } else if (filter === 'repeated') {
      title = 'Repeated Mistakes Review';
      const rows = await prisma.questionHistory.findMany({
        where: { userId, incorrectCount: { gte: 2 }, isResolved: false, question: { courseId, status: 'PUBLISHED' } },
        select: { questionId: true },
      });
      candidateIds = rows.map((r) => r.questionId);
    } else if (filter === 'difficult') {
      title = 'Hard & Advanced Questions Practice';
      const rows = await prisma.question.findMany({
        where: { courseId, status: 'PUBLISHED', difficulty: { in: ['HARD', 'ADVANCED'] } },
        select: { id: true },
      });
      candidateIds = rows.map((r) => r.id);
    } else if (filter === 'attempted') {
      title = 'Previously Attempted Questions';
      const rows = await prisma.questionHistory.findMany({
        where: { userId, question: { courseId, status: 'PUBLISHED' } },
        select: { questionId: true },
      });
      candidateIds = rows.map((r) => r.questionId);
    } else if (filter === 'unanswered') {
      title = 'Unanswered Questions Practice';
      const attempted = await prisma.questionHistory.findMany({
        where: { userId, question: { courseId } },
        select: { questionId: true },
      });
      const attemptedSet = new Set(attempted.map((a) => a.questionId));
      const allQs = await prisma.question.findMany({
        where: { courseId, status: 'PUBLISHED' },
        select: { id: true },
      });
      candidateIds = allQs.filter((q) => !attemptedSet.has(q.id)).map((q) => q.id);
    } else {
      title = 'Incorrect Questions Practice';
      const rows = await prisma.questionHistory.findMany({
        where: { userId, isResolved: false, incorrectCount: { gte: 1 }, question: { courseId, status: 'PUBLISHED' } },
        select: { questionId: true },
      });
      candidateIds = rows.map((r) => r.questionId);
    }

    if (candidateIds.length === 0) {
      throw new AppError(`No questions available for "${title}" yet.`, 404);
    }

    const qs = await prisma.question.findMany({
      where: { id: { in: candidateIds }, status: 'PUBLISHED' },
    });
    selectedQuestions = shuffleArray(qs).slice(0, Math.min(limit, qs.length));
  } else if (mode === 'QUICK_CHALLENGE') {
    if (!courseId) throw new AppError('courseId is required');
    const count = [5, 10].includes(limit) ? limit : 5;
    durationLimitSec = count === 5 ? 120 : 240;
    title = `Quick Challenge (${count} Questions)`;
    const qs = await prisma.question.findMany({
      where: { ...publishedFilter, courseId, questionType: { in: ['MCQ', 'TRUE_FALSE'] } },
    });
    selectedQuestions = shuffleArray(qs).slice(0, Math.min(count, qs.length));
  } else if (mode === 'SURVIVAL_CHALLENGE') {
    if (!courseId) throw new AppError('courseId is required');
    title = 'Survival Challenge (3 Lives)';
    const qs = await prisma.question.findMany({
      where: { ...publishedFilter, courseId, questionType: { in: ['MCQ', 'TRUE_FALSE'] } },
    });
    selectedQuestions = shuffleArray(qs).slice(0, Math.min(25, qs.length));
  } else if (mode === 'DAILY_CHALLENGE') {
    const todayDate = new Date(new Date().toISOString().slice(0, 10));
    let daily = await prisma.dailyChallenge.findUnique({ where: { challengeDate: todayDate } });

    if (!daily) {
      const targetCourse =
        courseId ||
        (
          await prisma.course.findFirst({
            where: { isPublished: true, questions: { some: { status: 'PUBLISHED' } } },
          })
        )?.id;
      if (!targetCourse) throw new AppError('No published course available for Daily Challenge', 404);

      const recentDailies = await prisma.dailyChallenge.findMany({
        orderBy: { challengeDate: 'desc' },
        take: 14,
      });
      const avoidIds = new Set(
        recentDailies.flatMap((d) => [d.mcqQuestionId, d.tfQuestionId, d.saQuestionId])
      );

      const pickOne = async (type) => {
        const all = await prisma.question.findMany({
          where: { courseId: targetCourse, status: 'PUBLISHED', questionType: type },
          select: { id: true },
        });
        const fresh = all.filter((q) => !avoidIds.has(q.id));
        const pool = fresh.length ? fresh : all;
        if (!pool.length) throw new AppError(`Missing ${type} questions for Daily Challenge`, 404);
        return pool[Math.floor(Math.random() * pool.length)].id;
      };

      daily = await prisma.dailyChallenge.create({
        data: {
          challengeDate: todayDate,
          courseId: targetCourse,
          mcqQuestionId: await pickOne('MCQ'),
          tfQuestionId: await pickOne('TRUE_FALSE'),
          saQuestionId: await pickOne('SHORT_ANSWER'),
        },
      });
    }

    const existingSub = await prisma.dailyChallengeSubmission.findUnique({
      where: { dailyChallengeId_userId: { dailyChallengeId: daily.id, userId } },
    });
    if (existingSub) {
      return getAttemptDetails(existingSub.attemptId, userId);
    }

    resolvedCourseId = daily.courseId;
    title = `Daily Brain Challenge (${todayDate.toISOString().slice(0, 10)})`;
    metadata.dailyChallengeId = daily.id;
    const qs = await prisma.question.findMany({
      where: { id: { in: [daily.mcqQuestionId, daily.tfQuestionId, daily.saQuestionId] } },
    });
    const orderMap = { MCQ: 0, TRUE_FALSE: 1, SHORT_ANSWER: 2 };
    selectedQuestions = qs.sort((a, b) => orderMap[a.questionType] - orderMap[b.questionType]);
  } else if (mode === 'CONCEPT_MASTERY') {
    if (!courseId) throw new AppError('courseId is required');
    const levels = await getConceptMasteryLevels(userId, courseId);
    const targetLvl = levels.find((l) => l.level === Number(masteryLevel));
    if (!targetLvl) throw new AppError('Invalid mastery level');
    if (!targetLvl.unlocked) {
      throw new AppError(
        `Level ${targetLvl.level} is locked. Achieve at least ${targetLvl.minPrevAccuracy}% on Level ${
          targetLvl.level - 1
        } first.`,
        403
      );
    }
    title = `Concept Mastery — ${targetLvl.title}`;
    metadata.masteryLevel = targetLvl.level;
    metadata.cognitiveLevel = targetLvl.cognitiveLevel;

    const qs = await prisma.question.findMany({
      where: {
        ...publishedFilter,
        courseId,
        cognitiveLevel: targetLvl.cognitiveLevel,
      },
    });
    selectedQuestions = shuffleArray(qs).slice(0, Math.min(limit, qs.length));
  } else if (mode === 'WEAKNESS_HUNTER') {
    if (!courseId) throw new AppError('courseId is required');
    const weakTopic = await prisma.topicMastery.findFirst({
      where: { userId, topic: { chapter: { courseId } }, attemptsCount: { gt: 0 } },
      orderBy: [{ masteryScore: 'asc' }, { incorrectCount: 'desc' }],
      include: { topic: true },
    });

    if (weakTopic) {
      title = `Weakness Hunter: ${weakTopic.topic.title}`;
      metadata.targetTopicId = weakTopic.topicId;
      metadata.targetTopicTitle = weakTopic.topic.title;
      const qs = await prisma.question.findMany({
        where: { ...publishedFilter, courseId, topicLinks: { some: { topicId: weakTopic.topicId } } },
      });
      selectedQuestions = shuffleArray(qs).slice(0, Math.min(10, qs.length));
    } else {
      title = 'Weakness Hunter: Diagnostic Challenge';
      const qs = await prisma.question.findMany({
        where: { ...publishedFilter, courseId },
      });
      selectedQuestions = shuffleArray(qs).slice(0, Math.min(10, qs.length));
    }
  } else {
    throw new AppError(`Unsupported examination mode: ${mode}`);
  }

  if (selectedQuestions.length === 0) {
    throw new AppError('No published questions matched your selected criteria', 404);
  }

  const totalMarks = selectedQuestions.reduce((s, q) => s + (q.marks || 1), 0);
  const now = new Date();
  const expiresAt = durationLimitSec ? new Date(now.getTime() + durationLimitSec * 1000) : null;

  const attempt = await prisma.examAttempt.create({
    data: {
      userId,
      courseId: resolvedCourseId,
      configId: configId || null,
      mode,
      title,
      status: 'IN_PROGRESS',
      totalQuestions: selectedQuestions.length,
      totalMarks,
      durationLimitSec,
      livesRemaining,
      expiresAt,
      metadata,
      questions: {
        create: selectedQuestions.map((q, idx) => ({
          questionId: q.id,
          orderIndex: idx,
          marksAllocated: q.marks || 1,
        })),
      },
    },
  });

  await updateDailyStreak(userId);
  return getAttemptDetails(attempt.id, userId);
}

export async function getAttemptDetails(attemptId, userId) {
  let attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      course: { select: { id: true, title: true, code: true } },
    },
  });

  if (!attempt || attempt.userId !== userId) {
    throw new AppError('Examination attempt not found', 404);
  }

  attempt = await expireAttemptIfTimedOut(attempt);

  const items = await prisma.examAttemptQuestion.findMany({
    where: { attemptId: attempt.id },
    orderBy: { orderIndex: 'asc' },
    include: {
      question: {
        include: {
          options: { orderBy: { sortOrder: 'asc' } },
          topicLinks: { include: { topic: { select: { id: true, title: true } } } },
          chapterLinks: { include: { chapter: { select: { id: true, chapterNumber: true, title: true } } } },
          conceptLinks: { include: { concept: { select: { name: true } } } },
        },
      },
    },
  });

  const bookmarks = await prisma.bookmark.findMany({
    where: { userId, questionId: { in: items.map((i) => i.questionId) } },
    select: { questionId: true },
  });
  const bookmarkedSet = new Set(bookmarks.map((b) => b.questionId));

  const isCompleted = attempt.status === 'SUBMITTED' || attempt.status === 'EXPIRED';
  const isImmediateMode = IMMEDIATE_FEEDBACK_MODES.has(attempt.mode);

  const serializedQuestions = items.map((item) =>
    serializeAttemptQuestion(item, {
      revealAnswer: isCompleted || (isImmediateMode && item.isAnswered),
      isBookmarked: bookmarkedSet.has(item.questionId),
    })
  );

  let topicSummary = null;
  if (isCompleted) {
    const map = new Map();
    for (const item of items) {
      for (const tl of item.question.topicLinks) {
        const entry = map.get(tl.topic.id) || {
          topicId: tl.topic.id,
          topicTitle: tl.topic.title,
          total: 0,
          correct: 0,
        };
        entry.total++;
        if (item.isCorrect === true) entry.correct++;
        map.set(tl.topic.id, entry);
      }
    }
    topicSummary = [...map.values()].map((t) => ({
      ...t,
      accuracy: t.total > 0 ? Math.round((t.correct / t.total) * 100) : 0,
    }));
  }

  return {
    attempt: {
      id: attempt.id,
      title: attempt.title,
      mode: attempt.mode,
      status: attempt.status,
      course: attempt.course,
      totalQuestions: attempt.totalQuestions,
      totalMarks: attempt.totalMarks,
      earnedMarks: attempt.earnedMarks,
      correctCount: attempt.correctCount,
      incorrectCount: attempt.incorrectCount,
      unansweredCount: attempt.unansweredCount,
      percentage: Math.round(attempt.percentage * 10) / 10,
      durationLimitSec: attempt.durationLimitSec,
      timeTakenSec: attempt.timeTakenSec,
      livesRemaining: attempt.livesRemaining,
      streakBonus: attempt.streakBonus,
      metadata: attempt.metadata,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      submittedAt: attempt.submittedAt,
    },
    questions: serializedQuestions,
    topicSummary,
  };
}

export async function submitQuestionAnswer(attemptId, userId, payload) {
  const { questionId, studentOptionId, studentBool, studentText, responseTimeSec, isFlagged } = payload;

  let attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt || attempt.userId !== userId) {
    throw new AppError('Examination attempt not found', 404);
  }
  attempt = await expireAttemptIfTimedOut(attempt);
  if (attempt.status !== 'IN_PROGRESS') {
    throw new AppError('This examination has already been submitted or expired', 400);
  }

  const item = await prisma.examAttemptQuestion.findUnique({
    where: { attemptId_questionId: { attemptId, questionId } },
    include: {
      question: {
        include: {
          options: { orderBy: { sortOrder: 'asc' } },
          topicLinks: { include: { topic: { select: { id: true, title: true } } } },
          chapterLinks: { include: { chapter: { select: { id: true, chapterNumber: true, title: true } } } },
          conceptLinks: { include: { concept: { select: { name: true } } } },
        },
      },
    },
  });
  if (!item) throw new AppError('Question does not belong to this attempt', 404);

  // Flag-only update
  if (typeof isFlagged === 'boolean' && studentOptionId === undefined && studentBool === undefined && studentText === undefined) {
    await prisma.examAttemptQuestion.update({
      where: { id: item.id },
      data: { isFlagged },
    });
    return { flagged: isFlagged };
  }

  const isImmediateMode = IMMEDIATE_FEEDBACK_MODES.has(attempt.mode);
  if (isImmediateMode && item.isAnswered) {
    throw new AppError('This question has already been submitted in this session', 409);
  }

  const q = item.question;
  let isCorrect = null;
  let isAnswered = false;

  if (q.questionType === 'MCQ') {
    if (!studentOptionId) throw new AppError('studentOptionId is required for MCQ');
    const chosen = q.options.find((o) => o.id === studentOptionId);
    if (!chosen) throw new AppError('Invalid option selected');
    isCorrect = chosen.isCorrect;
    isAnswered = true;
  } else if (q.questionType === 'TRUE_FALSE') {
    if (typeof studentBool !== 'boolean') throw new AppError('studentBool is required for True/False');
    isCorrect = studentBool === q.correctBool;
    isAnswered = true;
  } else if (q.questionType === 'SHORT_ANSWER') {
    if (!studentText || !studentText.trim()) throw new AppError('Answer text is required for Short Answer');
    isAnswered = true;
    // Short answer stays null until student completes self-assessment against the marking guide
    isCorrect = null;
  }

  const updatedItem = await prisma.examAttemptQuestion.update({
    where: { id: item.id },
    data: {
      studentOptionId: q.questionType === 'MCQ' ? studentOptionId : null,
      studentBool: q.questionType === 'TRUE_FALSE' ? studentBool : null,
      studentText: q.questionType === 'SHORT_ANSWER' ? studentText.trim() : null,
      isCorrect,
      isAnswered,
      ...(typeof isFlagged === 'boolean' ? { isFlagged } : {}),
      responseTimeSec: responseTimeSec ?? null,
      answeredAt: new Date(),
    },
    include: {
      question: {
        include: {
          options: { orderBy: { sortOrder: 'asc' } },
          topicLinks: { include: { topic: { select: { id: true, title: true } } } },
          chapterLinks: { include: { chapter: { select: { id: true, chapterNumber: true, title: true } } } },
          conceptLinks: { include: { concept: { select: { name: true } } } },
        },
      },
    },
  });

  // Update QuestionHistory and TopicMastery in real time for immediate modes
  let livesRemaining = attempt.livesRemaining;
  let survivalGameOver = false;
  let xpResult = null;

  if (isImmediateMode && isCorrect !== null) {
    await updateQuestionHistoryRecord(userId, q.id, isCorrect);
    await recalculateTopicMastery(
      userId,
      q.topicLinks.map((t) => t.topic.id)
    );

    const settings = await getConfig('gamification_settings');
    if (isCorrect) {
      const xpAmt = q.questionType === 'MCQ' ? settings.xpCorrectMcq : settings.xpCorrectTf;
      xpResult = await awardXp({
        userId,
        amount: xpAmt,
        reason: `Correct answer (${attempt.mode})`,
        referenceKey: `q_correct:${userId}:${q.id}:${new Date().toISOString().slice(0, 10)}`,
      });
    }

    if (attempt.mode === 'SURVIVAL_CHALLENGE') {
      if (!isCorrect) {
        livesRemaining = Math.max(0, (attempt.livesRemaining ?? 3) - 1);
        await prisma.examAttempt.update({
          where: { id: attempt.id },
          data: { livesRemaining },
        });
        if (livesRemaining === 0) {
          survivalGameOver = true;
          await finalizeExamAttempt(attempt.id, userId);
        }
      }
    }

    if (attempt.mode === 'QUICK_CHALLENGE') {
      const allAnswered = await prisma.examAttemptQuestion.findMany({
        where: { attemptId: attempt.id, isAnswered: true },
        orderBy: { orderIndex: 'asc' },
        select: { isCorrect: true },
      });
      let consec = 0;
      let bonus = 0;
      for (const x of allAnswered) {
        if (x.isCorrect) {
          consec++;
          if (consec >= 2) bonus += 5;
        } else {
          consec = 0;
        }
      }
      await prisma.examAttempt.update({
        where: { id: attempt.id },
        data: { streakBonus: bonus },
      });
    }
  }

  return {
    saved: true,
    livesRemaining,
    survivalGameOver,
    xpResult,
    question: serializeAttemptQuestion(updatedItem, {
      revealAnswer: isImmediateMode,
    }),
  };
}

export async function selfAssessShortAnswer(attemptId, userId, { questionId, isCorrect, awardedMarks }) {
  const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt || attempt.userId !== userId) {
    throw new AppError('Examination attempt not found', 404);
  }

  const item = await prisma.examAttemptQuestion.findUnique({
    where: { attemptId_questionId: { attemptId, questionId } },
    include: {
      question: {
        include: { topicLinks: { select: { topicId: true } } },
      },
    },
  });
  if (!item || item.question.questionType !== 'SHORT_ANSWER') {
    throw new AppError('Short-answer item not found', 404);
  }
  if (!item.isAnswered) {
    throw new AppError('Submit your short answer before self-assessing against the marking guide', 400);
  }

  const maxMarks = item.marksAllocated || 1;
  const clampedMarks = Math.max(0, Math.min(maxMarks, Number(awardedMarks ?? (isCorrect ? maxMarks : 0))));

  await prisma.examAttemptQuestion.update({
    where: { id: item.id },
    data: {
      selfAssessedCorrect: Boolean(isCorrect),
      selfAwardedMarks: clampedMarks,
      isCorrect: Boolean(isCorrect),
    },
  });

  await updateQuestionHistoryRecord(userId, questionId, Boolean(isCorrect));
  await recalculateTopicMastery(
    userId,
    item.question.topicLinks.map((t) => t.topicId)
  );

  // Recompute attempt totals if already submitted
  if (attempt.status !== 'IN_PROGRESS') {
    await recomputeAttemptSummary(attempt.id);
  }

  const settings = await getConfig('gamification_settings');
  if (isCorrect) {
    await awardXp({
      userId,
      amount: settings.xpShortAnswerReview || 12,
      reason: 'Short-answer self-review completed',
      referenceKey: `sa_review:${userId}:${questionId}:${new Date().toISOString().slice(0, 10)}`,
    });
  }

  return getAttemptDetails(attempt.id, userId);
}

async function updateQuestionHistoryRecord(userId, questionId, isCorrect) {
  const existing = await prisma.questionHistory.findUnique({
    where: { userId_questionId: { userId, questionId } },
  });

  if (!existing) {
    await prisma.questionHistory.create({
      data: {
        userId,
        questionId,
        totalAttempts: 1,
        correctCount: isCorrect ? 1 : 0,
        incorrectCount: isCorrect ? 0 : 1,
        consecutiveCorrect: isCorrect ? 1 : 0,
        lastAttemptCorrect: isCorrect,
        isResolved: isCorrect,
        lastAttemptedAt: new Date(),
      },
    });
  } else {
    const consecutiveCorrect = isCorrect ? existing.consecutiveCorrect + 1 : 0;
    await prisma.questionHistory.update({
      where: { id: existing.id },
      data: {
        totalAttempts: existing.totalAttempts + 1,
        correctCount: existing.correctCount + (isCorrect ? 1 : 0),
        incorrectCount: existing.incorrectCount + (isCorrect ? 0 : 1),
        consecutiveCorrect,
        lastAttemptCorrect: isCorrect,
        isResolved: isCorrect && consecutiveCorrect >= 1,
        lastAttemptedAt: new Date(),
      },
    });
  }
}

async function recomputeAttemptSummary(attemptId) {
  const items = await prisma.examAttemptQuestion.findMany({
    where: { attemptId },
    select: { isAnswered: true, isCorrect: true, marksAllocated: true, selfAwardedMarks: true },
  });

  let totalMarks = 0;
  let earnedMarks = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  for (const item of items) {
    totalMarks += item.marksAllocated;
    if (!item.isAnswered) {
      unansweredCount++;
    } else if (item.isCorrect === true) {
      correctCount++;
      earnedMarks += item.selfAwardedMarks ?? item.marksAllocated;
    } else if (item.isCorrect === false) {
      incorrectCount++;
      earnedMarks += item.selfAwardedMarks ?? 0;
    } else {
      // Short answer pending self-assessment
      earnedMarks += item.selfAwardedMarks ?? 0;
    }
  }

  const percentage = totalMarks > 0 ? Math.round((earnedMarks / totalMarks) * 1000) / 10 : 0;

  return prisma.examAttempt.update({
    where: { id: attemptId },
    data: {
      totalMarks,
      earnedMarks,
      correctCount,
      incorrectCount,
      unansweredCount,
      percentage,
    },
  });
}

export async function finalizeExamAttempt(attemptId, userId, { autoExpired = false } = {}) {
  const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt || attempt.userId !== userId) {
    throw new AppError('Examination attempt not found', 404);
  }
  if (attempt.status !== 'IN_PROGRESS') {
    return getAttemptDetails(attempt.id, userId);
  }

  const items = await prisma.examAttemptQuestion.findMany({
    where: { attemptId },
    include: {
      question: {
        include: { topicLinks: { select: { topicId: true } } },
      },
    },
  });

  const topicIds = [];
  for (const item of items) {
    if (item.isAnswered && item.isCorrect !== null) {
      await updateQuestionHistoryRecord(userId, item.questionId, item.isCorrect);
      topicIds.push(...item.question.topicLinks.map((t) => t.topicId));
    }
  }

  await recalculateTopicMastery(userId, topicIds);

  const now = new Date();
  const elapsed = Math.max(1, Math.round((now.getTime() - new Date(attempt.startedAt).getTime()) / 1000));
  const boundedElapsed = attempt.durationLimitSec ? Math.min(elapsed, attempt.durationLimitSec) : elapsed;

  await recomputeAttemptSummary(attemptId);
  const finalized = await prisma.examAttempt.update({
    where: { id: attemptId },
    data: {
      status: autoExpired ? 'EXPIRED' : 'SUBMITTED',
      timeTakenSec: boundedElapsed,
      submittedAt: now,
    },
  });

  const settings = await getConfig('gamification_settings');
  if (finalized.correctCount > 0) {
    await awardXp({
      userId,
      amount: settings.xpExamCompletionBonus || 25,
      reason: `Completed ${finalized.title}`,
      referenceKey: `exam_complete:${finalized.id}`,
    });
  }

  if (finalized.mode === 'DAILY_CHALLENGE' && finalized.metadata?.dailyChallengeId) {
    await prisma.dailyChallengeSubmission.upsert({
      where: {
        dailyChallengeId_userId: {
          dailyChallengeId: finalized.metadata.dailyChallengeId,
          userId,
        },
      },
      create: {
        dailyChallengeId: finalized.metadata.dailyChallengeId,
        userId,
        attemptId: finalized.id,
        score: finalized.percentage,
      },
      update: {},
    });
    await awardXp({
      userId,
      amount: settings.xpDailyChallengeBonus || 30,
      reason: 'Daily Brain Challenge completed',
      referenceKey: `daily:${userId}:${finalized.metadata.dailyChallengeId}`,
    });
  }

  await evaluateAndAwardAchievements(userId);
  return getAttemptDetails(attempt.id, userId);
}
