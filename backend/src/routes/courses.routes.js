import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

router.get('/public', async (_req, res, next) => {
  try {
    const courses = await prisma.course.findMany({
      where: { isPublished: true },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        title: true,
        code: true,
        description: true,
        icon: true,
        color: true,
        _count: {
          select: {
            chapters: { where: { isPublished: true } },
            questions: { where: { status: 'PUBLISHED' } },
          },
        },
      },
    });
    res.json({ courses });
  } catch (err) {
    next(err);
  }
});

router.get('/', authenticate, async (req, res, next) => {
  try {
    const includeDrafts = req.user.role === 'ADMIN' && req.query.includeDrafts === 'true';
    const courses = await prisma.course.findMany({
      where: includeDrafts ? {} : { isPublished: true },
      orderBy: { sortOrder: 'asc' },
      include: {
        university: { select: { id: true, name: true, code: true } },
        department: { select: { id: true, name: true, code: true } },
        semester: {
          include: { academicYear: { select: { id: true, name: true } } },
        },
        chapters: {
          where: includeDrafts ? {} : { isPublished: true },
          orderBy: { chapterNumber: 'asc' },
          include: {
            topics: {
              orderBy: { sortOrder: 'asc' },
              include: {
                _count: {
                  select: {
                    questionLinks: includeDrafts ? true : { where: { question: { status: 'PUBLISHED' } } },
                  },
                },
              },
            },
          },
        },
        _count: {
          select: {
            questions: includeDrafts ? true : { where: { status: 'PUBLISHED' } },
          },
        },
      },
    });

    res.json({ courses });
  } catch (err) {
    next(err);
  }
});

router.get('/:courseId', authenticate, async (req, res, next) => {
  try {
    const includeDrafts = req.user.role === 'ADMIN' && req.query.includeDrafts === 'true';
    const course = await prisma.course.findUnique({
      where: { id: req.params.courseId },
      include: {
        university: true,
        department: true,
        semester: { include: { academicYear: true } },
        chapters: {
          where: includeDrafts ? {} : { isPublished: true },
          orderBy: { chapterNumber: 'asc' },
          include: {
            topics: {
              orderBy: { sortOrder: 'asc' },
              include: {
                prerequisiteTopic: { select: { id: true, title: true } },
                _count: {
                  select: {
                    questionLinks: includeDrafts ? true : { where: { question: { status: 'PUBLISHED' } } },
                  },
                },
              },
            },
            _count: {
              select: {
                questionLinks: includeDrafts ? true : { where: { question: { status: 'PUBLISHED' } } },
              },
            },
          },
        },
        examConfigs: {
          where: { isActive: true },
          orderBy: { createdAt: 'asc' },
        },
        _count: {
          select: {
            questions: includeDrafts ? true : { where: { status: 'PUBLISHED' } },
          },
        },
      },
    });

    if (!course || (!course.isPublished && req.user.role !== 'ADMIN')) {
      throw new AppError('Course not found', 404);
    }

    const [mcqCount, tfCount, saCount, crossCount] = await Promise.all([
      prisma.question.count({ where: { courseId: course.id, status: 'PUBLISHED', questionType: 'MCQ' } }),
      prisma.question.count({ where: { courseId: course.id, status: 'PUBLISHED', questionType: 'TRUE_FALSE' } }),
      prisma.question.count({ where: { courseId: course.id, status: 'PUBLISHED', questionType: 'SHORT_ANSWER' } }),
      prisma.question.count({ where: { courseId: course.id, status: 'PUBLISHED', isCrossChapter: true } }),
    ]);

    res.json({
      course,
      stats: { mcqCount, tfCount, saCount, crossCount, totalPublished: mcqCount + tfCount + saCount },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
