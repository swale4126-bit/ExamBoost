import prisma from '../lib/prisma.js';
import { getConfig } from './config.service.js';

export async function getRecommendationsForStudent(userId, courseId = null) {
  const [recThresholds, masteryThresholds] = await Promise.all([
    getConfig('recommendation_thresholds'),
    getConfig('mastery_thresholds'),
  ]);

  const topics = await prisma.topic.findMany({
    where: {
      chapter: {
        isPublished: true,
        course: {
          isPublished: true,
          ...(courseId ? { id: courseId } : {}),
        },
      },
      questionLinks: { some: { question: { status: 'PUBLISHED' } } },
    },
    include: {
      prerequisiteTopic: { select: { id: true, title: true } },
      chapter: {
        select: {
          id: true,
          chapterNumber: true,
          title: true,
          course: { select: { id: true, title: true, code: true } },
        },
      },
      _count: { select: { questionLinks: { where: { question: { status: 'PUBLISHED' } } } } },
    },
  });

  const [masteries, repeatedMistakes, recentAttempts] = await Promise.all([
    prisma.topicMastery.findMany({ where: { userId } }),
    prisma.questionHistory.findMany({
      where: { userId, isResolved: false, incorrectCount: { gte: 1 } },
      include: {
        question: {
          select: {
            difficulty: true,
            cognitiveLevel: true,
            topicLinks: { select: { topicId: true } },
          },
        },
      },
    }),
    prisma.examAttemptQuestion.findMany({
      where: { isAnswered: true, isCorrect: { not: null }, attempt: { userId } },
      orderBy: { answeredAt: 'desc' },
      take: 250,
      select: {
        isCorrect: true,
        question: {
          select: {
            difficulty: true,
            cognitiveLevel: true,
            topicLinks: { select: { topicId: true } },
          },
        },
      },
    }),
  ]);

  const masteryMap = new Map(masteries.map((m) => [m.topicId, m]));

  // Pre-compute repeated mistakes and recent performance per topic
  const topicMistakeCount = new Map();
  for (const rm of repeatedMistakes) {
    for (const tl of rm.question.topicLinks) {
      topicMistakeCount.set(tl.topicId, (topicMistakeCount.get(tl.topicId) || 0) + rm.incorrectCount);
    }
  }

  const topicRecentMap = new Map();
  const topicAnalyticalMap = new Map();
  for (const ra of recentAttempts) {
    for (const tl of ra.question.topicLinks) {
      const arr = topicRecentMap.get(tl.topicId) || [];
      if (arr.length < 6) {
        arr.push(ra.isCorrect ? 1 : 0);
        topicRecentMap.set(tl.topicId, arr);
      }
      if (['ANALYSIS', 'EVALUATION', 'COMPARISON', 'INTEGRATION'].includes(ra.question.cognitiveLevel)) {
        const st = topicAnalyticalMap.get(tl.topicId) || { total: 0, correct: 0 };
        st.total++;
        if (ra.isCorrect) st.correct++;
        topicAnalyticalMap.set(tl.topicId, st);
      }
    }
  }

  const recommendations = [];

  for (const topic of topics) {
    // Skip if prerequisite exists and has not been practiced/mastered yet
    if (topic.prerequisiteTopicId) {
      const prereqMastery = masteryMap.get(topic.prerequisiteTopicId);
      const prereqReady =
        prereqMastery &&
        prereqMastery.attemptsCount >= masteryThresholds.minAttempts &&
        prereqMastery.masteryScore >= recThresholds.conceptualMax;
      if (!prereqReady) {
        continue;
      }
    }

    const m = masteryMap.get(topic.id);
    const attempts = m?.attemptsCount || 0;
    const accuracy = attempts > 0 ? m.masteryScore : 0;
    const mistakes = topicMistakeCount.get(topic.id) || 0;
    const recentArr = topicRecentMap.get(topic.id) || [];
    const recentAcc =
      recentArr.length > 0 ? (recentArr.reduce((s, v) => s + v, 0) / recentArr.length) * 100 : accuracy;

    const analytical = topicAnalyticalMap.get(topic.id);
    const analyticalAcc =
      analytical && analytical.total >= 2 ? (analytical.correct / analytical.total) * 100 : null;

    const daysSinceLast = m?.lastPracticedAt
      ? (Date.now() - new Date(m.lastPracticedAt).getTime()) / 86400000
      : 30;

    // Effective score blends overall accuracy with recent performance and recency
    let effectiveScore = attempts === 0 ? 0 : accuracy * 0.65 + recentAcc * 0.35;
    if (daysSinceLast > 14 && attempts > 0) effectiveScore -= 5;

    let tier = 'Foundational Revision';
    let recommendedTypes = ['MCQ', 'TRUE_FALSE'];
    let suggestedCount = 8;
    let priorityScore = 50;
    let reason = '';

    if (attempts === 0) {
      tier = 'Start Practicing';
      recommendedTypes = ['MCQ', 'TRUE_FALSE'];
      suggestedCount = Math.min(8, topic._count.questionLinks);
      priorityScore = 65;
      reason = 'You have not practiced this topic yet. Build foundational understanding first.';
    } else if (effectiveScore < recThresholds.foundationalMax) {
      tier = 'Foundational Revision';
      recommendedTypes = ['MCQ', 'TRUE_FALSE', 'SHORT_ANSWER'];
      suggestedCount = Math.min(10, topic._count.questionLinks);
      priorityScore = 100 - effectiveScore + mistakes * 4;
      reason =
        mistakes > 0
          ? `Low accuracy (${Math.round(accuracy)}%) with ${mistakes} repeated mistake(s).`
          : `Low accuracy (${Math.round(accuracy)}%) across ${attempts} attempts — foundational revision recommended.`;
    } else if (effectiveScore < recThresholds.conceptualMax) {
      tier = 'Conceptual Practice';
      recommendedTypes = ['MCQ', 'TRUE_FALSE', 'SHORT_ANSWER'];
      suggestedCount = Math.min(10, topic._count.questionLinks);
      priorityScore = 85 - effectiveScore + mistakes * 3;
      reason = `Accuracy is ${Math.round(accuracy)}% (${attempts} attempts). Strengthen core conceptual distinctions.`;
    } else if (effectiveScore < recThresholds.applicationMax) {
      tier = 'Application & Analytical Practice';
      recommendedTypes = ['MCQ', 'SHORT_ANSWER'];
      suggestedCount = Math.min(8, topic._count.questionLinks);
      priorityScore = 70 - effectiveScore + (analyticalAcc !== null && analyticalAcc < 65 ? 15 : 0);
      reason =
        analyticalAcc !== null && analyticalAcc < 65
          ? `Overall accuracy is ${Math.round(accuracy)}%, but analytical questions are at ${Math.round(analyticalAcc)}%.`
          : `Good progress (${Math.round(accuracy)}%). Move to application and analytical questions.`;
    } else if (effectiveScore < recThresholds.advancedMax) {
      tier = 'Advanced Practice';
      recommendedTypes = ['MCQ', 'SHORT_ANSWER'];
      suggestedCount = Math.min(8, topic._count.questionLinks);
      priorityScore = 40 + (daysSinceLast > 10 ? 15 : 0);
      reason =
        daysSinceLast > 10
          ? `Strong accuracy (${Math.round(accuracy)}%), not practiced in ${Math.round(daysSinceLast)} days.`
          : `Strong accuracy (${Math.round(accuracy)}%). Challenge yourself with harder questions.`;
    } else {
      tier = 'Integrated Examination Challenge';
      recommendedTypes = ['ALL'];
      suggestedCount = Math.min(10, topic._count.questionLinks);
      priorityScore = 20;
      reason = `High mastery (${Math.round(accuracy)}%). Ready for integrated and cross-chapter challenges.`;
    }

    // Check question type gaps
    if (m && m.saAttempts === 0 && attempts >= 3) {
      if (!recommendedTypes.includes('SHORT_ANSWER') && !recommendedTypes.includes('ALL')) {
        recommendedTypes.push('SHORT_ANSWER');
      }
    }

    recommendations.push({
      topicId: topic.id,
      topicTitle: topic.title,
      chapterId: topic.chapter.id,
      chapterNumber: topic.chapter.chapterNumber,
      chapterTitle: topic.chapter.title,
      courseId: topic.chapter.course.id,
      courseTitle: topic.chapter.course.title,
      availableQuestions: topic._count.questionLinks,
      attemptsCount: attempts,
      currentAccuracy: attempts > 0 ? Math.round(accuracy) : null,
      recentAccuracy: recentArr.length > 0 ? Math.round(recentAcc) : null,
      repeatedMistakes: mistakes,
      daysSinceLastPracticed: attempts > 0 ? Math.round(daysSinceLast) : null,
      tier,
      reason,
      recommendedTypes,
      suggestedCount: Math.max(1, suggestedCount),
      priorityScore: Math.round(priorityScore * 10) / 10,
      startPracticePayload: {
        mode: effectiveScore >= recThresholds.advancedMax ? 'INTER_TOPIC' : 'TOPIC_PRACTICE',
        courseId: topic.chapter.course.id,
        chapterId: topic.chapter.id,
        topicId: topic.id,
        questionTypes: recommendedTypes,
        limit: Math.max(1, suggestedCount),
      },
    });
  }

  recommendations.sort((a, b) => b.priorityScore - a.priorityScore);
  return recommendations.slice(0, 8).map((r, idx) => ({ priority: idx + 1, ...r }));
}
