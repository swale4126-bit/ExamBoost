import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import prisma from '../src/lib/prisma.js';

let studentToken = '';
let studentId = '';
let adminToken = '';
let courses = [];
let createdAttemptId = '';
let testedNoteId = '';

const uniqueTag = Date.now().toString(36);
const testPhone = `+251999${Math.floor(100000 + Math.random() * 899999)}`;

describe('ThinkPrep Expansion — Multi-Course, Revision Notes & Admin Student Monitoring', () => {
  beforeAll(async () => {
    const reg = await request(app).post('/api/auth/register').send({
      firstName: 'Expansion',
      lastName: `Tester${uniqueTag}`,
      sex: 'Male',
      phoneNumber: testPhone,
      password: 'Password123!',
    });
    expect(reg.status).toBe(201);

    const login = await request(app).post('/api/auth/login').send({
      identifier: `Expansion Tester${uniqueTag}`,
      password: 'Password123!',
    });
    expect(login.status).toBe(200);
    studentToken = login.body.token;
    studentId = login.body.user.id;

    const adminLogin = await request(app).post('/api/auth/login').send({
      identifier: 'wale',
      password: process.env.ADMIN_TEST_PASSWORD || 'Wale@123',
    });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.token;
  });

  afterAll(async () => {
    if (studentId) {
      await prisma.user.delete({ where: { id: studentId } }).catch(() => {});
    }
    await prisma.$disconnect();
  });

  it('imports all 5 courses with preserved Logic bank and course-specific supportedModes', async () => {
    const res = await request(app).get('/api/courses').set('Authorization', `Bearer ${studentToken}`);
    expect(res.status).toBe(200);
    courses = res.body.courses;

    const byCode = Object.fromEntries(courses.map((c) => [c.code, c]));
    expect(byCode['LOGIC-101']._count.questions).toBeGreaterThanOrEqual(282);
    expect(byCode['EMTE-101']._count.questions).toBeGreaterThanOrEqual(550);
    expect(byCode['ECON-101']._count.questions).toBeGreaterThanOrEqual(530);
    expect(byCode['PSYC-101']._count.questions).toBeGreaterThanOrEqual(1100);
    expect(byCode['GEOG-101']._count.questions).toBeGreaterThanOrEqual(480);

    // Geography only supports Topic, Full Course, Mock, Incorrect; NOT Inter-Topic / Inter-Chapter
    expect(byCode['GEOG-101'].supportedModes.TOPIC_PRACTICE).toBe(true);
    expect(byCode['GEOG-101'].supportedModes.INTER_CHAPTER).toBe(false);
    expect(byCode['GEOG-101'].supportedModes.INTER_TOPIC).toBe(false);

    // Economics supports Inter-Topic & Inter-Chapter
    expect(byCode['ECON-101'].supportedModes.INTER_TOPIC).toBe(true);
    expect(byCode['ECON-101'].supportedModes.INTER_CHAPTER).toBe(true);
  });

  it('rejects launching unsupported INTER_CHAPTER mode on Geography instead of empty attempt', async () => {
    const geog = courses.find((c) => c.code === 'GEOG-101');
    const detail = await request(app)
      .get(`/api/courses/${geog.id}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.supportedModes.INTER_CHAPTER).toBe(false);

    const bad = await request(app)
      .post('/api/exams/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        mode: 'INTER_CHAPTER',
        courseId: geog.id,
        chapterIds: [detail.body.course.chapters[0].id, detail.body.course.chapters[1].id],
        limit: 10,
      });
    expect(bad.status).toBe(400);
  });

  it('serves revision overview, course tree, note reader, progress tracking & pre-exam lookup', async () => {
    const ov = await request(app).get('/api/revision/overview').set('Authorization', `Bearer ${studentToken}`);
    expect(ov.status).toBe(200);
    expect(ov.body.stats.totalNotesAvailable).toBeGreaterThanOrEqual(300);

    const econ = courses.find((c) => c.code === 'ECON-101');
    const cRev = await request(app)
      .get(`/api/revision/courses/${econ.id}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(cRev.status).toBe(200);

    // Economics Ch 3 has no prepared revision notes, Ch 4 has notes
    const ch3 = cRev.body.chapters.find((c) => c.chapterNumber === 3);
    const ch4 = cRev.body.chapters.find((c) => c.chapterNumber === 4);
    expect(ch3.hasRevisionNotes).toBe(false);
    expect(ch4.hasRevisionNotes).toBe(true);

    testedNoteId = ch4.notes[0].id;
    const noteRes = await request(app)
      .get(`/api/revision/notes/${testedNoteId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(noteRes.status).toBe(200);
    expect(Array.isArray(noteRes.body.note.blocks)).toBe(true);

    const progRes = await request(app)
      .post(`/api/revision/notes/${testedNoteId}/progress`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ progressPercent: 100, isCompleted: true, addedTimeSec: 45 });
    expect(progRes.status).toBe(200);
    expect(progRes.body.progress.isCompleted).toBe(true);

    // Contextual pre-exam lookup
    const pre = await request(app)
      .get(`/api/revision/pre-exam?mode=INTER_TOPIC&courseId=${econ.id}&chapterId=${ch4.id}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(pre.status).toBe(200);
    expect(pre.body.hasNotes).toBe(true);
  });

  it('tracks real exam attempt & enforces RBAC and privacy on Admin student monitoring APIs', async () => {
    const econ = courses.find((c) => c.code === 'ECON-101');
    const econDetail = await request(app)
      .get(`/api/courses/${econ.id}`)
      .set('Authorization', `Bearer ${studentToken}`);
    const ch4 = econDetail.body.course.chapters.find((c) => c.chapterNumber === 4);

    // Start & answer 1 question
    const startRes = await request(app)
      .post('/api/exams/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ mode: 'INTER_TOPIC', courseId: econ.id, chapterId: ch4.id, limit: 5 });
    expect(startRes.status).toBe(201);
    createdAttemptId = startRes.body.attempt.id;

    // Student cannot access admin student monitoring
    const forbid = await request(app).get('/api/admin/students').set('Authorization', `Bearer ${studentToken}`);
    expect(forbid.status).toBe(403);

    // Admin list & search
    const list = await request(app)
      .get(`/api/admin/students?search=${encodeURIComponent(`Tester${uniqueTag}`)}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(list.status).toBe(200);
    expect(list.body.items.length).toBe(1);
    expect(list.body.items[0].passwordHash).toBeUndefined();

    // Admin detailed profile includes loginHistory (REGISTER + LOGIN), examHistory, revisionActivity, and NO passwordHash
    const profile = await request(app)
      .get(`/api/admin/students/${studentId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(profile.status).toBe(200);
    expect(profile.body.student.passwordHash).toBeUndefined();
    expect(profile.body.loginHistory.length).toBeGreaterThanOrEqual(2);
    expect(profile.body.revisionActivity.length).toBeGreaterThanOrEqual(1);
    expect(profile.body.examHistory.some((e) => e.id === createdAttemptId)).toBe(true);

    // Admin student Excel report export
    const exportRes = await request(app)
      .get(`/api/admin/students/${studentId}/export`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-type']).toContain('spreadsheetml.sheet');

    // Admin extended engagement analytics
    const analytics = await request(app).get('/api/admin/analytics').set('Authorization', `Bearer ${adminToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.studentEngagement).toBeDefined();
    expect(analytics.body.mostPracticedCourses.length).toBeGreaterThanOrEqual(5);
  });
});
