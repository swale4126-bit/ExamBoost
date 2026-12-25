import prisma from '../lib/prisma.js';
import { getConfig } from './config.service.js';

export async function awardXp({ userId, amount, reason, referenceKey }) {
  if (!amount || amount <= 0) return { awarded: false, xp: null };
  const settings = await getConfig('gamification_settings');
  const xpPerLevel = settings.xpPerLevel || 250;

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.xPTransaction.create({
        data: { userId, amount, reason, referenceKey },
      });

      const user = await tx.user.findUnique({ where: { id: userId }, select: { xp: true } });
      const newXp = (user?.xp || 0) + amount;
      const newLevel = Math.floor(newXp / xpPerLevel) + 1;

      const updated = await tx.user.update({
        where: { id: userId },
        data: { xp: newXp, level: newLevel },
        select: { xp: true, level: true },
      });
      return updated;
    });
    return { awarded: true, amount, ...result };
  } catch (err) {
    // P2002 = duplicate referenceKey -> prevent XP farming on repeated same question/exam
    if (err?.code === 'P2002') {
      return { awarded: false, duplicate: true };
    }
    throw err;
  }
}

export async function updateDailyStreak(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { currentStreak: true, longestStreak: true, lastActiveDate: true },
  });
  if (!user) return null;

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const lastStr = user.lastActiveDate ? user.lastActiveDate.toISOString().slice(0, 10) : null;

  if (lastStr === todayStr) {
    return user;
  }

  const yesterday = new Date(today.getTime() - 86400000).toISOString().slice(0, 10);
  const newStreak = lastStr === yesterday ? user.currentStreak + 1 : 1;
  const longestStreak = Math.max(user.longestStreak, newStreak);

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      currentStreak: newStreak,
      longestStreak,
      lastActiveDate: today,
    },
    select: { currentStreak: true, longestStreak: true, lastActiveDate: true },
  });

  const settings = await getConfig('gamification_settings');
  await awardXp({
    userId,
    amount: settings.xpStreakDailyBonus || 15,
    reason: `Daily study streak (${newStreak} day${newStreak > 1 ? 's' : ''})`,
    referenceKey: `streak:${userId}:${todayStr}`,
  });

  return updated;
}

export async function evaluateAndAwardAchievements(userId) {
  const [user, achievements, existing, answeredCount, correctCount, resolvedCount, completedExams, masteredTopics, exploredChapters] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { currentStreak: true, longestStreak: true, xp: true, level: true },
      }),
      prisma.achievement.findMany(),
      prisma.userAchievement.findMany({
        where: { userId },
        select: { achievementId: true },
      }),
      prisma.examAttemptQuestion.count({ where: { isAnswered: true, attempt: { userId } } }),
      prisma.examAttemptQuestion.count({ where: { isAnswered: true, isCorrect: true, attempt: { userId } } }),
      prisma.questionHistory.count({ where: { userId, isResolved: true } }),
      prisma.examAttempt.findMany({
        where: { userId, status: { in: ['SUBMITTED', 'EXPIRED'] } },
        select: { mode: true, percentage: true, timeTakenSec: true, totalQuestions: true },
      }),
      prisma.topicMastery.count({ where: { userId, status: 'STRONG' } }),
      prisma.examAttemptQuestion.findMany({
        where: { isAnswered: true, attempt: { userId } },
        select: { question: { select: { primaryChapterId: true } } },
        distinct: ['questionId'],
      }),
    ]);

  const earnedSet = new Set(existing.map((e) => e.achievementId));
  const distinctChapters = new Set(
    exploredChapters.map((x) => x.question.primaryChapterId).filter(Boolean)
  ).size;

  const accuracy = answeredCount > 0 ? (correctCount / answeredCount) * 100 : 0;
  const newlyEarned = [];

  for (const ach of achievements) {
    if (earnedSet.has(ach.id)) continue;

    let qualifies = false;
    switch (ach.code) {
      case 'FIRST_STEPS':
        qualifies = answeredCount >= 5;
        break;
      case 'CONCEPT_MASTER':
        qualifies = masteredTopics >= 3;
        break;
      case 'ACCURACY_CHAMPION':
        qualifies = answeredCount >= 25 && accuracy >= 80;
        break;
      case 'SPEED_THINKER':
        qualifies = completedExams.some(
          (e) => e.mode === 'QUICK_CHALLENGE' && e.percentage >= 80 && e.timeTakenSec <= 120
        );
        break;
      case 'SEVEN_DAY_STREAK':
        qualifies = (user?.longestStreak || 0) >= 7;
        break;
      case 'CHAPTER_EXPLORER':
        qualifies = distinctChapters >= 3;
        break;
      case 'EXAM_CHAMPION':
        qualifies = completedExams.some((e) => e.mode === 'MOCK_EXAM' && e.percentage >= 85);
        break;
      case 'CONSISTENCY_AWARD':
        qualifies = completedExams.length >= 5;
        break;
      case 'COMEBACK_LEARNER':
        qualifies = resolvedCount >= 5;
        break;
      case 'BRAIN_DETECTIVE':
        qualifies = completedExams.some((e) => e.mode === 'BRAIN_DETECTIVE' && e.percentage >= 70);
        break;
      case 'CONCEPT_MATCHER':
        qualifies = completedExams.some((e) => e.mode === 'MATCH_CONCEPTS' && e.percentage >= 75);
        break;
      case 'BOSS_SLAYER':
        qualifies = completedExams.some((e) => e.mode === 'BOSS_BATTLE' && e.percentage >= 70);
        break;
      case 'QUIZ_RUSH_PRO':
        qualifies = completedExams.some((e) => e.mode === 'QUIZ_RUSH' && e.percentage >= 80);
        break;
      default:
        break;
    }

    if (qualifies) {
      await prisma.userAchievement.create({
        data: { userId, achievementId: ach.id },
      });
      await awardXp({
        userId,
        amount: ach.xpReward,
        reason: `Achievement unlocked: ${ach.name}`,
        referenceKey: `achievement:${userId}:${ach.code}`,
      });
      newlyEarned.push(ach);
    }
  }

  return newlyEarned;
}

export async function getGamificationProfile(userId) {
  const settings = await getConfig('gamification_settings');
  const xpPerLevel = settings.xpPerLevel || 250;

  const [user, allAchievements, userAchievements, recentXp, leaderboard] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, xp: true, level: true, currentStreak: true, longestStreak: true },
    }),
    prisma.achievement.findMany({ orderBy: { xpReward: 'asc' } }),
    prisma.userAchievement.findMany({ where: { userId }, include: { achievement: true } }),
    prisma.xPTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
    prisma.user.findMany({
      where: { role: 'STUDENT', isActive: true },
      orderBy: [{ xp: 'desc' }, { longestStreak: 'desc' }],
      take: 20,
      select: { id: true, fullName: true, xp: true, level: true, currentStreak: true },
    }),
  ]);

  const earnedMap = new Map(userAchievements.map((ua) => [ua.achievementId, ua.earnedAt]));
  const currentLevelFloor = ((user?.level || 1) - 1) * xpPerLevel;
  const nextLevelXp = (user?.level || 1) * xpPerLevel;

  return {
    user: {
      ...user,
      xpIntoLevel: (user?.xp || 0) - currentLevelFloor,
      xpNeededForNextLevel: xpPerLevel,
      nextLevelXp,
    },
    achievements: allAchievements.map((a) => ({
      ...a,
      earned: earnedMap.has(a.id),
      earnedAt: earnedMap.get(a.id) || null,
    })),
    recentXp,
    leaderboard: leaderboard.map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
      isCurrentUser: entry.id === userId,
    })),
  };
}
