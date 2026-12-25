import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      return res.json({
        query: q,
        totalCount: 0,
        courses: [],
        chapters: [],
        topics: [],
        revisionNotes: [],
        questions: [],
      });
    }

    const [courses, chapters, topics, revisionNotes, questions] = await Promise.all([
      prisma.course.findMany({
        where: {
          isPublished: true,
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { code: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: { id: true, title: true, code: true, _count: { select: { questions: { where: { status: 'PUBLISHED' } } } } },
        take: 5,
      }),
      prisma.chapter.findMany({
        where: {
          isPublished: true,
          course: { isPublished: true },
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: {
          id: true,
          chapterNumber: true,
          title: true,
          courseId: true,
          course: { select: { title: true, code: true } },
        },
        take: 6,
      }),
      prisma.topic.findMany({
        where: {
          chapter: { isPublished: true, course: { isPublished: true } },
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: {
          id: true,
          title: true,
          chapterId: true,
          chapter: {
            select: {
              chapterNumber: true,
              title: true,
              courseId: true,
              course: { select: { title: true, code: true } },
            },
          },
          _count: { select: { questionLinks: { where: { question: { status: 'PUBLISHED' } } } } },
        },
        take: 8,
      }),
      prisma.revisionNote.findMany({
        where: {
          isPublished: true,
          course: { isPublished: true },
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { summary: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: {
          id: true,
          title: true,
          noteType: true,
          readingMinutes: true,
          courseId: true,
          course: { select: { title: true, code: true } },
          chapter: { select: { chapterNumber: true, title: true } },
        },
        take: 8,
      }),
      prisma.question.findMany({
        where: {
          status: 'PUBLISHED',
          course: { isPublished: true },
          OR: [
            { prompt: { contains: q, mode: 'insensitive' } },
            { title: { contains: q, mode: 'insensitive' } },
            { keyConcept: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: {
          id: true,
          title: true,
          prompt: true,
          questionType: true,
          courseId: true,
          primaryChapterId: true,
          course: { select: { title: true, code: true } },
          topicLinks: { take: 1, select: { topicId: true, topic: { select: { title: true } } } },
        },
        take: 6,
      }),
    ]);

    const totalCount =
      courses.length + chapters.length + topics.length + revisionNotes.length + questions.length;

    res.json({
      query: q,
      totalCount,
      courses,
      chapters,
      topics,
      revisionNotes,
      questions: questions.map((item) => ({
        id: item.id,
        title: item.title,
        promptSnippet: item.prompt.slice(0, 120) + (item.prompt.length > 120 ? '…' : ''),
        questionType: item.questionType,
        courseId: item.courseId,
        courseTitle: item.course.title,
        chapterId: item.primaryChapterId,
        topicId: item.topicLinks[0]?.topicId || null,
        topicTitle: item.topicLinks[0]?.topic?.title || null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
