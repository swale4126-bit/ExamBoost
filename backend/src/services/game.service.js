import prisma from '../lib/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  finalizeExamAttempt,
  getAttemptDetails,
  submitQuestionAnswer,
} from './exam.service.js';
import { awardXp, evaluateAndAwardAchievements, updateDailyStreak } from './gamification.service.js';
import { getConfig } from './config.service.js';

export const BOSS_LEVELS = [
  {
    level: 1,
    code: 'UNDERSTANDING',
    title: 'Level 1: Understanding',
    subtitle: 'Core definitions, principles, and foundational distinctions',
    minPrevAccuracy: 0,
    bossTitle: 'Gatekeeper of Foundations',
  },
  {
    level: 2,
    code: 'APPLICATION',
    title: 'Level 2: Application',
    subtitle: 'Apply concepts directly to new realistic academic cases',
    minPrevAccuracy: 60,
    bossTitle: 'Tactician of Contexts',
  },
  {
    level: 3,
    code: 'ANALYSIS',
    title: 'Level 3: Analysis & Evaluation',
    subtitle: 'Compare, dissect arguments, and diagnose errors deeply',
    minPrevAccuracy: 65,
    bossTitle: 'Arbiter of Reasoning',
  },
  {
    level: 4,
    code: 'INTEGRATION',
    title: 'Final Boss: Integrated Synthesis',
    subtitle: 'Multi-concept & cross-chapter conceptual mastery trial',
    minPrevAccuracy: 70,
    bossTitle: 'Grand Conceptual Sovereign',
  },
];

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildScopeQuestionWhere({ courseId, chapterId, topicId, autoGradableOnly = false }) {
  return {
    status: 'PUBLISHED',
    ...(courseId ? { courseId } : {}),
    ...(autoGradableOnly ? { questionType: { in: ['MCQ', 'TRUE_FALSE'] } } : {}),
    ...(topicId
      ? { topicLinks: { some: { topicId } }, isCrossChapter: false }
      : chapterId
      ? {
          OR: [{ primaryChapterId: chapterId }, { chapterLinks: { some: { chapterId } } }],
        }
      : {}),
  };
}

/**
 * Extract verified, non-invented matching pairs strictly from imported RevisionNotes
 * (definitions & comparison tables) and, if needed, published Question concepts/options.
 */
async function extractVerifiedMatchPairs({ courseId, chapterId, topicId }) {
  const revNotes = await prisma.revisionNote.findMany({
    where: {
      isPublished: true,
      courseId,
      ...(topicId ? { topicId } : chapterId ? { chapterId } : {}),
    },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, title: true, blocks: true, chapter: { select: { chapterNumber: true, title: true } } },
  });

  const pairs = [];
  const seenLeft = new Set();

  const pushPair = (left, right, category, explanation, sourceTitle) => {
    const l = String(left || '').replace(/\s+/g, ' ').trim();
    const r = String(right || '').replace(/\s+/g, ' ').trim();
    if (!l || !r || l.length < 3 || r.length < 8) return;
    if (l.length > 90 || r.length > 210) return;
    const key = l.toLowerCase();
    if (seenLeft.has(key)) return;
    seenLeft.add(key);
    pairs.push({
      id: `pair_${pairs.length + 1}`,
      left: l,
      right: r,
      category,
      explanation: explanation || `${l}: ${r}`,
      sourceTitle,
    });
  };

  // 1. Verified pairs from RevisionNote tables and definition/example blocks
  for (const rn of revNotes) {
    const blocks = Array.isArray(rn.blocks) ? rn.blocks : [];
    for (const blk of blocks) {
      if (blk.type === 'table' && Array.isArray(blk.headers) && Array.isArray(blk.rows)) {
        const headers = blk.headers;
        if (headers.length >= 2 && headers.length <= 3) {
          const leftHeader = headers[0];
          const rightHeader = headers[1];
          // Skip purely numeric tables
          if (/quantity|workers|stage|tp\b|mp\b|ap\b|question numbers/i.test(leftHeader)) continue;
          for (const row of blk.rows) {
            if (!Array.isArray(row) || row.length < 2) continue;
            const left = row[0];
            const right = headers.length === 3 && row[2] ? `${row[1]} (e.g. ${row[2]})` : row[1];
            pushPair(
              left,
              right,
              `${leftHeader} → ${rightHeader}`,
              `${left}: ${row[1]}${row[2] ? ` — ${row[2]}` : ''}`,
              rn.title
            );
          }
        }
      } else if (blk.type === 'definition' && blk.content) {
        const content = String(blk.content);
        // Extract leading "Term is ..." or "Term: ..."
        const m = content.match(/^([A-Z][A-Za-z0-9\s\-()\/']{2,55}?)\s+(?:is|refers to|means|involves|describes|concerns)\s+(.+)$/);
        if (m) {
          pushPair(
            m[1].trim(),
            m[2].trim(),
            'Concept → Definition',
            content,
            rn.title
          );
        }
      }
    }
  }

  // 2. Fallback to verified MCQ conceptual pairs in the exact same Course/Chapter/Topic
  // (e.g. Economics Ch.3, Logic Ch.6, or Geography Ch.1-2 where revision tables aren't present)
  if (pairs.length < 15) {
    const mcqs = await prisma.question.findMany({
      where: buildScopeQuestionWhere({ courseId, chapterId, topicId, autoGradableOnly: true }),
      include: { options: true },
      take: 40,
    });
    for (const q of mcqs) {
      if (pairs.length >= 24) break;
      if (q.questionType === 'MCQ') {
        const correctOpt = q.options.find((o) => o.isCorrect);
        if (!correctOpt || correctOpt.text.length > 180) continue;
        const leftLabel = q.keyConcept || q.title || q.prompt.split('?')[0].slice(0, 85);
        if (leftLabel && !seenLeft.has(leftLabel.toLowerCase())) {
          pushPair(
            leftLabel,
            correctOpt.text,
            'Concept / Question → Verified Answer',
            q.explanation,
            q.sourceRef || 'Question Bank'
          );
        }
      }
    }
  }

  return pairs;
}

export async function getBossBattleLevelsForScope(userId, { courseId, chapterId, topicId }) {
  const attempts = await prisma.examAttempt.findMany({
    where: {
      userId,
      courseId,
      mode: 'BOSS_BATTLE',
      status: { in: ['SUBMITTED', 'EXPIRED'] },
    },
    select: { percentage: true, metadata: true },
  });

  const allScopeQs = await prisma.question.findMany({
    where: buildScopeQuestionWhere({ courseId, chapterId, topicId, autoGradableOnly: true }),
    select: { id: true, cognitiveLevel: true, difficulty: true, isIntegrated: true, isCrossChapter: true },
  });

  const levels = [];
  let prevUnlocked = true;
  let prevAccuracy = 100;

  for (const lvl of BOSS_LEVELS) {
    const lvlAttempts = attempts.filter((a) => a.metadata?.bossLevel === lvl.level);
    const bestScore = lvlAttempts.length > 0 ? Math.max(...lvlAttempts.map((a) => a.percentage)) : null;
    const unlocked = lvl.level === 1 || (prevUnlocked && prevAccuracy >= lvl.minPrevAccuracy);

    let bucketCount = 0;
    if (lvl.level === 1) bucketCount = allScopeQs.filter((q) => q.cognitiveLevel === 'UNDERSTANDING').length;
    else if (lvl.level === 2) bucketCount = allScopeQs.filter((q) => q.cognitiveLevel === 'APPLICATION').length;
    else if (lvl.level === 3)
      bucketCount = allScopeQs.filter((q) => ['ANALYSIS', 'COMPARISON', 'EVALUATION'].includes(q.cognitiveLevel)).length;
    else bucketCount = allScopeQs.filter((q) => q.cognitiveLevel === 'INTEGRATION' || q.isIntegrated || q.isCrossChapter || q.difficulty === 'HARD' || q.difficulty === 'ADVANCED').length;

    levels.push({
      ...lvl,
      unlocked,
      attemptsCount: lvlAttempts.length,
      bestScore: bestScore !== null ? Math.round(bestScore) : null,
      passed: bestScore !== null && bestScore >= lvl.minPrevAccuracy,
      availableQuestions: bucketCount > 0 ? bucketCount : allScopeQs.length,
    });

    prevUnlocked = unlocked;
    prevAccuracy = bestScore ?? 0;
  }

  return levels;
}

export async function getGameCatalog(userId, { courseId, chapterId, topicId }) {
  const courses = await prisma.course.findMany({
    where: { isPublished: true, questions: { some: { status: 'PUBLISHED' } } },
    orderBy: { sortOrder: 'asc' },
    select: {
      id: true,
      title: true,
      code: true,
      color: true,
      chapters: {
        where: { isPublished: true },
        orderBy: { chapterNumber: 'asc' },
        select: {
          id: true,
          chapterNumber: true,
          title: true,
          _count: { select: { questionLinks: { where: { question: { status: 'PUBLISHED' } } } } },
          topics: {
            orderBy: { sortOrder: 'asc' },
            select: {
              id: true,
              title: true,
              _count: { select: { questionLinks: { where: { question: { status: 'PUBLISHED' } } } } },
            },
          },
        },
      },
    },
  });

  const activeCourseId = courseId && courses.some((c) => c.id === courseId) ? courseId : courses[0]?.id || null;
  const activeCourse = courses.find((c) => c.id === activeCourseId) || null;
  const validChapterId =
    chapterId && activeCourse?.chapters.some((ch) => ch.id === chapterId) ? chapterId : null;
  const activeChapter = activeCourse?.chapters.find((ch) => ch.id === validChapterId) || null;
  const validTopicId =
    topicId && activeChapter?.topics.some((t) => t.id === topicId) ? topicId : null;

  let availability = {
    brainDetective: { available: false, availableCount: 0, requiresMin: 3 },
    quizRush: { available: false, availableCount: 0, supports5: false, supports10: false },
    matchConcepts: { available: false, availablePairsCount: 0, roundsAvailable: 0 },
    bossBattle: { available: false, levels: [] },
  };

  if (activeCourseId) {
    const scopeWhere = buildScopeQuestionWhere({
      courseId: activeCourseId,
      chapterId: validChapterId,
      topicId: validTopicId,
      autoGradableOnly: true,
    });
    const [autoCount, allCount, matchPairs, bossLevels] = await Promise.all([
      prisma.question.count({ where: scopeWhere }),
      prisma.question.count({
        where: buildScopeQuestionWhere({
          courseId: activeCourseId,
          chapterId: validChapterId,
          topicId: validTopicId,
          autoGradableOnly: false,
        }),
      }),
      extractVerifiedMatchPairs({
        courseId: activeCourseId,
        chapterId: validChapterId,
        topicId: validTopicId,
      }),
      getBossBattleLevelsForScope(userId, {
        courseId: activeCourseId,
        chapterId: validChapterId,
        topicId: validTopicId,
      }),
    ]);

    availability = {
      brainDetective: {
        available: autoCount >= 3,
        availableCount: autoCount,
        requiresMin: 3,
      },
      quizRush: {
        available: autoCount >= 5,
        availableCount: autoCount,
        supports5: autoCount >= 5,
        supports10: autoCount >= 10,
      },
      matchConcepts: {
        available: matchPairs.length >= 4,
        availablePairsCount: matchPairs.length,
        roundsAvailable: Math.min(3, Math.max(1, Math.floor(matchPairs.length / 4))),
      },
      bossBattle: {
        available: autoCount >= 4,
        totalQuestionsInScope: allCount,
        levels: bossLevels,
      },
    };
  }

  const gameHistory = await prisma.examAttempt.findMany({
    where: {
      userId,
      mode: { in: ['BRAIN_DETECTIVE', 'QUIZ_RUSH', 'MATCH_CONCEPTS', 'BOSS_BATTLE'] },
      status: { in: ['SUBMITTED', 'EXPIRED'] },
    },
    orderBy: { submittedAt: 'desc' },
    take: 10,
    include: { course: { select: { id: true, title: true, code: true } } },
  });

  return {
    courses,
    selectedScope: {
      courseId: activeCourseId,
      chapterId: validChapterId,
      topicId: validTopicId,
    },
    availability,
    gameHistory,
  };
}

// ============================================================================
// GAME 1: BRAIN DETECTIVE
// ============================================================================
export async function startBrainDetective(userId, { courseId, chapterId, topicId }) {
  if (!courseId) throw new AppError('courseId is required');

  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, title: true } });
  if (!course) throw new AppError('Course not found', 404);

  const candidates = await prisma.question.findMany({
    where: buildScopeQuestionWhere({ courseId, chapterId, topicId, autoGradableOnly: true }),
    include: {
      options: { orderBy: { sortOrder: 'asc' } },
      topicLinks: { include: { topic: { select: { title: true } } } },
    },
  });

  if (candidates.length < 3) {
    throw new AppError('At least 3 questions are needed in this scope for Brain Detective.', 400);
  }

  // Prefer analytical / application / scenario questions for later clues & final mystery challenge
  const lower = shuffleArray(candidates.filter((q) => ['UNDERSTANDING', 'APPLICATION'].includes(q.cognitiveLevel)));
  const higher = shuffleArray(
    candidates.filter((q) => ['ANALYSIS', 'COMPARISON', 'EVALUATION', 'INTEGRATION'].includes(q.cognitiveLevel))
  );
  const combined = [...lower, ...higher];
  const count = Math.min(5, candidates.length);

  // Pick 3..4 lead-up clues from lower/mixed and reserve hardest higher question for final verdict!
  const chosen = [];
  for (const q of combined) {
    if (chosen.length < count - 1 && !chosen.some((x) => x.id === q.id)) chosen.push(q);
  }
  const finalChallenge =
    higher.find((q) => !chosen.some((x) => x.id === q.id)) ||
    candidates.find((q) => !chosen.some((x) => x.id === q.id));
  if (finalChallenge) chosen.push(finalChallenge);

  const chapterObj = chapterId
    ? await prisma.chapter.findUnique({ where: { id: chapterId }, select: { chapterNumber: true, title: true } })
    : null;
  const topicObj = topicId
    ? await prisma.topic.findUnique({ where: { id: topicId }, select: { title: true } })
    : null;

  const scopeLabel = topicObj?.title || (chapterObj ? `Chapter ${chapterObj.chapterNumber}: ${chapterObj.title}` : course.title);
  const caseBrief = `Investigate real conceptual scenarios in "${scopeLabel}". Answer each inquiry accurately to unlock verified evidence clues, then crack the final case challenge!`;

  const attempt = await prisma.examAttempt.create({
    data: {
      userId,
      courseId,
      mode: 'BRAIN_DETECTIVE',
      title: `Brain Detective: ${scopeLabel}`,
      status: 'IN_PROGRESS',
      totalQuestions: chosen.length,
      totalMarks: chosen.reduce((s, q) => s + (q.marks || 1), 0),
      metadata: {
        caseTitle: `Case File: ${scopeLabel}`,
        caseBrief,
        unlockedClues: [],
        topicId: topicId || null,
        chapterId: chapterId || null,
      },
      questions: {
        create: chosen.map((q, idx) => ({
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

// ============================================================================
// GAME 2: QUIZ RUSH
// ============================================================================
export async function startQuizRush(userId, { courseId, chapterId, topicId, limit = 5 }) {
  if (!courseId) throw new AppError('courseId is required');
  const targetCount = Number(limit) === 10 ? 10 : 5;

  const candidates = await prisma.question.findMany({
    where: buildScopeQuestionWhere({ courseId, chapterId, topicId, autoGradableOnly: true }),
    select: { id: true, marks: true },
  });

  if (candidates.length < 5) {
    throw new AppError('Quiz Rush needs at least 5 auto-gradable questions in this scope.', 400);
  }

  const chosen = shuffleArray(candidates).slice(0, Math.min(targetCount, candidates.length));
  // Generous timer prioritizing understanding over frantic speed (36s per question)
  const durationLimitSec = chosen.length * 36;
  const now = new Date();

  const attempt = await prisma.examAttempt.create({
    data: {
      userId,
      courseId,
      mode: 'QUIZ_RUSH',
      title: `Quiz Rush (${chosen.length} Questions)`,
      status: 'IN_PROGRESS',
      totalQuestions: chosen.length,
      totalMarks: chosen.reduce((s, q) => s + (q.marks || 1), 0),
      durationLimitSec,
      expiresAt: new Date(now.getTime() + durationLimitSec * 1000),
      metadata: {
        chapterId: chapterId || null,
        topicId: topicId || null,
        bestStreak: 0,
        rushScore: 0,
      },
      questions: {
        create: chosen.map((q, idx) => ({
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

// ============================================================================
// GAME 3: MATCH THE CONCEPTS
// ============================================================================
export async function startMatchConcepts(userId, { courseId, chapterId, topicId }) {
  if (!courseId) throw new AppError('courseId is required');
  const allPairs = await extractVerifiedMatchPairs({ courseId, chapterId, topicId });
  if (allPairs.length < 4) {
    throw new AppError('Not enough verified concept pairs found for this selection.', 400);
  }

  const shuffled = shuffleArray(allPairs);
  const rounds = [];
  // Build up to 3 rounds of 4, 5, 6 pairs based on verified pair count
  const sizes = shuffled.length >= 15 ? [4, 5, 6] : shuffled.length >= 9 ? [4, 5] : [Math.min(6, shuffled.length)];
  let cursor = 0;
  for (let rIdx = 0; rIdx < sizes.length; rIdx++) {
    const slice = shuffled.slice(cursor, cursor + sizes[rIdx]);
    cursor += sizes[rIdx];
    if (slice.length < 3) break;
    rounds.push({
      roundIndex: rIdx,
      difficultyLabel: rIdx === 0 ? 'Foundations' : rIdx === 1 ? 'Intermediate' : 'Conceptual Mastery',
      pairs: slice,
      completed: false,
      score: 0,
      accuracy: 0,
    });
  }

  const totalPairsCount = rounds.reduce((s, r) => s + r.pairs.length, 0);
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { title: true } });

  const attempt = await prisma.examAttempt.create({
    data: {
      userId,
      courseId,
      mode: 'MATCH_CONCEPTS',
      title: `Match the Concepts — ${course?.title || 'Course'}`,
      status: 'IN_PROGRESS',
      totalQuestions: totalPairsCount,
      totalMarks: totalPairsCount,
      metadata: {
        chapterId: chapterId || null,
        topicId: topicId || null,
        rounds,
        currentRound: 0,
        totalPoints: 0,
      },
    },
  });

  await updateDailyStreak(userId);
  return serializeMatchAttempt(attempt);
}

function serializeMatchAttempt(attempt) {
  const meta = attempt.metadata || {};
  const rounds = meta.rounds || [];
  const isCompleted = attempt.status === 'SUBMITTED' || attempt.status === 'EXPIRED';

  return {
    attempt: {
      id: attempt.id,
      title: attempt.title,
      mode: attempt.mode,
      status: attempt.status,
      courseId: attempt.courseId,
      totalQuestions: attempt.totalQuestions,
      correctCount: attempt.correctCount,
      incorrectCount: attempt.incorrectCount,
      percentage: Math.round((attempt.percentage || 0) * 10) / 10,
      totalPoints: meta.totalPoints || 0,
      currentRound: meta.currentRound || 0,
      totalRounds: rounds.length,
    },
    rounds: rounds.map((r) => ({
      roundIndex: r.roundIndex,
      difficultyLabel: r.difficultyLabel,
      completed: Boolean(r.completed),
      score: r.score || 0,
      accuracy: r.accuracy || 0,
      leftCards: r.pairs.map((p) => ({ id: p.id, text: p.left, category: p.category })),
      rightCards: shuffleArray(r.pairs).map((p) => ({ id: p.id, text: p.right })),
      // Only reveal verified explanations & true pairings AFTER round completion
      resolvedPairs: r.completed || isCompleted ? r.pairs : null,
    })),
  };
}

export async function checkMatchRound(userId, attemptId, { roundIndex, submissions, mistakesCount = 0 }) {
  const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt || attempt.userId !== userId || attempt.mode !== 'MATCH_CONCEPTS') {
    throw new AppError('Match the Concepts session not found', 404);
  }
  if (attempt.status !== 'IN_PROGRESS') {
    throw new AppError('This game session is already finished', 400);
  }

  const meta = attempt.metadata || {};
  const rounds = [...(meta.rounds || [])];
  const round = rounds[roundIndex];
  if (!round) throw new AppError('Invalid round index', 400);
  if (round.completed) throw new AppError('Round already submitted', 409);

  const subMap = new Map((submissions || []).map((s) => [s.leftId, s.rightId]));
  let correctHits = 0;
  for (const p of round.pairs) {
    if (subMap.get(p.id) === p.id) correctHits++;
  }

  const totalAttemptsInRound = round.pairs.length + Math.max(0, Number(mistakesCount || 0));
  const roundAccuracy = Math.round((correctHits / Math.max(1, totalAttemptsInRound)) * 100);
  const roundPoints = correctHits * 15;

  rounds[roundIndex] = {
    ...round,
    completed: true,
    score: roundPoints,
    accuracy: roundAccuracy,
    correctHits,
    mistakesCount: Math.max(0, Number(mistakesCount || 0)),
  };

  const allCompleted = rounds.every((r) => r.completed);
  const totalCorrect = rounds.reduce((s, r) => s + (r.correctHits || 0), 0);
  const totalMistakes = rounds.reduce((s, r) => s + (r.mistakesCount || 0), 0);
  const totalPoints = rounds.reduce((s, r) => s + (r.score || 0), 0);
  const overallAccuracy =
    totalCorrect + totalMistakes > 0
      ? Math.round((totalCorrect / (totalCorrect + totalMistakes)) * 1000) / 10
      : 100;

  const updated = await prisma.examAttempt.update({
    where: { id: attempt.id },
    data: {
      metadata: {
        ...meta,
        rounds,
        currentRound: Math.min(rounds.length - 1, roundIndex + 1),
        totalPoints,
      },
      correctCount: totalCorrect,
      incorrectCount: totalMistakes,
      earnedMarks: totalCorrect,
      percentage: overallAccuracy,
      ...(allCompleted
        ? {
            status: 'SUBMITTED',
            submittedAt: new Date(),
            timeTakenSec: Math.max(1, Math.round((Date.now() - new Date(attempt.startedAt).getTime()) / 1000)),
          }
        : {}),
    },
  });

  let xpResult = null;
  let newAchievements = [];
  if (allCompleted) {
    const settings = await getConfig('gamification_settings');
    const xpAmount = Math.round((settings.xpPerCorrect || 10) * Math.max(2, totalCorrect / 2) * (overallAccuracy / 100));
    xpResult = await awardXp({
      userId,
      amount: Math.max(15, xpAmount),
      reason: `Completed Match the Concepts (${overallAccuracy}%)`,
      referenceKey: `match_complete:${attempt.id}`,
    });
    newAchievements = await evaluateAndAwardAchievements(userId);
  }

  return {
    roundResult: {
      roundIndex,
      correctHits,
      mistakesCount: Math.max(0, Number(mistakesCount || 0)),
      roundPoints,
      roundAccuracy,
      explanations: round.pairs.map((p) => ({
        id: p.id,
        left: p.left,
        right: p.right,
        category: p.category,
        explanation: p.explanation,
        sourceTitle: p.sourceTitle,
      })),
    },
    allCompleted,
    xpAwarded: xpResult?.awarded ? xpResult.amount : 0,
    newAchievements,
    session: serializeMatchAttempt(updated),
  };
}

// ============================================================================
// GAME 4: BOSS BATTLE
// ============================================================================
export async function startBossBattle(userId, { courseId, chapterId, topicId, level = 1 }) {
  if (!courseId) throw new AppError('courseId is required');
  const levels = await getBossBattleLevelsForScope(userId, { courseId, chapterId, topicId });
  const targetLvl = levels.find((l) => l.level === Number(level));
  if (!targetLvl) throw new AppError('Invalid Boss Battle level', 400);
  if (!targetLvl.unlocked) {
    throw new AppError(
      `Level ${targetLvl.level} is locked. Score at least ${targetLvl.minPrevAccuracy}% on Level ${targetLvl.level - 1} first.`,
      403
    );
  }

  const scopeQs = await prisma.question.findMany({
    where: buildScopeQuestionWhere({ courseId, chapterId, topicId, autoGradableOnly: true }),
    select: { id: true, cognitiveLevel: true, difficulty: true, isIntegrated: true, isCrossChapter: true, marks: true },
  });

  if (scopeQs.length < 4) {
    throw new AppError('Boss Battle needs at least 4 auto-gradable questions in this selection.', 400);
  }

  let primaryBucket = [];
  if (targetLvl.level === 1) {
    primaryBucket = scopeQs.filter((q) => q.cognitiveLevel === 'UNDERSTANDING');
  } else if (targetLvl.level === 2) {
    primaryBucket = scopeQs.filter((q) => q.cognitiveLevel === 'APPLICATION');
  } else if (targetLvl.level === 3) {
    primaryBucket = scopeQs.filter((q) => ['ANALYSIS', 'COMPARISON', 'EVALUATION'].includes(q.cognitiveLevel));
  } else {
    primaryBucket = scopeQs.filter(
      (q) => q.cognitiveLevel === 'INTEGRATION' || q.isIntegrated || q.isCrossChapter || q.difficulty === 'ADVANCED'
    );
  }

  // Fill up to 6..8 questions using exact cognitive bucket first, then remaining scope questions
  const chosenPool = [...shuffleArray(primaryBucket)];
  for (const q of shuffleArray(scopeQs)) {
    if (chosenPool.length >= 6) break;
    if (!chosenPool.some((x) => x.id === q.id)) chosenPool.push(q);
  }
  const chosen = chosenPool.slice(0, Math.min(8, chosenPool.length));

  const bossMaxHp = chosen.length * 25;
  const attempt = await prisma.examAttempt.create({
    data: {
      userId,
      courseId,
      mode: 'BOSS_BATTLE',
      title: `Boss Battle — ${targetLvl.title}`,
      status: 'IN_PROGRESS',
      totalQuestions: chosen.length,
      totalMarks: chosen.reduce((s, q) => s + (q.marks || 1), 0),
      metadata: {
        bossLevel: targetLvl.level,
        bossTitle: targetLvl.bossTitle,
        levelTitle: targetLvl.title,
        bossMaxHp,
        bossHp: bossMaxHp,
        playerMaxHp: 100,
        playerHp: 100,
        chapterId: chapterId || null,
        topicId: topicId || null,
      },
      questions: {
        create: chosen.map((q, idx) => ({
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

export async function submitGameQuestionAnswer(userId, attemptId, payload) {
  const res = await submitQuestionAnswer(attemptId, userId, payload);
  const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId } });
  const meta = { ...(attempt?.metadata || {}) };
  const ev = res.question || res.evaluation || null;

  if (ev) {
    res.evaluation = ev;
  }
  res.xpAwarded = res.xpResult?.awarded ? res.xpResult.amount : 0;

  if (attempt?.mode === 'BRAIN_DETECTIVE' && ev) {
    const unlockedClues = [...(meta.unlockedClues || [])];
    if (ev.isCorrect) {
      unlockedClues.push({
        clueNumber: unlockedClues.length + 1,
        summary: ev.explanation,
        concepts: ev.concepts || [],
      });
    }
    await prisma.examAttempt.update({
      where: { id: attemptId },
      data: { metadata: { ...meta, unlockedClues } },
    });
    res.unlockedClues = unlockedClues;
  } else if (attempt?.mode === 'BOSS_BATTLE' && ev) {
    const playerDmg = ev.isCorrect ? 0 : 25;
    const bossDmg = ev.isCorrect ? 25 : 0;
    const nextBossHp = Math.max(0, (meta.bossHp ?? 100) - bossDmg);
    const nextPlayerHp = Math.max(0, (meta.playerHp ?? 100) - playerDmg);
    await prisma.examAttempt.update({
      where: { id: attemptId },
      data: { metadata: { ...meta, bossHp: nextBossHp, playerHp: nextPlayerHp } },
    });
    res.bossState = { bossHp: nextBossHp, bossMaxHp: meta.bossMaxHp, playerHp: nextPlayerHp, playerMaxHp: meta.playerMaxHp };
  }

  return res;
}

export async function finishStandardGame(userId, attemptId) {
  return finalizeExamAttempt(attemptId, userId);
}
