import prisma from '../lib/prisma.js';
import { AppError } from '../middleware/errorHandler.js';

const STUDENT_SELECT = {
  id: true,
  rating: true,
  category: true,
  likedMost: true,
  improvements: true,
  issuesFaced: true,
  featureRequest: true,
  freeComment: true,
  contactEmail: true,
  status: true,
  adminReply: true,
  repliedAt: true,
  createdAt: true,
  updatedAt: true,
};

export async function createStudentFeedback(userId, payload) {
  const likedMost = payload.likedMost?.trim() || null;
  const improvements = payload.improvements?.trim() || null;
  const issuesFaced = payload.issuesFaced?.trim() || null;
  const featureRequest = payload.featureRequest?.trim() || null;
  const freeComment = payload.freeComment?.trim() || '';
  const contactEmail = payload.contactEmail?.trim() || null;

  if (!freeComment && !likedMost && !improvements && !issuesFaced && !featureRequest) {
    throw new AppError('እባክዎ ቢያንስ አንድ አስተያየት ወይም መልስ ይጻፉ (Please enter at least one comment or answer).', 400);
  }

  const created = await prisma.studentFeedback.create({
    data: {
      userId,
      rating: payload.rating,
      category: payload.category || 'GENERAL',
      likedMost,
      improvements,
      issuesFaced,
      featureRequest,
      freeComment,
      contactEmail,
      status: 'NEW',
    },
    select: STUDENT_SELECT,
  });

  return created;
}

export async function getStudentFeedbackHistory(userId) {
  return prisma.studentFeedback.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: STUDENT_SELECT,
  });
}

export async function listFeedbackForAdmin({
  search = '',
  status = '',
  category = '',
  rating = '',
  page = 1,
  pageSize = 20,
}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safePageSize = Math.min(50, Math.max(1, Number(pageSize) || 20));
  const skip = (safePage - 1) * safePageSize;

  const where = {};
  if (status && ['NEW', 'REVIEWED', 'IN_PROGRESS', 'RESOLVED'].includes(status)) {
    where.status = status;
  }
  if (category && ['GENERAL', 'PRAISE', 'IMPROVEMENT', 'BUG', 'FEATURE_REQUEST'].includes(category)) {
    where.category = category;
  }
  if (rating && Number(rating) >= 1 && Number(rating) <= 5) {
    where.rating = Number(rating);
  }

  const q = String(search || '').trim();
  if (q) {
    where.OR = [
      { freeComment: { contains: q, mode: 'insensitive' } },
      { likedMost: { contains: q, mode: 'insensitive' } },
      { improvements: { contains: q, mode: 'insensitive' } },
      { issuesFaced: { contains: q, mode: 'insensitive' } },
      { featureRequest: { contains: q, mode: 'insensitive' } },
      { adminReply: { contains: q, mode: 'insensitive' } },
      { adminNotes: { contains: q, mode: 'insensitive' } },
      { contactEmail: { contains: q, mode: 'insensitive' } },
      { user: { fullName: { contains: q, mode: 'insensitive' } } },
      { user: { email: { contains: q, mode: 'insensitive' } } },
      { user: { phoneNumber: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const [totalFiltered, rows, totalSubmissions, ratingAgg, statusGroups, categoryGroups, repliedCount] =
    await Promise.all([
      prisma.studentFeedback.count({ where }),
      prisma.studentFeedback.findMany({
        where,
        skip,
        take: safePageSize,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phoneNumber: true,
              sex: true,
              createdAt: true,
            },
          },
        },
      }),
      prisma.studentFeedback.count(),
      prisma.studentFeedback.aggregate({ _avg: { rating: true } }),
      prisma.studentFeedback.groupBy({ by: ['status'], _count: { status: true } }),
      prisma.studentFeedback.groupBy({ by: ['category'], _count: { category: true } }),
      prisma.studentFeedback.count({ where: { adminReply: { not: null } } }),
    ]);

  const countsByStatus = { NEW: 0, REVIEWED: 0, IN_PROGRESS: 0, RESOLVED: 0 };
  for (const s of statusGroups) countsByStatus[s.status] = s._count.status;

  const countsByCategory = { GENERAL: 0, PRAISE: 0, IMPROVEMENT: 0, BUG: 0, FEATURE_REQUEST: 0 };
  for (const c of categoryGroups) countsByCategory[c.category] = c._count.category;

  return {
    summary: {
      totalSubmissions,
      averageRating: ratingAgg._avg.rating ? Math.round(ratingAgg._avg.rating * 100) / 100 : 0,
      countsByStatus,
      countsByCategory,
      repliedCount,
    },
    items: rows.map((row) => ({
      ...row,
      studentEmail: row.user?.email || row.contactEmail || null,
    })),
    pagination: {
      page: safePage,
      pageSize: safePageSize,
      total: totalFiltered,
      totalPages: Math.max(1, Math.ceil(totalFiltered / safePageSize)),
    },
  };
}

export async function updateFeedbackByAdmin(feedbackId, adminUserId, payload) {
  const existing = await prisma.studentFeedback.findUnique({ where: { id: feedbackId } });
  if (!existing) {
    throw new AppError('Feedback submission not found', 404);
  }

  const data = {};
  if (payload.status !== undefined) {
    data.status = payload.status;
  }
  if (payload.adminNotes !== undefined) {
    data.adminNotes = payload.adminNotes === null ? null : String(payload.adminNotes).trim() || null;
  }
  if (payload.adminReply !== undefined) {
    const cleanReply = payload.adminReply === null ? null : String(payload.adminReply).trim() || null;
    data.adminReply = cleanReply;
    if (cleanReply) {
      data.repliedById = adminUserId;
      data.repliedAt = new Date();
      if (!payload.status && existing.status === 'NEW') {
        data.status = 'REVIEWED';
      }
    } else {
      data.repliedById = null;
      data.repliedAt = null;
    }
  }

  const updated = await prisma.studentFeedback.update({
    where: { id: feedbackId },
    data,
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phoneNumber: true,
          sex: true,
          createdAt: true,
        },
      },
    },
  });

  return {
    ...updated,
    studentEmail: updated.user?.email || updated.contactEmail || null,
  };
}
