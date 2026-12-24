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
    const [courses, integratedByCourse, crossByCourse] = await Promise.all([
      prisma.course.findMany({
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
                      revisionNotes: includeDrafts ? true : { where: { isPublished: true } },
                    },
                  },
                },
              },
              _count: {
                select: {
                  revisionNotes: includeDrafts ? true : { where: { isPublished: true } },
                },
              },
            },
          },
          _count: {
            select: {
              questions: includeDrafts ? true : { where: { status: 'PUBLISHED' } },
              revisionNotes: includeDrafts ? true : { where: { isPublished: true } },
            },
          },
        },
      }),
      prisma.question.groupBy({
        by: ['courseId'],
        where: { status: 'PUBLISHED', isIntegrated: true, isCrossChapter: false },
        _count: { _all: true },
      }),
      prisma.question.groupBy({
        by: ['courseId'],
        where: { status: 'PUBLISHED', isCrossChapter: true },
        _count: { _all: true },
      }),
    ]);

    const intMap = new Map(integratedByCourse.map((r) => [r.courseId, r._count._all]));
    const crossMap = new Map(crossByCourse.map((r) => [r.courseId, r._count._all]));

    const enrichedCourses = courses.map((c) => {
      const totalPublished = c._count?.questions || 0;
      const integratedCount = intMap.get(c.id) || 0;
      const crossCount = crossMap.get(c.id) || 0;
      const hasTopics = c.chapters.some((ch) => ch.topics.some((t) => (t._count?.questionLinks || 0) > 0));
      return {
        ...c,
        supportedModes: {
          TOPIC_PRACTICE: totalPublished > 0 && hasTopics,
          INTER_TOPIC: integratedCount >= 5,
          INTER_CHAPTER: crossCount >= 2 && c.chapters.length >= 2,
          FULL_COURSE: totalPublished >= 10,
          MOCK_EXAM: totalPublished >= 10,
          INCORRECT_PRACTICE: totalPublished > 0,
        },
      };
    });

    res.json({ courses: enrichedCourses });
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
                    revisionNotes: includeDrafts ? true : { where: { isPublished: true } },
                  },
                },
              },
            },
            _count: {
              select: {
                questionLinks: includeDrafts ? true : { where: { question: { status: 'PUBLISHED' } } },
                revisionNotes: includeDrafts ? true : { where: { isPublished: true } },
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
            revisionNotes: includeDrafts ? true : { where: { isPublished: true } },
          },
        },
      },
    });

    if (!course || (!course.isPublished && req.user.role !== 'ADMIN')) {
      throw new AppError('Course not found', 404);
    }

    const [mcqCount, tfCount, saCount, crossCount, integratedByChapter] = await Promise.all([
      prisma.question.count({ where: { courseId: course.id, status: 'PUBLISHED', questionType: 'MCQ' } }),
      prisma.question.count({ where: { courseId: course.id, status: 'PUBLISHED', questionType: 'TRUE_FALSE' } }),
      prisma.question.count({ where: { courseId: course.id, status: 'PUBLISHED', questionType: 'SHORT_ANSWER' } }),
      prisma.question.count({ where: { courseId: course.id, status: 'PUBLISHED', isCrossChapter: true } }),
      prisma.question.groupBy({
        by: ['primaryChapterId'],
        where: { courseId: course.id, status: 'PUBLISHED', isIntegrated: true, isCrossChapter: false },
        _count: { _all: true },
      }),
    ]);

    const totalPublished = mcqCount + tfCount + saCount;
    const supportedChapterIdsForInterTopic = integratedByChapter
      .filter((r) => r.primaryChapterId && r._count._all >= 5)
      .map((r) => r.primaryChapterId);

    const hasTopics = course.chapters.some((ch) => ch.topics.some((t) => (t._count?.questionLinks || 0) > 0));
    const supportedModes = {
      TOPIC_PRACTICE: totalPublished > 0 && hasTopics,
      INTER_TOPIC: supportedChapterIdsForInterTopic.length > 0,
      INTER_CHAPTER: crossCount >= 2 && course.chapters.length >= 2,
      FULL_COURSE: totalPublished >= 10,
      MOCK_EXAM: totalPublished >= 10,
      INCORRECT_PRACTICE: totalPublished > 0,
    };

    res.json({
      course,
      supportedModes,
      supportedChapterIdsForInterTopic,
      stats: {
        mcqCount,
        tfCount,
        saCount,
        crossCount,
        totalPublished,
        revisionNotesCount: course._count?.revisionNotes || 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
