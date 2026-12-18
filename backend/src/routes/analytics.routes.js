import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  getCourseDetailedProgress,
  getExamReadiness,
  getStudentOverviewAnalytics,
} from '../services/analytics.service.js';
import { getRecommendationsForStudent } from '../services/recommendation.service.js';
import { getGamificationProfile } from '../services/gamification.service.js';

const router = Router();

router.use(authenticate);

router.get('/overview', async (req, res, next) => {
  try {
    const data = await getStudentOverviewAnalytics(req.user.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/courses/:courseId', async (req, res, next) => {
  try {
    const data = await getCourseDetailedProgress(req.user.id, req.params.courseId);
    if (!data) throw new AppError('Course not found', 404);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/readiness/:courseId', async (req, res, next) => {
  try {
    const data = await getExamReadiness(req.user.id, req.params.courseId);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/recommendations', async (req, res, next) => {
  try {
    const recommendations = await getRecommendationsForStudent(
      req.user.id,
      req.query.courseId || null
    );
    res.json({ recommendations });
  } catch (err) {
    next(err);
  }
});

router.get('/gamification', async (req, res, next) => {
  try {
    const data = await getGamificationProfile(req.user.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
