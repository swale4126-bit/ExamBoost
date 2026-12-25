import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import {
  checkMatchRound,
  finishStandardGame,
  getGameCatalog,
  startBossBattle,
  startBrainDetective,
  startMatchConcepts,
  startQuizRush,
  submitGameQuestionAnswer,
} from '../services/game.service.js';

const router = Router();
router.use(authenticate);

router.get('/catalog', async (req, res, next) => {
  try {
    const data = await getGameCatalog(req.user.id, {
      courseId: req.query.courseId || null,
      chapterId: req.query.chapterId || null,
      topicId: req.query.topicId || null,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

const scopeSchema = z.object({
  courseId: z.string(),
  chapterId: z.string().optional().nullable(),
  topicId: z.string().optional().nullable(),
});

router.post('/brain-detective/start', async (req, res, next) => {
  try {
    const data = scopeSchema.parse(req.body);
    const session = await startBrainDetective(req.user.id, data);
    res.status(201).json(session);
  } catch (err) {
    next(err);
  }
});

router.post('/quiz-rush/start', async (req, res, next) => {
  try {
    const data = scopeSchema.extend({ limit: z.number().int().optional() }).parse(req.body);
    const session = await startQuizRush(req.user.id, data);
    res.status(201).json(session);
  } catch (err) {
    next(err);
  }
});

router.post('/match-concepts/start', async (req, res, next) => {
  try {
    const data = scopeSchema.parse(req.body);
    const session = await startMatchConcepts(req.user.id, data);
    res.status(201).json(session);
  } catch (err) {
    next(err);
  }
});

router.post('/match-concepts/:attemptId/check-round', async (req, res, next) => {
  try {
    const body = z
      .object({
        roundIndex: z.number().int().min(0),
        submissions: z.array(z.object({ leftId: z.string(), rightId: z.string() })),
        mistakesCount: z.number().int().min(0).optional(),
      })
      .parse(req.body);
    const result = await checkMatchRound(req.user.id, req.params.attemptId, body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/boss-battle/start', async (req, res, next) => {
  try {
    const data = scopeSchema.extend({ level: z.number().int().min(1).max(4).optional() }).parse(req.body);
    const session = await startBossBattle(req.user.id, data);
    res.status(201).json(session);
  } catch (err) {
    next(err);
  }
});

router.post('/:attemptId/answer', async (req, res, next) => {
  try {
    const body = z
      .object({
        questionId: z.string(),
        studentOptionId: z.string().optional(),
        studentBool: z.boolean().optional(),
        studentText: z.string().optional(),
        responseTimeSec: z.number().int().min(0).max(7200).optional(),
      })
      .parse(req.body);
    const result = await submitGameQuestionAnswer(req.user.id, req.params.attemptId, body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:attemptId/finish', async (req, res, next) => {
  try {
    const result = await finishStandardGame(req.user.id, req.params.attemptId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
