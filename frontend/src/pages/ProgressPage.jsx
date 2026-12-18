import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

const STATUS_BADGES = {
  STRONG: { label: 'Strong', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
  IMPROVING: { label: 'Improving', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' },
  NEEDS_IMPROVEMENT: {
    label: 'Needs Improvement',
    cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  },
  WEAK: { label: 'Weak', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' },
  NOT_PRACTICED: { label: 'Not Practiced', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
};

export default function ProgressPage() {
  const navigate = useNavigate();
  const [selectedCourseId, setSelectedCourseId] = useState('');

  const { data: overview, isLoading } = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: () => apiFetch('/analytics/overview'),
  });

  const courses = overview?.coursePerformance || [];
  useEffect(() => {
    if (!selectedCourseId && courses.length > 0) {
      const withQs = courses.find((c) => c.publishedQuestionsCount > 0) || courses[0];
      setSelectedCourseId(withQs.courseId);
    }
  }, [courses.length, selectedCourseId]);

  const { data: courseDetail } = useQuery({
    queryKey: ['analytics-course', selectedCourseId],
    queryFn: () => apiFetch(`/analytics/courses/${selectedCourseId}`),
    enabled: Boolean(selectedCourseId),
  });

  const { data: recData } = useQuery({
    queryKey: ['recommendations', selectedCourseId],
    queryFn: () => apiFetch(`/analytics/recommendations?courseId=${selectedCourseId}`),
    enabled: Boolean(selectedCourseId),
  });

  const startPracticeMutation = useMutation({
    mutationFn: (payload) => apiFetch('/exams/start', { method: 'POST', body: payload }),
    onSuccess: (res) => navigate(`/exam/${res.attempt.id}`),
  });

  if (isLoading) return <div className="h-96 card-surface animate-pulse" />;

  const summary = overview?.summary || {};
  const dailyActivity = overview?.dailyActivity || [];
  const examHistory = overview?.examHistory || [];
  const readiness = courseDetail?.readiness;
  const recommendations = recData?.recommendations || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-indigo-600" />
          <span>My Progress & Analytics</span>
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          All analytics, topic mastery levels, and exam readiness scores are computed strictly from your real attempts.
        </p>
      </div>

      {/* A. Overall Dashboard KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {[
          { label: 'Questions Attempted', value: summary.totalAttempted ?? 0 },
          { label: 'Correct / Incorrect', value: `${summary.correctAnswers ?? 0} / ${summary.incorrectAnswers ?? 0}` },
          { label: 'Overall Accuracy', value: summary.totalAttempted ? `${summary.overallAccuracy}%` : '—' },
          { label: 'Topics Mastered', value: summary.topicsMastered ?? 0 },
          { label: 'Mock Exams Done', value: summary.mockExamsCompleted ?? 0 },
        ].map((kpi) => (
          <div key={kpi.label} className="card-surface p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* E. Charts: Daily Activity + Exam Accuracy + Course & Chapter Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card-surface p-5">
          <h2 className="font-bold text-sm text-slate-900 dark:text-white mb-4">
            Daily Practice Activity (Last 14 Days)
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyActivity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Bar dataKey="attempts" name="Attempted" fill="#6366f1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="correct" name="Correct" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5">
          <h2 className="font-bold text-sm text-slate-900 dark:text-white mb-4">
            Recent Examination Accuracy Trend (%)
          </h2>
          {examHistory.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-slate-500">
              Complete an examination to view your accuracy trend over time.
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={[...examHistory].reverse()}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                  <XAxis dataKey="date" tickFormatter={(v) => new Date(v).toLocaleDateString()} fontSize={11} />
                  <YAxis domain={[0, 100]} fontSize={11} />
                  <Tooltip />
                  <Line type="monotone" dataKey="percentage" name="Score %" stroke="#6366f1" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card-surface p-5">
          <h2 className="font-bold text-sm text-slate-900 dark:text-white mb-4">
            Course Accuracy Comparison (%)
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={courses.map((c) => ({ name: c.code, accuracy: c.accuracy ?? 0 }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis domain={[0, 100]} fontSize={11} />
                <Tooltip />
                <Bar dataKey="accuracy" name="Accuracy %" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5">
          <h2 className="font-bold text-sm text-slate-900 dark:text-white mb-4">
            Chapter Performance ({courseDetail?.course?.title || 'Selected Course'})
          </h2>
          {!(courseDetail?.chapters?.length) ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              No chapters available for this course yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={courseDetail.chapters.map((ch) => ({
                    name: `Ch ${ch.chapterNumber}`,
                    accuracy: ch.accuracy ?? 0,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                  <XAxis dataKey="name" fontSize={11} />
                  <YAxis domain={[0, 100]} fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="accuracy" name="Accuracy %" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* B. Course Performance Selector + Exam Readiness Indicator */}
      <div className="card-surface p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-base text-slate-900 dark:text-white">
            Course, Chapter & Topic Breakdown
          </h2>
          <div className="flex flex-wrap gap-2">
            {courses.map((c) => (
              <button
                key={c.courseId}
                onClick={() => setSelectedCourseId(c.courseId)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                  selectedCourseId === c.courseId
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {c.title} ({c.status})
              </button>
            ))}
          </div>
        </div>

        {/* Examination Readiness Indicator */}
        {readiness && (
          <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-300">
                <Sparkles className="w-3.5 h-3.5" /> Exam Readiness Indicator
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-extrabold">{readiness.readinessScore}%</span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-bold">
                  {readiness.readinessLabel}
                </span>
              </div>
              <p className="text-xs text-slate-300">{readiness.explanation}</p>
              <p className="text-[11px] text-amber-300/90 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>{readiness.disclaimer}</span>
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2.5 text-center shrink-0">
              <div className="p-2.5 rounded-xl bg-white/10">
                <div className="text-[11px] text-indigo-200">Coverage</div>
                <div className="font-bold text-sm">{readiness.breakdown.topicCoveragePct}%</div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/10">
                <div className="text-[11px] text-indigo-200">Analytical</div>
                <div className="font-bold text-sm">{readiness.breakdown.analyticalAccuracy}%</div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/10">
                <div className="text-[11px] text-indigo-200">Integrated</div>
                <div className="font-bold text-sm">{readiness.breakdown.integratedAccuracy}%</div>
              </div>
            </div>
          </div>
        )}

        {/* C & D. Chapter and Topic Performance */}
        <div className="space-y-4">
          {(courseDetail?.chapters || []).map((ch) => (
            <div key={ch.chapterId} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Chapter {ch.chapterNumber}: {ch.title}
                  </h3>
                  <div className="text-xs text-slate-500">
                    {ch.attemptsCount} attempts · {ch.accuracy !== null ? `${ch.accuracy}% accuracy` : 'Not started'}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {Object.entries(ch.byDifficulty || {})
                    .filter(([, v]) => v.attempts > 0)
                    .map(([diff, v]) => (
                      <span key={diff} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold">
                        {diff}: {v.accuracy}% ({v.attempts})
                      </span>
                    ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {ch.topics.map((t) => {
                  const badge = STATUS_BADGES[t.status] || STATUS_BADGES.NOT_PRACTICED;
                  return (
                    <div
                      key={t.topicId}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">{t.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {t.attemptsCount} attempts · {t.accuracy !== null ? `${t.accuracy}%` : '—'}
                          {t.attemptsCount > 0 && !t.hasSufficientData && ' (need more attempts for mastery)'}
                        </div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Intelligent Recommendations */}
      <div className="card-surface p-5">
        <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2 mb-4">
          <Target className="w-5 h-5 text-rose-500" />
          <span>RECOMMENDED FOR YOU (Rule-Based Conceptual Engine)</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {recommendations.map((rec) => (
            <div
              key={rec.topicId}
              className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">
                    Priority {rec.priority} · {rec.tier}
                  </span>
                  <span className="text-slate-500">
                    {rec.currentAccuracy !== null ? `${rec.currentAccuracy}%` : 'Unpracticed'}
                  </span>
                </div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-1">{rec.topicTitle}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{rec.reason}</p>
              </div>
              <button
                onClick={() =>
                  startPracticeMutation.mutate({
                    mode: rec.startPracticePayload.mode,
                    courseId: rec.courseId,
                    chapterId: rec.chapterId,
                    topicId: rec.topicId,
                    limit: rec.suggestedCount,
                  })
                }
                disabled={startPracticeMutation.isPending}
                className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <span>Start Recommended Practice ({rec.suggestedCount} Qs)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* F. Examination History */}
      <div className="card-surface p-5">
        <h2 className="font-bold text-base text-slate-900 dark:text-white mb-4">Examination History</h2>
        {examHistory.length === 0 ? (
          <p className="text-sm text-slate-500">No completed examinations yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 pr-4">Examination</th>
                  <th className="py-2.5 pr-4">Course</th>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Score</th>
                  <th className="py-2.5 pr-4">C / I / U</th>
                  <th className="py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {examHistory.map((ex) => (
                  <tr key={ex.id}>
                    <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-white">{ex.title}</td>
                    <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">{ex.courseTitle}</td>
                    <td className="py-3 pr-4 text-slate-500">{new Date(ex.date).toLocaleDateString()}</td>
                    <td className="py-3 pr-4 font-bold text-indigo-600 dark:text-indigo-400">
                      {ex.percentage}% ({ex.earnedMarks}/{ex.totalMarks})
                    </td>
                    <td className="py-3 pr-4 text-slate-500">
                      {ex.correctCount} / {ex.incorrectCount} / {ex.unansweredCount}
                    </td>
                    <td className="py-3">
                      <Link
                        to={`/exam/${ex.id}`}
                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        Review Explanations
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
