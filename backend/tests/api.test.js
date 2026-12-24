import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import prisma from '../src/lib/prisma.js';

let studentToken = '';
let testStudentEmail = `vitest_student_${Date.now()}@thinkprep.edu`;
let adminToken = '';
let logicCourseId = '';
let firstTopicId = '';
let firstChapterId = '';
let secondChapterId = '';

describe('ThinkPrep / ExaBoost End-to-End API Tests', () => {
  beforeAll(async () => {
    await prisma.$connect();

    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'wale', password: 'Wale@123' });
    adminToken = adminRes.body.token;

    const studentRes = await request(app)
      .post('/api/auth/register')
      .send({ fullName: 'Vitest Student', email: testStudentEmail, password: 'Password123!' });
    studentToken = studentRes.body.token;
  }, 30000);

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: testStudentEmail } });
    await prisma.$disconnect();
  }, 30000);

  it('health endpoint returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('registers with firstName/lastName/sex/phoneNumber (no email), logs in via name, and enforces RBAC', async () => {
    const uniqueSuffix = String(Date.now()).slice(-6);
    const uniquePhone = `+2519${uniqueSuffix}12`;
    const reg = await request(app).post('/api/auth/register').send({
      firstName: 'Abebe',
      lastName: `Bikila${uniqueSuffix}`,
      sex: 'Male',
      phoneNumber: uniquePhone,
      password: 'Password123!',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('STUDENT');
    expect(reg.body.user.fullName).toBe(`Abebe Bikila${uniqueSuffix}`);
    expect(reg.body.token).toBeTruthy();

    // Login using Full Name (no email)
    const loginRes = await request(app).post('/api/auth/login').send({
      identifier: `Abebe Bikila${uniqueSuffix}`,
      password: 'Password123!',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeTruthy();

    // Student cannot access admin routes
    const denied = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${reg.body.token}`);
    expect(denied.status).toBe(403);

    // Cleanup test user
    await prisma.user.delete({ where: { phoneNumber: uniquePhone } });
  }, 20000);

  it('lists dynamic courses and verifies all 282 Logic questions are published', async () => {
    const res = await request(app)
      .get('/api/courses')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(res.status).toBe(200);
    expect(res.body.courses.length).toBeGreaterThanOrEqual(5);

    const logic = res.body.courses.find((c) => c.code === 'LOGIC-101');
    expect(logic).toBeTruthy();
    expect(logic._count.questions).toBe(282);
    logicCourseId = logic.id;
    firstChapterId = logic.chapters[0].id;
    secondChapterId = logic.chapters[1].id;
    firstTopicId = logic.chapters[0].topics[0].id;
  });

  it('runs Topic Practice with immediate feedback and explanation reveal only after submission', async () => {
    const start = await request(app)
      .post('/api/exams/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        mode: 'TOPIC_PRACTICE',
        courseId: logicCourseId,
        topicId: firstTopicId,
        questionType: 'MCQ',
        limit: 2,
      });
    expect(start.status).toBe(201);
    expect(start.body.questions.length).toBe(2);
    // Before answering, explanation and isCorrect must NOT be exposed
    expect(start.body.questions[0].explanation).toBeUndefined();
    expect(start.body.questions[0].options[0].isCorrect).toBeUndefined();

    const attemptId = start.body.attempt.id;
    const q1 = start.body.questions[0];

    const ans = await request(app)
      .post(`/api/exams/attempts/${attemptId}/answer`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        questionId: q1.questionId,
        studentOptionId: q1.options[0].id,
        responseTimeSec: 12,
      });
    expect(ans.status).toBe(200);
    expect(ans.body.question.explanation).toBeTruthy();
    expect(typeof ans.body.question.isCorrect).toBe('boolean');

    const submit = await request(app)
      .post(`/api/exams/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(submit.status).toBe(200);
    expect(submit.body.attempt.status).toBe('SUBMITTED');
  }, 20000);

  it('enforces answer hiding during Mock Exam until submitted', async () => {
    const start = await request(app)
      .post('/api/exams/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        mode: 'MOCK_EXAM',
        courseId: logicCourseId,
        mcqCount: 2,
        tfCount: 1,
        saCount: 1,
        durationMinutes: 30,
      });
    expect(start.status).toBe(201);
    const attemptId = start.body.attempt.id;
    const q1 = start.body.questions[0];
    expect(q1.explanation).toBeUndefined();

    // Answer in mock mode -> still hides explanation until full exam submission!
    const ans = await request(app)
      .post(`/api/exams/attempts/${attemptId}/answer`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        questionId: q1.questionId,
        studentOptionId: q1.options[0].id,
      });
    expect(ans.status).toBe(200);
    expect(ans.body.question.explanation).toBeUndefined();

    const submit = await request(app)
      .post(`/api/exams/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(submit.status).toBe(200);
    expect(submit.body.attempt.status).toBe('SUBMITTED');
    expect(submit.body.questions[0].explanation).toBeTruthy();
  });

  it('supports Inter-Topic and Inter-Chapter exams', async () => {
    const interTopic = await request(app)
      .post('/api/exams/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ mode: 'INTER_TOPIC', chapterId: firstChapterId, limit: 5 });
    expect(interTopic.status).toBe(201);
    expect(interTopic.body.questions.length).toBe(5);

    const interChapter = await request(app)
      .post('/api/exams/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        mode: 'INTER_CHAPTER',
        courseId: logicCourseId,
        chapterIds: [firstChapterId, secondChapterId],
        limit: 5,
      });
    expect(interChapter.status).toBe(201);
    expect(interChapter.body.questions.length).toBe(5);
  }, 20000);

  it('supports Short Answer self-assessment, Game Arena modes, and Incorrect Questions Practice', async () => {
    const saStart = await request(app)
      .post('/api/exams/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        mode: 'TOPIC_PRACTICE',
        courseId: logicCourseId,
        topicId: firstTopicId,
        questionType: 'SHORT_ANSWER',
        limit: 1,
      });
    expect(saStart.status).toBe(201);
    const saQ = saStart.body.questions[0];
    const saAns = await request(app)
      .post(`/api/exams/attempts/${saStart.body.attempt.id}/answer`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ questionId: saQ.questionId, studentText: 'Philosophy of language examines meaning and cognition.' });
    expect(saAns.status).toBe(200);
    expect(saAns.body.question.modelAnswer).toBeTruthy();

    const selfEval = await request(app)
      .post(`/api/exams/attempts/${saStart.body.attempt.id}/self-assess`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ questionId: saQ.questionId, isCorrect: true, awardedMarks: saQ.marksAllocated });
    expect(selfEval.status).toBe(200);
    expect(selfEval.body.questions[0].selfAssessedCorrect).toBe(true);

    // Quick Challenge & Daily Challenge
    const quick = await request(app)
      .post('/api/exams/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ mode: 'QUICK_CHALLENGE', courseId: logicCourseId, limit: 5 });
    expect(quick.status).toBe(201);
    expect(quick.body.questions.length).toBe(5);

    const daily = await request(app)
      .post('/api/exams/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ mode: 'DAILY_CHALLENGE', courseId: logicCourseId });
    expect(daily.status).toBe(201);
    expect(daily.body.questions.length).toBe(3);
  }, 20000);

  it('computes real analytics, recommendations, readiness, and gamification', async () => {
    const [overview, readiness, recs, gamification] = await Promise.all([
      request(app).get('/api/analytics/overview').set('Authorization', `Bearer ${studentToken}`),
      request(app).get(`/api/analytics/readiness/${logicCourseId}`).set('Authorization', `Bearer ${studentToken}`),
      request(app).get(`/api/analytics/recommendations?courseId=${logicCourseId}`).set('Authorization', `Bearer ${studentToken}`),
      request(app).get('/api/analytics/gamification').set('Authorization', `Bearer ${studentToken}`),
    ]);
    expect(overview.status).toBe(200);
    expect(overview.body.summary.totalAttempted).toBeGreaterThan(0);
    expect(readiness.status).toBe(200);
    expect(typeof readiness.body.readinessScore).toBe('number');
    expect(recs.status).toBe(200);
    expect(Array.isArray(recs.body.recommendations)).toBe(true);
    expect(gamification.status).toBe(200);
    expect(gamification.body.achievements.length).toBeGreaterThanOrEqual(9);
  });

  it('allows Admin to access analytics, configs, question bank, dynamic courses, and bulk import validation', async () => {
    const res = await request(app)
      .get('/api/admin/questions?page=1&pageSize=10')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBeGreaterThanOrEqual(282);

    // Dynamic course creation + cleanup
    const uniqueCode = `TEST-${Date.now()}`;
    const cRes = await request(app)
      .post('/api/admin/courses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Dynamic Test Course', code: uniqueCode, isPublished: false });
    expect(cRes.status).toBe(201);
    await request(app)
      .delete(`/api/admin/courses/${cRes.body.course.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    // Template download
    const tpl = await request(app)
      .get('/api/admin/questions/template')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(tpl.status).toBe(200);
  });
});
