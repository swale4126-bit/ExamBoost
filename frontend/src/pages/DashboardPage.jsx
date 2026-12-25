import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Flame,
  Play,
  PlayCircle,
  Star,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { CircularRing, getCourseStyle } from '../components/CourseVisuals';

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data: overview, isLoading: loadingOverview } = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: () => apiFetch('/analytics/overview'),
  });

  const { data: activeData } = useQuery({
    queryKey: ['active-attempts'],
    queryFn: () => apiFetch('/exams/attempts/active'),
  });

  const { data: recData } = useQuery({
    queryKey: ['recommendations'],
    queryFn: () => apiFetch('/analytics/recommendations'),
  });

  const { data: dailyStatus } = useQuery({
    queryKey: ['daily-status'],
    queryFn: () => apiFetch('/exams/daily-status'),
  });

  const startSessionMutation = useMutation({
    mutationFn: (payload) => apiFetch('/exams/start', { method: 'POST', body: payload }),
    onSuccess: (res) => navigate(`/exam/${res.attempt.id}`),
  });

  const summary = overview?.summary;
  const courses = overview?.coursePerformance || [];
  const activeAttempts = activeData?.attempts || [];
  const recommendations = recData?.recommendations || [];
  const examHistory = overview?.examHistory || [];
  const firstPublishedCourse = courses.find((c) => c.publishedQuestionsCount > 0) || courses[0];

  const topRec = recommendations[0];
  const weakList = recommendations.filter((r) => r.attemptsCount > 0).slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Top Row: Welcome Banner (left 8 cols) + Your Overall Progress Ring (right 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#133294] via-[#1f49cf] to-[#3967f7] text-white p-6 sm:p-7 shadow-xl shadow-blue-900/15 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-3 z-10">
            <div className="text-sm font-medium text-blue-100">Welcome back,</div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {user?.fullName}!
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 max-w-md">
              Keep learning. Every conceptual question brings you closer to examination mastery.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="px-3.5 py-1.5 rounded-xl bg-white/15 backdrop-blur-sm border border-white/20 text-xs font-bold flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                Level {summary?.level ?? user?.level ?? 1} · {summary?.xp ?? user?.xp ?? 0} XP
              </span>
              <span className="px-3.5 py-1.5 rounded-xl bg-white/15 backdrop-blur-sm border border-white/20 text-xs font-bold flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-orange-300" />
                {summary?.currentStreak ?? user?.currentStreak ?? 0} Day Streak
              </span>
            </div>
          </div>

          <div className="relative shrink-0 z-10">
            <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-white/15 backdrop-blur-sm border-2 border-white/25 flex flex-col items-center justify-center shadow-2xl text-center p-3">
              <Trophy className="w-11 h-11 text-amber-300 mb-1" />
              <div className="text-[11px] font-bold text-blue-100">Think · Practice</div>
            </div>
          </div>
        </div>

        {/* Your Overall Progress Card */}
        <div className="lg:col-span-4 card-surface p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <span>Your Overall Progress</span>
            </h2>
            <Link to="/progress" className="text-xs font-semibold text-blue-600 hover:underline">
              Details →
            </Link>
          </div>

          <div className="flex items-center justify-between gap-4 my-3">
            <CircularRing
              value={summary?.totalAttempted ? summary.overallAccuracy : 0}
              size={98}
              stroke={10}
              label="Accuracy"
            />
            <div className="flex-1 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Attempted
                </span>
                <span className="font-bold">{summary?.totalAttempted ?? 0} Qs</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <ClipboardCheck className="w-3.5 h-3.5 text-blue-500" /> Mock Exams
                </span>
                <span className="font-bold">{summary?.mockExamsCompleted ?? 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <Target className="w-3.5 h-3.5 text-violet-500" /> Mastered
                </span>
                <span className="font-bold">{summary?.topicsMastered ?? 0} Topics</span>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 text-center pt-2 border-t border-slate-100 dark:border-slate-800">
            {summary?.totalAttempted
              ? `${summary.correctAnswers} correct out of ${summary.totalAttempted} answered`
              : 'Answer questions to build your real progress'}
          </div>
        </div>
      </div>

      {/* Middle Row: Vibrant Course Cards (8 cols) + Quick Access 2x2 (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-600" />
              <span>Your Courses</span>
            </h2>
            <Link to="/courses" className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline">
              View All Courses →
            </Link>
          </div>

          {loadingOverview ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
              {courses.map((course, idx) => {
                const style = getCourseStyle(course, idx);
                const Icon = style.Icon;
                const pct = course.accuracy ?? 0;
                return (
                  <div
                    key={course.courseId}
                    onClick={() => navigate(`/courses?courseId=${course.courseId}`)}
                    className={`rounded-2xl p-4 bg-gradient-to-br ${style.gradient} text-white shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between min-h-[175px]`}
                  >
                    <div className="flex flex-col items-center text-center">
                      <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center mb-2.5">
                        <Icon className="w-6 h-6 text-white" />
                      </div>
                      <h3 className="font-bold text-xs leading-snug line-clamp-2">{course.title}</h3>
                      <span className="text-[10px] text-white/80 mt-1">
                        {course.publishedQuestionsCount > 0
                          ? `${course.publishedQuestionsCount} Qs`
                          : 'Pending Qs'}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="flex-1">
                        <div className="text-[11px] font-bold mb-1">
                          {course.accuracy !== null ? `${pct}%` : 'Not Started'}
                        </div>
                        <div className="h-1.5 rounded-full bg-white/25 overflow-hidden">
                          <div className="h-full bg-white rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <span className="w-6 h-6 rounded-full bg-white text-slate-900 flex items-center justify-center shrink-0">
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Continue Practicing strip if active attempts exist */}
          {activeAttempts.length > 0 && (
            <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-blue-600">
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-blue-600 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Continue: {activeAttempts[0].title}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {activeAttempts[0].answeredCount}/{activeAttempts[0].totalQuestions} answered
                  </div>
                </div>
              </div>
              <button
                onClick={() => navigate(`/exam/${activeAttempts[0].id}`)}
                className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                Resume →
              </button>
            </div>
          )}
        </div>

        {/* Quick Access 2x2 Grid */}
        <div className="lg:col-span-4 card-surface p-5 flex flex-col justify-between">
          <h2 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-amber-500" />
            <span>Quick Access</span>
          </h2>
          <div className="grid grid-cols-2 gap-3 flex-1">
            <Link
              to={firstPublishedCourse ? `/courses?courseId=${firstPublishedCourse.courseId}&mode=TOPIC_PRACTICE` : '/courses'}
              className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/60 flex flex-col items-center justify-center text-center gap-2 transition-colors"
            >
              <PlayCircle className="w-7 h-7 text-blue-600" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">Start Practice</span>
            </Link>
            <Link
              to={firstPublishedCourse ? `/courses?courseId=${firstPublishedCourse.courseId}&mode=MOCK_EXAM` : '/courses'}
              className="p-3.5 rounded-2xl bg-violet-50 dark:bg-violet-950/40 hover:bg-violet-100 dark:hover:bg-violet-950/60 flex flex-col items-center justify-center text-center gap-2 transition-colors"
            >
              <ClipboardCheck className="w-7 h-7 text-violet-600" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">Take Exam</span>
            </Link>
            <Link
              to="/arena"
              className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/60 flex flex-col items-center justify-center text-center gap-2 transition-colors"
            >
              <Trophy className="w-7 h-7 text-amber-500" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">Game Arena</span>
            </Link>
            <Link
              to="/progress"
              className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 flex flex-col items-center justify-center text-center gap-2 transition-colors"
            >
              <BarChart3 className="w-7 h-7 text-emerald-600" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">View Analytics</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom 4-Card Row: Today's Challenge, Weak Topics, Recommended Practice, Recent Results */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Today's Challenge */}
        <div className="card-surface p-5 flex flex-col justify-between bg-gradient-to-br from-white to-violet-50/60 dark:from-slate-900 dark:to-violet-950/20">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Target className="w-4 h-4 text-rose-500" /> Today’s Challenge
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                {dailyStatus?.completed ? 'Done' : '+30 XP'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              1 MCQ, 1 True/False & 1 Short Answer daily triad.
            </p>
          </div>
          <button
            onClick={() =>
              dailyStatus?.completed && dailyStatus.attemptId
                ? navigate(`/exam/${dailyStatus.attemptId}`)
                : startSessionMutation.mutate({
                    mode: 'DAILY_CHALLENGE',
                    courseId: firstPublishedCourse?.courseId,
                  })
            }
            disabled={!firstPublishedCourse || startSessionMutation.isPending}
            className="mt-4 w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-500 hover:to-orange-500 text-slate-950 font-bold text-xs"
          >
            {dailyStatus?.completed ? 'Review Today’s Challenge →' : 'Start Challenge →'}
          </button>
        </div>

        {/* Weak Topics */}
        <div className="card-surface p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-500" /> Weak Topics
              </span>
              <Link to="/progress" className="text-[11px] font-semibold text-blue-600 hover:underline">
                View all
              </Link>
            </div>
            {weakList.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Complete topic practice to identify weak topics from real attempts.
              </p>
            ) : (
              <div className="space-y-2.5">
                {weakList.map((w) => (
                  <Link
                    key={w.topicId}
                    to={`/courses?courseId=${w.courseId}&chapterId=${w.chapterId}&topicId=${w.topicId}&mode=TOPIC_PRACTICE&prepareTopic=1`}
                    className="block space-y-1 p-2 -mx-2 rounded-xl hover:bg-rose-50/70 dark:hover:bg-rose-950/30 transition-colors"
                  >
                    <div className="flex justify-between text-[11px] font-semibold">
                      <span className="truncate max-w-[160px] text-slate-800 dark:text-slate-100">{w.topicTitle}</span>
                      <span className="text-rose-600 font-bold">{w.currentAccuracy ?? 0}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-rose-500 rounded-full"
                        style={{ width: `${w.currentAccuracy ?? 0}%` }}
                      />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
          {weakList[0] ? (
            <Link
              to={`/courses?courseId=${weakList[0].courseId}&chapterId=${weakList[0].chapterId}&topicId=${weakList[0].topicId}&mode=TOPIC_PRACTICE&prepareTopic=1`}
              className="mt-4 text-center text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Practice Weakest Topic →
            </Link>
          ) : (
            <Link
              to="/courses"
              className="mt-4 text-center text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Browse Topics →
            </Link>
          )}
        </div>

        {/* Recommended Practice */}
        <div className="card-surface p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white mb-2">
              <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
              <span>Recommended Practice</span>
            </div>
            {topRec ? (
              <div className="space-y-1">
                <div className="font-bold text-xs text-indigo-600 dark:text-indigo-400">{topRec.tier}</div>
                <div className="font-bold text-sm text-slate-900 dark:text-white line-clamp-2">
                  {topRec.topicTitle}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{topRec.reason}</p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Recommendations appear automatically as you practice.</p>
            )}
          </div>
          {topRec && (
            <button
              onClick={() =>
                navigate(
                  `/courses?courseId=${topRec.courseId}&chapterId=${topRec.chapterId}&topicId=${topRec.topicId}&mode=TOPIC_PRACTICE&prepareTopic=1`
                )
              }
              className="mt-4 w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-bold text-xs"
            >
              Practice This Topic →
            </button>
          )}
        </div>

        {/* Recent Results */}
        <div className="card-surface p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-900 dark:text-white">Recent Results</span>
              <Link to="/progress" className="text-[11px] font-semibold text-blue-600 hover:underline">
                View All →
              </Link>
            </div>
            {examHistory.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No completed exams yet. Your scores will show here after you submit an exam.
              </p>
            ) : (
              <div className="space-y-2">
                {examHistory.slice(0, 3).map((ex) => (
                  <Link
                    key={ex.id}
                    to={`/exam/${ex.id}`}
                    className="flex items-center justify-between text-xs p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                  >
                    <span className="truncate max-w-[130px] font-medium">{ex.title}</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">{ex.percentage}%</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Motivational + Quick Revision Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 card-surface p-5 flex flex-col justify-between bg-gradient-to-br from-white to-cyan-50/60 dark:from-slate-900 dark:to-cyan-950/20">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-blue-600 dark:text-cyan-400">
              <BookOpen className="w-4 h-4" />
              <span>Revision Notes Library</span>
            </div>
            <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white mt-1.5">
              Review Conceptual Summaries First
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              Study structured definitions, comparison tables, formulas, and key points across all available courses before starting timed exams.
            </p>
          </div>
          <Link
            to="/revision"
            className="mt-4 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Open My Revision Notes →</span>
          </Link>
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-gradient-to-r from-[#0e2261] via-[#1b3da8] to-[#2754e6] text-white p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-md">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Trophy className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <div className="font-bold text-sm sm:text-base">
                Keep building your mastery, {user?.fullName?.split(' ')[0]}!
              </div>
              <div className="text-xs text-blue-100">
                Practice conceptual connections across chapters to boost your exam readiness.
              </div>
            </div>
          </div>
          <button
            onClick={() => navigate('/courses')}
            className="px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 font-extrabold text-xs inline-flex items-center gap-2 shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-slate-950" />
            <span>Continue Studying →</span>
          </button>
        </div>
      </div>
    </div>
  );
}
