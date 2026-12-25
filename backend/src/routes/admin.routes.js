import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import * as XLSX from 'xlsx';
import prisma from '../lib/prisma.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { getAllConfigs, updateConfig } from '../services/config.service.js';
import {
  exportStudentReportXlsx,
  getExtendedAdminEngagementAnalytics,
  getStudentDetailedProfile,
  listStudentsForAdmin,
  toggleStudentAccountStatus,
} from '../services/adminStudents.service.js';
import { listFeedbackForAdmin, updateFeedbackByAdmin } from '../services/feedback.service.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.use(authenticate, requireRole('ADMIN'));

// ---------- Academic Hierarchy ----------
router.get('/hierarchy', async (_req, res, next) => {
  try {
    const [universities, academicYears] = await Promise.all([
      prisma.university.findMany({ include: { departments: true }, orderBy: { name: 'asc' } }),
      prisma.academicYear.findMany({ include: { semesters: { orderBy: { number: 'asc' } } }, orderBy: { startYear: 'desc' } }),
    ]);
    res.json({ universities, academicYears });
  } catch (err) {
    next(err);
  }
});

router.post('/universities', async (req, res, next) => {
  try {
    const data = z.object({ name: z.string().min(2), code: z.string().min(2), country: z.string().optional() }).parse(req.body);
    const university = await prisma.university.create({ data });
    res.status(201).json({ university });
  } catch (err) {
    next(err);
  }
});

router.post('/departments', async (req, res, next) => {
  try {
    const data = z.object({ universityId: z.string(), name: z.string().min(2), code: z.string().min(2) }).parse(req.body);
    const department = await prisma.department.create({ data });
    res.status(201).json({ department });
  } catch (err) {
    next(err);
  }
});

router.post('/academic-years', async (req, res, next) => {
  try {
    const data = z.object({ name: z.string().min(2), startYear: z.number().int(), endYear: z.number().int(), isCurrent: z.boolean().optional() }).parse(req.body);
    const academicYear = await prisma.academicYear.create({
      data: {
        ...data,
        semesters: {
          create: [
            { name: 'Semester I', number: 1 },
            { name: 'Semester II', number: 2 },
          ],
        },
      },
      include: { semesters: true },
    });
    res.status(201).json({ academicYear });
  } catch (err) {
    next(err);
  }
});

// ---------- Courses, Chapters, Topics ----------
const courseSchema = z.object({
  title: z.string().min(2),
  code: z.string().min(2),
  description: z.string().optional().nullable(),
  icon: z.string().optional(),
  color: z.string().optional(),
  universityId: z.string().optional().nullable(),
  departmentId: z.string().optional().nullable(),
  semesterId: z.string().optional().nullable(),
  isPublished: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

router.post('/courses', async (req, res, next) => {
  try {
    const data = courseSchema.parse(req.body);
    const course = await prisma.course.create({ data });
    res.status(201).json({ course });
  } catch (err) {
    next(err);
  }
});

router.patch('/courses/:id', async (req, res, next) => {
  try {
    const data = courseSchema.partial().parse(req.body);
    const course = await prisma.course.update({ where: { id: req.params.id }, data });
    res.json({ course });
  } catch (err) {
    next(err);
  }
});

router.delete('/courses/:id', async (req, res, next) => {
  try {
    await prisma.course.delete({ where: { id: req.params.id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

const chapterSchema = z.object({
  courseId: z.string(),
  chapterNumber: z.number().int().min(1),
  title: z.string().min(2),
  description: z.string().optional().nullable(),
  isPublished: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

router.post('/chapters', async (req, res, next) => {
  try {
    const data = chapterSchema.parse(req.body);
    const chapter = await prisma.chapter.create({
      data: { ...data, sortOrder: data.sortOrder ?? data.chapterNumber },
    });
    res.status(201).json({ chapter });
  } catch (err) {
    next(err);
  }
});

router.patch('/chapters/:id', async (req, res, next) => {
  try {
    const data = chapterSchema.partial().parse(req.body);
    const chapter = await prisma.chapter.update({ where: { id: req.params.id }, data });
    res.json({ chapter });
  } catch (err) {
    next(err);
  }
});

router.delete('/chapters/:id', async (req, res, next) => {
  try {
    await prisma.chapter.delete({ where: { id: req.params.id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

const topicSchema = z.object({
  chapterId: z.string(),
  title: z.string().min(2),
  description: z.string().optional().nullable(),
  sortOrder: z.number().int().optional(),
  prerequisiteTopicId: z.string().optional().nullable(),
});

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

router.post('/topics', async (req, res, next) => {
  try {
    const data = topicSchema.parse(req.body);
    const slug = `${slugify(data.title)}-${Date.now().toString(36).slice(-4)}`;
    const topic = await prisma.topic.create({
      data: { ...data, slug },
    });
    res.status(201).json({ topic });
  } catch (err) {
    next(err);
  }
});

router.patch('/topics/:id', async (req, res, next) => {
  try {
    const data = topicSchema.partial().parse(req.body);
    const topic = await prisma.topic.update({ where: { id: req.params.id }, data });
    res.json({ topic });
  } catch (err) {
    next(err);
  }
});

router.delete('/topics/:id', async (req, res, next) => {
  try {
    await prisma.topic.delete({ where: { id: req.params.id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Questions CRUD & Workflow ----------
const questionPayloadSchema = z.object({
  courseId: z.string(),
  primaryChapterId: z.string().optional().nullable(),
  title: z.string().optional().nullable(),
  prompt: z.string().min(5),
  questionType: z.enum(['MCQ', 'TRUE_FALSE', 'SHORT_ANSWER']),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD', 'ADVANCED']).default('MEDIUM'),
  cognitiveLevel: z
    .enum(['UNDERSTANDING', 'APPLICATION', 'ANALYSIS', 'COMPARISON', 'EVALUATION', 'INTEGRATION'])
    .default('UNDERSTANDING'),
  marks: z.number().int().min(1).max(50).default(1),
  sourceRef: z.string().optional().nullable(),
  mediaUrl: z.string().optional().nullable(),
  formulaLatex: z.string().optional().nullable(),
  correctBool: z.boolean().optional().nullable(),
  correctedStatement: z.string().optional().nullable(),
  modelAnswer: z.string().optional().nullable(),
  essentialPoints: z.array(z.string()).optional().nullable(),
  markingRubric: z.string().optional().nullable(),
  keyConcept: z.string().optional().nullable(),
  explanation: z.string().min(3),
  isIntegrated: z.boolean().optional(),
  isCrossChapter: z.boolean().optional(),
  status: z.enum(['DRAFT', 'UNDER_REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED']).default('DRAFT'),
  flagForReview: z.boolean().optional(),
  reviewNote: z.string().optional().nullable(),
  topicIds: z.array(z.string()).default([]),
  chapterIds: z.array(z.string()).default([]),
  concepts: z.array(z.string()).default([]),
  options: z
    .array(
      z.object({
        label: z.string(),
        text: z.string(),
        isCorrect: z.boolean(),
        distractorExplanation: z.string().optional().nullable(),
      })
    )
    .optional(),
});

router.get('/questions', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 20)));
    const { courseId, chapterId, topicId, questionType, difficulty, cognitiveLevel, status, search, flagged } =
      req.query;

    const where = {
      ...(courseId ? { courseId } : {}),
      ...(questionType ? { questionType } : {}),
      ...(difficulty ? { difficulty } : {}),
      ...(cognitiveLevel ? { cognitiveLevel } : {}),
      ...(status ? { status } : {}),
      ...(flagged === 'true' ? { flagForReview: true } : {}),
      ...(chapterId
        ? { OR: [{ primaryChapterId: chapterId }, { chapterLinks: { some: { chapterId } } }] }
        : {}),
      ...(topicId ? { topicLinks: { some: { topicId } } } : {}),
      ...(search
        ? {
            OR: [
              { prompt: { contains: search, mode: 'insensitive' } },
              { title: { contains: search, mode: 'insensitive' } },
              { explanation: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, questions] = await Promise.all([
      prisma.question.count({ where }),
      prisma.question.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ createdAt: 'desc' }],
        include: {
          course: { select: { id: true, title: true, code: true } },
          primaryChapter: { select: { id: true, chapterNumber: true, title: true } },
          options: { orderBy: { sortOrder: 'asc' } },
          topicLinks: { include: { topic: { select: { id: true, title: true } } } },
          chapterLinks: { include: { chapter: { select: { id: true, chapterNumber: true, title: true } } } },
          conceptLinks: { include: { concept: { select: { id: true, name: true } } } },
        },
      }),
    ]);

    res.json({
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      questions,
    });
  } catch (err) {
    next(err);
  }
});

async function upsertQuestionRelations(tx, questionId, { topicIds, chapterIds, primaryChapterId, concepts }) {
  const uniqueChapters = [...new Set([...(chapterIds || []), ...(primaryChapterId ? [primaryChapterId] : [])])];
  if (uniqueChapters.length > 0) {
    await tx.questionChapter.createMany({
      data: uniqueChapters.map((chapterId) => ({ questionId, chapterId })),
      skipDuplicates: true,
    });
  }

  const uniqueTopics = [...new Set(topicIds || [])];
  if (uniqueTopics.length > 0) {
    await tx.questionTopic.createMany({
      data: uniqueTopics.map((topicId, idx) => ({ questionId, topicId, isPrimary: idx === 0 })),
      skipDuplicates: true,
    });
  }

  for (const name of [...new Set((concepts || []).map((c) => c.trim()).filter(Boolean))]) {
    const concept = await tx.concept.upsert({
      where: { name },
      create: { name },
      update: {},
    });
    await tx.questionConcept.create({
      data: { questionId, conceptId: concept.id },
    });
  }
}

router.post('/questions', async (req, res, next) => {
  try {
    const data = questionPayloadSchema.parse(req.body);
    if (data.questionType === 'MCQ' && (!data.options || data.options.length !== 4)) {
      throw new AppError('MCQs must have exactly 4 options');
    }

    const created = await prisma.$transaction(async (tx) => {
      const q = await tx.question.create({
        data: {
          courseId: data.courseId,
          primaryChapterId: data.primaryChapterId || null,
          title: data.title || null,
          prompt: data.prompt,
          questionType: data.questionType,
          difficulty: data.difficulty,
          cognitiveLevel: data.cognitiveLevel,
          marks: data.marks,
          sourceRef: data.sourceRef || null,
          mediaUrl: data.mediaUrl || null,
          formulaLatex: data.formulaLatex || null,
          correctBool: data.correctBool ?? null,
          correctedStatement: data.correctedStatement || null,
          modelAnswer: data.modelAnswer || null,
          essentialPoints: data.essentialPoints || null,
          markingRubric: data.markingRubric || null,
          keyConcept: data.keyConcept || null,
          explanation: data.explanation,
          isIntegrated: Boolean(data.isIntegrated || data.topicIds.length > 1),
          isCrossChapter: Boolean(data.isCrossChapter || data.chapterIds.length > 1),
          status: data.status,
          flagForReview: Boolean(data.flagForReview),
          reviewNote: data.reviewNote || null,
          createdById: req.user.id,
          options: data.options
            ? {
                create: data.options.map((o, idx) => ({
                  label: o.label,
                  text: o.text,
                  isCorrect: o.isCorrect,
                  distractorExplanation: o.distractorExplanation || null,
                  sortOrder: idx,
                })),
              }
            : undefined,
        },
      });
      await upsertQuestionRelations(tx, q.id, data);
      return q;
    });

    res.status(201).json({ question: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/questions/:id', async (req, res, next) => {
  try {
    const data = questionPayloadSchema.partial().parse(req.body);
    const updated = await prisma.$transaction(async (tx) => {
      const q = await tx.question.update({
        where: { id: req.params.id },
        data: {
          ...(data.courseId !== undefined ? { courseId: data.courseId } : {}),
          ...(data.primaryChapterId !== undefined ? { primaryChapterId: data.primaryChapterId } : {}),
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.prompt !== undefined ? { prompt: data.prompt } : {}),
          ...(data.questionType !== undefined ? { questionType: data.questionType } : {}),
          ...(data.difficulty !== undefined ? { difficulty: data.difficulty } : {}),
          ...(data.cognitiveLevel !== undefined ? { cognitiveLevel: data.cognitiveLevel } : {}),
          ...(data.marks !== undefined ? { marks: data.marks } : {}),
          ...(data.sourceRef !== undefined ? { sourceRef: data.sourceRef } : {}),
          ...(data.mediaUrl !== undefined ? { mediaUrl: data.mediaUrl } : {}),
          ...(data.formulaLatex !== undefined ? { formulaLatex: data.formulaLatex } : {}),
          ...(data.correctBool !== undefined ? { correctBool: data.correctBool } : {}),
          ...(data.correctedStatement !== undefined ? { correctedStatement: data.correctedStatement } : {}),
          ...(data.modelAnswer !== undefined ? { modelAnswer: data.modelAnswer } : {}),
          ...(data.essentialPoints !== undefined ? { essentialPoints: data.essentialPoints } : {}),
          ...(data.markingRubric !== undefined ? { markingRubric: data.markingRubric } : {}),
          ...(data.keyConcept !== undefined ? { keyConcept: data.keyConcept } : {}),
          ...(data.explanation !== undefined ? { explanation: data.explanation } : {}),
          ...(data.isIntegrated !== undefined ? { isIntegrated: data.isIntegrated } : {}),
          ...(data.isCrossChapter !== undefined ? { isCrossChapter: data.isCrossChapter } : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.flagForReview !== undefined ? { flagForReview: data.flagForReview } : {}),
          ...(data.reviewNote !== undefined ? { reviewNote: data.reviewNote } : {}),
        },
      });

      if (data.options) {
        await tx.questionOption.deleteMany({ where: { questionId: q.id } });
        await tx.questionOption.createMany({
          data: data.options.map((o, idx) => ({
            questionId: q.id,
            label: o.label,
            text: o.text,
            isCorrect: o.isCorrect,
            distractorExplanation: o.distractorExplanation || null,
            sortOrder: idx,
          })),
        });
      }

      if (data.topicIds) {
        await tx.questionTopic.deleteMany({ where: { questionId: q.id } });
      }
      if (data.chapterIds) {
        await tx.questionChapter.deleteMany({ where: { questionId: q.id } });
      }
      if (data.concepts) {
        await tx.questionConcept.deleteMany({ where: { questionId: q.id } });
      }

      if (data.topicIds || data.chapterIds || data.concepts) {
        await upsertQuestionRelations(tx, q.id, {
          topicIds: data.topicIds || [],
          chapterIds: data.chapterIds || [],
          primaryChapterId: data.primaryChapterId ?? q.primaryChapterId,
          concepts: data.concepts || [],
        });
      }

      return q;
    });

    res.json({ question: updated });
  } catch (err) {
    next(err);
  }
});

router.patch('/questions/:id/status', async (req, res, next) => {
  try {
    const { status, reviewNote, flagForReview } = z
      .object({
        status: z.enum(['DRAFT', 'UNDER_REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED']),
        reviewNote: z.string().optional().nullable(),
        flagForReview: z.boolean().optional(),
      })
      .parse(req.body);

    const question = await prisma.question.update({
      where: { id: req.params.id },
      data: {
        status,
        reviewedById: req.user.id,
        ...(reviewNote !== undefined ? { reviewNote } : {}),
        ...(flagForReview !== undefined ? { flagForReview } : { flagForReview: false }),
      },
    });
    res.json({ question });
  } catch (err) {
    next(err);
  }
});

router.post('/questions/:id/duplicate', async (req, res, next) => {
  try {
    const src = await prisma.question.findUnique({
      where: { id: req.params.id },
      include: { options: true, topicLinks: true, chapterLinks: true, conceptLinks: true },
    });
    if (!src) throw new AppError('Question not found', 404);

    const duplicate = await prisma.question.create({
      data: {
        courseId: src.courseId,
        primaryChapterId: src.primaryChapterId,
        title: src.title ? `${src.title} (Copy)` : null,
        prompt: src.prompt,
        questionType: src.questionType,
        difficulty: src.difficulty,
        cognitiveLevel: src.cognitiveLevel,
        marks: src.marks,
        sourceRef: src.sourceRef,
        mediaUrl: src.mediaUrl,
        formulaLatex: src.formulaLatex,
        correctBool: src.correctBool,
        correctedStatement: src.correctedStatement,
        modelAnswer: src.modelAnswer,
        essentialPoints: src.essentialPoints,
        markingRubric: src.markingRubric,
        keyConcept: src.keyConcept,
        explanation: src.explanation,
        isIntegrated: src.isIntegrated,
        isCrossChapter: src.isCrossChapter,
        status: 'DRAFT',
        createdById: req.user.id,
        options: {
          create: src.options.map((o) => ({
            label: o.label,
            text: o.text,
            isCorrect: o.isCorrect,
            distractorExplanation: o.distractorExplanation,
            sortOrder: o.sortOrder,
          })),
        },
        topicLinks: {
          create: src.topicLinks.map((t) => ({ topicId: t.topicId, isPrimary: t.isPrimary })),
        },
        chapterLinks: {
          create: src.chapterLinks.map((c) => ({ chapterId: c.chapterId })),
        },
        conceptLinks: {
          create: src.conceptLinks.map((c) => ({ conceptId: c.conceptId })),
        },
      },
    });
    res.status(201).json({ question: duplicate });
  } catch (err) {
    next(err);
  }
});

router.delete('/questions/:id', async (req, res, next) => {
  try {
    await prisma.question.delete({ where: { id: req.params.id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Bulk Import Template, Preview Validation, Commit & Export ----------
router.get('/questions/template', (_req, res) => {
  const sampleRows = [
    {
      courseCode: 'LOGIC-101',
      chapterNumber: 3,
      topicTitle: 'Lesson 1: Philosophy of Language',
      questionType: 'MCQ',
      difficulty: 'MEDIUM',
      cognitiveLevel: 'UNDERSTANDING',
      marks: 1,
      title: 'Sample Conceptual Question',
      prompt: 'Which statement best describes cognitive meaning?',
      optionA: 'Conveying feelings only',
      optionB: 'Conveying factual information',
      optionC: 'Changing grammar rules',
      optionD: 'Replacing definitions',
      correctAnswer: 'B',
      distractorA: 'Emotive meaning expresses feelings, not cognitive meaning.',
      distractorB: '',
      distractorC: 'Grammar rules belong to syntax.',
      distractorD: 'Definitions clarify terms rather than replace cognitive meaning.',
      correctedStatement: '',
      modelAnswer: '',
      essentialPoints: '',
      explanation: 'Cognitive meaning conveys factual information that can be evaluated as true or false.',
      concepts: 'Cognitive meaning; Emotive meaning',
      status: 'PUBLISHED',
    },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Questions');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="exaboost_question_template.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

function validateImportRows(rows, coursesByCode) {
  const validRows = [];
  const errors = [];

  rows.forEach((raw, idx) => {
    const rowNum = idx + 2;
    const rowErrors = [];
    const courseCode = String(raw.courseCode || '').trim();
    const course = coursesByCode.get(courseCode);
    if (!course) rowErrors.push(`Unknown courseCode "${courseCode}"`);

    const qType = String(raw.questionType || '').trim().toUpperCase();
    if (!['MCQ', 'TRUE_FALSE', 'SHORT_ANSWER'].includes(qType)) {
      rowErrors.push(`Invalid questionType "${raw.questionType}" (use MCQ, TRUE_FALSE, or SHORT_ANSWER)`);
    }

    const prompt = String(raw.prompt || '').trim();
    if (!prompt) rowErrors.push('Missing prompt');

    const explanation = String(raw.explanation || '').trim();
    if (!explanation) rowErrors.push('Missing explanation');

    const chNum = Number(raw.chapterNumber);
    const chapter = course?.chapters.find((c) => c.chapterNumber === chNum);
    if (!chapter) rowErrors.push(`Chapter ${raw.chapterNumber} not found in course ${courseCode}`);

    const topicTitle = String(raw.topicTitle || '').trim();
    const topic = chapter?.topics.find((t) => t.title.toLowerCase() === topicTitle.toLowerCase());
    if (topicTitle && !topic) rowErrors.push(`Topic "${topicTitle}" not found in Chapter ${chNum}`);

    let correctAnswer = String(raw.correctAnswer || '').trim();
    if (qType === 'MCQ') {
      if (!raw.optionA || !raw.optionB || !raw.optionC || !raw.optionD) {
        rowErrors.push('MCQ requires optionA, optionB, optionC, and optionD');
      }
      if (!['A', 'B', 'C', 'D'].includes(correctAnswer.toUpperCase())) {
        rowErrors.push('MCQ correctAnswer must be A, B, C, or D');
      }
    } else if (qType === 'TRUE_FALSE') {
      const upper = correctAnswer.toUpperCase();
      if (!['TRUE', 'FALSE'].includes(upper)) {
        rowErrors.push('TRUE_FALSE correctAnswer must be TRUE or FALSE');
      }
      if (upper === 'FALSE' && !String(raw.correctedStatement || '').trim()) {
        rowErrors.push('False True/False statements require correctedStatement');
      }
    } else if (qType === 'SHORT_ANSWER') {
      if (!String(raw.modelAnswer || '').trim()) {
        rowErrors.push('SHORT_ANSWER requires modelAnswer');
      }
    }

    if (rowErrors.length > 0) {
      errors.push({ rowNumber: rowNum, prompt: prompt.slice(0, 80), errors: rowErrors });
    } else {
      validRows.push({
        rowNumber: rowNum,
        courseId: course.id,
        courseCode,
        chapterId: chapter.id,
        topicId: topic?.id || null,
        questionType: qType,
        difficulty: ['EASY', 'MEDIUM', 'HARD', 'ADVANCED'].includes(String(raw.difficulty || '').toUpperCase())
          ? String(raw.difficulty).toUpperCase()
          : 'MEDIUM',
        cognitiveLevel: [
          'UNDERSTANDING',
          'APPLICATION',
          'ANALYSIS',
          'COMPARISON',
          'EVALUATION',
          'INTEGRATION',
        ].includes(String(raw.cognitiveLevel || '').toUpperCase())
          ? String(raw.cognitiveLevel).toUpperCase()
          : 'UNDERSTANDING',
        marks: Math.max(1, Number(raw.marks || 1)),
        title: raw.title ? String(raw.title).trim() : null,
        prompt,
        explanation,
        options:
          qType === 'MCQ'
            ? ['A', 'B', 'C', 'D'].map((lt) => ({
                label: lt,
                text: String(raw[`option${lt}`]).trim(),
                isCorrect: correctAnswer.toUpperCase() === lt,
                distractorExplanation: raw[`distractor${lt}`] ? String(raw[`distractor${lt}`]).trim() : null,
              }))
            : null,
        correctBool: qType === 'TRUE_FALSE' ? correctAnswer.toUpperCase() === 'TRUE' : null,
        correctedStatement: raw.correctedStatement ? String(raw.correctedStatement).trim() : null,
        modelAnswer: raw.modelAnswer ? String(raw.modelAnswer).trim() : null,
        essentialPoints: raw.essentialPoints
          ? String(raw.essentialPoints)
              .split(';')
              .map((s) => s.trim())
              .filter(Boolean)
          : null,
        concepts: raw.concepts
          ? String(raw.concepts)
              .split(/[;,]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        status: ['DRAFT', 'UNDER_REVIEW', 'APPROVED', 'PUBLISHED'].includes(String(raw.status || '').toUpperCase())
          ? String(raw.status).toUpperCase()
          : 'UNDER_REVIEW',
      });
    }
  });

  return { validRows, errors };
}

router.post('/questions/import/preview', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw new AppError('Please upload a CSV or Excel file');
    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    const courses = await prisma.course.findMany({
      include: { chapters: { include: { topics: true } } },
    });
    const coursesByCode = new Map(courses.map((c) => [c.code, c]));
    const { validRows, errors } = validateImportRows(rows, coursesByCode);

    res.json({
      totalRows: rows.length,
      validCount: validRows.length,
      errorCount: errors.length,
      validRows,
      errors,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/questions/import/commit', async (req, res, next) => {
  try {
    const { rows } = z.object({ rows: z.array(z.any()).min(1) }).parse(req.body);
    let createdCount = 0;

    await prisma.$transaction(async (tx) => {
      for (const r of rows) {
        const q = await tx.question.create({
          data: {
            courseId: r.courseId,
            primaryChapterId: r.chapterId,
            title: r.title,
            prompt: r.prompt,
            questionType: r.questionType,
            difficulty: r.difficulty,
            cognitiveLevel: r.cognitiveLevel,
            marks: r.marks,
            correctBool: r.correctBool,
            correctedStatement: r.correctedStatement,
            modelAnswer: r.modelAnswer,
            essentialPoints: r.essentialPoints,
            explanation: r.explanation,
            status: r.status || 'UNDER_REVIEW',
            createdById: req.user.id,
            options: r.options
              ? {
                  create: r.options.map((o, idx) => ({
                    label: o.label,
                    text: o.text,
                    isCorrect: o.isCorrect,
                    distractorExplanation: o.distractorExplanation,
                    sortOrder: idx,
                  })),
                }
              : undefined,
          },
        });
        await upsertQuestionRelations(tx, q.id, {
          topicIds: r.topicId ? [r.topicId] : [],
          chapterIds: [r.chapterId],
          primaryChapterId: r.chapterId,
          concepts: r.concepts || [],
        });
        createdCount++;
      }
    });

    res.status(201).json({ importedCount: createdCount });
  } catch (err) {
    next(err);
  }
});

router.get('/questions/export', async (req, res, next) => {
  try {
    const questions = await prisma.question.findMany({
      where: req.query.courseId ? { courseId: req.query.courseId } : {},
      include: {
        course: { select: { code: true } },
        primaryChapter: { select: { chapterNumber: true } },
        options: { orderBy: { sortOrder: 'asc' } },
        topicLinks: { include: { topic: { select: { title: true } } } },
        conceptLinks: { include: { concept: { select: { name: true } } } },
      },
      orderBy: [{ courseId: 'asc' }, { createdAt: 'asc' }],
    });

    const flat = questions.map((q) => {
      const optMap = Object.fromEntries(q.options.map((o) => [o.label, o]));
      const correctOpt = q.options.find((o) => o.isCorrect);
      return {
        id: q.id,
        courseCode: q.course.code,
        chapterNumber: q.primaryChapter?.chapterNumber || '',
        topics: q.topicLinks.map((t) => t.topic.title).join('; '),
        questionType: q.questionType,
        difficulty: q.difficulty,
        cognitiveLevel: q.cognitiveLevel,
        marks: q.marks,
        status: q.status,
        title: q.title || '',
        prompt: q.prompt,
        optionA: optMap.A?.text || '',
        optionB: optMap.B?.text || '',
        optionC: optMap.C?.text || '',
        optionD: optMap.D?.text || '',
        correctAnswer:
          q.questionType === 'MCQ'
            ? correctOpt?.label || ''
            : q.questionType === 'TRUE_FALSE'
            ? String(q.correctBool)
            : q.modelAnswer || '',
        correctedStatement: q.correctedStatement || '',
        explanation: q.explanation,
        concepts: q.conceptLinks.map((c) => c.concept.name).join('; '),
      };
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(flat);
    XLSX.utils.book_append_sheet(wb, ws, 'QuestionBank');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Disposition', 'attachment; filename="exaboost_question_bank.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

// ---------- Exam Configurations ----------
const examConfigSchema = z.object({
  courseId: z.string(),
  title: z.string().min(2),
  formatType: z.string().default('MOCK_MIDTERM'),
  instructions: z.string().min(5),
  totalQuestions: z.number().int().min(1).max(200),
  mcqCount: z.number().int().min(0),
  tfCount: z.number().int().min(0),
  saCount: z.number().int().min(0),
  durationMinutes: z.number().int().min(1).max(240),
  difficultyFilter: z.string().optional().nullable(),
  chapterIds: z.array(z.string()).optional().nullable(),
  isActive: z.boolean().optional(),
});

router.get('/exam-configs', async (_req, res, next) => {
  try {
    const configs = await prisma.examConfiguration.findMany({
      include: { course: { select: { id: true, title: true, code: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ configs });
  } catch (err) {
    next(err);
  }
});

router.post('/exam-configs', async (req, res, next) => {
  try {
    const data = examConfigSchema.parse(req.body);
    const config = await prisma.examConfiguration.create({
      data: { ...data, createdById: req.user.id },
    });
    res.status(201).json({ config });
  } catch (err) {
    next(err);
  }
});

router.patch('/exam-configs/:id', async (req, res, next) => {
  try {
    const data = examConfigSchema.partial().parse(req.body);
    const config = await prisma.examConfiguration.update({ where: { id: req.params.id }, data });
    res.json({ config });
  } catch (err) {
    next(err);
  }
});

router.delete('/exam-configs/:id', async (req, res, next) => {
  try {
    await prisma.examConfiguration.delete({ where: { id: req.params.id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Platform Configs & Aggregated Admin Analytics ----------
router.get('/configs', async (_req, res, next) => {
  try {
    const configs = await getAllConfigs();
    res.json({ configs });
  } catch (err) {
    next(err);
  }
});

router.put('/configs/:key', async (req, res, next) => {
  try {
    const config = await updateConfig(req.params.key, req.body.value || req.body, req.body.description);
    res.json({ config });
  } catch (err) {
    next(err);
  }
});

router.get('/analytics', async (_req, res, next) => {
  try {
    const [
      totalStudents,
      totalCourses,
      totalQuestions,
      publishedQuestions,
      flaggedQuestions,
      totalAttempts,
      avgScoreAgg,
      questionsByStatus,
      weakestTopics,
      engagement,
    ] = await Promise.all([
      prisma.user.count({ where: { role: 'STUDENT' } }),
      prisma.course.count(),
      prisma.question.count(),
      prisma.question.count({ where: { status: 'PUBLISHED' } }),
      prisma.question.count({ where: { flagForReview: true } }),
      prisma.examAttempt.count({ where: { status: { in: ['SUBMITTED', 'EXPIRED'] } } }),
      prisma.examAttempt.aggregate({
        where: { status: { in: ['SUBMITTED', 'EXPIRED'] } },
        _avg: { percentage: true },
      }),
      prisma.question.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.topicMastery.groupBy({
        by: ['topicId'],
        _avg: { masteryScore: true },
        _sum: { attemptsCount: true },
        orderBy: { _avg: { masteryScore: 'asc' } },
        take: 10,
      }),
      getExtendedAdminEngagementAnalytics(),
    ]);

    const topicIds = weakestTopics.map((w) => w.topicId);
    const topics = await prisma.topic.findMany({
      where: { id: { in: topicIds } },
      include: { chapter: { include: { course: { select: { title: true } } } } },
    });
    const topicMap = new Map(topics.map((t) => [t.id, t]));

    res.json({
      overview: {
        totalStudents,
        totalCourses,
        totalQuestions,
        publishedQuestions,
        flaggedQuestions,
        totalAttempts,
        averageExamScore: Math.round((avgScoreAgg._avg.percentage || 0) * 10) / 10,
      },
      questionsByStatus: questionsByStatus.map((s) => ({ status: s.status, count: s._count._all })),
      hardestTopics: weakestTopics.map((w) => {
        const t = topicMap.get(w.topicId);
        return {
          topicId: w.topicId,
          topicTitle: t?.title || 'Topic',
          courseTitle: t?.chapter.course.title || '',
          avgMastery: Math.round((w._avg.masteryScore || 0) * 10) / 10,
          totalAttempts: w._sum.attemptsCount || 0,
        };
      }),
      ...engagement,
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Student Management & Activity Monitoring ----------
router.get('/students', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(50, Math.max(5, Number(req.query.pageSize || 15)));
    const data = await listStudentsForAdmin({
      search: req.query.search || '',
      status: req.query.status || 'all',
      sex: req.query.sex || 'all',
      sortBy: req.query.sortBy || 'createdAt',
      sortOrder: req.query.sortOrder || 'desc',
      page,
      pageSize,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/students/:id', async (req, res, next) => {
  try {
    const profile = await getStudentDetailedProfile(req.params.id);
    res.json(profile);
  } catch (err) {
    next(err);
  }
});

router.patch('/students/:id/status', async (req, res, next) => {
  try {
    const body = z.object({ isActive: z.boolean() }).parse(req.body);
    const student = await toggleStudentAccountStatus(req.params.id, body.isActive);
    res.json({ student });
  } catch (err) {
    next(err);
  }
});

router.get('/students/:id/export', async (req, res, next) => {
  try {
    const { buffer, filename } = await exportStudentReportXlsx(req.params.id);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

// ---------- Student Feedback & Suggestions Management ----------
router.get('/feedback', async (req, res, next) => {
  try {
    const data = await listFeedbackForAdmin({
      search: req.query.search || '',
      status: req.query.status || '',
      category: req.query.category || '',
      rating: req.query.rating || '',
      page: req.query.page || 1,
      pageSize: req.query.pageSize || 20,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.patch('/feedback/:id', async (req, res, next) => {
  try {
    const body = z
      .object({
        status: z.enum(['NEW', 'REVIEWED', 'IN_PROGRESS', 'RESOLVED']).optional(),
        adminNotes: z.string().max(4000).nullable().optional(),
        adminReply: z.string().max(4000).nullable().optional(),
      })
      .parse(req.body);
    const feedback = await updateFeedbackByAdmin(req.params.id, req.user.id, body);
    res.json({ feedback });
  } catch (err) {
    next(err);
  }
});

export default router;
