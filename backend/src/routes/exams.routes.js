import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import {
  createExamSession,
  finalizeExamAttempt,
  getAttemptDetails,
  getConceptMasteryLevels,
  selfAssessShortAnswer,
  submitQuestionAnswer,
} from '../services/exam.service.js';

const router = Router();
router.use(authenticate);

const startSchema = z.object({
  mode: z.enum([
    'TOPIC_PRACTICE',
    'INTER_TOPIC',
    'INTER_CHAPTER',
    'FULL_COURSE',
    'MOCK_EXAM',
    'INCORRECT_PRACTICE',
    'QUICK_CHALLENGE',
    'SURVIVAL_CHALLENGE',
    'DAILY_CHALLENGE',
    'CONCEPT_MASTERY',
    'WEAKNESS_HUNTER',
  ]),
  courseId: z.string().optional(),
  chapterId: z.string().optional(),
  chapterIds: z.array(z.string()).optional(),
  topicId: z.string().optional(),
  questionType: z.enum(['ALL', 'MCQ', 'TRUE_FALSE', 'SHORT_ANSWER']).optional(),
  difficulty: z.enum(['ALL', 'EASY', 'MEDIUM', 'HARD', 'ADVANCED']).optional(),
  limit: z.number().int().min(1).max(100).optional(),
  mcqCount: z.number().int().min(0).max(80).optional(),
  tfCount: z.number().int().min(0).max(60).optional(),
  saCount: z.number().int().min(0).max(40).optional(),
  durationMinutes: z.number().int().min(1).max(240).optional().nullable(),
  configId: z.string().optional(),
  filter: z.enum(['incorrect', 'repeated', 'bookmarked', 'difficult', 'attempted', 'unanswered']).optional(),
  masteryLevel: z.number().int().min(1).max(5).optional(),
});

const answerSchema = z.object({
  questionId: z.string(),
  studentOptionId: z.string().optional(),
  studentBool: z.boolean().optional(),
  studentText: z.string().optional(),
  responseTimeSec: z.number().int().min(0).max(7200).optional(),
  isFlagged: z.boolean().optional(),
});

const selfAssessSchema = z.object({
  questionId: z.string(),
  isCorrect: z.boolean(),
  awardedMarks: z.number().min(0).max(50).optional(),
});

router.post('/start', async (req, res, next) => {
  try {
    const data = startSchema.parse(req.body);
    const result = await createExamSession(req.user.id, data);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/attempts/active', async (req, res, next) => {
  try {
    const attempts = await prisma.examAttempt.findMany({
      where: { userId: req.user.id, status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
      take: 10,
      include: {
        course: { select: { id: true, title: true, code: true } },
        questions: { where: { isAnswered: true }, select: { id: true } },
      },
    });
    res.json({
      attempts: attempts.map((a) => ({
        id: a.id,
        title: a.title,
        mode: a.mode,
        course: a.course,
        totalQuestions: a.totalQuestions,
        answeredCount: a.questions.length,
        startedAt: a.startedAt,
        expiresAt: a.expiresAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/attempts/:attemptId', async (req, res, next) => {
  try {
    const data = await getAttemptDetails(req.params.attemptId, req.user.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/attempts/:attemptId/answer', async (req, res, next) => {
  try {
    const data = answerSchema.parse(req.body);
    const result = await submitQuestionAnswer(req.params.attemptId, req.user.id, data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/attempts/:attemptId/self-assess', async (req, res, next) => {
  try {
    const data = selfAssessSchema.parse(req.body);
    const result = await selfAssessShortAnswer(req.params.attemptId, req.user.id, data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/attempts/:attemptId/submit', async (req, res, next) => {
  try {
    const result = await finalizeExamAttempt(req.params.attemptId, req.user.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/mastery-levels/:courseId', async (req, res, next) => {
  try {
    const levels = await getConceptMasteryLevels(req.user.id, req.params.courseId);
    res.json({ levels });
  } catch (err) {
    next(err);
  }
});

router.get('/daily-status', async (req, res, next) => {
  try {
    const todayDate = new Date(new Date().toISOString().slice(0, 10));
    const daily = await prisma.dailyChallenge.findUnique({
      where: { challengeDate: todayDate },
      include: { course: { select: { id: true, title: true } } },
    });
    if (!daily) {
      return res.json({ available: true, completed: false, challengeDate: todayDate.toISOString().slice(0, 10) });
    }
    const sub = await prisma.dailyChallengeSubmission.findUnique({
      where: { dailyChallengeId_userId: { dailyChallengeId: daily.id, userId: req.user.id } },
    });
    res.json({
      available: true,
      completed: Boolean(sub),
      attemptId: sub?.attemptId || null,
      score: sub?.score ?? null,
      course: daily.course,
      challengeDate: todayDate.toISOString().slice(0, 10),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/incorrect-summary/:courseId', async (req, res, next) => {
  try {
    const { courseId } = req.params;
    const userId = req.user.id;

    const [incorrect, repeated, bookmarked, difficult, attempted, totalPublished] = await Promise.all([
      prisma.questionHistory.count({
        where: { userId, isResolved: false, incorrectCount: { gte: 1 }, question: { courseId, status: 'PUBLISHED' } },
      }),
      prisma.questionHistory.count({
        where: { userId, isResolved: false, incorrectCount: { gte: 2 }, question: { courseId, status: 'PUBLISHED' } },
      }),
      prisma.bookmark.count({
        where: { userId, question: { courseId, status: 'PUBLISHED' } },
      }),
      prisma.question.count({
        where: { courseId, status: 'PUBLISHED', difficulty: { in: ['HARD', 'ADVANCED'] } },
      }),
      prisma.questionHistory.count({
        where: { userId, question: { courseId, status: 'PUBLISHED' } },
      }),
      prisma.question.count({
        where: { courseId, status: 'PUBLISHED' },
      }),
    ]);

    res.json({
      incorrect,
      repeated,
      bookmarked,
      difficult,
      attempted,
      unanswered: Math.max(0, totalPublished - attempted),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/bookmarks/:questionId', async (req, res, next) => {
  try {
    const bookmark = await prisma.bookmark.upsert({
      where: { userId_questionId: { userId: req.user.id, questionId: req.params.questionId } },
      create: { userId: req.user.id, questionId: req.params.questionId, note: req.body?.note || null },
      update: { note: req.body?.note || null },
    });
    res.status(201).json({ bookmark });
  } catch (err) {
    next(err);
  }
});

router.delete('/bookmarks/:questionId', async (req, res, next) => {
  try {
    await prisma.bookmark.deleteMany({
      where: { userId: req.user.id, questionId: req.params.questionId },
    });
    res.json({ removed: true });
  } catch (err) {
    next(err);
  }
});

export default router;
