import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Brain,
  CheckCircle2,
  Clock,
  Flag,
  GraduationCap,
  Heart,
  HelpCircle,
  Lightbulb,
  ListChecks,
  Send,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { CircularRing } from '../components/CourseVisuals';
import { MathText } from '../components/RichContent';

const IMMEDIATE_MODES = new Set([
  'TOPIC_PRACTICE',
  'INCORRECT_PRACTICE',
  'QUICK_CHALLENGE',
  'SURVIVAL_CHALLENGE',
  'WEAKNESS_HUNTER',
]);

function formatSeconds(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export default function ExamRunnerPage() {
  const { attemptId } = useParams();
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState('');
  const [selectedBool, setSelectedBool] = useState(null);
  const [shortText, setShortText] = useState('');
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showReviewList, setShowReviewList] = useState(false);
  const [remainingSec, setRemainingSec] = useState(null);
  const [lastXpAwarded, setLastXpAwarded] = useState(null);
  const questionStartRef = useRef(Date.now());
  const autoSubmittedRef = useRef(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['exam-attempt', attemptId],
    queryFn: () => apiFetch(`/exams/attempts/${attemptId}`),
  });

  const attempt = data?.attempt;
  const questions = data?.questions || [];
  const topicSummary = data?.topicSummary || [];
  const currentQ = questions[currentIndex];
  const isCompleted = attempt?.status === 'SUBMITTED' || attempt?.status === 'EXPIRED';
  const isImmediate = attempt ? IMMEDIATE_MODES.has(attempt.mode) : false;
  const isFormalExam = attempt ? !isImmediate : false;

  useEffect(() => {
    if (!currentQ) return;
    setSelectedOptionId(currentQ.studentOptionId || '');
    setSelectedBool(typeof currentQ.studentBool === 'boolean' ? currentQ.studentBool : null);
    setShortText(currentQ.studentText || '');
    setLastXpAwarded(null);
    questionStartRef.current = Date.now();
  }, [currentIndex, currentQ?.questionId]);

  const submitExamMutation = useMutation({
    mutationFn: () => apiFetch(`/exams/attempts/${attemptId}/submit`, { method: 'POST' }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['exam-attempt', attemptId], updated);
      queryClient.invalidateQueries({ queryKey: ['analytics-overview'] });
      queryClient.invalidateQueries({ queryKey: ['active-attempts'] });
      queryClient.invalidateQueries({ queryKey: ['gamification-profile'] });
      refreshUser();
      setShowSubmitModal(false);
      setShowReviewList(false);
    },
  });

  useEffect(() => {
    if (!attempt || isCompleted || !attempt.expiresAt) {
      setRemainingSec(null);
      return;
    }

    const tick = () => {
      const diff = Math.floor((new Date(attempt.expiresAt).getTime() - Date.now()) / 1000);
      if (diff <= 0) {
        setRemainingSec(0);
        if (!autoSubmittedRef.current) {
          autoSubmittedRef.current = true;
          submitExamMutation.mutate();
        }
      } else {
        setRemainingSec(diff);
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [attempt?.id, attempt?.expiresAt, isCompleted]);

  const answerMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch(`/exams/attempts/${attemptId}/answer`, { method: 'POST', body: payload }),
    onSuccess: (res) => {
      if (res.xpResult?.awarded) {
        setLastXpAwarded(res.xpResult.amount);
        refreshUser();
      }
      queryClient.setQueryData(['exam-attempt', attemptId], (old) => {
        if (!old) return old;
        const nextQs = old.questions.map((q) =>
          q.questionId === res.question.questionId ? { ...q, ...res.question } : q
        );
        return {
          ...old,
          attempt: {
            ...old.attempt,
            livesRemaining: res.livesRemaining ?? old.attempt.livesRemaining,
          },
          questions: nextQs,
        };
      });
      if (res.survivalGameOver) {
        queryClient.invalidateQueries({ queryKey: ['exam-attempt', attemptId] });
      }
    },
  });

  const selfAssessMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch(`/exams/attempts/${attemptId}/self-assess`, { method: 'POST', body: payload }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['exam-attempt', attemptId], updated);
      queryClient.invalidateQueries({ queryKey: ['analytics-overview'] });
    },
  });

  const bookmarkMutation = useMutation({
    mutationFn: ({ questionId, bookmarked }) =>
      apiFetch(`/exams/bookmarks/${questionId}`, { method: bookmarked ? 'DELETE' : 'POST' }),
    onSuccess: (_, vars) => {
      queryClient.setQueryData(['exam-attempt', attemptId], (old) => {
        if (!old) return old;
        return {
          ...old,
          questions: old.questions.map((q) =>
            q.questionId === vars.questionId ? { ...q, isBookmarked: !vars.bookmarked } : q
          ),
        };
      });
    },
  });

  const flagMutation = useMutation({
    mutationFn: ({ questionId, isFlagged }) =>
      apiFetch(`/exams/attempts/${attemptId}/answer`, {
        method: 'POST',
        body: { questionId, isFlagged },
      }),
    onSuccess: (_, vars) => {
      queryClient.setQueryData(['exam-attempt', attemptId], (old) => {
        if (!old) return old;
        return {
          ...old,
          questions: old.questions.map((q) =>
            q.questionId === vars.questionId ? { ...q, isFlagged: vars.isFlagged } : q
          ),
        };
      });
    },
  });

  function handleSaveCurrentAnswer() {
    if (!currentQ) return;
    const elapsedSec = Math.max(1, Math.round((Date.now() - questionStartRef.current) / 1000));
    const payload = {
      questionId: currentQ.questionId,
      responseTimeSec: elapsedSec,
    };

    if (currentQ.questionType === 'MCQ') {
      if (!selectedOptionId) return;
      payload.studentOptionId = selectedOptionId;
    } else if (currentQ.questionType === 'TRUE_FALSE') {
      if (typeof selectedBool !== 'boolean') return;
      payload.studentBool = selectedBool;
    } else if (currentQ.questionType === 'SHORT_ANSWER') {
      if (!shortText.trim()) return;
      payload.studentText = shortText.trim();
    }

    answerMutation.mutate(payload);
  }

  const answeredCount = useMemo(() => questions.filter((q) => q.isAnswered).length, [questions]);
  const flaggedCount = useMemo(() => questions.filter((q) => q.isFlagged).length, [questions]);
  const completionPct = questions.length ? Math.round((answeredCount / questions.length) * 100) : 0;

  if (isLoading) return <div className="h-96 card-surface animate-pulse" />;
  if (error || !attempt) {
    return (
      <div className="card-surface p-8 text-center">
        <p className="text-rose-600 font-semibold">{error?.message || 'Attempt not found'}</p>
        <Link to="/courses" className="mt-4 inline-block text-sm text-blue-600 underline">
          Return to Courses
        </Link>
      </div>
    );
  }

  // ---------- RESULTS SUMMARY VIEW ----------
  if (isCompleted && !showReviewList) {
    const strengths = topicSummary.filter((t) => t.accuracy >= 70);
    const weaknesses = topicSummary.filter((t) => t.accuracy < 60);

    return (
      <div className="space-y-6">
        <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-[#0e2261] via-[#1c3fa8] to-[#3461f2] text-white shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                {attempt.status === 'EXPIRED' ? 'Time Expired — Auto Submitted' : 'Examination Completed'}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">{attempt.title}</h1>
              <p className="text-sm text-blue-100 mt-1">{attempt.course?.title}</p>
            </div>
            <div className="text-left sm:text-right">
              <div className="text-4xl sm:text-5xl font-extrabold">{attempt.percentage}%</div>
              <div className="text-xs text-blue-100 mt-1">
                {attempt.earnedMarks} / {attempt.totalMarks} marks
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
            <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15">
              <div className="text-xs text-blue-100">Correct</div>
              <div className="text-xl font-bold mt-0.5">{attempt.correctCount}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15">
              <div className="text-xs text-blue-100">Incorrect</div>
              <div className="text-xl font-bold mt-0.5">{attempt.incorrectCount}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15">
              <div className="text-xs text-blue-100">Unanswered</div>
              <div className="text-xl font-bold mt-0.5">{attempt.unansweredCount}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15">
              <div className="text-xs text-blue-100">Time Taken</div>
              <div className="text-xl font-bold mt-0.5">{formatSeconds(attempt.timeTakenSec)}</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="card-surface p-5">
            <h2 className="font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>Topic Breakdown</span>
            </h2>
            {topicSummary.length === 0 ? (
              <p className="text-xs text-slate-500">No topic metadata linked.</p>
            ) : (
              <div className="space-y-3">
                {topicSummary.map((t) => (
                  <div key={t.topicId} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-700 dark:text-slate-200">{t.topicTitle}</span>
                      <span>
                        {t.correct}/{t.total} ({t.accuracy}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          t.accuracy >= 70 ? 'bg-emerald-500' : t.accuracy >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                        }`}
                        style={{ width: `${t.accuracy}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card-surface p-5 space-y-4">
            <div>
              <h3 className="font-bold text-sm text-emerald-700 dark:text-emerald-400">Strengths</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {strengths.length > 0
                  ? strengths.map((s) => s.topicTitle).join(', ')
                  : 'Complete more questions at 70%+ accuracy to identify strong topics.'}
              </p>
            </div>
            <div>
              <h3 className="font-bold text-sm text-rose-700 dark:text-rose-400">Areas Needing Practice</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {weaknesses.length > 0
                  ? weaknesses.map((w) => w.topicTitle).join(', ')
                  : 'No weak topics flagged in this attempt.'}
              </p>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-3">
              <button
                onClick={() => {
                  setCurrentIndex(0);
                  setShowReviewList(true);
                }}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
              >
                Review All Answers & Explanations
              </button>
              <Link
                to="/progress"
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold"
              >
                View Recommendations
              </Link>
              <Link
                to="/courses"
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold"
              >
                New Session
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- ACTIVE QUESTION / REVIEW VIEW (Mockups 4 & 5) ----------
  const showFeedbackPanel = isCompleted || (isImmediate && currentQ?.isAnswered);

  return (
    <div className="space-y-5">
      {/* Formal Mock Examination Dark-Navy Header (Mockup 5) vs Practice Breadcrumb Header (Mockup 4) */}
      {isFormalExam ? (
        <div className="rounded-2xl bg-gradient-to-r from-[#0b1b4d] via-[#15318c] to-[#1f47c4] text-white p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 shadow-lg">
          <div className="flex items-center gap-3.5">
            {isCompleted ? (
              <button
                onClick={() => setShowReviewList(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                <GraduationCap className="w-5 h-5 text-cyan-300" />
              </div>
            )}
            <div>
              <div className="font-extrabold text-sm sm:text-base">{attempt.title}</div>
              <div className="text-xs text-blue-200">{attempt.course?.title}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <div className="hidden md:flex items-center gap-2.5 text-xs bg-white/10 px-3.5 py-2 rounded-xl border border-white/15">
              <div className="text-center px-2">
                <div className="font-extrabold text-sm leading-none">{questions.length}</div>
                <div className="text-[10px] text-blue-200 mt-0.5">Total Qs</div>
              </div>
              <div className="w-px h-6 bg-white/20" />
              <div className="text-center px-2">
                <div className="font-extrabold text-sm text-emerald-300 leading-none">{answeredCount}</div>
                <div className="text-[10px] text-blue-200 mt-0.5">Answered</div>
              </div>
              <div className="w-px h-6 bg-white/20" />
              <div className="text-center px-2">
                <div className="font-extrabold text-sm text-slate-200 leading-none">{questions.length - answeredCount}</div>
                <div className="text-[10px] text-blue-200 mt-0.5">Unanswered</div>
              </div>
              <div className="w-px h-6 bg-white/20" />
              <div className="text-center px-2">
                <div className="font-extrabold text-sm text-amber-300 leading-none">{flaggedCount}</div>
                <div className="text-[10px] text-blue-200 mt-0.5">Flagged</div>
              </div>
              <div className="w-px h-6 bg-white/20" />
              <div className="text-center px-2">
                <div className="font-extrabold text-sm text-cyan-300 leading-none">{completionPct}%</div>
                <div className="text-[10px] text-blue-200 mt-0.5">Progress</div>
              </div>
            </div>

            {remainingSec !== null && !isCompleted && (
              <div className="text-right">
                <div className="font-mono text-xl sm:text-2xl font-extrabold text-amber-300 flex items-center gap-2">
                  <Clock className="w-5 h-5" />
                  <span>{formatSeconds(remainingSec)}</span>
                </div>
                <div className="text-[10px] uppercase tracking-wider text-blue-200">Remaining Time</div>
              </div>
            )}
            <div className="hidden sm:flex items-center gap-2 pl-4 border-l border-white/15">
              <div className="w-8 h-8 rounded-full bg-white/20 text-white font-extrabold text-xs flex items-center justify-center border border-white/40">
                {(user?.fullName || 'S')
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="text-xs">
                <div className="font-bold leading-none">{user?.fullName}</div>
                <div className="text-[10px] text-blue-200 mt-0.5">Examinee</div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {isCompleted ? (
              <button
                onClick={() => setShowReviewList(false)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <Link to="/courses" className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800">
                <ArrowLeft className="w-4 h-4" />
              </Link>
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 truncate">
                {attempt.course?.title} › {attempt.title}
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-1">
                <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold">
                  Question {currentIndex + 1} of {questions.length}
                </span>
                <div className="w-24 sm:w-52 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
                <span className="text-xs text-slate-500 font-medium">{completionPct}% Complete</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {attempt.mode === 'SURVIVAL_CHALLENGE' && attempt.livesRemaining !== null && (
              <div className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600">
                {[0, 1, 2].map((i) => (
                  <Heart
                    key={i}
                    className={`w-4 h-4 ${i < attempt.livesRemaining ? 'fill-rose-500 text-rose-500' : 'text-slate-300'}`}
                  />
                ))}
              </div>
            )}

            {currentQ && (
              <button
                onClick={() =>
                  bookmarkMutation.mutate({
                    questionId: currentQ.questionId,
                    bookmarked: currentQ.isBookmarked,
                  })
                }
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                  currentQ.isBookmarked
                    ? 'bg-blue-50 border-blue-400 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${currentQ.isBookmarked ? 'fill-current' : ''}`} />
                <span>Bookmark</span>
              </button>
            )}

            {!isCompleted && (
              <button
                onClick={() => setShowSubmitModal(true)}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                Finish Session
              </button>
            )}
          </div>
        </div>
      )}

      {!isCompleted && attempt.metadata?.instructions && (
        <div className="p-3.5 rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-xs text-blue-900 dark:text-blue-200">
          <strong>Instructions:</strong> {attempt.metadata.instructions}
        </div>
      )}

      {/* Main Two-Column Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Question & Feedback Panel (9 cols) */}
        {currentQ && (
          <div className="lg:col-span-9 space-y-4">
            {/* Mockup 4: Correct! / Incorrect Feedback Banner right above or inside card */}
            {showFeedbackPanel && currentQ.questionType !== 'SHORT_ANSWER' && (
              <div
                className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
                  currentQ.isCorrect
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  {currentQ.isCorrect ? (
                    <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="w-8 h-8 text-rose-600 shrink-0" />
                  )}
                  <div>
                    <div className="font-extrabold text-base">
                      {currentQ.isCorrect ? 'Correct!' : `Incorrect${currentQ.isAnswered ? '' : ' (Unanswered)'}`}
                    </div>
                    <div className="text-xs opacity-85">
                      {currentQ.isCorrect
                        ? 'Well done! You chose the right conceptual answer.'
                        : 'Review the explanation and distractor breakdown below.'}
                    </div>
                  </div>
                </div>
                {lastXpAwarded && (
                  <span className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" /> +{lastXpAwarded} XP
                  </span>
                )}
              </div>
            )}

            <div className="card-surface p-5 sm:p-7 space-y-5">
              {/* Sub-header metadata bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white">
                    {currentQ.questionType.replace('_', ' ')}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    Question {currentIndex + 1} of {questions.length}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300">
                    {currentQ.cognitiveLevel}
                  </span>
                  <span className="text-amber-600 dark:text-amber-400">
                    • {currentQ.marksAllocated} mark(s)
                  </span>
                </div>

                {!isCompleted && (
                  <button
                    onClick={() =>
                      flagMutation.mutate({ questionId: currentQ.questionId, isFlagged: !currentQ.isFlagged })
                    }
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                      currentQ.isFlagged
                        ? 'bg-amber-50 border-amber-400 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>{currentQ.isFlagged ? 'Flagged' : 'Flag Question'}</span>
                  </button>
                )}
              </div>

              {/* Question + Optional Side Concept Card (Mockups 4 & 5) */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                {!isFormalExam && (
                  <div className="hidden md:flex md:col-span-3 flex-col items-center justify-center p-5 rounded-2xl bg-gradient-to-br from-[#0e2261] to-[#2651e0] text-white text-center shadow-md">
                    <Brain className="w-14 h-14 text-cyan-300 mb-2" />
                    <div className="text-xs font-bold">{currentQ.difficulty}</div>
                    <div className="text-[10px] text-blue-200 mt-0.5">{currentQ.cognitiveLevel}</div>
                  </div>
                )}

                <div className={!isFormalExam ? 'md:col-span-9 space-y-4' : 'md:col-span-12 space-y-4'}>
                  {currentQ.title && (
                    <div className="text-xs font-bold uppercase tracking-wide text-blue-600 dark:text-blue-400">
                      {currentQ.title}
                    </div>
                  )}

                  <div className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-relaxed">
                    <MathText text={currentQ.prompt} />
                  </div>

                  {currentQ.mediaUrl && (
                    <img
                      src={currentQ.mediaUrl}
                      alt="Question diagram"
                      className="max-h-72 rounded-xl border border-slate-200 dark:border-slate-800"
                    />
                  )}

                  {currentQ.formulaLatex && (
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-sm">
                      {currentQ.formulaLatex}
                    </div>
                  )}

                  {/* Options */}
                  {currentQ.questionType === 'MCQ' && (
                    <div className="space-y-2.5">
                      {currentQ.options.map((opt) => {
                        const chosen =
                          (isImmediate && currentQ.isAnswered ? currentQ.studentOptionId : selectedOptionId) ===
                          opt.id;
                        let style =
                          'border-slate-200 dark:border-slate-800 hover:border-blue-400 bg-white dark:bg-slate-900';
                        let badgeStyle = 'bg-indigo-100 dark:bg-slate-800 text-indigo-700 dark:text-slate-200';

                        if (showFeedbackPanel) {
                          if (opt.isCorrect) {
                            style = 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30';
                            badgeStyle = 'bg-emerald-600 text-white';
                          } else if (chosen && !opt.isCorrect) {
                            style = 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30';
                            badgeStyle = 'bg-rose-600 text-white';
                          }
                        } else if (chosen) {
                          style = 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-500';
                          badgeStyle = 'bg-blue-600 text-white';
                        }

                        return (
                          <button
                            key={opt.id}
                            disabled={isCompleted || (isImmediate && currentQ.isAnswered)}
                            onClick={() => setSelectedOptionId(opt.id)}
                            className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-center gap-3 ${style}`}
                          >
                            <span
                              className={`w-8 h-8 rounded-full font-extrabold text-xs flex items-center justify-center shrink-0 ${badgeStyle}`}
                            >
                              {opt.label}
                            </span>
                            <div className="flex-1 text-sm leading-relaxed">
                              <MathText text={opt.text} />
                            </div>
                            {showFeedbackPanel && opt.isCorrect && (
                              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                            )}
                            {showFeedbackPanel && chosen && !opt.isCorrect && (
                              <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {currentQ.questionType === 'TRUE_FALSE' && (
                    <div className="grid grid-cols-2 gap-3">
                      {[true, false].map((val) => {
                        const chosen =
                          (isImmediate && currentQ.isAnswered ? currentQ.studentBool : selectedBool) === val;
                        let style = 'border-slate-200 dark:border-slate-800 hover:border-blue-400';
                        if (showFeedbackPanel) {
                          if (currentQ.correctBool === val) {
                            style = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30';
                          } else if (chosen && currentQ.correctBool !== val) {
                            style = 'border-rose-500 bg-rose-50 dark:bg-rose-950/30';
                          }
                        } else if (chosen) {
                          style = 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 ring-1 ring-blue-500';
                        }

                        return (
                          <button
                            key={String(val)}
                            disabled={isCompleted || (isImmediate && currentQ.isAnswered)}
                            onClick={() => setSelectedBool(val)}
                            className={`p-4 rounded-2xl border font-bold text-sm transition-all ${style}`}
                          >
                            {val ? 'True' : 'False'}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {currentQ.questionType === 'SHORT_ANSWER' && (
                    <textarea
                      rows={5}
                      disabled={isCompleted || (isImmediate && currentQ.isAnswered)}
                      value={isImmediate && currentQ.isAnswered ? currentQ.studentText || '' : shortText}
                      onChange={(e) => setShortText(e.target.value)}
                      placeholder="Write your conceptual explanation clearly in complete sentences..."
                      className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  )}
                </div>
              </div>

              {/* Explanation & Distractor Cards (Mockup 4) */}
              {showFeedbackPanel && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-blue-700 dark:text-blue-300">
                      <Lightbulb className="w-4 h-4 text-amber-500" />
                      <span>Explanation</span>
                    </div>
                    <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      <MathText text={currentQ.explanation} />
                    </div>
                    {currentQ.questionType === 'TRUE_FALSE' &&
                      currentQ.correctBool === false &&
                      currentQ.correctedStatement && (
                        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs">
                          <strong>Corrected Statement:</strong> {currentQ.correctedStatement}
                        </div>
                      )}
                  </div>

                  {/* Right Column: Distractor Explanations OR Short-Answer Marking Guide */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                    {currentQ.questionType === 'MCQ' && (
                      <>
                        <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                          Why Other Options Are Incorrect?
                        </div>
                        <div className="space-y-1.5">
                          {currentQ.options
                            .filter((o) => !o.isCorrect)
                            .map((o) => (
                              <div key={o.id} className="text-xs text-slate-600 dark:text-slate-300 flex gap-2">
                                <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                                <span>
                                  <strong>{o.label}:</strong>{' '}
                                  {o.distractorExplanation || 'Does not fit the conceptual definition tested.'}
                                </span>
                              </div>
                            ))}
                        </div>
                      </>
                    )}

                    {currentQ.questionType === 'SHORT_ANSWER' && (
                      <div className="space-y-2.5">
                        <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                          Model Answer & Marking Guide
                        </div>
                        <div className="text-xs text-slate-700 dark:text-slate-200">
                          <MathText text={currentQ.modelAnswer} />
                        </div>
                        {Array.isArray(currentQ.essentialPoints) && currentQ.essentialPoints.length > 0 && (
                          <ul className="list-disc pl-4 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                            {currentQ.essentialPoints.map((pt, i) => (
                              <li key={i}>{pt}</li>
                            ))}
                          </ul>
                        )}
                        {currentQ.isAnswered && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              onClick={() =>
                                selfAssessMutation.mutate({
                                  questionId: currentQ.questionId,
                                  isCorrect: true,
                                  awardedMarks: currentQ.marksAllocated,
                                })
                              }
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold ${
                                currentQ.selfAssessedCorrect === true
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              Matched Key Points ({currentQ.marksAllocated}m)
                            </button>
                            <button
                              onClick={() =>
                                selfAssessMutation.mutate({
                                  questionId: currentQ.questionId,
                                  isCorrect: false,
                                  awardedMarks: 0,
                                })
                              }
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold ${
                                currentQ.selfAssessedCorrect === false
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              Needs Revision
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                      {currentQ.topics?.map((t) => (
                        <span
                          key={t.id}
                          className="px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-[10px] font-semibold"
                        >
                          {t.title}
                        </span>
                      ))}
                      {currentQ.concepts?.map((c) => (
                        <span
                          key={c}
                          className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px]"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom Controls Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  disabled={currentIndex === 0}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>

                <div className="flex items-center gap-2.5">
                  {!isCompleted && !(isImmediate && currentQ.isAnswered) && (
                    <button
                      onClick={handleSaveCurrentAnswer}
                      disabled={
                        answerMutation.isPending ||
                        (currentQ.questionType === 'MCQ' && !selectedOptionId) ||
                        (currentQ.questionType === 'TRUE_FALSE' && typeof selectedBool !== 'boolean') ||
                        (currentQ.questionType === 'SHORT_ANSWER' && !shortText.trim())
                      }
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-md"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {isImmediate
                          ? answerMutation.isPending
                            ? 'Checking...'
                            : 'Submit Answer'
                          : currentQ.isAnswered
                          ? 'Update Answer'
                          : 'Save Answer'}
                      </span>
                    </button>
                  )}

                  {currentIndex < questions.length - 1 ? (
                    <button
                      onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                    >
                      <span>Next Question</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    !isCompleted && (
                      <button
                        onClick={() => setShowSubmitModal(true)}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                      >
                        <Send className="w-4 h-4" />
                        <span>Submit Examination</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Right Column (3 cols): Clear Exam Status & Question Navigator */}
        <aside className="lg:col-span-3 space-y-4">
          {isFormalExam ? (
            <div className="card-surface p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <ListChecks className="w-4 h-4 text-blue-600" />
                  <span>Exam Progress</span>
                </span>
                <span className="text-xs font-extrabold text-blue-600 dark:text-blue-400">{completionPct}% Complete</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Total Questions</div>
                  <div className="font-extrabold text-base text-slate-900 dark:text-white">{questions.length}</div>
                  <div className="text-[10px] text-slate-500">All exam items</div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30">
                  <div className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Answered</div>
                  <div className="font-extrabold text-base text-emerald-700 dark:text-emerald-300">{answeredCount}</div>
                  <div className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80">Saved answers</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Unanswered</div>
                  <div className="font-extrabold text-base text-slate-700 dark:text-slate-200">
                    {questions.length - answeredCount}
                  </div>
                  <div className="text-[10px] text-slate-500">Still to answer</div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30">
                  <div className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400">Flagged</div>
                  <div className="font-extrabold text-base text-amber-700 dark:text-amber-300">{flaggedCount}</div>
                  <div className="text-[10px] text-amber-600/80 dark:text-amber-400/80">Marked for review</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="card-surface p-5 text-center space-y-3">
              {remainingSec !== null && !isCompleted ? (
                <>
                  <div className="text-2xl font-mono font-extrabold text-blue-600 dark:text-blue-400 flex items-center justify-center gap-1.5">
                    <Clock className="w-5 h-5" /> {formatSeconds(remainingSec)}
                  </div>
                  <div className="text-xs text-slate-500">Remaining Time</div>
                </>
              ) : (
                <>
                  <CircularRing value={completionPct} size={92} stroke={9} label="Progress" />
                  <div className="text-xs text-slate-500">
                    {answeredCount} of {questions.length} answered ({questions.length - answeredCount} remaining)
                  </div>
                </>
              )}
            </div>
          )}

          {/* Question Navigator Grid */}
          <div className="card-surface p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-bold text-sm text-slate-900 dark:text-white">Question Navigator</h2>
                <p className="text-[10px] text-slate-500">Click any number to jump to that question</p>
              </div>
              <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300">
                {answeredCount}/{questions.length}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded border-2 border-blue-600 bg-white dark:bg-slate-900 inline-block shrink-0" />
                <span>Current</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-emerald-500 inline-block shrink-0" />
                <span>Answered</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-slate-300 dark:bg-slate-600 inline-block shrink-0" />
                <span>Unanswered</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-amber-400 inline-block shrink-0" />
                <span>Flagged</span>
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                let cls = 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200';
                let stateLabel = 'Unanswered';
                if (idx === currentIndex) {
                  cls = 'bg-white dark:bg-slate-900 text-blue-600 border-2 border-blue-600 font-extrabold ring-2 ring-blue-500/20';
                  stateLabel = 'Current question';
                } else if (isCompleted) {
                  cls =
                    q.isCorrect === true
                      ? 'bg-emerald-500 text-white'
                      : q.isCorrect === false
                      ? 'bg-rose-500 text-white'
                      : 'bg-amber-400 text-slate-900';
                  stateLabel = q.isCorrect === true ? 'Correct' : q.isCorrect === false ? 'Incorrect' : 'Flagged / Reviewed';
                } else if (q.isFlagged) {
                  cls = 'bg-amber-400 text-slate-900';
                  stateLabel = 'Flagged for review';
                } else if (q.isAnswered) {
                  cls = 'bg-emerald-500 text-white';
                  stateLabel = 'Answered';
                }
                return (
                  <button
                    key={q.questionId}
                    title={`Question ${idx + 1}: ${stateLabel}`}
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-9 rounded-xl text-xs font-bold transition-all ${cls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Flag className="w-3.5 h-3.5" /> Flagged for Review
              </span>
              <span className="font-extrabold">{flaggedCount}</span>
            </div>

            {!isCompleted && (
              <button
                onClick={() => setShowSubmitModal(true)}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit Examination</span>
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card-surface p-6 max-w-md w-full space-y-4">
            <div className="flex items-center gap-2.5 text-amber-600">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-bold text-lg text-slate-900 dark:text-white">Submit Examination?</h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              You have answered <strong>{answeredCount}</strong> out of <strong>{questions.length}</strong>{' '}
              questions.
              {answeredCount < questions.length &&
                ` (${questions.length - answeredCount} question(s) remain unanswered.)`}
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold"
              >
                Continue Reviewing
              </button>
              <button
                onClick={() => submitExamMutation.mutate()}
                disabled={submitExamMutation.isPending}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                {submitExamMutation.isPending ? 'Submitting...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
