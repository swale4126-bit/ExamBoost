import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { createStudentFeedback, getStudentFeedbackHistory } from '../services/feedback.service.js';

const router = Router();
router.use(authenticate);

const submitFeedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  category: z.enum(['GENERAL', 'PRAISE', 'IMPROVEMENT', 'BUG', 'FEATURE_REQUEST']).default('GENERAL'),
  likedMost: z.string().max(3000).optional().nullable(),
  improvements: z.string().max(3000).optional().nullable(),
  issuesFaced: z.string().max(3000).optional().nullable(),
  featureRequest: z.string().max(3000).optional().nullable(),
  freeComment: z.string().max(5000).optional().default(''),
  contactEmail: z
    .string()
    .trim()
    .email('Invalid email format')
    .optional()
    .nullable()
    .or(z.literal('')),
});

router.get('/my', async (req, res, next) => {
  try {
    const items = await getStudentFeedbackHistory(req.user.id);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = submitFeedbackSchema.parse(req.body);
    const feedback = await createStudentFeedback(req.user.id, parsed);
    res.status(201).json({
      message: 'አስተያየትዎን ስላጋሩን እናመሰግናለን!',
      feedback,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
