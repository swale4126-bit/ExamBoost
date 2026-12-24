import * as XLSX from 'xlsx';
import prisma from '../lib/prisma.js';
import { AppError } from '../middleware/errorHandler.js';

const SAFE_STUDENT_SELECT = {
  id: true,
  username: true,
  fullName: true,
  firstName: true,
  lastName: true,
  email: true,
  phoneNumber: true,
  sex: true,
  role: true,
  isActive: true,
  xp: true,
  level: true,
  currentStreak: true,
  longestStreak: true,
  lastActiveDate: true,
  createdAt: true,
  updatedAt: true,
  university: { select: { id: true, name: true, code: true } },
  department: { select: { id: true, name: true, code: true } },
  academicYear: { select: { id: true, name: true } },
};

export async function listStudentsForAdmin({
  search = '',
  status = 'all',
  sex = 'all',
  sortBy = 'createdAt',
  sortOrder = 'desc',
  page = 1,
  pageSize = 15,
}) {
  const cleanSearch = String(search || '').trim();
  const where = {
    role: 'STUDENT',
    ...(status === 'active' ? { isActive: true } : status === 'inactive' ? { isActive: false } : {}),
    ...(sex && sex !== 'all' ? { sex: { equals: sex, mode: 'insensitive' } } : {}),
    ...(cleanSearch
      ? {
          OR: [
            { fullName: { contains: cleanSearch, mode: 'insensitive' } },
            { email: { contains: cleanSearch, mode: 'insensitive' } },
            { phoneNumber: { contains: cleanSearch, mode: 'insensitive' } },
            { username: { contains: cleanSearch, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const validOrder = sortOrder === 'asc' ? 'asc' : 'desc';
  let orderBy = { createdAt: validOrder };
  if (sortBy === 'fullName') orderBy = { fullName: validOrder };
  else if (sortBy === 'lastActiveDate') orderBy = { lastActiveDate: { sort: validOrder, nulls: 'last' } };
  else if (sortBy === 'xp') orderBy = { xp: validOrder };

  const skip = (page - 1) * pageSize;

  const [total, students] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: {
        ...SAFE_STUDENT_SELECT,
        _count: {
          select: {
            examAttempts: true,
            questionHistories: true,
            revisionProgress: true,
            loginHistory: true,
            bookmarks: true,
          },
        },
      },
      orderBy,
      skip,
      take: pageSize,
    }),
  ]);

  const studentIds = students.map((s) => s.id);
  const [submittedAggs, completedRevCounts] = studentIds.length
    ? await Promise.all([
        prisma.examAttempt.groupBy({
          by: ['userId'],
          where: { userId: { in: studentIds }, status: { in: ['SUBMITTED', 'EXPIRED'] } },
          _avg: { percentage: true },
          _count: { _all: true },
        }),
        prisma.revisionReadProgress.groupBy({
          by: ['userId'],
          where: { userId: { in: studentIds }, isCompleted: true },
          _count: { _all: true },
        }),
      ])
    : [[], []];

  const examAvgMap = new Map(submittedAggs.map((a) => [a.userId, { count: a._count._all, avg: a._avg.percentage }]));
  const revDoneMap = new Map(completedRevCounts.map((r) => [r.userId, r._count._all]));

  const items = students.map((s) => {
    const ex = examAvgMap.get(s.id);
    return {
      ...s,
      stats: {
        totalAttempts: s._count.examAttempts,
        submittedExams: ex?.count || 0,
        avgScore: ex?.avg != null ? Math.round(ex.avg * 10) / 10 : null,
        questionsAttempted: s._count.questionHistories,
        revisionViewed: s._count.revisionProgress,
        revisionCompleted: revDoneMap.get(s.id) || 0,
        loginCount: s._count.loginHistory,
        bookmarksCount: s._count.bookmarks,
      },
    };
  });

  if (sortBy === 'examsCount') {
    items.sort((a, b) =>
      validOrder === 'asc'
        ? a.stats.totalAttempts - b.stats.totalAttempts
        : b.stats.totalAttempts - a.stats.totalAttempts
    );
  }

  return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function toggleStudentAccountStatus(studentId, isActive) {
  const existing = await prisma.user.findUnique({ where: { id: studentId }, select: { id: true, role: true } });
  if (!existing || existing.role !== 'STUDENT') {
    throw new AppError('Student account not found', 404);
  }
  const updated = await prisma.user.update({
    where: { id: studentId },
    data: { isActive: Boolean(isActive) },
    select: SAFE_STUDENT_SELECT,
  });
  return updated;
}

export async function getStudentDetailedProfile(studentId) {
  const student = await prisma.user.findUnique({
    where: { id: studentId },
    select: SAFE_STUDENT_SELECT,
  });
  if (!student || student.role !== 'STUDENT') {
    throw new AppError('Student not found', 404);
  }

  const [
    loginHistory,
    examAttempts,
    topicMasteries,
    questionHistories,
    bookmarks,
    revisionProgress,
    courses,
    revisionNotesTotals,
  ] = await Promise.all([
    prisma.loginHistory.findMany({
      where: { userId: studentId },
      orderBy: { createdAt: 'desc' },
      take: 40,
      select: { id: true, eventType: true, ipAddress: true, userAgent: true, createdAt: true },
    }),
    prisma.examAttempt.findMany({
      where: { userId: studentId },
      orderBy: { startedAt: 'desc' },
      include: {
        course: { select: { id: true, title: true, code: true, color: true } },
      },
      take: 100,
    }),
    prisma.topicMastery.findMany({
      where: { userId: studentId },
      include: {
        topic: {
          include: {
            chapter: {
              include: { course: { select: { id: true, title: true, code: true } } },
            },
          },
        },
      },
      orderBy: { masteryScore: 'asc' },
    }),
    prisma.questionHistory.findMany({
      where: { userId: studentId },
      include: {
        question: {
          select: {
            id: true,
            prompt: true,
            questionType: true,
            courseId: true,
            course: { select: { id: true, title: true, code: true } },
          },
        },
      },
      orderBy: { lastAttemptedAt: 'desc' },
    }),
    prisma.bookmark.findMany({
      where: { userId: studentId },
      include: {
        question: {
          select: {
            id: true,
            prompt: true,
            questionType: true,
            course: { select: { id: true, title: true, code: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    prisma.revisionReadProgress.findMany({
      where: { userId: studentId },
      include: {
        revisionNote: {
          select: {
            id: true,
            title: true,
            noteType: true,
            readingMinutes: true,
            course: { select: { id: true, title: true, code: true } },
            chapter: { select: { id: true, chapterNumber: true, title: true } },
            topic: { select: { id: true, title: true } },
          },
        },
      },
      orderBy: { lastViewedAt: 'desc' },
    }),
    prisma.course.findMany({
      where: { isPublished: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, title: true, code: true, color: true },
    }),
    prisma.revisionNote.groupBy({
      by: ['courseId'],
      where: { isPublished: true },
      _count: { _all: true },
    }),
  ]);

  const revTotalByCourse = new Map(revisionNotesTotals.map((r) => [r.courseId, r._count._all]));

  // Overall question stats (strictly real QuestionHistory records)
  const totalUniqueQuestionsAttempted = questionHistories.length;
  const totalQuestionSubmissions = questionHistories.reduce((acc, q) => acc + q.totalAttempts, 0);
  const totalCorrectSubmissions = questionHistories.reduce((acc, q) => acc + q.correctCount, 0);
  const totalIncorrectSubmissions = questionHistories.reduce((acc, q) => acc + q.incorrectCount, 0);
  const overallAccuracy =
    totalQuestionSubmissions > 0
      ? Math.round((totalCorrectSubmissions / totalQuestionSubmissions) * 1000) / 10
      : null;

  const repeatedMistakes = questionHistories
    .filter((q) => q.incorrectCount >= 2 && !q.isResolved)
    .slice(0, 20)
    .map((q) => ({
      questionId: q.questionId,
      prompt: q.question.prompt,
      questionType: q.question.questionType,
      courseTitle: q.question.course.title,
      incorrectCount: q.incorrectCount,
      totalAttempts: q.totalAttempts,
      lastAttemptedAt: q.lastAttemptedAt,
    }));

  // Course-by-course performance
  const coursePerformance = courses.map((c) => {
    const cExams = examAttempts.filter((a) => a.courseId === c.id && a.status !== 'IN_PROGRESS');
    const cQHist = questionHistories.filter((q) => q.question.courseId === c.id);
    const cRev = revisionProgress.filter((r) => r.revisionNote.course.id === c.id);
    const qSubs = cQHist.reduce((acc, q) => acc + q.totalAttempts, 0);
    const qCorr = cQHist.reduce((acc, q) => acc + q.correctCount, 0);
    const avgPct =
      cExams.length > 0
        ? Math.round((cExams.reduce((acc, e) => acc + e.percentage, 0) / cExams.length) * 10) / 10
        : null;
    const totalRevAvailable = revTotalByCourse.get(c.id) || 0;
    const completedRev = cRev.filter((r) => r.isCompleted).length;

    return {
      courseId: c.id,
      title: c.title,
      code: c.code,
      examsCompleted: cExams.length,
      avgScore: avgPct,
      questionsAttempted: cQHist.length,
      accuracy: qSubs > 0 ? Math.round((qCorr / qSubs) * 1000) / 10 : null,
      revisionViewed: cRev.length,
      revisionCompleted: completedRev,
      revisionTotal: totalRevAvailable,
      hasAccessed: cExams.length > 0 || cQHist.length > 0 || cRev.length > 0,
    };
  });

  // Chapters & Topics studied + Strong & Weak classification
  const topicPerformance = topicMasteries.map((tm) => ({
    topicId: tm.topicId,
    topicTitle: tm.topic.title,
    chapterNumber: tm.topic.chapter.chapterNumber,
    chapterTitle: tm.topic.chapter.title,
    courseId: tm.topic.chapter.course.id,
    courseTitle: tm.topic.chapter.course.title,
    attemptsCount: tm.attemptsCount,
    correctCount: tm.correctCount,
    incorrectCount: tm.incorrectCount,
    accuracy: Math.round(tm.masteryScore * 10) / 10,
    status: tm.status,
    avgResponseSec: Math.round(tm.avgResponseSec),
    lastPracticedAt: tm.lastPracticedAt,
  }));

  const weakTopics = topicPerformance.filter((t) => ['WEAK', 'NEEDS_IMPROVEMENT'].includes(t.status));
  const strongTopics = [...topicPerformance]
    .filter((t) => ['STRONG', 'IMPROVING'].includes(t.status))
    .sort((a, b) => b.accuracy - a.accuracy);

  // Real academic improvement (chronological comparison of first half vs recent half submitted exams)
  const chronologicalExams = [...examAttempts]
    .filter((a) => a.status !== 'IN_PROGRESS' && a.submittedAt)
    .sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt));

  let improvement = null;
  if (chronologicalExams.length >= 2) {
    const mid = Math.floor(chronologicalExams.length / 2);
    const early = chronologicalExams.slice(0, mid);
    const recent = chronologicalExams.slice(mid);
    const earlyAvg = early.reduce((s, e) => s + e.percentage, 0) / early.length;
    const recentAvg = recent.reduce((s, e) => s + e.percentage, 0) / recent.length;
    improvement = {
      earlyAvg: Math.round(earlyAvg * 10) / 10,
      recentAvg: Math.round(recentAvg * 10) / 10,
      delta: Math.round((recentAvg - earlyAvg) * 10) / 10,
      sampleSize: chronologicalExams.length,
    };
  }

  // Daily activity (last 14 days from real logins, exams, revision views)
  const dailyMap = new Map();
  const today = new Date();
  for (let d = 13; d >= 0; d--) {
    const dt = new Date(today);
    dt.setDate(dt.getDate() - d);
    const key = dt.toISOString().slice(0, 10);
    dailyMap.set(key, { date: key, exams: 0, revisionReads: 0, logins: 0 });
  }
  for (const e of examAttempts) {
    const k = new Date(e.startedAt).toISOString().slice(0, 10);
    if (dailyMap.has(k)) dailyMap.get(k).exams += 1;
  }
  for (const r of revisionProgress) {
    const k = new Date(r.lastViewedAt).toISOString().slice(0, 10);
    if (dailyMap.has(k)) dailyMap.get(k).revisionReads += 1;
  }
  for (const l of loginHistory) {
    const k = new Date(l.createdAt).toISOString().slice(0, 10);
    if (dailyMap.has(k)) dailyMap.get(k).logins += 1;
  }

  // Chronological recent activity timeline
  const timeline = [
    ...loginHistory.slice(0, 12).map((l) => ({
      type: l.eventType,
      title: l.eventType === 'REGISTER' ? 'Registered account' : 'Signed in to ThinkPrep',
      timestamp: l.createdAt,
      meta: l.ipAddress ? `IP: ${l.ipAddress}` : null,
    })),
    ...examAttempts.slice(0, 15).map((e) => ({
      type: 'EXAM',
      title: `${e.title} (${e.course.title})`,
      timestamp: e.submittedAt || e.startedAt,
      meta:
        e.status === 'IN_PROGRESS'
          ? 'In progress'
          : `${Math.round(e.percentage)}% · ${e.correctCount}/${e.totalQuestions} correct`,
    })),
    ...revisionProgress.slice(0, 15).map((r) => ({
      type: 'REVISION',
      title: `${r.isCompleted ? 'Completed' : 'Read'} notes: ${r.revisionNote.title}`,
      timestamp: r.lastViewedAt,
      meta: `${r.revisionNote.course.title} (${r.progressPercent}%)`,
    })),
  ]
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 25);

  return {
    student,
    summary: {
      totalUniqueQuestionsAttempted,
      totalQuestionSubmissions,
      totalCorrectSubmissions,
      totalIncorrectSubmissions,
      overallAccuracy,
      totalExams: examAttempts.length,
      completedExams: chronologicalExams.length,
      avgExamScore:
        chronologicalExams.length > 0
          ? Math.round((chronologicalExams.reduce((s, e) => s + e.percentage, 0) / chronologicalExams.length) * 10) / 10
          : null,
      totalPracticeTimeSec: examAttempts.reduce((s, e) => s + (e.timeTakenSec || 0), 0),
      revisionNotesViewed: revisionProgress.length,
      revisionNotesCompleted: revisionProgress.filter((r) => r.isCompleted).length,
      revisionReadingTimeSec: revisionProgress.reduce((s, r) => s + (r.totalTimeSec || 0), 0),
      bookmarksCount: bookmarks.length,
      repeatedMistakesCount: repeatedMistakes.length,
      totalLogins: loginHistory.length,
      improvement,
    },
    coursePerformance,
    topicPerformance,
    weakTopics,
    strongTopics,
    examHistory: examAttempts,
    revisionActivity: revisionProgress,
    bookmarks,
    repeatedMistakes,
    loginHistory,
    dailyActivity: [...dailyMap.values()],
    recentTimeline: timeline,
  };
}

export async function exportStudentReportXlsx(studentId) {
  const profile = await getStudentDetailedProfile(studentId);
  const { student, summary, coursePerformance, topicPerformance, examHistory, revisionActivity, loginHistory } = profile;

  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet([
      {
        FullName: student.fullName,
        Email: student.email || '',
        PhoneNumber: student.phoneNumber || '',
        Sex: student.sex || '',
        Status: student.isActive ? 'Active' : 'Inactive',
        RegisteredAt: student.createdAt ? new Date(student.createdAt).toISOString() : '',
        LastActiveAt: student.lastActiveDate ? new Date(student.lastActiveDate).toISOString() : '',
        XP: student.xp,
        Level: student.level,
        CurrentStreak: student.currentStreak,
        QuestionsAttempted: summary.totalUniqueQuestionsAttempted,
        OverallAccuracyPct: summary.overallAccuracy ?? '',
        CompletedExams: summary.completedExams,
        AverageExamScorePct: summary.avgExamScore ?? '',
        RevisionNotesViewed: summary.revisionNotesViewed,
        RevisionNotesCompleted: summary.revisionNotesCompleted,
      },
    ]),
    'Student Summary'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      coursePerformance.map((c) => ({
        CourseCode: c.code,
        CourseTitle: c.title,
        ExamsCompleted: c.examsCompleted,
        AverageScorePct: c.avgScore ?? '',
        QuestionsAttempted: c.questionsAttempted,
        AccuracyPct: c.accuracy ?? '',
        RevisionViewed: c.revisionViewed,
        RevisionCompleted: c.revisionCompleted,
        RevisionAvailable: c.revisionTotal,
      }))
    ),
    'Course Performance'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      topicPerformance.map((t) => ({
        Course: t.courseTitle,
        Chapter: `Ch.${t.chapterNumber} ${t.chapterTitle}`,
        Topic: t.topicTitle,
        Attempts: t.attemptsCount,
        Correct: t.correctCount,
        Incorrect: t.incorrectCount,
        AccuracyPct: t.accuracy,
        MasteryStatus: t.status,
      }))
    ),
    'Topic Mastery'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      examHistory.map((e) => ({
        Title: e.title,
        Course: e.course.title,
        Mode: e.mode,
        Status: e.status,
        Percentage: Math.round(e.percentage * 10) / 10,
        Correct: e.correctCount,
        Incorrect: e.incorrectCount,
        Unanswered: e.unansweredCount,
        TimeTakenSec: e.timeTakenSec,
        StartedAt: new Date(e.startedAt).toISOString(),
        SubmittedAt: e.submittedAt ? new Date(e.submittedAt).toISOString() : '',
      }))
    ),
    'Exam History'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      revisionActivity.map((r) => ({
        Course: r.revisionNote.course.title,
        Chapter: r.revisionNote.chapter ? `Ch.${r.revisionNote.chapter.chapterNumber} ${r.revisionNote.chapter.title}` : 'Course Synthesis',
        Title: r.revisionNote.title,
        ProgressPct: r.progressPercent,
        Completed: r.isCompleted ? 'Yes' : 'No',
        TimeSpentSec: r.totalTimeSec,
        LastViewedAt: new Date(r.lastViewedAt).toISOString(),
      }))
    ),
    'Revision Activity'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      loginHistory.map((l) => ({
        Event: l.eventType,
        Timestamp: new Date(l.createdAt).toISOString(),
        IPAddress: l.ipAddress || '',
        UserAgent: l.userAgent || '',
      }))
    ),
    'Login History'
  );

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const safeName = student.fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return { buffer, filename: `thinkprep-student-${safeName}.xlsx` };
}

export async function getExtendedAdminEngagementAnalytics() {
  const now = new Date();
  const d1 = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const d7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const d30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const d14 = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const [
    activeStudents,
    inactiveStudents,
    new7d,
    new30d,
    dauStudents,
    wauStudents,
    mauStudents,
    totalRevReads,
    completedRevReads,
    revTimeAgg,
    courseExamAgg,
    courseList,
    revByCourseAgg,
    recentUsers,
    recentExams,
    recentRevs,
    recentLogins,
  ] = await Promise.all([
    prisma.user.count({ where: { role: 'STUDENT', isActive: true } }),
    prisma.user.count({ where: { role: 'STUDENT', isActive: false } }),
    prisma.user.count({ where: { role: 'STUDENT', createdAt: { gte: d7 } } }),
    prisma.user.count({ where: { role: 'STUDENT', createdAt: { gte: d30 } } }),
    prisma.user.count({ where: { role: 'STUDENT', lastActiveDate: { gte: d1 } } }),
    prisma.user.count({ where: { role: 'STUDENT', lastActiveDate: { gte: d7 } } }),
    prisma.user.count({ where: { role: 'STUDENT', lastActiveDate: { gte: d30 } } }),
    prisma.revisionReadProgress.count(),
    prisma.revisionReadProgress.count({ where: { isCompleted: true } }),
    prisma.revisionReadProgress.aggregate({ _sum: { totalTimeSec: true } }),
    prisma.examAttempt.groupBy({
      by: ['courseId'],
      where: { status: { in: ['SUBMITTED', 'EXPIRED'] } },
      _count: { _all: true },
      _avg: { percentage: true },
    }),
    prisma.course.findMany({
      where: { isPublished: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, title: true, code: true },
    }),
    prisma.revisionReadProgress.findMany({
      select: { revisionNote: { select: { courseId: true } } },
    }),
    prisma.user.findMany({
      where: { role: 'STUDENT', createdAt: { gte: d14 } },
      select: { createdAt: true },
    }),
    prisma.examAttempt.findMany({
      where: { startedAt: { gte: d14 } },
      select: { startedAt: true },
    }),
    prisma.revisionReadProgress.findMany({
      where: { lastViewedAt: { gte: d14 } },
      select: { lastViewedAt: true },
    }),
    prisma.loginHistory.findMany({
      take: 15,
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { id: true, fullName: true, role: true } } },
    }),
  ]);

  const examCourseMap = new Map(courseExamAgg.map((r) => [r.courseId, { count: r._count._all, avg: r._avg.percentage }]));
  const revCourseCounts = {};
  for (const r of revByCourseAgg) {
    const cid = r.revisionNote.courseId;
    revCourseCounts[cid] = (revCourseCounts[cid] || 0) + 1;
  }

  const mostPracticedCourses = courseList
    .map((c) => {
      const ex = examCourseMap.get(c.id);
      return {
        courseId: c.id,
        title: c.title,
        code: c.code,
        attemptsCount: ex?.count || 0,
        avgScore: ex?.avg != null ? Math.round(ex.avg * 10) / 10 : 0,
        revisionViews: revCourseCounts[c.id] || 0,
      };
    })
    .sort((a, b) => b.attemptsCount - a.attemptsCount || b.revisionViews - a.revisionViews);

  // Build 14-day daily activity chart from real events
  const dailyTrend = new Map();
  for (let d = 13; d >= 0; d--) {
    const dt = new Date(now);
    dt.setDate(dt.getDate() - d);
    const key = dt.toISOString().slice(0, 10);
    dailyTrend.set(key, { date: key, registrations: 0, exams: 0, revisionViews: 0 });
  }
  for (const u of recentUsers) {
    const k = new Date(u.createdAt).toISOString().slice(0, 10);
    if (dailyTrend.has(k)) dailyTrend.get(k).registrations += 1;
  }
  for (const e of recentExams) {
    const k = new Date(e.startedAt).toISOString().slice(0, 10);
    if (dailyTrend.has(k)) dailyTrend.get(k).exams += 1;
  }
  for (const r of recentRevs) {
    const k = new Date(r.lastViewedAt).toISOString().slice(0, 10);
    if (dailyTrend.has(k)) dailyTrend.get(k).revisionViews += 1;
  }

  return {
    studentEngagement: {
      activeStudents,
      inactiveStudents,
      newRegistrations7d: new7d,
      newRegistrations30d: new30d,
      dau: dauStudents,
      wau: wauStudents,
      mau: mauStudents,
      totalRevisionReads: totalRevReads,
      completedRevisionReads: completedRevReads,
      totalRevisionTimeMin: Math.round((revTimeAgg._sum.totalTimeSec || 0) / 60),
    },
    mostPracticedCourses,
    activityTrend14d: [...dailyTrend.values()],
    recentStudentLogins: recentLogins
      .filter((l) => l.user.role === 'STUDENT')
      .map((l) => ({
        id: l.id,
        userId: l.user.id,
        fullName: l.user.fullName,
        eventType: l.eventType,
        createdAt: l.createdAt,
      })),
  };
}
