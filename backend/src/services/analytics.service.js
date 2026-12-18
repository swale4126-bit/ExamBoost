import prisma from '../lib/prisma.js';
import { getConfig } from './config.service.js';

export function computeMasteryStatus(accuracy, attemptsCount, thresholds) {
  if (attemptsCount === 0) return 'NOT_PRACTICED';
  if (attemptsCount < thresholds.minAttempts) {
    // Insufficient attempts: never classify as STRONG (Mastered) or WEAK prematurely
    return accuracy >= thresholds.needsImprovementMax ? 'IMPROVING' : 'NEEDS_IMPROVEMENT';
  }
  if (accuracy < thresholds.weakMax) return 'WEAK';
  if (accuracy < thresholds.needsImprovementMax) return 'NEEDS_IMPROVEMENT';
  if (accuracy < thresholds.strongMin) return 'IMPROVING';
  return 'STRONG';
}

export async function recalculateTopicMastery(userId, topicIds) {
  if (!topicIds?.length) return;
  const uniqueIds = [...new Set(topicIds)];
  const thresholds = await getConfig('mastery_thresholds');

  for (const topicId of uniqueIds) {
    const attempts = await prisma.examAttemptQuestion.findMany({
      where: {
        isAnswered: true,
        isCorrect: { not: null },
        attempt: { userId },
        question: {
          topicLinks: { some: { topicId } },
        },
      },
      select: {
        isCorrect: true,
        responseTimeSec: true,
        answeredAt: true,
        question: { select: { questionType: true } },
      },
    });

    const attemptsCount = attempts.length;
    const correctCount = attempts.filter((a) => a.isCorrect === true).length;
    const incorrectCount = attemptsCount - correctCount;

    let mcqAttempts = 0, mcqCorrect = 0;
    let tfAttempts = 0, tfCorrect = 0;
    let saAttempts = 0, saCorrect = 0;
    let totalTime = 0, timeCount = 0;
    let lastPracticedAt = null;

    for (const a of attempts) {
      if (a.question.questionType === 'MCQ') {
        mcqAttempts++;
        if (a.isCorrect) mcqCorrect++;
      } else if (a.question.questionType === 'TRUE_FALSE') {
        tfAttempts++;
        if (a.isCorrect) tfCorrect++;
      } else {
        saAttempts++;
        if (a.isCorrect) saCorrect++;
      }
      if (typeof a.responseTimeSec === 'number' && a.responseTimeSec > 0) {
        totalTime += a.responseTimeSec;
        timeCount++;
      }
      if (a.answeredAt && (!lastPracticedAt || a.answeredAt > lastPracticedAt)) {
        lastPracticedAt = a.answeredAt;
      }
    }

    const masteryScore = attemptsCount > 0 ? Math.round((correctCount / attemptsCount) * 1000) / 10 : 0;
    const avgResponseSec = timeCount > 0 ? Math.round((totalTime / timeCount) * 10) / 10 : 0;
    const status = computeMasteryStatus(masteryScore, attemptsCount, thresholds);

    await prisma.topicMastery.upsert({
      where: { userId_topicId: { userId, topicId } },
      create: {
        userId,
        topicId,
        attemptsCount,
        correctCount,
        incorrectCount,
        mcqAttempts,
        mcqCorrect,
        tfAttempts,
        tfCorrect,
        saAttempts,
        saCorrect,
        avgResponseSec,
        masteryScore,
        status,
        lastPracticedAt,
      },
      update: {
        attemptsCount,
        correctCount,
        incorrectCount,
        mcqAttempts,
        mcqCorrect,
        tfAttempts,
        tfCorrect,
        saAttempts,
        saCorrect,
        avgResponseSec,
        masteryScore,
        status,
        lastPracticedAt,
      },
    });
  }
}

export async function getExamReadiness(userId, courseId) {
  const thresholds = await getConfig('mastery_thresholds');

  const [topics, masteries, completedExams, courseAttempts] = await Promise.all([
    prisma.topic.findMany({
      where: { chapter: { courseId, isPublished: true } },
      select: { id: true, title: true },
    }),
    prisma.topicMastery.findMany({
      where: { userId, topic: { chapter: { courseId } } },
    }),
    prisma.examAttempt.findMany({
      where: {
        userId,
        courseId,
        status: { in: ['SUBMITTED', 'EXPIRED'] },
        mode: { in: ['MOCK_EXAM', 'FULL_COURSE', 'INTER_CHAPTER', 'INTER_TOPIC'] },
      },
      orderBy: { submittedAt: 'desc' },
      take: 5,
      select: { percentage: true, mode: true, submittedAt: true },
    }),
    prisma.examAttemptQuestion.findMany({
      where: {
        isAnswered: true,
        isCorrect: { not: null },
        attempt: { userId, courseId },
      },
      select: {
        isCorrect: true,
        question: {
          select: {
            cognitiveLevel: true,
            isIntegrated: true,
            isCrossChapter: true,
          },
        },
      },
    }),
  ]);

  const totalTopics = topics.length;
  const masteryMap = new Map(masteries.map((m) => [m.topicId, m]));
  const practicedSufficient = masteries.filter((m) => m.attemptsCount >= thresholds.minAttempts);
  const topicCoveragePct = totalTopics > 0 ? (practicedSufficient.length / totalTopics) * 100 : 0;

  const avgTopicMastery =
    masteries.filter((m) => m.attemptsCount > 0).length > 0
      ? masteries.filter((m) => m.attemptsCount > 0).reduce((s, m) => s + m.masteryScore, 0) /
        masteries.filter((m) => m.attemptsCount > 0).length
      : 0;

  const recentExamAvg =
    completedExams.length > 0
      ? completedExams.reduce((s, e) => s + e.percentage, 0) / completedExams.length
      : avgTopicMastery;

  const analyticalQs = courseAttempts.filter((a) =>
    ['ANALYSIS', 'COMPARISON', 'EVALUATION'].includes(a.question.cognitiveLevel)
  );
  const analyticalAccuracy =
    analyticalQs.length > 0
      ? (analyticalQs.filter((a) => a.isCorrect).length / analyticalQs.length) * 100
      : 0;

  const integratedQs = courseAttempts.filter(
    (a) => a.question.cognitiveLevel === 'INTEGRATION' || a.question.isIntegrated || a.question.isCrossChapter
  );
  const integratedAccuracy =
    integratedQs.length > 0
      ? (integratedQs.filter((a) => a.isCorrect).length / integratedQs.length) * 100
      : 0;

  // Consistency across recent exams (low std dev -> higher consistency)
  let consistencyScore = completedExams.length >= 2 ? 85 : completedExams.length === 1 ? 60 : 30;
  if (completedExams.length >= 2) {
    const mean = recentExamAvg;
    const variance =
      completedExams.reduce((s, e) => s + Math.pow(e.percentage - mean, 2), 0) / completedExams.length;
    const stdDev = Math.sqrt(variance);
    consistencyScore = Math.max(0, Math.min(100, Math.round(100 - stdDev * 1.5)));
  }

  let readinessScore =
    topicCoveragePct * 0.25 +
    avgTopicMastery * 0.25 +
    recentExamAvg * 0.2 +
    analyticalAccuracy * 0.15 +
    integratedAccuracy * 0.1 +
    consistencyScore * 0.05;

  if (courseAttempts.length < 10) {
    readinessScore = Math.min(readinessScore, 45);
  }
  readinessScore = Math.round(Math.max(0, Math.min(100, readinessScore)));

  let readinessLabel = 'Not Ready';
  let statusCode = 'NOT_READY';
  if (readinessScore >= 80 && topicCoveragePct >= 60) {
    readinessLabel = 'Exam Ready';
    statusCode = 'EXAM_READY';
  } else if (readinessScore >= 65) {
    readinessLabel = 'Almost Ready';
    statusCode = 'ALMOST_READY';
  } else if (readinessScore >= 40) {
    readinessLabel = 'Needs More Practice';
    statusCode = 'NEEDS_MORE_PRACTICE';
  }

  return {
    courseId,
    readinessScore,
    statusCode,
    readinessLabel,
    breakdown: {
      topicCoveragePct: Math.round(topicCoveragePct),
      practicedTopicsCount: practicedSufficient.length,
      totalTopicsCount: totalTopics,
      avgTopicMastery: Math.round(avgTopicMastery),
      recentExamAvg: Math.round(recentExamAvg),
      analyticalAccuracy: Math.round(analyticalAccuracy),
      integratedAccuracy: Math.round(integratedAccuracy),
      consistencyScore,
      totalCourseAttempts: courseAttempts.length,
    },
    explanation:
      'Calculated from topic coverage (25%), topic mastery (25%), recent exam scores (20%), analytical reasoning accuracy (15%), integrated/cross-chapter accuracy (10%), and consistency (5%).',
    disclaimer:
      'This readiness score reflects your practice performance on ThinkPrep and is not a guarantee of results in official university examinations.',
  };
}

export async function getStudentOverviewAnalytics(userId) {
  const thresholds = await getConfig('mastery_thresholds');

  const [user, attemptQuestions, completedExams, masteries, courses, recentDailyRows] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { xp: true, level: true, currentStreak: true, longestStreak: true },
    }),
    prisma.examAttemptQuestion.findMany({
      where: { isAnswered: true, attempt: { userId } },
      select: {
        isCorrect: true,
        responseTimeSec: true,
        answeredAt: true,
        attempt: { select: { courseId: true } },
      },
    }),
    prisma.examAttempt.findMany({
      where: { userId, status: { in: ['SUBMITTED', 'EXPIRED'] } },
      orderBy: { submittedAt: 'desc' },
      include: { course: { select: { id: true, title: true, code: true } } },
    }),
    prisma.topicMastery.findMany({
      where: { userId },
      include: {
        topic: {
          include: { chapter: { include: { course: { select: { id: true, title: true } } } } },
        },
      },
    }),
    prisma.course.findMany({
      where: { isPublished: true },
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: { select: { questions: { where: { status: 'PUBLISHED' } }, chapters: true } },
      },
    }),
    prisma.examAttemptQuestion.findMany({
      where: {
        isAnswered: true,
        answeredAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
        attempt: { userId },
      },
      select: { isCorrect: true, answeredAt: true },
    }),
  ]);

  const totalAttempted = attemptQuestions.length;
  const gradedQuestions = attemptQuestions.filter((q) => q.isCorrect !== null);
  const correctAnswers = gradedQuestions.filter((q) => q.isCorrect === true).length;
  const incorrectAnswers = gradedQuestions.filter((q) => q.isCorrect === false).length;
  const overallAccuracy =
    gradedQuestions.length > 0 ? Math.round((correctAnswers / gradedQuestions.length) * 1000) / 10 : 0;

  const totalPracticeTimeSec = completedExams.reduce((s, e) => s + (e.timeTakenSec || 0), 0);
  const mockExamsCompleted = completedExams.filter((e) => e.mode === 'MOCK_EXAM').length;

  const coursesPracticedIds = new Set(attemptQuestions.map((a) => a.attempt.courseId));
  const topicsMastered = masteries.filter(
    (m) => m.status === 'STRONG' && m.attemptsCount >= thresholds.minAttempts
  ).length;
  const topicsNeedingImprovement = masteries.filter((m) =>
    ['WEAK', 'NEEDS_IMPROVEMENT'].includes(m.status)
  ).length;

  // Per-course performance
  const coursePerformance = await Promise.all(
    courses.map(async (c) => {
      const cAttempts = attemptQuestions.filter((a) => a.attempt.courseId === c.id && a.isCorrect !== null);
      const cCorrect = cAttempts.filter((a) => a.isCorrect === true).length;
      const accuracy = cAttempts.length > 0 ? Math.round((cCorrect / cAttempts.length) * 100) : null;
      const readiness = cAttempts.length > 0 ? await getExamReadiness(userId, c.id) : null;
      return {
        courseId: c.id,
        title: c.title,
        code: c.code,
        color: c.color,
        icon: c.icon,
        publishedQuestionsCount: c._count.questions,
        chaptersCount: c._count.chapters,
        attemptedCount: cAttempts.length,
        accuracy,
        status: cAttempts.length === 0 ? 'Not Started' : `${accuracy}%`,
        readiness,
      };
    })
  );

  // Daily activity chart (last 14 days)
  const dailyMap = new Map();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    dailyMap.set(d, { date: d, attempts: 0, correct: 0, accuracy: 0 });
  }
  for (const row of recentDailyRows) {
    if (!row.answeredAt) continue;
    const key = row.answeredAt.toISOString().slice(0, 10);
    if (dailyMap.has(key)) {
      const entry = dailyMap.get(key);
      entry.attempts++;
      if (row.isCorrect === true) entry.correct++;
    }
  }
  const dailyActivity = [...dailyMap.values()].map((d) => ({
    ...d,
    accuracy: d.attempts > 0 ? Math.round((d.correct / d.attempts) * 100) : 0,
  }));

  return {
    summary: {
      totalAttempted,
      correctAnswers,
      incorrectAnswers,
      overallAccuracy,
      totalPracticeTimeSec,
      coursesPracticed: coursesPracticedIds.size,
      topicsMastered,
      topicsNeedingImprovement,
      mockExamsCompleted,
      xp: user?.xp || 0,
      level: user?.level || 1,
      currentStreak: user?.currentStreak || 0,
      longestStreak: user?.longestStreak || 0,
    },
    coursePerformance,
    dailyActivity,
    examHistory: completedExams.slice(0, 20).map((e) => ({
      id: e.id,
      title: e.title,
      mode: e.mode,
      courseId: e.courseId,
      courseTitle: e.course.title,
      date: e.submittedAt || e.startedAt,
      earnedMarks: e.earnedMarks,
      totalMarks: e.totalMarks,
      percentage: Math.round(e.percentage * 10) / 10,
      timeTakenSec: e.timeTakenSec,
      correctCount: e.correctCount,
      incorrectCount: e.incorrectCount,
      unansweredCount: e.unansweredCount,
    })),
    masteryThresholds: thresholds,
  };
}

export async function getCourseDetailedProgress(userId, courseId) {
  const thresholds = await getConfig('mastery_thresholds');
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      chapters: {
        where: { isPublished: true },
        orderBy: { chapterNumber: 'asc' },
        include: {
          topics: {
            orderBy: { sortOrder: 'asc' },
            include: {
              _count: { select: { questionLinks: true } },
            },
          },
        },
      },
    },
  });
  if (!course) return null;

  const masteries = await prisma.topicMastery.findMany({
    where: { userId, topic: { chapter: { courseId } } },
  });
  const masteryMap = new Map(masteries.map((m) => [m.topicId, m]));

  const chapterPerformance = await Promise.all(
    course.chapters.map(async (ch) => {
      const chAttempts = await prisma.examAttemptQuestion.findMany({
        where: {
          isAnswered: true,
          isCorrect: { not: null },
          attempt: { userId, courseId },
          question: {
            OR: [{ primaryChapterId: ch.id }, { chapterLinks: { some: { chapterId: ch.id } } }],
          },
        },
        select: {
          isCorrect: true,
          question: { select: { difficulty: true } },
        },
      });

      const chCorrect = chAttempts.filter((a) => a.isCorrect).length;
      const chAccuracy = chAttempts.length > 0 ? Math.round((chCorrect / chAttempts.length) * 100) : null;

      const byDifficulty = {};
      for (const diff of ['EASY', 'MEDIUM', 'HARD', 'ADVANCED']) {
        const sub = chAttempts.filter((a) => a.question.difficulty === diff);
        byDifficulty[diff] = {
          attempts: sub.length,
          correct: sub.filter((a) => a.isCorrect).length,
          accuracy: sub.length > 0 ? Math.round((sub.filter((a) => a.isCorrect).length / sub.length) * 100) : null,
        };
      }

      const topics = ch.topics.map((t) => {
        const m = masteryMap.get(t.id);
        return {
          topicId: t.id,
          title: t.title,
          questionCount: t._count.questionLinks,
          attemptsCount: m?.attemptsCount || 0,
          correctCount: m?.correctCount || 0,
          incorrectCount: m?.incorrectCount || 0,
          accuracy: m?.attemptsCount ? m.masteryScore : null,
          avgResponseSec: m?.avgResponseSec || 0,
          status: m?.status || 'NOT_PRACTICED',
          hasSufficientData: (m?.attemptsCount || 0) >= thresholds.minAttempts,
          byType: {
            MCQ: { attempts: m?.mcqAttempts || 0, correct: m?.mcqCorrect || 0 },
            TRUE_FALSE: { attempts: m?.tfAttempts || 0, correct: m?.tfCorrect || 0 },
            SHORT_ANSWER: { attempts: m?.saAttempts || 0, correct: m?.saCorrect || 0 },
          },
          lastPracticedAt: m?.lastPracticedAt || null,
        };
      });

      return {
        chapterId: ch.id,
        chapterNumber: ch.chapterNumber,
        title: ch.title,
        attemptsCount: chAttempts.length,
        correctCount: chCorrect,
        accuracy: chAccuracy,
        byDifficulty,
        strongTopics: topics.filter((t) => t.status === 'STRONG').map((t) => t.title),
        weakTopics: topics.filter((t) => ['WEAK', 'NEEDS_IMPROVEMENT'].includes(t.status)).map((t) => t.title),
        topics,
      };
    })
  );

  const readiness = await getExamReadiness(userId, courseId);

  return {
    course: { id: course.id, title: course.title, code: course.code, description: course.description },
    readiness,
    chapters: chapterPerformance,
    masteryThresholds: thresholds,
  };
}
