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

  it('powers live global search across courses, chapters, topics, revision notes, and questions', async () => {
    const searchRes = await request(app)
      .get('/api/search?q=Fallacies')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.totalCount).toBeGreaterThan(0);
    expect(searchRes.body.chapters.length + searchRes.body.topics.length + searchRes.body.questions.length).toBeGreaterThan(0);

    const shortRes = await request(app)
      .get('/api/search?q=a')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(shortRes.status).toBe(200);
    expect(shortRes.body.totalCount).toBe(0);
  });

  it('runs Game Arena catalog and all 4 distinct interactive games (Brain Detective, Quiz Rush, Match Concepts, Boss Battle)', async () => {
    const logic = courses.find((c) => c.code === 'LOGIC-101');
    const catalogRes = await request(app)
      .get(`/api/games/catalog?courseId=${logic.id}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(catalogRes.status).toBe(200);
    expect(Object.keys(catalogRes.body.availability)).toEqual([
      'brainDetective',
      'quizRush',
      'matchConcepts',
      'bossBattle',
    ]);
    expect(catalogRes.body.availability.brainDetective.available).toBe(true);
    expect(catalogRes.body.availability.quizRush.available).toBe(true);
    expect(catalogRes.body.availability.matchConcepts.available).toBe(true);
    expect(catalogRes.body.availability.bossBattle.available).toBe(true);
    expect(catalogRes.body.courses.length).toBeGreaterThanOrEqual(5);

    // 1. Brain Detective start -> answer -> finish
    const bdStart = await request(app)
      .post('/api/games/brain-detective/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ courseId: logic.id });
    expect(bdStart.status).toBe(201);
    expect(bdStart.body.attempt.mode).toBe('BRAIN_DETECTIVE');
    expect(bdStart.body.questions.length).toBeGreaterThanOrEqual(3);

    const firstBdQ = bdStart.body.questions[0];
    const bdAnsPayload =
      firstBdQ.questionType === 'TRUE_FALSE'
        ? { questionId: firstBdQ.questionId, studentBool: true }
        : { questionId: firstBdQ.questionId, studentOptionId: firstBdQ.options[0].id };
    const bdAns = await request(app)
      .post(`/api/games/${bdStart.body.attempt.id}/answer`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send(bdAnsPayload);
    expect(bdAns.status).toBe(200);
    expect(bdAns.body.evaluation?.explanation).toBeTruthy();

    const bdFinish = await request(app)
      .post(`/api/games/${bdStart.body.attempt.id}/finish`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(bdFinish.status).toBe(200);
    expect(bdFinish.body.attempt.status).toBe('SUBMITTED');

    // 2. Quiz Rush start (5 Qs) -> answer -> finish
    const qrStart = await request(app)
      .post('/api/games/quiz-rush/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ courseId: logic.id, limit: 5 });
    expect(qrStart.status).toBe(201);
    expect(qrStart.body.attempt.mode).toBe('QUIZ_RUSH');
    expect(qrStart.body.questions.length).toBe(5);
    const qrFinish = await request(app)
      .post(`/api/games/${qrStart.body.attempt.id}/finish`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(qrFinish.status).toBe(200);

    // 3. Match the Concepts start -> verify verified academic pairs -> check rounds
    const mcStart = await request(app)
      .post('/api/games/match-concepts/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ courseId: logic.id });
    expect(mcStart.status).toBe(201);
    expect(mcStart.body.attempt.mode).toBe('MATCH_CONCEPTS');
    expect(mcStart.body.rounds.length).toBeGreaterThanOrEqual(1);

    for (const r of mcStart.body.rounds) {
      const checkRes = await request(app)
        .post(`/api/games/match-concepts/${mcStart.body.attempt.id}/check-round`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          roundIndex: r.roundIndex,
          submissions: r.leftCards.map((c) => ({ leftId: c.id, rightId: c.id })),
          mistakesCount: 0,
        });
      expect(checkRes.status).toBe(200);
      expect(checkRes.body.roundResult.explanations.length).toBe(r.leftCards.length);
    }

    // 4. Boss Battle Level 1 start -> finish, Level 4 locked initially
    const bbLocked = await request(app)
      .post('/api/games/boss-battle/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ courseId: logic.id, level: 4 });
    expect(bbLocked.status).toBe(403);

    const bbStart = await request(app)
      .post('/api/games/boss-battle/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ courseId: logic.id, level: 1 });
    expect(bbStart.status).toBe(201);
    expect(bbStart.body.attempt.mode).toBe('BOSS_BATTLE');
    const bbFinish = await request(app)
      .post(`/api/games/${bbStart.body.attempt.id}/finish`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(bbFinish.status).toBe(200);
  });

  it('handles Amharic & English Student Feedback submissions, RBAC isolation, Admin filtering, private notes, and replies', async () => {
    const amharicComment = 'በThinkPrep የክለሳ ማስታወሻዎች እና በጥያቄ ማብራሪያዎች በጣም ደስተኛ ነኝ። More Economics examples please!';
    const submitRes = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        rating: 5,
        category: 'IMPROVEMENT',
        likedMost: 'ዝርዝር ማብራሪያዎችን እና Game Arenaን በጣም ወድጄዋለሁ።',
        improvements: 'የኢኮኖሚክስ ምዕራፍ 3 ማስታወሻ ቢሰፋ።',
        issuesFaced: 'ምንም ችግር አላጋጠመኝም።',
        featureRequest: 'Offline revision PDF download',
        freeComment: amharicComment,
        contactEmail: `feedback-${uniqueTag}@example.edu.et`,
      });
    expect(submitRes.status).toBe(201);
    expect(submitRes.body.message).toBe('አስተያየትዎን ስላጋሩን እናመሰግናለን!');
    expect(submitRes.body.feedback.freeComment).toBe(amharicComment);
    expect(submitRes.body.feedback.adminNotes).toBeUndefined();
    const feedbackId = submitRes.body.feedback.id;

    // Student cannot read Admin feedback endpoints
    const forbidden = await request(app)
      .get('/api/admin/feedback')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(forbidden.status).toBe(403);

    // Admin sees total submissions, avg rating, student name/email, and verbatim Amharic text
    const adminList = await request(app)
      .get(`/api/admin/feedback?search=${encodeURIComponent('ኢኮኖሚክስ')}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.summary.totalSubmissions).toBeGreaterThanOrEqual(1);
    expect(adminList.body.summary.averageRating).toBeGreaterThan(0);
    const match = adminList.body.items.find((f) => f.id === feedbackId);
    expect(match).toBeDefined();
    expect(match.freeComment).toBe(amharicComment);
    expect(match.studentEmail).toBe(`feedback-${uniqueTag}@example.edu.et`);

    // Admin marks In Progress, adds private notes & Amharic/English reply
    const adminReplyText = 'እናመሰግናለን! የኢኮኖሚክስ ክለሳ ማስታወሻዎችን በቅርቡ እናሻሽላለን።';
    const patchRes = await request(app)
      .patch(`/api/admin/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'IN_PROGRESS',
        adminNotes: 'Private internal note: expand Ch.3 Economics revision.',
        adminReply: adminReplyText,
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.feedback.status).toBe('IN_PROGRESS');
    expect(patchRes.body.feedback.adminReply).toBe(adminReplyText);

    // Student sees admin reply & status in own history, while private adminNotes stay hidden
    const myRes = await request(app)
      .get('/api/feedback/my')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(myRes.status).toBe(200);
    const myItem = myRes.body.items.find((i) => i.id === feedbackId);
    expect(myItem).toBeDefined();
    expect(myItem.status).toBe('IN_PROGRESS');
    expect(myItem.adminReply).toBe(adminReplyText);
    expect(myItem.adminNotes).toBeUndefined();
  });
});
