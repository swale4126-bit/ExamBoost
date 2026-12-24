import prisma from '../lib/prisma.js';
import { AppError } from '../middleware/errorHandler.js';

export async function getRevisionOverview(userId) {
  const [courses, notes, progresses] = await Promise.all([
    prisma.course.findMany({
      where: { isPublished: true },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        title: true,
        code: true,
        description: true,
        icon: true,
        color: true,
        chapters: {
          where: { isPublished: true },
          orderBy: { chapterNumber: 'asc' },
          select: { id: true, chapterNumber: true, title: true },
        },
      },
    }),
    prisma.revisionNote.findMany({
      where: { isPublished: true },
      select: { id: true, courseId: true, chapterId: true, readingMinutes: true, noteType: true },
    }),
    prisma.revisionReadProgress.findMany({
      where: { userId },
      orderBy: { lastViewedAt: 'desc' },
      include: {
        revisionNote: {
          select: {
            id: true,
            title: true,
            noteType: true,
            readingMinutes: true,
            courseId: true,
            chapterId: true,
            course: { select: { id: true, title: true, code: true, color: true } },
            chapter: { select: { id: true, chapterNumber: true, title: true } },
          },
        },
      },
    }),
  ]);

  const progressMap = new Map(progresses.map((p) => [p.revisionNoteId, p]));

  const courseCards = courses.map((c) => {
    const courseNotes = notes.filter((n) => n.courseId === c.id);
    const chaptersWithNotes = new Set(courseNotes.map((n) => n.chapterId).filter(Boolean));
    const completedNotes = courseNotes.filter((n) => progressMap.get(n.id)?.isCompleted).length;
    const viewedNotes = courseNotes.filter((n) => progressMap.has(n.id)).length;
    const totalReadingMinutes = courseNotes.reduce((acc, n) => acc + (n.readingMinutes || 3), 0);

    return {
      ...c,
      hasRevisionNotes: courseNotes.length > 0,
      totalNotes: courseNotes.length,
      completedNotes,
      viewedNotes,
      completionPercent: courseNotes.length > 0 ? Math.round((completedNotes / courseNotes.length) * 100) : null,
      totalReadingMinutes,
      chaptersAvailableCount: chaptersWithNotes.size,
      totalChaptersCount: c.chapters.length,
    };
  });

  const recentlyViewed = progresses.slice(0, 8).map((p) => ({
    revisionNoteId: p.revisionNoteId,
    title: p.revisionNote.title,
    noteType: p.revisionNote.noteType,
    readingMinutes: p.revisionNote.readingMinutes,
    course: p.revisionNote.course,
    chapter: p.revisionNote.chapter,
    progressPercent: p.progressPercent,
    isCompleted: p.isCompleted,
    totalTimeSec: p.totalTimeSec,
    lastViewedAt: p.lastViewedAt,
  }));

  const continueReading =
    recentlyViewed.find((r) => !r.isCompleted) || recentlyViewed[0] || null;

  return {
    courses: courseCards,
    recentlyViewed,
    continueReading,
    stats: {
      totalNotesAvailable: notes.length,
      totalNotesCompleted: progresses.filter((p) => p.isCompleted).length,
      totalNotesViewed: progresses.length,
      totalReadingTimeSec: progresses.reduce((acc, p) => acc + p.totalTimeSec, 0),
    },
  };
}

export async function getCourseRevisionNotes(userId, courseId) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      chapters: {
        where: { isPublished: true },
        orderBy: { chapterNumber: 'asc' },
        include: {
          topics: { orderBy: { sortOrder: 'asc' }, select: { id: true, title: true } },
        },
      },
    },
  });

  if (!course || !course.isPublished) {
    throw new AppError('Course not found', 404);
  }

  const [notes, progresses] = await Promise.all([
    prisma.revisionNote.findMany({
      where: { courseId, isPublished: true },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        courseId: true,
        chapterId: true,
        topicId: true,
        noteType: true,
        title: true,
        slug: true,
        summary: true,
        readingMinutes: true,
        sortOrder: true,
      },
    }),
    prisma.revisionReadProgress.findMany({
      where: { userId, revisionNote: { courseId } },
    }),
  ]);

  const progMap = new Map(progresses.map((p) => [p.revisionNoteId, p]));

  const enrich = (n) => {
    const p = progMap.get(n.id);
    return {
      ...n,
      isViewed: Boolean(p),
      isCompleted: Boolean(p?.isCompleted),
      progressPercent: p?.progressPercent || 0,
      lastViewedAt: p?.lastViewedAt || null,
    };
  };

  const chapterGroups = course.chapters.map((ch) => {
    const chNotes = notes.filter((n) => n.chapterId === ch.id).map(enrich);
    const completed = chNotes.filter((n) => n.isCompleted).length;
    return {
      id: ch.id,
      chapterNumber: ch.chapterNumber,
      title: ch.title,
      description: ch.description,
      hasRevisionNotes: chNotes.length > 0,
      totalNotes: chNotes.length,
      completedNotes: completed,
      notes: chNotes,
    };
  });

  const courseSynthesisNotes = notes.filter((n) => !n.chapterId).map(enrich);
  const totalNotes = notes.length;
  const completedNotes = notes.filter((n) => progMap.get(n.id)?.isCompleted).length;

  return {
    course: {
      id: course.id,
      title: course.title,
      code: course.code,
      description: course.description,
      icon: course.icon,
      color: course.color,
    },
    chapters: chapterGroups,
    courseSynthesisNotes,
    summary: {
      hasRevisionNotes: totalNotes > 0,
      totalNotes,
      completedNotes,
      completionPercent: totalNotes > 0 ? Math.round((completedNotes / totalNotes) * 100) : null,
      chaptersWithNotes: chapterGroups.filter((c) => c.hasRevisionNotes).length,
      totalChapters: chapterGroups.length,
    },
  };
}

export async function getRevisionNoteDetail(userId, noteId) {
  const note = await prisma.revisionNote.findUnique({
    where: { id: noteId },
    include: {
      course: { select: { id: true, title: true, code: true, color: true } },
      chapter: { select: { id: true, chapterNumber: true, title: true } },
      topic: { select: { id: true, title: true } },
    },
  });

  if (!note || !note.isPublished) {
    throw new AppError('Revision note not found', 404);
  }

  const [siblingNotes, progress] = await Promise.all([
    prisma.revisionNote.findMany({
      where: { courseId: note.courseId, isPublished: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, title: true, chapterId: true, noteType: true },
    }),
    prisma.revisionReadProgress.upsert({
      where: { userId_revisionNoteId: { userId, revisionNoteId: note.id } },
      create: { userId, revisionNoteId: note.id, progressPercent: 15, lastViewedAt: new Date() },
      update: { lastViewedAt: new Date() },
    }),
  ]);

  const idx = siblingNotes.findIndex((n) => n.id === note.id);
  const prevNote = idx > 0 ? siblingNotes[idx - 1] : null;
  const nextNote = idx >= 0 && idx < siblingNotes.length - 1 ? siblingNotes[idx + 1] : null;

  return {
    note,
    progress,
    prevNote,
    nextNote,
  };
}

export async function trackRevisionProgress(userId, noteId, { progressPercent, isCompleted, addedTimeSec = 0 }) {
  const note = await prisma.revisionNote.findUnique({
    where: { id: noteId },
    select: { id: true },
  });
  if (!note) throw new AppError('Revision note not found', 404);

  const existing = await prisma.revisionReadProgress.findUnique({
    where: { userId_revisionNoteId: { userId, revisionNoteId: noteId } },
  });

  const nextPercent = Math.min(100, Math.max(existing?.progressPercent || 0, Number(progressPercent || 0)));
  const completed = Boolean(isCompleted) || Boolean(existing?.isCompleted) || nextPercent >= 100;
  const safeAdded = Math.min(600, Math.max(0, Math.round(Number(addedTimeSec || 0))));

  const updated = await prisma.revisionReadProgress.upsert({
    where: { userId_revisionNoteId: { userId, revisionNoteId: noteId } },
    create: {
      userId,
      revisionNoteId: noteId,
      progressPercent: completed ? 100 : Math.max(15, nextPercent),
      isCompleted: completed,
      totalTimeSec: safeAdded,
      lastViewedAt: new Date(),
      completedAt: completed ? new Date() : null,
    },
    update: {
      progressPercent: completed ? 100 : nextPercent,
      isCompleted: completed,
      totalTimeSec: { increment: safeAdded },
      lastViewedAt: new Date(),
      ...(completed && !existing?.completedAt ? { completedAt: new Date() } : {}),
    },
  });

  return updated;
}

export async function getPreExamRevisionNotes(userId, { mode, courseId, chapterId, chapterIds, topicId }) {
  let resolvedCourseId = courseId || null;
  let notes = [];
  let scopeTitle = 'Pre-Examination Revision';

  if (mode === 'TOPIC_PRACTICE' && topicId) {
    const topic = await prisma.topic.findUnique({
      where: { id: topicId },
      include: { chapter: true },
    });
    if (!topic) throw new AppError('Topic not found', 404);
    resolvedCourseId = topic.chapter.courseId;
    scopeTitle = `Revision for Topic: ${topic.title}`;

    notes = await prisma.revisionNote.findMany({
      where: { courseId: resolvedCourseId, isPublished: true, topicId },
      orderBy: { sortOrder: 'asc' },
      include: { chapter: { select: { chapterNumber: true, title: true } } },
    });

    // If no direct topicId match, try matching chapter's overview / synthesis so students aren't shown unrelated notes
    if (notes.length === 0) {
      notes = await prisma.revisionNote.findMany({
        where: {
          courseId: resolvedCourseId,
          chapterId: topic.chapterId,
          isPublished: true,
          noteType: 'CHAPTER_OVERVIEW',
        },
        orderBy: { sortOrder: 'asc' },
        include: { chapter: { select: { chapterNumber: true, title: true } } },
      });
    }
  } else if (mode === 'INTER_TOPIC' && chapterId) {
    const chapter = await prisma.chapter.findUnique({ where: { id: chapterId } });
    if (!chapter) throw new AppError('Chapter not found', 404);
    resolvedCourseId = chapter.courseId;
    scopeTitle = `Chapter ${chapter.chapterNumber} Revision Notes — ${chapter.title}`;

    notes = await prisma.revisionNote.findMany({
      where: { courseId: resolvedCourseId, chapterId, isPublished: true },
      orderBy: { sortOrder: 'asc' },
      include: { chapter: { select: { chapterNumber: true, title: true } } },
    });
  } else if (mode === 'INTER_CHAPTER' && resolvedCourseId) {
    const chIds = Array.isArray(chapterIds) ? chapterIds.filter(Boolean) : [];
    scopeTitle = 'Cross-Chapter Revision & Concept Connections';
    notes = await prisma.revisionNote.findMany({
      where: {
        courseId: resolvedCourseId,
        isPublished: true,
        OR: [
          ...(chIds.length ? [{ chapterId: { in: chIds }, noteType: { in: ['CHAPTER_OVERVIEW', 'CHAPTER_SYNTHESIS'] } }] : []),
          { chapterId: null, noteType: 'COURSE_SYNTHESIS' },
        ],
      },
      orderBy: { sortOrder: 'asc' },
      include: { chapter: { select: { chapterNumber: true, title: true } } },
    });
  } else if (resolvedCourseId) {
    scopeTitle = 'Course Quick Revision Summary';
    notes = await prisma.revisionNote.findMany({
      where: {
        courseId: resolvedCourseId,
        isPublished: true,
        noteType: { in: ['COURSE_SYNTHESIS', 'CHAPTER_OVERVIEW'] },
      },
      orderBy: { sortOrder: 'asc' },
      include: { chapter: { select: { chapterNumber: true, title: true } } },
    });
  }

  const progresses = notes.length
    ? await prisma.revisionReadProgress.findMany({
        where: { userId, revisionNoteId: { in: notes.map((n) => n.id) } },
      })
    : [];
  const progMap = new Map(progresses.map((p) => [p.revisionNoteId, p]));

  return {
    scopeTitle,
    hasNotes: notes.length > 0,
    notes: notes.map((n) => ({
      ...n,
      isCompleted: Boolean(progMap.get(n.id)?.isCompleted),
      progressPercent: progMap.get(n.id)?.progressPercent || 0,
    })),
  };
}
