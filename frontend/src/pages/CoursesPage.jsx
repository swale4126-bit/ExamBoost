import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCheck2,
  Flame,
  Layers,
  Lightbulb,
  Network,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { CircularRing, getCourseStyle } from '../components/CourseVisuals';
import { RevisionBlocksRenderer } from '../components/RichContent';

const MODES = [
  { id: 'TOPIC_PRACTICE', label: 'Topic Practice', icon: Target },
  { id: 'INTER_TOPIC', label: 'Inter-Topic Exam', icon: Network },
  { id: 'INTER_CHAPTER', label: 'Inter-Chapter Exam', icon: Layers },
  { id: 'FULL_COURSE', label: 'Full Course Exam', icon: BookOpen },
  { id: 'MOCK_EXAM', label: 'Mock University Exam', icon: FileCheck2 },
  { id: 'INCORRECT_PRACTICE', label: 'Review & Mistakes', icon: RotateCcw },
];

const STATUS_STYLE = {
  STRONG: { label: 'Strong', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' },
  IMPROVING: { label: 'Improving', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' },
  NEEDS_IMPROVEMENT: { label: 'In Progress', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' },
  WEAK: { label: 'Weak', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' },
  NOT_PRACTICED: { label: 'Not Started', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
};

export default function CoursesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: coursesData, isLoading } = useQuery({
    queryKey: ['courses'],
    queryFn: () => apiFetch('/courses'),
  });

  const courses = coursesData?.courses || [];
  const selectedCourseId = searchParams.get('courseId') || courses[0]?.id || '';
  const [activeMode, setActiveMode] = useState(searchParams.get('mode') || 'TOPIC_PRACTICE');
  const [pendingExam, setPendingExam] = useState(null); // { payload, label, meta } for Revision Before Examination
  const [reviewNoteIdx, setReviewNoteIdx] = useState(0);
  const prevNavSigRef = useRef(`${searchParams.get('courseId') || ''}|${searchParams.get('mode') || ''}`);

  useEffect(() => {
    const modeParam = searchParams.get('mode');
    const courseParam = searchParams.get('courseId') || '';
    const sig = `${courseParam}|${modeParam || ''}`;
    if (modeParam && MODES.some((m) => m.id === modeParam)) {
      setActiveMode(modeParam);
    }
    if (sig !== prevNavSigRef.current && searchParams.get('prepareTopic') !== '1') {
      setPendingExam(null);
    }
    prevNavSigRef.current = sig;
  }, [searchParams]);

  const { data: courseDetail } = useQuery({
    queryKey: ['course-detail', selectedCourseId],
    queryFn: () => apiFetch(`/courses/${selectedCourseId}`),
    enabled: Boolean(selectedCourseId),
  });

  const { data: courseProgress } = useQuery({
    queryKey: ['analytics-course', selectedCourseId],
    queryFn: () => apiFetch(`/analytics/courses/${selectedCourseId}`),
    enabled: Boolean(selectedCourseId),
  });

  const { data: incorrectSummary } = useQuery({
    queryKey: ['incorrect-summary', selectedCourseId],
    queryFn: () => apiFetch(`/exams/incorrect-summary/${selectedCourseId}`),
    enabled: Boolean(selectedCourseId),
  });

  const { data: recData } = useQuery({
    queryKey: ['recommendations', selectedCourseId],
    queryFn: () => apiFetch(`/analytics/recommendations?courseId=${selectedCourseId}`),
    enabled: Boolean(selectedCourseId),
  });

  const course = courseDetail?.course;
  const chapters = course?.chapters || [];
  const selectedCourseMeta = courses.find((c) => c.id === selectedCourseId);
  const supportedModes = courseDetail?.supportedModes ||
    selectedCourseMeta?.supportedModes || {
      TOPIC_PRACTICE: true,
      INTER_TOPIC: false,
      INTER_CHAPTER: false,
      FULL_COURSE: true,
      MOCK_EXAM: true,
      INCORRECT_PRACTICE: true,
    };
  const visibleModes = MODES.filter((m) => supportedModes[m.id]);
  const interTopicSupportedSet = new Set(courseDetail?.supportedChapterIdsForInterTopic || []);
  const interTopicChapters = chapters.filter((ch) =>
    interTopicSupportedSet.size > 0 ? interTopicSupportedSet.has(ch.id) : true
  );

  // Reset activeMode and pendingExam if switching to a course where the mode is not supported
  useEffect(() => {
    setPendingExam(null);
    if (visibleModes.length > 0 && !visibleModes.some((m) => m.id === activeMode)) {
      setActiveMode(visibleModes[0].id);
    }
  }, [selectedCourseId, Boolean(supportedModes.INTER_TOPIC), Boolean(supportedModes.INTER_CHAPTER)]);

  useEffect(() => {
    if (interTopicChapters.length > 0 && !interTopicChapters.some((c) => c.id === selectedChapterId)) {
      setSelectedChapterId(interTopicChapters[0].id);
    }
  }, [selectedCourseId, interTopicChapters.length]);

  const preExamQuery = useQuery({
    queryKey: ['pre-exam-revision', pendingExam?.payload],
    queryFn: () => {
      const p = pendingExam.payload;
      const qs = new URLSearchParams();
      if (p.mode) qs.set('mode', p.mode);
      if (p.courseId) qs.set('courseId', p.courseId);
      if (p.chapterId) qs.set('chapterId', p.chapterId);
      if (Array.isArray(p.chapterIds) && p.chapterIds.length) qs.set('chapterIds', p.chapterIds.join(','));
      if (p.topicId) qs.set('topicId', p.topicId);
      return apiFetch(`/revision/pre-exam?${qs.toString()}`);
    },
    enabled: Boolean(pendingExam),
  });

  const markNoteReadMutation = useMutation({
    mutationFn: (noteId) =>
      apiFetch(`/revision/notes/${noteId}/progress`, {
        method: 'POST',
        body: { isCompleted: true, progressPercent: 100 },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pre-exam-revision'] });
      queryClient.invalidateQueries({ queryKey: ['revision-overview'] });
    },
  });

  const [expandedChapterId, setExpandedChapterId] = useState('');
  const [selectedChapterId, setSelectedChapterId] = useState('');
  const [questionType, setQuestionType] = useState('ALL');
  const [difficulty, setDifficulty] = useState('ALL');
  const [limit, setLimit] = useState(10);
  const [useTimer, setUseTimer] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [multiChapterIds, setMultiChapterIds] = useState([]);
  const [mcqCount, setMcqCount] = useState(15);
  const [tfCount, setTfCount] = useState(8);
  const [saCount, setSaCount] = useState(5);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (chapters.length > 0) {
      setExpandedChapterId((prev) => (chapters.some((c) => c.id === prev) ? prev : chapters[0].id));
      setSelectedChapterId((prev) => (chapters.some((c) => c.id === prev) ? prev : chapters[0].id));
      setMultiChapterIds((prev) =>
        prev.length >= 2 && prev.every((id) => chapters.some((c) => c.id === id))
          ? prev
          : chapters.slice(0, Math.min(2, chapters.length)).map((c) => c.id)
      );
    }
  }, [selectedCourseId, chapters.length]);

  // Open exact recommended / searched Topic into "Ready to Practice?" prep screen
  useEffect(() => {
    const prepareTopic = searchParams.get('prepareTopic');
    const topicIdParam = searchParams.get('topicId');
    const chapterIdParam = searchParams.get('chapterId');
    if (!topicIdParam || chapters.length === 0) return;

    const matchedCh =
      chapters.find((c) => c.id === chapterIdParam) ||
      chapters.find((c) => (c.topics || []).some((t) => t.id === topicIdParam));
    if (!matchedCh) return;

    setExpandedChapterId(matchedCh.id);
    const matchedTopic = (matchedCh.topics || []).find((t) => t.id === topicIdParam);

    if (prepareTopic === '1' && matchedTopic) {
      setActiveMode('TOPIC_PRACTICE');
      setReviewNoteIdx(0);
      setPendingExam({
        payload: {
          mode: 'TOPIC_PRACTICE',
          courseId: selectedCourseId,
          chapterId: matchedCh.id,
          topicId: matchedTopic.id,
          questionType,
          difficulty,
          limit: Number(limit),
        },
        label: matchedTopic.title,
        meta: {
          chapterNumber: matchedCh.chapterNumber,
          chapterTitle: matchedCh.title,
          topicTitle: matchedTopic.title,
          qCount: matchedTopic.questionCount ?? matchedTopic.counts?.total ?? 0,
        },
      });
      window.scrollTo({ top: 0, behavior: 'instant' });
      const next = new URLSearchParams(searchParams);
      next.delete('prepareTopic');
      setSearchParams(next, { replace: true });
    }
  }, [chapters, searchParams, selectedCourseId]);

  const startMutation = useMutation({
    mutationFn: (payload) => apiFetch('/exams/start', { method: 'POST', body: payload }),
    onSuccess: (res) => navigate(`/exam/${res.attempt.id}`),
    onError: (err) => setErrorMsg(err.message || 'Could not start session'),
  });

  function toggleMultiChapter(id) {
    setMultiChapterIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handleLaunch(overridePayload = null, { skipRevisionStep = false, label = null, meta = null } = {}) {
    setErrorMsg('');
    let finalPayload = overridePayload;
    if (!finalPayload) {
      if (activeMode === 'INTER_TOPIC') {
        finalPayload = {
          mode: 'INTER_TOPIC',
          courseId: selectedCourseId,
          chapterId: selectedChapterId,
          limit: Number(limit),
          durationMinutes: useTimer ? Number(durationMinutes) : null,
        };
      } else if (activeMode === 'INTER_CHAPTER') {
        finalPayload = {
          mode: 'INTER_CHAPTER',
          courseId: selectedCourseId,
          chapterIds: multiChapterIds,
          difficulty,
          limit: Number(limit),
          durationMinutes: useTimer ? Number(durationMinutes) : null,
        };
      } else if (activeMode === 'FULL_COURSE') {
        finalPayload = {
          mode: 'FULL_COURSE',
          courseId: selectedCourseId,
          mcqCount: Number(mcqCount),
          tfCount: Number(tfCount),
          saCount: Number(saCount),
          difficulty,
          chapterIds: multiChapterIds.length ? multiChapterIds : undefined,
          durationMinutes: useTimer ? Number(durationMinutes) : null,
        };
      } else if (activeMode === 'MOCK_EXAM') {
        finalPayload = {
          mode: 'MOCK_EXAM',
          courseId: selectedCourseId,
          mcqCount: Number(mcqCount),
          tfCount: Number(tfCount),
          saCount: Number(saCount),
          durationMinutes: Number(durationMinutes) || 45,
        };
      }
    }

    if (!finalPayload) return;

    // STEP 2: Revision Before Examination for core exam/practice modes unless student clicks Start after reviewing
    const supportsPreReview = ['TOPIC_PRACTICE', 'INTER_TOPIC', 'INTER_CHAPTER', 'FULL_COURSE', 'MOCK_EXAM'].includes(
      finalPayload.mode
    );
    if (!skipRevisionStep && supportsPreReview) {
      setReviewNoteIdx(0);
      setPendingExam({
        payload: finalPayload,
        label: label || MODES.find((m) => m.id === finalPayload.mode)?.label || 'Examination',
        meta,
      });
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    startMutation.mutate(finalPayload);
  }

  if (isLoading) return <div className="h-72 card-surface animate-pulse" />;

  const courseIdx = Math.max(0, courses.findIndex((c) => c.id === selectedCourseId));
  const style = getCourseStyle(course, courseIdx);
  const CourseIcon = style.Icon;
  const hasPublishedQuestions = (courseDetail?.stats?.totalPublished || 0) > 0;

  // Map chapter & topic analytics by ID
  const chAnalyticsMap = new Map((courseProgress?.chapters || []).map((ch) => [ch.chapterId, ch]));
  const totalPracticedTopics = (courseProgress?.chapters || []).flatMap((c) => c.topics);
  const totalAttemptsInCourse = totalPracticedTopics.reduce((s, t) => s + t.attemptsCount, 0);
  const totalCorrectInCourse = totalPracticedTopics.reduce((s, t) => s + t.correctCount, 0);
  const courseAccuracy = totalAttemptsInCourse > 0 ? Math.round((totalCorrectInCourse / totalAttemptsInCourse) * 100) : 0;
  const topTip = recData?.recommendations?.[0];

  // Clean, distraction-free Revision & Start Practice/Exam screen when a topic or exam is selected
  if (pendingExam) {
    const isTopic = pendingExam.payload.mode === 'TOPIC_PRACTICE';
    const startBtnLabel = isTopic ? 'Start Practice →' : 'Start Examination →';
    const notes = preExamQuery.data?.notes || [];
    const safeIdx = Math.min(reviewNoteIdx, Math.max(0, notes.length - 1));
    const activeNote = notes[safeIdx];

    return (
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Clean Focused Header Card */}
        <div className="rounded-3xl bg-gradient-to-r from-[#0e1f60] via-[#1b3ca8] to-[#2e5ce6] text-white p-5 sm:p-7 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-100">
              <button
                onClick={() => setPendingExam(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <span className="truncate">
                {course?.title}
                {pendingExam.meta?.chapterNumber ? ` › Ch. ${pendingExam.meta.chapterNumber}` : ''}
                {pendingExam.meta?.topicTitle ? ` › ${pendingExam.meta.topicTitle}` : ''}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {isTopic
                ? pendingExam.meta?.topicTitle || pendingExam.label
                : `Revise Before ${pendingExam.label}`}
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/95">
              Revise the key notes below first to refresh your memory and remember important concepts before answering.
            </p>
          </div>

          <button
            onClick={() => handleLaunch(pendingExam.payload, { skipRevisionStep: true })}
            disabled={startMutation.isPending}
            className="px-6 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-lg shrink-0 transition-all"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>{startMutation.isPending ? 'Starting...' : startBtnLabel}</span>
          </button>
        </div>

        {/* Clear Animated Memory Reminder Banner */}
        {preExamQuery.data?.hasNotes && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="rounded-2xl bg-gradient-to-r from-amber-50 via-yellow-50/90 to-blue-50 dark:from-amber-950/40 dark:via-slate-900 dark:to-blue-950/40 border-2 border-amber-300/80 dark:border-amber-700/60 p-4 sm:px-5 flex items-center gap-3.5 shadow-sm"
          >
            <motion.div
              animate={{ scale: [1, 1.14, 1] }}
              transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
              className="w-10 h-10 rounded-xl bg-amber-400/25 border border-amber-400/50 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0"
            >
              <Sparkles className="w-5 h-5" />
            </motion.div>
            <div className="min-w-0">
              <motion.div
                animate={{ opacity: [0.85, 1, 0.85] }}
                transition={{ repeat: Infinity, duration: 2.6, ease: 'easeInOut' }}
                className="text-xs sm:text-sm font-extrabold text-amber-900 dark:text-amber-200"
              >
                Quick Memory Reminder: Revise Your Notes Before You Start!
              </motion.div>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                Reading these short revision notes right now helps you recall key definitions, avoid common traps, and remember the topic clearly during {isTopic ? 'practice' : 'the exam'}.
              </p>
            </div>
          </motion.div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Revision Notes Card */}
        {preExamQuery.isLoading ? (
          <div className="card-surface p-8 space-y-3 animate-pulse">
            <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
            <div className="h-40 bg-slate-100 dark:bg-slate-800/60 rounded-2xl" />
          </div>
        ) : !preExamQuery.data?.hasNotes ? (
          <div className="card-surface p-8 text-center space-y-4">
            <BookOpen className="w-10 h-10 text-blue-500 mx-auto" />
            <div className="space-y-1">
              <h2 className="font-bold text-base text-slate-900 dark:text-white">
                {preExamQuery.data?.scopeTitle || pendingExam.label}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                Prepared revision notes are not attached to this selection yet. Click below whenever you are ready to begin.
              </p>
            </div>
            <button
              onClick={() => handleLaunch(pendingExam.payload, { skipRevisionStep: true })}
              disabled={startMutation.isPending}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-md"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>{startMutation.isPending ? 'Starting...' : startBtnLabel}</span>
            </button>
          </div>
        ) : (
          <div className="card-surface p-5 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400">
                  <BookOpenCheck className="w-4 h-4" />
                  <span>Quick Revision Note</span>
                  {activeNote?.readingMinutes && (
                    <span className="text-slate-400 font-semibold">· ~{activeNote.readingMinutes} min read</span>
                  )}
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                  {activeNote?.title}
                </h2>
              </div>

              {activeNote && (
                <button
                  onClick={() => markNoteReadMutation.mutate(activeNote.id)}
                  disabled={activeNote.isCompleted || markNoteReadMutation.isPending}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                    activeNote.isCompleted
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border border-emerald-500 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{activeNote.isCompleted ? 'Reviewed ✓' : 'Mark Reviewed'}</span>
                </button>
              )}
            </div>

            {notes.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {notes.map((n, idx) => (
                  <button
                    key={n.id}
                    onClick={() => setReviewNoteIdx(idx)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      idx === safeIdx
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400'
                    }`}
                  >
                    {n.chapter ? `Ch.${n.chapter.chapterNumber}: ` : ''}
                    {n.title.slice(0, 40)}
                    {n.title.length > 40 ? '…' : ''}
                  </button>
                ))}
              </div>
            )}

            <RevisionBlocksRenderer blocks={activeNote?.blocks || []} />

            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <Link
                to={`/revision/${selectedCourseId}${activeNote ? `?noteId=${activeNote.id}` : ''}`}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Open Full Course Revision Book →
              </Link>
              <button
                onClick={() => handleLaunch(pendingExam.payload, { skipRevisionStep: true })}
                disabled={startMutation.isPending}
                className="px-7 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>{startMutation.isPending ? 'Starting...' : startBtnLabel}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Course Switcher Pills */}
      <div className="flex flex-wrap gap-2">
        {courses.map((c) => {
          const active = c.id === selectedCourseId;
          return (
            <button
              key={c.id}
              onClick={() => {
                setErrorMsg('');
                const urlMode = searchParams.get('mode');
                setSearchParams(urlMode ? { courseId: c.id, mode: urlMode } : { courseId: c.id });
              }}
              className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold border transition-all flex items-center gap-2 ${
                active
                  ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-blue-400'
              }`}
            >
              <span>{c.title}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}
              >
                {c._count?.questions || 0} Qs
              </span>
            </button>
          );
        })}
      </div>

      {/* Course Hero Banner (Mockup 3) */}
      {course && (
        <div className={`rounded-3xl bg-gradient-to-r ${style.gradient} text-white p-6 sm:p-7 shadow-xl flex flex-col sm:flex-row items-center justify-between gap-6`}>
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center shrink-0">
              <CourseIcon className="w-9 h-9 text-white" />
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-white/80">
                My Courses › {course.code}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold mt-0.5">{course.title}</h1>
              <p className="text-xs sm:text-sm text-white/85 mt-1 max-w-xl">
                {course.description}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-white/95">
                <span className="px-2.5 py-0.5 rounded-full bg-white/15">{chapters.length} Chapters</span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/15">{courseDetail?.stats?.totalPublished || 0} Questions</span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/15">
                  {totalAttemptsInCourse > 0 ? `${courseAccuracy}% Accuracy` : 'Ready to Start'}
                </span>
                {(courseDetail?.stats?.revisionNotesCount || 0) > 0 && (
                  <Link
                    to={`/revision/${course.id}`}
                    className="px-3 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold inline-flex items-center gap-1"
                  >
                    <BookOpenCheck className="w-3.5 h-3.5" />
                    <span>Revision Notes ({courseDetail.stats.revisionNotesCount})</span>
                  </Link>
                )}
              </div>
            </div>
          </div>

          <div className="shrink-0 bg-white/10 backdrop-blur-sm rounded-2xl p-3 border border-white/15">
            <CircularRing value={courseAccuracy} size={92} stroke={9} label="Accuracy" />
          </div>
        </div>
      )}

      {/* Course-Specific Supported Mode Pill Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2.5">
          {visibleModes.map((m) => {
            const Icon = m.icon;
            const active = activeMode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => {
                  setErrorMsg('');
                  setPendingExam(null);
                  setActiveMode(m.id);
                  setSearchParams({ courseId: selectedCourseId, mode: m.id }, { replace: true });
                }}
                className={`px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-2 border transition-all ${
                  active
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-transparent shadow-md'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
        {!supportedModes.INTER_CHAPTER && course && (
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Showing exam modes supported by {course.title}’s prepared question bank
          </span>
        )}
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!hasPublishedQuestions ? (
        <div className="card-surface p-10 text-center">
          <BookOpen className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h2 className="font-bold text-lg text-slate-900 dark:text-white">
            {course?.title} — Question Bank Pending
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
            This course is dynamically registered and ready for chapters, topics, and questions via the Admin Console.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main Left Panel (8 cols) */}
          <div className="lg:col-span-8 space-y-4">
            {/* MODE 1: TOPIC PRACTICE — Expandable Chapters & Topics Accordion (Mockup 3) */}
            {activeMode === 'TOPIC_PRACTICE' && (
              <div className="space-y-4">
                <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Select any chapter & topic below to practice:
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={questionType}
                      onChange={(e) => setQuestionType(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                    >
                      <option value="ALL">All Types</option>
                      <option value="MCQ">MCQ Only</option>
                      <option value="TRUE_FALSE">True/False Only</option>
                      <option value="SHORT_ANSWER">Short Answer Only</option>
                    </select>
                    <select
                      value={limit}
                      onChange={(e) => setLimit(Number(e.target.value))}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                    >
                      <option value={5}>5 Questions</option>
                      <option value={10}>10 Questions</option>
                      <option value={15}>15 Questions</option>
                      <option value={25}>25 Questions</option>
                    </select>
                  </div>
                </div>

                {chapters.map((ch) => {
                  const isExpanded = expandedChapterId === ch.id;
                  const chStats = chAnalyticsMap.get(ch.id);
                  const chTopicMap = new Map((chStats?.topics || []).map((t) => [t.topicId, t]));

                  return (
                    <div key={ch.id} className="card-surface overflow-hidden">
                      <button
                        onClick={() => setExpandedChapterId(isExpanded ? '' : ch.id)}
                        className="w-full p-4 sm:p-5 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span className="w-9 h-9 rounded-full bg-blue-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                            {ch.chapterNumber}
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                              Chapter {ch.chapterNumber}: {ch.title}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {ch.topics.length} topics · {ch._count?.questionLinks || 0} Qs
                              {(ch._count?.revisionNotes || 0) > 0 ? ` · ${ch._count.revisionNotes} notes ready` : ' · notes pending'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                            {chStats?.accuracy !== null && chStats?.accuracy !== undefined
                              ? `${chStats.accuracy}%`
                              : 'New'}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-slate-100 dark:border-slate-800 space-y-2">
                          {ch.topics.map((t) => {
                            const ts = chTopicMap.get(t.id);
                            const badge = STATUS_STYLE[ts?.status || 'NOT_PRACTICED'];
                            const qCount = t._count?.questionLinks || 0;
                            return (
                              <div
                                key={t.id}
                                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white">
                                    {t.title}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-500">
                                    <span className={`px-2 py-0.5 rounded-full font-semibold ${badge.cls}`}>
                                      {badge.label}
                                    </span>
                                    <span>{qCount} Qs</span>
                                    {ts?.accuracy !== null && ts?.accuracy !== undefined && (
                                      <span>· {ts.accuracy}% ({ts.attemptsCount} attempts)</span>
                                    )}
                                  </div>
                                </div>
                                <button
                                  disabled={qCount === 0 || startMutation.isPending}
                                  onClick={() =>
                                    handleLaunch(
                                      {
                                        mode: 'TOPIC_PRACTICE',
                                        courseId: selectedCourseId,
                                        chapterId: ch.id,
                                        topicId: t.id,
                                        questionType,
                                        difficulty,
                                        limit: Number(limit),
                                      },
                                      {
                                        label: t.title,
                                        meta: {
                                          chapterNumber: ch.chapterNumber,
                                          chapterTitle: ch.title,
                                          topicTitle: t.title,
                                          qCount,
                                        },
                                      }
                                    )
                                  }
                                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
                                >
                                  <span>Practice</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* MODE 2: INTER-TOPIC EXAM */}
            {activeMode === 'INTER_TOPIC' && (
              <div className="card-surface p-6 space-y-5">
                <h2 className="font-bold text-base text-slate-900 dark:text-white">Inter-Topic Examination</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Test conceptual relationships across multiple topics inside one chapter.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-500 mb-1.5">Chapter</label>
                    <select
                      value={selectedChapterId}
                      onChange={(e) => setSelectedChapterId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    >
                      {interTopicChapters.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          Chapter {ch.chapterNumber}: {ch.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-500 mb-1.5">Questions</label>
                    <input
                      type="number"
                      min={3}
                      max={40}
                      value={limit}
                      onChange={(e) => setLimit(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-500 mb-1.5">Timer</label>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={useTimer} onChange={(e) => setUseTimer(e.target.checked)} />
                        Timed
                      </label>
                      {useTimer && (
                        <input
                          type="number"
                          min={5}
                          max={120}
                          value={durationMinutes}
                          onChange={(e) => setDurationMinutes(e.target.value)}
                          className="w-20 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                        />
                      )}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => handleLaunch()}
                  disabled={!selectedChapterId || startMutation.isPending}
                  className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  <span>Start Inter-Topic Examination</span>
                </button>
              </div>
            )}

            {/* MODE 3: INTER-CHAPTER EXAM */}
            {activeMode === 'INTER_CHAPTER' && (
              <div className="card-surface p-6 space-y-5">
                <h2 className="font-bold text-base text-slate-900 dark:text-white">Inter-Chapter Examination</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Select 2 or more chapters to practice cross-chapter conceptual synthesis questions.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {chapters.map((ch) => {
                    const checked = multiChapterIds.includes(ch.id);
                    return (
                      <label
                        key={ch.id}
                        className={`p-3.5 rounded-xl border cursor-pointer flex items-center gap-3 ${
                          checked
                            ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-500'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMultiChapter(ch.id)}
                          className="rounded"
                        />
                        <div>
                          <div className="font-bold text-xs sm:text-sm">
                            Chapter {ch.chapterNumber}: {ch.title}
                          </div>
                          <div className="text-xs text-slate-500">{ch._count?.questionLinks || 0} linked Qs</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <input
                    type="number"
                    min={3}
                    max={40}
                    value={limit}
                    onChange={(e) => setLimit(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    <option value="ALL">All Difficulties</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HARD">Hard</option>
                    <option value="ADVANCED">Advanced</option>
                  </select>
                  <label className="inline-flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={useTimer} onChange={(e) => setUseTimer(e.target.checked)} />
                    Timed ({durationMinutes}m)
                  </label>
                </div>
                <button
                  onClick={() => handleLaunch()}
                  disabled={multiChapterIds.length < 2 || startMutation.isPending}
                  className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-sm inline-flex items-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  <span>Start Inter-Chapter Exam ({multiChapterIds.length} chapters)</span>
                </button>
              </div>
            )}

            {/* MODE 4: FULL COURSE EXAM */}
            {activeMode === 'FULL_COURSE' && (
              <div className="card-surface p-6 space-y-5">
                <h2 className="font-bold text-base text-slate-900 dark:text-white">Full Course Examination</h2>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">MCQs</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={mcqCount}
                      onChange={(e) => setMcqCount(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">True/False</label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={tfCount}
                      onChange={(e) => setTfCount(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Short Ans</label>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={saCount}
                      onChange={(e) => setSaCount(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Difficulty</label>
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    >
                      <option value="ALL">All</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HARD">Hard</option>
                      <option value="ADVANCED">Advanced</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Duration (m)</label>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={useTimer} onChange={(e) => setUseTimer(e.target.checked)} />
                  Enable Countdown Timer
                </label>
                <div>
                  <button
                    onClick={() => handleLaunch()}
                    disabled={startMutation.isPending}
                    className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center gap-2"
                  >
                    <Play className="w-4 h-4" />
                    <span>Start Full Course Exam ({Number(mcqCount) + Number(tfCount) + Number(saCount)} Qs)</span>
                  </button>
                </div>
              </div>
            )}

            {/* MODE 5: MOCK UNIVERSITY EXAM */}
            {activeMode === 'MOCK_EXAM' && (
              <div className="card-surface p-6 space-y-5">
                <h2 className="font-bold text-base text-slate-900 dark:text-white">Mock University Examination</h2>
                {(course?.examConfigs || []).length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {course.examConfigs.map((cfg) => (
                      <div
                        key={cfg.id}
                        className="p-5 rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-bold">
                              {cfg.formatType}
                            </span>
                            <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" /> {cfg.durationMinutes} mins
                            </span>
                          </div>
                          <h3 className="font-bold text-slate-900 dark:text-white mt-2">{cfg.title}</h3>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{cfg.instructions}</p>
                        </div>
                        <button
                          onClick={() =>
                            handleLaunch({ mode: 'MOCK_EXAM', courseId: selectedCourseId, configId: cfg.id })
                          }
                          disabled={startMutation.isPending}
                          className="mt-4 w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold"
                        >
                          Start Official Mock Exam →
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div>
                    <div className="font-bold text-xs uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Custom Timed Mock Exam
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Configure the exact number of questions per format and total exam duration.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        MCQs (Questions)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={mcqCount}
                        onChange={(e) => setMcqCount(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        True / False (Qs)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={tfCount}
                        onChange={(e) => setTfCount(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Short Answer (Qs)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={saCount}
                        onChange={(e) => setSaCount(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Duration (Minutes)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={180}
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold"
                      />
                    </div>
                  </div>
                  <button
                    onClick={() => handleLaunch()}
                    disabled={startMutation.isPending}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs inline-flex items-center gap-2"
                  >
                    <span>Start Custom Mock Exam ({Number(mcqCount) + Number(tfCount) + Number(saCount)} Qs · {Number(durationMinutes)}m) →</span>
                  </button>
                </div>
              </div>
            )}

            {/* MODE 6: INCORRECT, BOOKMARKED, REPEATED, DIFFICULT */}
            {activeMode === 'INCORRECT_PRACTICE' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { key: 'incorrect', title: 'Incorrect Questions', count: incorrectSummary?.incorrect ?? 0, icon: RotateCcw },
                  { key: 'repeated', title: 'Repeated Mistakes', count: incorrectSummary?.repeated ?? 0, icon: Flame },
                  { key: 'bookmarked', title: 'Bookmarked Questions', count: incorrectSummary?.bookmarked ?? 0, icon: Bookmark },
                  { key: 'difficult', title: 'Hard & Advanced', count: incorrectSummary?.difficult ?? 0, icon: Target },
                  { key: 'attempted', title: 'Previously Attempted', count: incorrectSummary?.attempted ?? 0, icon: CheckCircle2 },
                  { key: 'unanswered', title: 'Unanswered Questions', count: incorrectSummary?.unanswered ?? 0, icon: BookOpen },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div key={card.key} className="card-surface p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-bold text-sm">{card.title}</div>
                          <div className="text-xs text-slate-500">{card.count} questions</div>
                        </div>
                      </div>
                      <button
                        disabled={card.count === 0 || startMutation.isPending}
                        onClick={() =>
                          handleLaunch({
                            mode: 'INCORRECT_PRACTICE',
                            courseId: selectedCourseId,
                            filter: card.key,
                            limit: 15,
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-blue-600 disabled:opacity-40 text-white text-xs font-bold"
                      >
                        Practice
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Sidebar (4 cols — Mockup 3: Quick Actions, Your Progress, Performance Tip) */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="card-surface p-5">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>Quick Actions</span>
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {visibleModes.slice(0, 4).map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      onClick={() => {
                        setPendingExam(null);
                        setActiveMode(m.id);
                      }}
                      className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-center text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors"
                    >
                      <Icon className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mx-auto mb-1.5" />
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="card-surface p-5">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-3">Your Progress</h3>
              <div className="flex items-center gap-4">
                <CircularRing value={courseAccuracy} size={88} stroke={8} label="Accuracy" />
                <div className="text-xs space-y-1.5">
                  <div>
                    <span className="text-slate-500">Answered:</span>{' '}
                    <strong>{totalAttemptsInCourse} Qs</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Correct:</span>{' '}
                    <strong className="text-emerald-600">{totalCorrectInCourse} Qs</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Total Available:</span>{' '}
                    <strong>{courseDetail?.stats?.totalPublished || 0} Qs</strong>
                  </div>
                </div>
              </div>
            </div>

            {topTip && (
              <div className="card-surface p-5 bg-gradient-to-br from-white to-indigo-50/70 dark:from-slate-900 dark:to-indigo-950/30 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                  <Lightbulb className="w-4 h-4" />
                  <span>Performance Tip</span>
                </div>
                <div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white">
                    Focus on {topTip.topicTitle}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{topTip.reason}</p>
                </div>
                <button
                  onClick={() =>
                    handleLaunch({
                      mode: topTip.startPracticePayload.mode,
                      courseId: topTip.courseId,
                      chapterId: topTip.chapterId,
                      topicId: topTip.topicId,
                      limit: topTip.suggestedCount,
                    })
                  }
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold"
                >
                  Start Practice →
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
