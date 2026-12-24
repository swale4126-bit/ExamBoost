import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import {
  getCourseRevisionNotes,
  getPreExamRevisionNotes,
  getRevisionNoteDetail,
  getRevisionOverview,
  trackRevisionProgress,
} from '../services/revision.service.js';

const router = Router();

router.use(authenticate);

router.get('/overview', async (req, res, next) => {
  try {
    const data = await getRevisionOverview(req.user.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/courses/:courseId', async (req, res, next) => {
  try {
    const data = await getCourseRevisionNotes(req.user.id, req.params.courseId);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/pre-exam', async (req, res, next) => {
  try {
    const { mode, courseId, chapterId, chapterIds, topicId } = req.query;
    const parsedIds = typeof chapterIds === 'string' && chapterIds ? chapterIds.split(',').filter(Boolean) : [];
    const data = await getPreExamRevisionNotes(req.user.id, {
      mode,
      courseId,
      chapterId,
      chapterIds: parsedIds,
      topicId,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/notes/:noteId', async (req, res, next) => {
  try {
    const data = await getRevisionNoteDetail(req.user.id, req.params.noteId);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/notes/:noteId/progress', async (req, res, next) => {
  try {
    const body = z
      .object({
        progressPercent: z.number().min(0).max(100).optional(),
        isCompleted: z.boolean().optional(),
        addedTimeSec: z.number().min(0).max(600).optional(),
      })
      .parse(req.body || {});
    const progress = await trackRevisionProgress(req.user.id, req.params.noteId, body);
    res.json({ progress });
  } catch (err) {
    next(err);
  }
});

export default router;
