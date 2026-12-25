import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FolderTree,
  MessageSquareHeart,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { API_BASE, apiFetch, getStoredToken } from '../lib/api';
import AdminStudentsTab from '../components/AdminStudentsTab';
import AdminFeedbackTab from '../components/AdminFeedbackTab';

export default function AdminPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('overview');

  // Question bank filters
  const [qFilters, setQFilters] = useState({
    page: 1,
    courseId: '',
    questionType: '',
    status: '',
    search: '',
  });
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [previewQuestion, setPreviewQuestion] = useState(null);

  // Course / Chapter / Topic forms
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [courseForm, setCourseForm] = useState({ title: '', code: '', description: '', color: 'indigo' });
  const [chapterForm, setChapterForm] = useState({ chapterNumber: 1, title: '', description: '' });
  const [topicForm, setTopicForm] = useState({ chapterId: '', title: '', prerequisiteTopicId: '' });

  // Import state
  const [importPreview, setImportPreview] = useState(null);
  const [importMsg, setImportMsg] = useState('');

  // Config state
  const [configDraft, setConfigDraft] = useState(null);
  const [examCfgForm, setExamCfgForm] = useState({
    courseId: '',
    title: '',
    formatType: 'MIDTERM',
    instructions: 'Read carefully. Answers are revealed after submission.',
    mcqCount: 15,
    tfCount: 5,
    saCount: 5,
    durationMinutes: 45,
  });

  const { data: analytics } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: () => apiFetch('/admin/analytics'),
  });

  const { data: coursesData } = useQuery({
    queryKey: ['admin-courses'],
    queryFn: () => apiFetch('/courses?includeDrafts=true'),
  });

  const courses = coursesData?.courses || [];
  const activeCourse = courses.find((c) => c.id === (selectedCourseId || courses[0]?.id));

  const { data: qData } = useQuery({
    queryKey: ['admin-questions', qFilters],
    queryFn: () => {
      const params = new URLSearchParams();
      params.set('page', String(qFilters.page));
      params.set('pageSize', '15');
      if (qFilters.courseId) params.set('courseId', qFilters.courseId);
      if (qFilters.questionType) params.set('questionType', qFilters.questionType);
      if (qFilters.status) params.set('status', qFilters.status);
      if (qFilters.search) params.set('search', qFilters.search);
      return apiFetch(`/admin/questions?${params.toString()}`);
    },
    enabled: tab === 'questions',
  });

  const { data: configsData } = useQuery({
    queryKey: ['admin-configs'],
    queryFn: () => apiFetch('/admin/configs'),
    enabled: tab === 'settings',
  });

  const { data: examConfigsData } = useQuery({
    queryKey: ['admin-exam-configs'],
    queryFn: () => apiFetch('/admin/exam-configs'),
    enabled: tab === 'settings',
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-courses'] });
    queryClient.invalidateQueries({ queryKey: ['admin-questions'] });
    queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
    queryClient.invalidateQueries({ queryKey: ['courses'] });
  };

  const createCourseMut = useMutation({
    mutationFn: (body) => apiFetch('/admin/courses', { method: 'POST', body }),
    onSuccess: () => {
      setCourseForm({ title: '', code: '', description: '', color: 'indigo' });
      invalidateAll();
    },
  });

  const createChapterMut = useMutation({
    mutationFn: (body) => apiFetch('/admin/chapters', { method: 'POST', body }),
    onSuccess: () => {
      setChapterForm({ chapterNumber: 1, title: '', description: '' });
      invalidateAll();
    },
  });

  const createTopicMut = useMutation({
    mutationFn: (body) => apiFetch('/admin/topics', { method: 'POST', body }),
    onSuccess: () => {
      setTopicForm({ chapterId: '', title: '', prerequisiteTopicId: '' });
      invalidateAll();
    },
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }) => apiFetch(`/admin/questions/${id}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: invalidateAll,
  });

  const duplicateMut = useMutation({
    mutationFn: (id) => apiFetch(`/admin/questions/${id}/duplicate`, { method: 'POST' }),
    onSuccess: invalidateAll,
  });

  const deleteQMut = useMutation({
    mutationFn: (id) => apiFetch(`/admin/questions/${id}`, { method: 'DELETE' }),
    onSuccess: invalidateAll,
  });

  const saveQuestionMut = useMutation({
    mutationFn: (payload) =>
      payload.id
        ? apiFetch(`/admin/questions/${payload.id}`, { method: 'PATCH', body: payload })
        : apiFetch('/admin/questions', { method: 'POST', body: payload }),
    onSuccess: () => {
      setEditingQuestion(null);
      invalidateAll();
    },
  });

  const previewImportMut = useMutation({
    mutationFn: (file) => {
      const fd = new FormData();
      fd.append('file', file);
      return apiFetch('/admin/questions/import/preview', { method: 'POST', body: fd });
    },
    onSuccess: (res) => {
      setImportPreview(res);
      setImportMsg('');
    },
  });

  const commitImportMut = useMutation({
    mutationFn: (rows) => apiFetch('/admin/questions/import/commit', { method: 'POST', body: { rows } }),
    onSuccess: (res) => {
      setImportMsg(`Successfully imported ${res.importedCount} validated questions.`);
      setImportPreview(null);
      invalidateAll();
    },
  });

  const saveConfigMut = useMutation({
    mutationFn: ({ key, value }) => apiFetch(`/admin/configs/${key}`, { method: 'PUT', body: { value } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-configs'] }),
  });

  const createExamCfgMut = useMutation({
    mutationFn: (body) =>
      apiFetch('/admin/exam-configs', {
        method: 'POST',
        body: {
          ...body,
          totalQuestions: Number(body.mcqCount) + Number(body.tfCount) + Number(body.saCount),
          mcqCount: Number(body.mcqCount),
          tfCount: Number(body.tfCount),
          saCount: Number(body.saCount),
          durationMinutes: Number(body.durationMinutes),
        },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-exam-configs'] }),
  });

  const deleteExamCfgMut = useMutation({
    mutationFn: (id) => apiFetch(`/admin/exam-configs/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-exam-configs'] }),
  });

  async function downloadWithAuth(path, filename) {
    const res = await fetch(`${API_BASE}${path}`, { headers: { Authorization: `Bearer ${getStoredToken()}` } });
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  function openNewQuestionModal() {
    const c = courses[0];
    const ch = c?.chapters?.[0];
    const tp = ch?.topics?.[0];
    setEditingQuestion({
      courseId: c?.id || '',
      primaryChapterId: ch?.id || '',
      topicIds: tp ? [tp.id] : [],
      chapterIds: ch ? [ch.id] : [],
      questionType: 'MCQ',
      difficulty: 'MEDIUM',
      cognitiveLevel: 'UNDERSTANDING',
      marks: 1,
      title: '',
      prompt: '',
      explanation: '',
      status: 'PUBLISHED',
      correctBool: true,
      correctedStatement: '',
      modelAnswer: '',
      essentialPointsText: '',
      conceptsText: '',
      options: [
        { label: 'A', text: '', isCorrect: true, distractorExplanation: '' },
        { label: 'B', text: '', isCorrect: false, distractorExplanation: '' },
        { label: 'C', text: '', isCorrect: false, distractorExplanation: '' },
        { label: 'D', text: '', isCorrect: false, distractorExplanation: '' },
      ],
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-indigo-600" />
            <span>Administrator Content & Analytics Console</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Dynamically manage courses, chapters, topics, question banks, bulk imports, and exam thresholds.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Analytics Overview', icon: BookOpen },
          { id: 'students', label: 'Students & Activity', icon: Users },
          { id: 'feedback', label: 'Feedback & Suggestions', icon: MessageSquareHeart },
          { id: 'courses', label: 'Courses, Chapters & Topics', icon: FolderTree },
          { id: 'questions', label: 'Question Bank', icon: Edit3 },
          { id: 'import', label: 'Bulk Import & Export', icon: FileSpreadsheet },
          { id: 'settings', label: 'Exam & Threshold Settings', icon: Settings },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 border ${
                tab === t.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ANALYTICS OVERVIEW */}
      {tab === 'overview' && analytics && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {[
              { label: 'Total Students', value: analytics.overview.totalStudents },
              { label: 'Active / Inactive', value: `${analytics.studentEngagement?.activeStudents ?? analytics.overview.totalStudents} / ${analytics.studentEngagement?.inactiveStudents ?? 0}` },
              { label: 'New (7d / 30d)', value: `${analytics.studentEngagement?.newRegistrations7d ?? 0} / ${analytics.studentEngagement?.newRegistrations30d ?? 0}` },
              { label: 'DAU / WAU / MAU', value: `${analytics.studentEngagement?.dau ?? 0} / ${analytics.studentEngagement?.wau ?? 0} / ${analytics.studentEngagement?.mau ?? 0}` },
              { label: 'Published Qs / Courses', value: `${analytics.overview.publishedQuestions} / ${analytics.overview.totalCourses}` },
              { label: 'Exams / Avg Score', value: `${analytics.overview.totalAttempts} (${analytics.overview.averageExamScore}%)` },
            ].map((k) => (
              <div key={k.label} className="card-surface p-4">
                <div className="text-[11px] font-semibold text-slate-500">{k.label}</div>
                <div className="text-lg sm:text-xl font-extrabold mt-1">{k.value}</div>
              </div>
            ))}
          </div>

          {/* Revision & Course Engagement Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card-surface p-5">
              <h2 className="font-bold text-sm mb-4">Most Practiced Courses (Exams & Revision Views)</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.mostPracticedCourses || []}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="code" fontSize={11} />
                    <YAxis allowDecimals={false} fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="attemptsCount" name="Completed Exams" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="revisionViews" name="Revision Views" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card-surface p-5">
              <h2 className="font-bold text-sm mb-4">14-Day Platform Engagement Trend</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.activityTrend14d || []}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} fontSize={10} />
                    <YAxis allowDecimals={false} fontSize={10} />
                    <Tooltip />
                    <Bar dataKey="exams" name="Exams" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="revisionViews" name="Revision Views" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="registrations" name="New Students" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card-surface p-5">
              <h2 className="font-bold text-sm mb-4">Questions by Approval Status</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.questionsByStatus}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="status" fontSize={11} />
                    <YAxis fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#6366f1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card-surface p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm">Most Challenging Topics & Revision Stats</h2>
                <span className="text-xs font-semibold text-blue-600">
                  {analytics.studentEngagement?.completedRevisionReads ?? 0} notes completed ({analytics.studentEngagement?.totalRevisionTimeMin ?? 0}m)
                </span>
              </div>
              {analytics.hardestTopics.length === 0 ? (
                <p className="text-xs text-slate-500">No student attempt data recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {analytics.hardestTopics.map((ht) => (
                    <div
                      key={ht.topicId}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold">{ht.topicTitle}</div>
                        <div className="text-slate-500">{ht.courseTitle} · {ht.totalAttempts} attempts</div>
                      </div>
                      <span className="font-bold text-rose-600">{ht.avgMastery}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: STUDENTS & ACTIVITY MONITORING */}
      {tab === 'students' && <AdminStudentsTab />}

      {/* TAB: FEEDBACK & SUGGESTIONS MANAGEMENT */}
      {tab === 'feedback' && <AdminFeedbackTab />}

      {/* TAB 2: DYNAMIC COURSES, CHAPTERS, TOPICS */}
      {tab === 'courses' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Create Course */}
          <div className="card-surface p-5 space-y-4">
            <h2 className="font-bold text-sm">Add New Course (Zero Code Change)</h2>
            <input
              placeholder="Course Title (e.g. Moral & Civics)"
              value={courseForm.title}
              onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <input
              placeholder="Course Code (e.g. CIVI-101)"
              value={courseForm.code}
              onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <textarea
              placeholder="Short description"
              rows={2}
              value={courseForm.description}
              onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <button
              onClick={() => createCourseMut.mutate(courseForm)}
              disabled={!courseForm.title || !courseForm.code || createCourseMut.isPending}
              className="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Create Course
            </button>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-bold uppercase text-slate-500">Existing Courses</div>
              {courses.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedCourseId(c.id)}
                  className={`w-full text-left p-3 rounded-xl border text-xs flex items-center justify-between ${
                    activeCourse?.id === c.id
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/30'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div>
                    <div className="font-bold">{c.title}</div>
                    <div className="text-slate-500">{c.code} · {c._count?.questions || 0} Qs</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Chapters & Topics for Active Course */}
          <div className="lg:col-span-2 card-surface p-5 space-y-5">
            <h2 className="font-bold text-base">
              Structure: {activeCourse?.title || 'Select a course'}
            </h2>

            {activeCourse && (
              <>
                {/* Add Chapter */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    type="number"
                    min={1}
                    placeholder="Ch #"
                    value={chapterForm.chapterNumber}
                    onChange={(e) => setChapterForm({ ...chapterForm, chapterNumber: Number(e.target.value) })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                  <input
                    placeholder="Chapter Title"
                    value={chapterForm.title}
                    onChange={(e) => setChapterForm({ ...chapterForm, title: e.target.value })}
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                  <button
                    onClick={() =>
                      createChapterMut.mutate({ ...chapterForm, courseId: activeCourse.id })
                    }
                    disabled={!chapterForm.title}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                  >
                    + Add Chapter
                  </button>
                </div>

                {/* Add Topic */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <select
                    value={topicForm.chapterId}
                    onChange={(e) => setTopicForm({ ...topicForm, chapterId: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="">Select Chapter...</option>
                    {activeCourse.chapters.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        Ch {ch.chapterNumber}: {ch.title}
                      </option>
                    ))}
                  </select>
                  <input
                    placeholder="New Topic Title"
                    value={topicForm.title}
                    onChange={(e) => setTopicForm({ ...topicForm, title: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                  <select
                    value={topicForm.prerequisiteTopicId}
                    onChange={(e) => setTopicForm({ ...topicForm, prerequisiteTopicId: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="">Prerequisite Topic (optional)</option>
                    {activeCourse.chapters.flatMap((ch) =>
                      ch.topics.map((t) => (
                        <option key={t.id} value={t.id}>
                          Ch{ch.chapterNumber}: {t.title}
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    onClick={() =>
                      createTopicMut.mutate({
                        chapterId: topicForm.chapterId,
                        title: topicForm.title,
                        prerequisiteTopicId: topicForm.prerequisiteTopicId || null,
                      })
                    }
                    disabled={!topicForm.chapterId || !topicForm.title}
                    className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                  >
                    + Add Topic
                  </button>
                </div>

                <div className="space-y-3">
                  {activeCourse.chapters.map((ch) => (
                    <div key={ch.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                      <div className="font-bold text-sm">
                        Chapter {ch.chapterNumber}: {ch.title}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {ch.topics.map((t) => (
                          <span
                            key={t.id}
                            className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs"
                          >
                            {t.title} ({t._count?.questionLinks || 0})
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: QUESTION BANK MANAGEMENT */}
      {tab === 'questions' && (
        <div className="space-y-4">
          <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2.5 flex-1">
              <input
                placeholder="Search questions..."
                value={qFilters.search}
                onChange={(e) => setQFilters({ ...qFilters, page: 1, search: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs w-52"
              />
              <select
                value={qFilters.courseId}
                onChange={(e) => setQFilters({ ...qFilters, page: 1, courseId: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="">All Courses</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <select
                value={qFilters.questionType}
                onChange={(e) => setQFilters({ ...qFilters, page: 1, questionType: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="">All Types</option>
                <option value="MCQ">MCQ</option>
                <option value="TRUE_FALSE">True/False</option>
                <option value="SHORT_ANSWER">Short Answer</option>
              </select>
              <select
                value={qFilters.status}
                onChange={(e) => setQFilters({ ...qFilters, page: 1, status: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="">All Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="APPROVED">Approved</option>
                <option value="PUBLISHED">Published</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
            <button
              onClick={openNewQuestionModal}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> New Question
            </button>
          </div>

          <div className="card-surface divide-y divide-slate-100 dark:divide-slate-800">
            {(qData?.questions || []).map((q) => (
              <div key={q.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                      {q.questionType}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{q.difficulty}</span>
                    <span
                      className={`px-2 py-0.5 rounded ${
                        q.status === 'PUBLISHED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {q.status}
                    </span>
                    <span className="text-slate-500">
                      {q.course.title} {q.primaryChapter ? `· Ch ${q.primaryChapter.chapterNumber}` : ''}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white line-clamp-2">{q.prompt}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => setPreviewQuestion(q)}
                    className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Preview"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() =>
                      setEditingQuestion({
                        id: q.id,
                        courseId: q.courseId,
                        primaryChapterId: q.primaryChapterId || '',
                        topicIds: q.topicLinks?.map((t) => t.topic.id) || [],
                        chapterIds: q.chapterLinks?.map((c) => c.chapter.id) || [],
                        questionType: q.questionType,
                        difficulty: q.difficulty,
                        cognitiveLevel: q.cognitiveLevel,
                        marks: q.marks,
                        title: q.title || '',
                        prompt: q.prompt,
                        explanation: q.explanation,
                        status: q.status,
                        correctBool: q.correctBool ?? true,
                        correctedStatement: q.correctedStatement || '',
                        modelAnswer: q.modelAnswer || '',
                        options:
                          q.options?.length === 4
                            ? q.options.map((o) => ({
                                label: o.label,
                                text: o.text,
                                isCorrect: o.isCorrect,
                                distractorExplanation: o.distractorExplanation || '',
                              }))
                            : [
                                { label: 'A', text: '', isCorrect: true, distractorExplanation: '' },
                                { label: 'B', text: '', isCorrect: false, distractorExplanation: '' },
                                { label: 'C', text: '', isCorrect: false, distractorExplanation: '' },
                                { label: 'D', text: '', isCorrect: false, distractorExplanation: '' },
                              ],
                      })
                    }
                    className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Edit"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() =>
                      statusMut.mutate({
                        id: q.id,
                        status: q.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED',
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                  >
                    {q.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    onClick={() => duplicateMut.mutate(q.id)}
                    className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Duplicate"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteQMut.mutate(q.id)}
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {qData && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                Showing page {qData.page} of {qData.totalPages} ({qData.total} questions)
              </span>
              <div className="flex gap-2">
                <button
                  disabled={qFilters.page <= 1}
                  onClick={() => setQFilters({ ...qFilters, page: qFilters.page - 1 })}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  disabled={qFilters.page >= qData.totalPages}
                  onClick={() => setQFilters({ ...qFilters, page: qFilters.page + 1 })}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: BULK IMPORT & EXPORT */}
      {tab === 'import' && (
        <div className="card-surface p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-base">Bulk Question Import & Export (Excel / CSV)</h2>
              <p className="text-xs text-slate-500">
                Download the template, upload your file to validate all rows before saving, then commit valid questions.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => downloadWithAuth('/admin/questions/template', 'exaboost_question_template.xlsx')}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Download Template
              </button>
              <button
                onClick={() => downloadWithAuth('/admin/questions/export', 'exaboost_question_bank.xlsx')}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Export Bank (.xlsx)
              </button>
            </div>
          </div>

          <label className="block p-8 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 text-center cursor-pointer hover:border-indigo-500">
            <Upload className="w-8 h-8 text-indigo-500 mx-auto mb-2" />
            <div className="text-sm font-semibold">Click to upload .xlsx or .csv file for validation</div>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) previewImportMut.mutate(file);
              }}
            />
          </label>

          {importMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-sm font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> {importMsg}
            </div>
          )}

          {importPreview && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                  Total: <strong>{importPreview.totalRows}</strong> · Valid:{' '}
                  <strong className="text-emerald-600">{importPreview.validCount}</strong> · Errors:{' '}
                  <strong className="text-rose-600">{importPreview.errorCount}</strong>
                </div>
                {importPreview.validCount > 0 && (
                  <button
                    onClick={() => commitImportMut.mutate(importPreview.validRows)}
                    disabled={commitImportMut.isPending}
                    className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                  >
                    Commit {importPreview.validCount} Valid Question(s)
                  </button>
                )}
              </div>

              {importPreview.errors.length > 0 && (
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 space-y-2">
                  <div className="font-bold text-xs text-rose-700 dark:text-rose-300">
                    Validation Errors (Fix before importing):
                  </div>
                  {importPreview.errors.map((err) => (
                    <div key={err.rowNumber} className="text-xs text-rose-600 dark:text-rose-300">
                      Row {err.rowNumber}: {err.errors.join('; ')}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: EXAM CONFIGS & THRESHOLDS */}
      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="card-surface p-5 space-y-4">
            <h2 className="font-bold text-base">Mock Exam Templates</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={examCfgForm.courseId}
                onChange={(e) => setExamCfgForm({ ...examCfgForm, courseId: e.target.value })}
                className="col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="">Select Course...</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <input
                placeholder="Template Title"
                value={examCfgForm.title}
                onChange={(e) => setExamCfgForm({ ...examCfgForm, title: e.target.value })}
                className="col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <input
                type="number"
                value={examCfgForm.mcqCount}
                onChange={(e) => setExamCfgForm({ ...examCfgForm, mcqCount: e.target.value })}
                placeholder="MCQ"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <input
                type="number"
                value={examCfgForm.tfCount}
                onChange={(e) => setExamCfgForm({ ...examCfgForm, tfCount: e.target.value })}
                placeholder="T/F"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <input
                type="number"
                value={examCfgForm.saCount}
                onChange={(e) => setExamCfgForm({ ...examCfgForm, saCount: e.target.value })}
                placeholder="Short Answer"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <input
                type="number"
                value={examCfgForm.durationMinutes}
                onChange={(e) => setExamCfgForm({ ...examCfgForm, durationMinutes: e.target.value })}
                placeholder="Minutes"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <button
                onClick={() => createExamCfgMut.mutate(examCfgForm)}
                disabled={!examCfgForm.courseId || !examCfgForm.title}
                className="col-span-2 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Create Exam Template
              </button>
            </div>

            <div className="space-y-2 pt-2">
              {(examConfigsData?.configs || []).map((cfg) => (
                <div
                  key={cfg.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold">{cfg.title}</div>
                    <div className="text-slate-500">
                      {cfg.course.title} · {cfg.totalQuestions} Qs · {cfg.durationMinutes} min
                    </div>
                  </div>
                  <button
                    onClick={() => deleteExamCfgMut.mutate(cfg.id)}
                    className="text-rose-600 p-1.5"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="card-surface p-5 space-y-4">
            <h2 className="font-bold text-base">Configurable Thresholds & XP Rules</h2>
            {configsData?.configs &&
              Object.entries(configsData.configs).map(([key, val]) => (
                <div key={key} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-2">
                  <div className="font-bold text-xs uppercase text-indigo-600 dark:text-indigo-400">{key}</div>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(val).map(([field, num]) => (
                      <label key={field} className="text-xs space-y-1">
                        <span className="text-slate-500 block">{field}</span>
                        <input
                          type="number"
                          defaultValue={num}
                          onBlur={(e) => {
                            const updated = { ...val, [field]: Number(e.target.value) };
                            saveConfigMut.mutate({ key, value: updated });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Question Preview Modal */}
      {previewQuestion && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card-surface p-6 max-w-2xl w-full max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm">Question Preview ({previewQuestion.questionType})</span>
              <button onClick={() => setPreviewQuestion(null)} className="text-xs font-bold text-slate-500">
                Close
              </button>
            </div>
            <p className="text-sm font-medium whitespace-pre-line">{previewQuestion.prompt}</p>
            {previewQuestion.options?.length > 0 && (
              <div className="space-y-1.5 text-xs">
                {previewQuestion.options.map((o) => (
                  <div
                    key={o.id}
                    className={`p-2.5 rounded-lg border ${
                      o.isCorrect ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <strong>{o.label}.</strong> {o.text}
                  </div>
                ))}
              </div>
            )}
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
              <strong>Explanation:</strong> {previewQuestion.explanation}
            </div>
          </div>
        </div>
      )}

      {/* New Question Modal */}
      {editingQuestion && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card-surface p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                {editingQuestion.id ? 'Edit Conceptual Question' : 'Create Conceptual Question'}
              </h3>
              <button onClick={() => setEditingQuestion(null)} className="text-xs font-bold text-slate-500">
                Cancel
              </button>
            </div>

            {(() => {
              const modalCourse = courses.find((c) => c.id === editingQuestion.courseId);
              const modalChapters = modalCourse?.chapters || [];
              const modalTopics = modalChapters.flatMap((ch) =>
                ch.topics.map((t) => ({ ...t, chNum: ch.chapterNumber }))
              );
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 max-h-28 overflow-y-auto">
                    <div className="font-bold text-slate-500 mb-1">Connect Chapters</div>
                    {modalChapters.map((ch) => (
                      <label key={ch.id} className="flex items-center gap-1.5 py-0.5">
                        <input
                          type="checkbox"
                          checked={editingQuestion.chapterIds?.includes(ch.id)}
                          onChange={() => {
                            const cur = editingQuestion.chapterIds || [];
                            const next = cur.includes(ch.id)
                              ? cur.filter((x) => x !== ch.id)
                              : [...cur, ch.id];
                            setEditingQuestion({
                              ...editingQuestion,
                              chapterIds: next,
                              primaryChapterId: next[0] || editingQuestion.primaryChapterId,
                            });
                          }}
                        />
                        <span>Ch {ch.chapterNumber}: {ch.title}</span>
                      </label>
                    ))}
                  </div>
                  <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 max-h-28 overflow-y-auto">
                    <div className="font-bold text-slate-500 mb-1">Connect Topics (M:N)</div>
                    {modalTopics.map((tp) => (
                      <label key={tp.id} className="flex items-center gap-1.5 py-0.5">
                        <input
                          type="checkbox"
                          checked={editingQuestion.topicIds?.includes(tp.id)}
                          onChange={() => {
                            const cur = editingQuestion.topicIds || [];
                            const next = cur.includes(tp.id)
                              ? cur.filter((x) => x !== tp.id)
                              : [...cur, tp.id];
                            setEditingQuestion({ ...editingQuestion, topicIds: next });
                          }}
                        />
                        <span className="truncate">Ch{tp.chNum} · {tp.title}</span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <select
                value={editingQuestion.courseId}
                onChange={(e) => {
                  const c = courses.find((x) => x.id === e.target.value);
                  const ch = c?.chapters?.[0];
                  const tp = ch?.topics?.[0];
                  setEditingQuestion({
                    ...editingQuestion,
                    courseId: e.target.value,
                    primaryChapterId: ch?.id || '',
                    chapterIds: ch ? [ch.id] : [],
                    topicIds: tp ? [tp.id] : [],
                  });
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <select
                value={editingQuestion.questionType}
                onChange={(e) => setEditingQuestion({ ...editingQuestion, questionType: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="MCQ">MCQ</option>
                <option value="TRUE_FALSE">True/False</option>
                <option value="SHORT_ANSWER">Short Answer</option>
              </select>
              <select
                value={editingQuestion.difficulty}
                onChange={(e) => setEditingQuestion({ ...editingQuestion, difficulty: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
                <option value="ADVANCED">Advanced</option>
              </select>
              <select
                value={editingQuestion.cognitiveLevel}
                onChange={(e) => setEditingQuestion({ ...editingQuestion, cognitiveLevel: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="UNDERSTANDING">Understanding</option>
                <option value="APPLICATION">Application</option>
                <option value="ANALYSIS">Analysis</option>
                <option value="COMPARISON">Comparison</option>
                <option value="EVALUATION">Evaluation</option>
                <option value="INTEGRATION">Integration</option>
              </select>
              <input
                type="number"
                min={1}
                max={50}
                placeholder="Marks"
                value={editingQuestion.marks || 1}
                onChange={(e) => setEditingQuestion({ ...editingQuestion, marks: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <select
                value={editingQuestion.status || 'PUBLISHED'}
                onChange={(e) => setEditingQuestion({ ...editingQuestion, status: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="DRAFT">Draft</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="APPROVED">Approved</option>
                <option value="PUBLISHED">Published</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                placeholder="Diagram / Image URL (optional)"
                value={editingQuestion.mediaUrl || ''}
                onChange={(e) => setEditingQuestion({ ...editingQuestion, mediaUrl: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <input
                placeholder="Math Formula / Symbolic Expression (optional)"
                value={editingQuestion.formulaLatex || ''}
                onChange={(e) => setEditingQuestion({ ...editingQuestion, formulaLatex: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <textarea
              rows={3}
              placeholder="Question stem / prompt"
              value={editingQuestion.prompt}
              onChange={(e) => setEditingQuestion({ ...editingQuestion, prompt: e.target.value })}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />

            {editingQuestion.questionType === 'MCQ' && (
              <div className="space-y-2">
                {editingQuestion.options.map((opt, idx) => (
                  <div key={opt.label} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correctOpt"
                      checked={opt.isCorrect}
                      onChange={() =>
                        setEditingQuestion({
                          ...editingQuestion,
                          options: editingQuestion.options.map((o, i) => ({ ...o, isCorrect: i === idx })),
                        })
                      }
                    />
                    <span className="font-bold text-xs w-5">{opt.label}</span>
                    <input
                      placeholder={`Option ${opt.label}`}
                      value={opt.text}
                      onChange={(e) =>
                        setEditingQuestion({
                          ...editingQuestion,
                          options: editingQuestion.options.map((o, i) =>
                            i === idx ? { ...o, text: e.target.value } : o
                          ),
                        })
                      }
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>
                ))}
              </div>
            )}

            {editingQuestion.questionType === 'TRUE_FALSE' && (
              <div className="space-y-2">
                <select
                  value={String(editingQuestion.correctBool)}
                  onChange={(e) =>
                    setEditingQuestion({ ...editingQuestion, correctBool: e.target.value === 'true' })
                  }
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                >
                  <option value="true">True</option>
                  <option value="false">False</option>
                </select>
                {!editingQuestion.correctBool && (
                  <input
                    placeholder="Corrected statement when False"
                    value={editingQuestion.correctedStatement}
                    onChange={(e) =>
                      setEditingQuestion({ ...editingQuestion, correctedStatement: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                )}
              </div>
            )}

            {editingQuestion.questionType === 'SHORT_ANSWER' && (
              <textarea
                rows={3}
                placeholder="Expected / Model Answer"
                value={editingQuestion.modelAnswer}
                onChange={(e) => setEditingQuestion({ ...editingQuestion, modelAnswer: e.target.value })}
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            )}

            <textarea
              rows={3}
              placeholder="Detailed conceptual explanation"
              value={editingQuestion.explanation}
              onChange={(e) => setEditingQuestion({ ...editingQuestion, explanation: e.target.value })}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />

            <button
              onClick={() =>
                saveQuestionMut.mutate({
                  ...editingQuestion,
                  options: editingQuestion.questionType === 'MCQ' ? editingQuestion.options : undefined,
                })
              }
              disabled={saveQuestionMut.isPending}
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
            >
              {saveQuestionMut.isPending ? 'Saving...' : 'Save & Publish Question'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
