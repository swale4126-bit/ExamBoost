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
  Activity,
  ArrowLeft,
  BookOpen,
  Bookmark,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  GraduationCap,
  LogIn,
  Mail,
  Phone,
  Search,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { API_BASE, apiFetch, getStoredToken } from '../lib/api';

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDateTime(d) {
  if (!d) return 'Never';
  return new Date(d).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(sec) {
  if (!sec) return '0m';
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export default function AdminStudentsTab() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({
    search: '',
    status: 'all',
    sex: 'all',
    sortBy: 'createdAt',
    sortOrder: 'desc',
    page: 1,
  });
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [profileSubTab, setProfileSubTab] = useState('timeline');

  const studentsQuery = useQuery({
    queryKey: ['admin-students', filters],
    queryFn: () => {
      const p = new URLSearchParams({
        page: String(filters.page),
        pageSize: '15',
        status: filters.status,
        sex: filters.sex,
        sortBy: filters.sortBy,
        sortOrder: filters.sortOrder,
        ...(filters.search ? { search: filters.search } : {}),
      });
      return apiFetch(`/admin/students?${p.toString()}`);
    },
  });

  const detailQuery = useQuery({
    queryKey: ['admin-student-detail', selectedStudentId],
    queryFn: () => apiFetch(`/admin/students/${selectedStudentId}`),
    enabled: Boolean(selectedStudentId),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, isActive }) =>
      apiFetch(`/admin/students/${id}/status`, { method: 'PATCH', body: { isActive } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-students'] });
      queryClient.invalidateQueries({ queryKey: ['admin-student-detail', selectedStudentId] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
    },
  });

  async function handleExportStudentReport(studentId, fullName) {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/admin/students/${studentId}/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `thinkprep-student-${(fullName || 'report').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ---------------------------------------------------------------------------
  // INDIVIDUAL STUDENT PROFILE & COMPLETE ACTIVITY MONITORING VIEW
  // ---------------------------------------------------------------------------
  if (selectedStudentId) {
    if (detailQuery.isLoading) {
      return <div className="h-80 card-surface animate-pulse" />;
    }
    const data = detailQuery.data;
    if (!data?.student) {
      return (
        <div className="card-surface p-8 text-center space-y-3">
          <p className="text-sm text-rose-600 font-semibold">Student profile could not be loaded.</p>
          <button
            onClick={() => setSelectedStudentId(null)}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
          >
            ← Back to Student Directory
          </button>
        </div>
      );
    }

    const {
      student,
      summary,
      coursePerformance,
      topicPerformance,
      weakTopics,
      strongTopics,
      examHistory,
      revisionActivity,
      bookmarks,
      repeatedMistakes,
      loginHistory,
      dailyActivity,
      recentTimeline,
    } = data;

    return (
      <div className="space-y-5">
        {/* Back & Export Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => {
              setSelectedStudentId(null);
              setProfileSubTab('timeline');
            }}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Student Directory</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => statusMut.mutate({ id: student.id, isActive: !student.isActive })}
              disabled={statusMut.isPending}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                student.isActive
                  ? 'border border-rose-300 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              {student.isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
              <span>{student.isActive ? 'Deactivate Account' : 'Activate Account'}</span>
            </button>
            <button
              onClick={() => handleExportStudentReport(student.id, student.fullName)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Student Report (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* Student Header & Personal Details Card (Strictly No Sensitive Auth Fields) */}
        <div className="card-surface p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-extrabold text-xl flex items-center justify-center shrink-0">
                {student.fullName.charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">{student.fullName}</h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      student.isActive
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}
                  >
                    {student.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {student.phoneNumber && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" /> {student.phoneNumber}
                    </span>
                  )}
                  {student.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" /> {student.email}
                    </span>
                  )}
                  {student.sex && <span>Sex: {student.sex}</span>}
                  <span>Registered: {formatDate(student.createdAt)}</span>
                  <span>Last Active: {formatDateTime(student.lastActiveDate)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <span className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                Level {student.level} · {student.xp} XP
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 inline-flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" /> {student.currentStreak}d Streak
              </span>
            </div>
          </div>

          {/* 5 KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-5">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
              <div className="text-[11px] font-semibold text-slate-500">Questions Attempted</div>
              <div className="text-xl font-extrabold mt-0.5">{summary.totalUniqueQuestionsAttempted}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {summary.overallAccuracy !== null ? `${summary.overallAccuracy}% accuracy` : 'No attempts yet'}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
              <div className="text-[11px] font-semibold text-slate-500">Completed Exams</div>
              <div className="text-xl font-extrabold mt-0.5">{summary.completedExams}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {summary.avgExamScore !== null ? `${summary.avgExamScore}% avg score` : '—'}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
              <div className="text-[11px] font-semibold text-slate-500">Revision Read</div>
              <div className="text-xl font-extrabold mt-0.5">
                {summary.revisionNotesCompleted}/{summary.revisionNotesViewed}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {formatDuration(summary.revisionReadingTimeSec)} reading
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
              <div className="text-[11px] font-semibold text-slate-500">Academic Improvement</div>
              <div className="text-xl font-extrabold mt-0.5 flex items-center gap-1">
                {summary.improvement ? (
                  <>
                    {summary.improvement.delta >= 0 ? (
                      <TrendingUp className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <TrendingDown className="w-4 h-4 text-rose-500" />
                    )}
                    <span className={summary.improvement.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                      {summary.improvement.delta > 0 ? '+' : ''}
                      {summary.improvement.delta}%
                    </span>
                  </>
                ) : (
                  <span className="text-slate-400">N/A</span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {summary.improvement
                  ? `${summary.improvement.earlyAvg}% → ${summary.improvement.recentAvg}%`
                  : 'Needs ≥2 exams'}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
              <div className="text-[11px] font-semibold text-slate-500">Repeated & Bookmarks</div>
              <div className="text-xl font-extrabold mt-0.5">
                {summary.repeatedMistakesCount} / {summary.bookmarksCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {formatDuration(summary.totalPracticeTimeSec)} exam time
              </div>
            </div>
          </div>
        </div>

        {/* Daily Activity Chart & Course-by-Course Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 card-surface p-5">
            <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-600" />
              <span>14-Day Activity (Exams, Revision, Logins)</span>
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyActivity}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} fontSize={10} />
                  <YAxis allowDecimals={false} fontSize={10} />
                  <Tooltip />
                  <Bar dataKey="exams" name="Exams" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="revisionReads" name="Revision Views" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="logins" name="Logins" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-7 card-surface p-5">
            <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-indigo-600" />
              <span>Course-by-Course Progress</span>
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-bold">Course</th>
                    <th className="px-3 py-2 font-bold">Exams</th>
                    <th className="px-3 py-2 font-bold">Avg Score</th>
                    <th className="px-3 py-2 font-bold">Questions</th>
                    <th className="px-3 py-2 font-bold">Revision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {coursePerformance.map((cp) => (
                    <tr key={cp.courseId}>
                      <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white">{cp.title}</td>
                      <td className="px-3 py-2.5">{cp.examsCompleted}</td>
                      <td className="px-3 py-2.5 font-bold">
                        {cp.avgScore !== null ? `${cp.avgScore}%` : 'Not Started'}
                      </td>
                      <td className="px-3 py-2.5">
                        {cp.questionsAttempted} {cp.accuracy !== null ? `(${cp.accuracy}%)` : ''}
                      </td>
                      <td className="px-3 py-2.5">
                        {cp.revisionCompleted}/{cp.revisionTotal}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Sub-Tabs for Deep Inspection */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'timeline', label: 'Recent Activity & Logins' },
            { id: 'mastery', label: `Strengths & Weaknesses (${topicPerformance.length})` },
            { id: 'exams', label: `Examinations (${examHistory.length})` },
            { id: 'revision', label: `Revision Reading (${revisionActivity.length})` },
            { id: 'mistakes', label: `Repeated Mistakes & Bookmarks (${repeatedMistakes.length + bookmarks.length})` },
          ].map((st) => (
            <button
              key={st.id}
              onClick={() => setProfileSubTab(st.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
                profileSubTab === st.id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        {profileSubTab === 'timeline' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card-surface p-5 space-y-3">
              <h3 className="font-bold text-sm">Recent Learning Timeline</h3>
              {recentTimeline.length === 0 ? (
                <p className="text-xs text-slate-500">No recorded activity yet.</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {recentTimeline.map((ev, i) => (
                    <div key={i} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{ev.title}</div>
                        {ev.meta && <div className="text-slate-500 mt-0.5">{ev.meta}</div>}
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">{formatDateTime(ev.timestamp)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card-surface p-5 space-y-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <LogIn className="w-4 h-4 text-indigo-600" />
                <span>Login History ({loginHistory.length})</span>
              </h3>
              {loginHistory.length === 0 ? (
                <p className="text-xs text-slate-500">No recorded login events since tracking was enabled.</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {loginHistory.map((lh) => (
                    <div key={lh.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs flex justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 dark:text-slate-200">{lh.eventType}</div>
                        <div className="text-[11px] text-slate-500 truncate">{lh.userAgent || 'Unknown browser'}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-slate-600 dark:text-slate-300 font-semibold">{formatDateTime(lh.createdAt)}</div>
                        {lh.ipAddress && <div className="text-[10px] text-slate-400">{lh.ipAddress}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {profileSubTab === 'mastery' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card-surface p-5 space-y-3">
              <h3 className="font-bold text-sm text-rose-600">Weak & Developing Topics ({weakTopics.length})</h3>
              {weakTopics.length === 0 ? (
                <p className="text-xs text-slate-500">No weak topics detected yet.</p>
              ) : (
                <div className="space-y-2">
                  {weakTopics.map((t) => (
                    <div key={t.topicId} className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 text-xs flex justify-between items-center">
                      <div>
                        <div className="font-bold">{t.topicTitle}</div>
                        <div className="text-slate-500">
                          {t.courseTitle} · Ch.{t.chapterNumber} · {t.attemptsCount} attempts
                        </div>
                      </div>
                      <span className="font-extrabold text-rose-600">{t.accuracy}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="card-surface p-5 space-y-3">
              <h3 className="font-bold text-sm text-emerald-600">Strong & Improving Topics ({strongTopics.length})</h3>
              {strongTopics.length === 0 ? (
                <p className="text-xs text-slate-500">No strong topics recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {strongTopics.map((t) => (
                    <div key={t.topicId} className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 text-xs flex justify-between items-center">
                      <div>
                        <div className="font-bold">{t.topicTitle}</div>
                        <div className="text-slate-500">
                          {t.courseTitle} · Ch.{t.chapterNumber} · {t.attemptsCount} attempts
                        </div>
                      </div>
                      <span className="font-extrabold text-emerald-600">{t.accuracy}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {profileSubTab === 'exams' && (
          <div className="card-surface p-5 overflow-x-auto">
            {examHistory.length === 0 ? (
              <p className="text-xs text-slate-500">This student has not started any practice or mock exams yet.</p>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-bold">Examination</th>
                    <th className="px-3 py-2 font-bold">Course</th>
                    <th className="px-3 py-2 font-bold">Mode</th>
                    <th className="px-3 py-2 font-bold">Score</th>
                    <th className="px-3 py-2 font-bold">Time</th>
                    <th className="px-3 py-2 font-bold">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {examHistory.map((ex) => (
                    <tr key={ex.id}>
                      <td className="px-3 py-2.5 font-semibold">{ex.title}</td>
                      <td className="px-3 py-2.5">{ex.course.title}</td>
                      <td className="px-3 py-2.5">{ex.mode.replace('_', ' ')}</td>
                      <td className="px-3 py-2.5 font-bold">
                        {ex.status === 'IN_PROGRESS'
                          ? 'In Progress'
                          : `${Math.round(ex.percentage)}% (${ex.correctCount}/${ex.totalQuestions})`}
                      </td>
                      <td className="px-3 py-2.5">{formatDuration(ex.timeTakenSec)}</td>
                      <td className="px-3 py-2.5">{formatDateTime(ex.submittedAt || ex.startedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {profileSubTab === 'revision' && (
          <div className="card-surface p-5 space-y-2.5">
            {revisionActivity.length === 0 ? (
              <p className="text-xs text-slate-500">No revision notes viewed yet.</p>
            ) : (
              revisionActivity.map((rv) => (
                <div key={rv.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{rv.revisionNote.title}</div>
                    <div className="text-slate-500">
                      {rv.revisionNote.course.title}
                      {rv.revisionNote.chapter ? ` · Ch.${rv.revisionNote.chapter.chapterNumber}` : ''} · {formatDuration(rv.totalTimeSec)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold ${
                        rv.isCompleted ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {rv.isCompleted ? 'Completed (100%)' : `${rv.progressPercent}% Read`}
                    </span>
                    <span className="text-slate-400">{formatDateTime(rv.lastViewedAt)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {profileSubTab === 'mistakes' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card-surface p-5 space-y-2.5">
              <h3 className="font-bold text-sm">Repeated Incorrect Questions ({repeatedMistakes.length})</h3>
              {repeatedMistakes.length === 0 ? (
                <p className="text-xs text-slate-500">No repeated mistakes.</p>
              ) : (
                repeatedMistakes.map((m) => (
                  <div key={m.questionId} className="p-3 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 text-xs space-y-1">
                    <div className="flex justify-between font-bold text-rose-600">
                      <span>{m.courseTitle}</span>
                      <span>{m.incorrectCount} wrong</span>
                    </div>
                    <div className="text-slate-700 dark:text-slate-200 line-clamp-2">{m.prompt}</div>
                  </div>
                ))
              )}
            </div>
            <div className="card-surface p-5 space-y-2.5">
              <h3 className="font-bold text-sm flex items-center gap-1.5">
                <Bookmark className="w-4 h-4 text-blue-600" /> Bookmarked Questions ({bookmarks.length})
              </h3>
              {bookmarks.length === 0 ? (
                <p className="text-xs text-slate-500">No bookmarked questions.</p>
              ) : (
                bookmarks.map((b) => (
                  <div key={b.questionId} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1">
                    <div className="font-bold text-blue-600">{b.question.course.title}</div>
                    <div className="text-slate-700 dark:text-slate-200 line-clamp-2">{b.question.prompt}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // STUDENT DIRECTORY VIEW
  // ---------------------------------------------------------------------------
  const res = studentsQuery.data;
  const students = res?.items || [];

  return (
    <div className="space-y-4">
      {/* Filter & Search Bar */}
      <div className="card-surface p-4 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[200px] relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            placeholder="Search by full name, phone, email..."
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value, page: 1 })}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
          />
        </div>

        <select
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
        </select>

        <select
          value={filters.sex}
          onChange={(e) => setFilters({ ...filters, sex: e.target.value, page: 1 })}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
        >
          <option value="all">All Sexes</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
        </select>

        <select
          value={`${filters.sortBy}:${filters.sortOrder}`}
          onChange={(e) => {
            const [sortBy, sortOrder] = e.target.value.split(':');
            setFilters({ ...filters, sortBy, sortOrder, page: 1 });
          }}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
        >
          <option value="createdAt:desc">Newest Registered</option>
          <option value="lastActiveDate:desc">Most Recently Active</option>
          <option value="fullName:asc">Name (A → Z)</option>
          <option value="xp:desc">Highest XP</option>
          <option value="examsCount:desc">Most Exams Attempted</option>
        </select>
      </div>

      {/* Students Table */}
      <div className="card-surface overflow-hidden">
        {studentsQuery.isLoading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading registered students...</div>
        ) : students.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-400 mx-auto" />
            <div className="font-bold text-sm text-slate-700 dark:text-slate-200">No Matching Students Found</div>
            <p className="text-xs text-slate-500">Try adjusting your search or filter criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 text-xs">
                <tr>
                  <th className="px-4 py-3 font-bold">Student</th>
                  <th className="px-4 py-3 font-bold">Contact & Sex</th>
                  <th className="px-4 py-3 font-bold">Registered / Active</th>
                  <th className="px-4 py-3 font-bold">Progress</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {students.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900 dark:text-white">{st.fullName}</div>
                      <div className="text-[11px] text-slate-500">
                        Lv.{st.level} · {st.xp} XP · {st.currentStreak}d streak
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div>{st.phoneNumber || st.email || '—'}</div>
                      <div className="text-[11px] text-slate-500">
                        {st.email && st.phoneNumber ? `${st.email} · ` : ''}
                        {st.sex || 'Not specified'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div>Joined {formatDate(st.createdAt)}</div>
                      <div className="text-[11px] text-slate-500">Active: {formatDateTime(st.lastActiveDate)}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-semibold">
                        {st.stats.submittedExams} exams {st.stats.avgScore !== null ? `(${st.stats.avgScore}%)` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {st.stats.questionsAttempted} Qs · {st.stats.revisionCompleted} notes read
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          st.isActive
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {st.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setSelectedStudentId(st.id)}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                      >
                        Monitor Activity
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {res && res.total > 0 && (
          <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Showing page {res.page} of {res.totalPages} ({res.total} registered students)
            </span>
            <div className="flex gap-2">
              <button
                disabled={res.page <= 1}
                onClick={() => setFilters({ ...filters, page: res.page - 1 })}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 font-semibold"
              >
                Prev
              </button>
              <button
                disabled={res.page >= res.totalPages}
                onClick={() => setFilters({ ...filters, page: res.page + 1 })}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 font-semibold"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
