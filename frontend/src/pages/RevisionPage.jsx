import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  List,
  Play,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getCourseStyle } from '../components/CourseVisuals';
import { RevisionBlocksRenderer } from '../components/RichContent';

export default function RevisionPage() {
  const { courseId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: overview, isLoading: loadingOverview } = useQuery({
    queryKey: ['revision-overview'],
    queryFn: () => apiFetch('/revision/overview'),
  });

  const { data: courseRev, isLoading: loadingCourse } = useQuery({
    queryKey: ['revision-course', courseId],
    queryFn: () => apiFetch(`/revision/courses/${courseId}`),
    enabled: Boolean(courseId),
  });

  const selectedNoteId = searchParams.get('noteId');
  const practiceTopicId = searchParams.get('practiceTopicId');
  const practiceChapterId = searchParams.get('practiceChapterId');
  const practiceTopicTitle = searchParams.get('practiceTopicTitle');
  const practiceLimit = Number(searchParams.get('limit') || 10);
  const practiceQType = searchParams.get('questionType') || 'ALL';

  function selectNote(nextNoteId) {
    const next = new URLSearchParams(searchParams);
    next.set('noteId', nextNoteId);
    setSearchParams(next);
  }

  // Always start at the very top of revision notes when opening or switching sections
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [courseId, selectedNoteId]);

  // Auto-select first note in course if viewing /revision/:courseId without noteId
  useEffect(() => {
    if (!courseRev || selectedNoteId) return;
    const firstChapterWithNotes = (courseRev.chapters || []).find((ch) => ch.notes?.length > 0);
    const fallbackNote = firstChapterWithNotes?.notes?.[0] || courseRev.courseSynthesisNotes?.[0];
    if (fallbackNote) {
      const next = new URLSearchParams(searchParams);
      next.set('noteId', fallbackNote.id);
      setSearchParams(next, { replace: true });
    }
  }, [courseRev, selectedNoteId, searchParams, setSearchParams]);

  const continueToPracticeMutation = useMutation({
    mutationFn: () =>
      apiFetch('/exams/start', {
        method: 'POST',
        body: {
          mode: 'TOPIC_PRACTICE',
          courseId,
          chapterId: practiceChapterId || undefined,
          topicId: practiceTopicId,
          questionType: practiceQType,
          limit: practiceLimit,
        },
      }),
    onSuccess: (res) => navigate(`/exam/${res.attempt.id}`),
  });

  const { data: noteDetail, isLoading: loadingNote } = useQuery({
    queryKey: ['revision-note', selectedNoteId],
    queryFn: () => apiFetch(`/revision/notes/${selectedNoteId}`),
    enabled: Boolean(selectedNoteId),
  });

  const [tocOpenMobile, setTocOpenMobile] = useState(false);

  const progressMutation = useMutation({
    mutationFn: ({ noteId, payload }) =>
      apiFetch(`/revision/notes/${noteId}/progress`, { method: 'POST', body: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['revision-overview'] });
      if (courseId) queryClient.invalidateQueries({ queryKey: ['revision-course', courseId] });
      if (selectedNoteId) queryClient.invalidateQueries({ queryKey: ['revision-note', selectedNoteId] });
    },
  });

  // Periodically record real reading seconds while viewing a note (every 20s)
  useEffect(() => {
    if (!selectedNoteId) return;
    const interval = setInterval(() => {
      progressMutation.mutate({
        noteId: selectedNoteId,
        payload: { addedTimeSec: 20, progressPercent: 60 },
      });
    }, 20000);
    return () => clearInterval(interval);
  }, [selectedNoteId]);

  // ---------------------------------------------------------------------------
  // HUB VIEW (/revision)
  // ---------------------------------------------------------------------------
  if (!courseId) {
    if (loadingOverview) {
      return <div className="h-72 card-surface animate-pulse" />;
    }

    const courses = overview?.courses || [];
    const continueReading = overview?.continueReading;
    const recentlyViewed = overview?.recentlyViewed || [];
    const stats = overview?.stats || {};

    return (
      <div className="space-y-6">
        {/* Hero Header */}
        <div className="rounded-3xl bg-gradient-to-r from-[#0f286e] via-[#1d46bf] to-[#3763ec] text-white p-6 sm:p-8 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
              <BookOpenCheck className="w-3.5 h-3.5 text-cyan-300" />
              <span>ThinkPrep Academic Revision Library</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">My Revision Notes</h1>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed">
              Structured chapter overviews, concept explanations, comparison tables, formulas, and key points to review before practicing or taking examinations.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-4 py-3 text-center">
              <div className="text-xl sm:text-2xl font-extrabold">{stats.totalNotesAvailable || 0}</div>
              <div className="text-[11px] text-blue-100">Study Sections</div>
            </div>
            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-4 py-3 text-center">
              <div className="text-xl sm:text-2xl font-extrabold">{stats.totalNotesViewed || 0}</div>
              <div className="text-[11px] text-blue-100">Opened</div>
            </div>
            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-4 py-3 text-center">
              <div className="text-xl sm:text-2xl font-extrabold">{stats.totalNotesCompleted || 0}</div>
              <div className="text-[11px] text-blue-100">Completed</div>
            </div>
          </div>
        </div>

        {/* Continue Reading & Recently Viewed */}
        {(continueReading || recentlyViewed.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {continueReading && (
              <div className="lg:col-span-5 card-surface p-5 bg-gradient-to-br from-white to-indigo-50/70 dark:from-slate-900 dark:to-indigo-950/30 flex flex-col justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    <Sparkles className="w-4 h-4" />
                    <span>Continue Reading</span>
                  </div>
                  <h2 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white mt-1.5">
                    {continueReading.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {continueReading.course?.title}
                    {continueReading.chapter ? ` · Chapter ${continueReading.chapter.chapterNumber}: ${continueReading.chapter.title}` : ''}
                  </p>
                  <div className="mt-3">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-500 mb-1">
                      <span>Reading Progress</span>
                      <span>{continueReading.progressPercent}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-600"
                        style={{ width: `${continueReading.progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                <Link
                  to={`/revision/${continueReading.course?.id}?noteId=${continueReading.revisionNoteId}`}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2"
                >
                  <span>Resume Revision Note</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}

            <div className={continueReading ? 'lg:col-span-7 card-surface p-5' : 'lg:col-span-12 card-surface p-5'}>
              <h2 className="font-bold text-sm text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600" />
                <span>Recently Viewed Notes</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {recentlyViewed.slice(0, 4).map((item) => (
                  <Link
                    key={item.revisionNoteId}
                    to={`/revision/${item.course?.id}?noteId=${item.revisionNoteId}`}
                    className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 transition-colors bg-slate-50/50 dark:bg-slate-800/40"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-bold text-blue-600 dark:text-blue-400 truncate">
                        {item.course?.title}
                      </span>
                      {item.isCompleted ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 font-bold">
                          Completed
                        </span>
                      ) : (
                        <span>{item.progressPercent}%</span>
                      )}
                    </div>
                    <div className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white mt-1 line-clamp-1">
                      {item.title}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Course Cards Grid */}
        <div>
          <h2 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white mb-3">
            Select a Course to Study
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {courses.map((c, idx) => {
              const st = getCourseStyle(c, idx);
              const Icon = st.Icon;
              return (
                <div key={c.id} className="card-surface p-5 flex flex-col justify-between gap-4 hover:shadow-md transition-shadow">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${st.gradient} text-white flex items-center justify-center shrink-0 shadow-sm`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {c.code}
                      </span>
                    </div>

                    <h3 className="font-extrabold text-base text-slate-900 dark:text-white mt-3">{c.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{c.description}</p>

                    {c.hasRevisionNotes ? (
                      <div className="mt-4 space-y-2">
                        <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          <span className="px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                            {c.chaptersAvailableCount}/{c.totalChaptersCount} Chapters with Notes
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                            {c.totalNotes} sections · ~{c.totalReadingMinutes} min
                          </span>
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                            <span>Completed {c.completedNotes} of {c.totalNotes}</span>
                            <span className="font-bold">{c.completionPercent}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${c.completionPercent}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-4 p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/60 text-xs text-slate-500">
                        Revision notes not yet available for this course.
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      disabled={!c.hasRevisionNotes}
                      onClick={() => navigate(`/revision/${c.id}`)}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Open Notes</span>
                    </button>
                    <Link
                      to={`/courses?courseId=${c.id}`}
                      className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-400"
                    >
                      Practice Qs
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // COURSE REVISION READER (/revision/:courseId)
  // ---------------------------------------------------------------------------
  if (loadingCourse) {
    return <div className="h-80 card-surface animate-pulse" />;
  }

  const course = courseRev?.course;
  const chapters = courseRev?.chapters || [];
  const synthesis = courseRev?.courseSynthesisNotes || [];
  const revSummary = courseRev?.summary;
  const note = noteDetail?.note;
  const noteProg = noteDetail?.progress;
  const prevNote = noteDetail?.prevNote;
  const nextNote = noteDetail?.nextNote;

  return (
    <div className="space-y-4">
      {/* Top Reader Breadcrumb Bar */}
      <div className="card-surface overflow-hidden">
        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-500 transition-all duration-300"
            style={{ width: `${revSummary?.completionPercent || 0}%` }}
          />
        </div>
        <div className="p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/revision"
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
              title="All Revision Notes"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                {course?.code} · Digital Revision Book
              </div>
              <h1 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                {course?.title}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {revSummary?.hasRevisionNotes && (
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">
                <span>{revSummary.completedNotes}/{revSummary.totalNotes} sections read</span>
                <span className="text-emerald-600">({revSummary.completionPercent}%)</span>
              </div>
            )}
            <button
              onClick={() => setTocOpenMobile((o) => !o)}
              className="lg:hidden px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <List className="w-4 h-4" />
              <span>Contents</span>
            </button>
            {practiceTopicId ? (
              <button
                onClick={() => continueToPracticeMutation.mutate()}
                disabled={continueToPracticeMutation.isPending}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>{continueToPracticeMutation.isPending ? 'Starting...' : 'Continue to Practice →'}</span>
              </button>
            ) : (
              <Link
                to={`/courses?courseId=${course?.id}`}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Practice Exams</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {practiceTopicId && (
        <div className="p-3.5 sm:px-5 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 dark:from-emerald-950/40 dark:via-teal-950/30 dark:to-blue-950/40 border border-emerald-200 dark:border-emerald-800/70 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
            <span className="font-extrabold text-emerald-700 dark:text-emerald-300">Revision Before Practice:</span>{' '}
            Reviewing notes for <span className="font-bold text-slate-900 dark:text-white">{practiceTopicTitle || 'your selected topic'}</span>
          </div>
          <button
            onClick={() => continueToPracticeMutation.mutate()}
            disabled={continueToPracticeMutation.isPending}
            className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <Play className="w-3 h-3 fill-white" />
            <span>Continue to Practice →</span>
          </button>
        </div>
      )}

      {/* Main Split Reader: Left Table of Contents + Right Reading Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Sidebar Table of Contents */}
        <aside
          className={`${
            tocOpenMobile ? 'block' : 'hidden'
          } lg:block lg:col-span-4 xl:col-span-3 card-surface p-4 lg:sticky lg:top-20 max-h-[calc(100vh-7rem)] overflow-y-auto space-y-3`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <h2 className="font-extrabold text-xs uppercase tracking-wider text-slate-500">
              Table of Contents
            </h2>
            <span className="text-[11px] font-semibold text-slate-400">
              {revSummary?.chaptersWithNotes}/{revSummary?.totalChapters} chapters
            </span>
          </div>

          {chapters.map((ch) => (
            <div key={ch.id} className="space-y-1">
              <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                    Ch. {ch.chapterNumber}: {ch.title}
                  </div>
                  {!ch.hasRevisionNotes && (
                    <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                      Revision notes not yet available
                    </div>
                  )}
                </div>
                {ch.hasRevisionNotes && (
                  <span className="text-[10px] font-bold text-slate-500 shrink-0">
                    {ch.completedNotes}/{ch.totalNotes}
                  </span>
                )}
              </div>

              {ch.hasRevisionNotes && (
                <div className="pl-2 space-y-0.5">
                  {ch.notes.map((n) => {
                    const active = n.id === selectedNoteId;
                    return (
                      <button
                        key={n.id}
                        onClick={() => {
                          selectNote(n.id);
                          setTocOpenMobile(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition-all flex items-start justify-between gap-2 ${
                          active
                            ? 'bg-blue-600 text-white font-bold shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="line-clamp-2">{n.title}</span>
                        {n.isCompleted && (
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                              active ? 'text-white' : 'text-emerald-500'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

          {synthesis.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
              <div className="px-2 py-1 text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>Cross-Chapter Synthesis</span>
              </div>
              {synthesis.map((n) => {
                const active = n.id === selectedNoteId;
                return (
                  <button
                    key={n.id}
                    onClick={() => {
                      selectNote(n.id);
                      setTocOpenMobile(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition-all flex items-start justify-between gap-2 ${
                      active
                        ? 'bg-indigo-600 text-white font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="line-clamp-2">{n.title}</span>
                    {n.isCompleted && <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />}
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Main Academic Reader */}
        <article className="lg:col-span-8 xl:col-span-9 card-surface p-5 sm:p-8 lg:p-10 min-h-[28rem]">
          {!revSummary?.hasRevisionNotes ? (
            <div className="py-16 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-slate-400 mx-auto" />
              <h2 className="font-bold text-lg text-slate-900 dark:text-white">
                Revision Notes Not Yet Available
              </h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Prepared conceptual revision notes have not been uploaded for this course yet. You can still practice questions in My Courses.
              </p>
            </div>
          ) : loadingNote || !note ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
              <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-2/3" />
              <div className="h-48 bg-slate-100 dark:bg-slate-800/60 rounded-2xl" />
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6">
              {/* Colorful Digital Revision Book Header Banner */}
              <header className="rounded-2xl bg-gradient-to-br from-blue-50 via-indigo-50/70 to-violet-50/60 dark:from-slate-800/80 dark:via-blue-950/30 dark:to-indigo-950/30 border border-blue-200/70 dark:border-blue-900/50 p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    {note.chapter ? (
                      <span className="px-3 py-1 rounded-full bg-blue-600 text-white shadow-sm">
                        Chapter {note.chapter.chapterNumber}: {note.chapter.title}
                      </span>
                    ) : (
                      <span className="px-3 py-1 rounded-full bg-indigo-600 text-white shadow-sm">
                        Course-Wide Synthesis
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-full bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-blue-500" /> ~{note.readingMinutes} min read
                    </span>
                  </div>

                  <button
                    onClick={() =>
                      progressMutation.mutate({
                        noteId: note.id,
                        payload: { isCompleted: !noteProg?.isCompleted, progressPercent: noteProg?.isCompleted ? 50 : 100 },
                      })
                    }
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                      noteProg?.isCompleted
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 border border-emerald-500 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{noteProg?.isCompleted ? 'Completed ✓' : 'Mark as Read'}</span>
                  </button>
                </div>

                <h2 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {note.title}
                </h2>
              </header>

              {/* Rich Rendered Content Blocks */}
              <RevisionBlocksRenderer blocks={note.blocks} />

              {/* Footer Topic CTA + Prev/Next Navigation */}
              <footer className="pt-6 mt-8 border-t border-slate-200 dark:border-slate-800 space-y-4">
                {practiceTopicId ? (
                  <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 dark:from-emerald-950/40 dark:via-teal-950/30 dark:to-blue-950/40 border-2 border-emerald-300/80 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                    <div>
                      <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                        Ready to Test Your Understanding?
                      </div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                        {practiceTopicTitle || note.title}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        Apply these concepts directly in your Topic Practice session.
                      </p>
                    </div>
                    <button
                      onClick={() => continueToPracticeMutation.mutate()}
                      disabled={continueToPracticeMutation.isPending}
                      className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 shadow-md"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>{continueToPracticeMutation.isPending ? 'Starting...' : 'Continue to Practice →'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/40 dark:to-indigo-950/40 border border-blue-200/70 dark:border-blue-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-extrabold text-blue-700 dark:text-blue-300 uppercase">
                        Ready to test your understanding?
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        Move directly from these conceptual notes into practice questions for {course?.title}.
                      </p>
                    </div>
                    <Link
                      to={`/courses?courseId=${course?.id}`}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Practice Questions</span>
                    </Link>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  {prevNote ? (
                    <button
                      onClick={() => selectNote(prevNote.id)}
                      className="flex-1 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-400 text-left flex items-center gap-2.5"
                    >
                      <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase text-slate-400">Previous Topic</div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{prevNote.title}</div>
                      </div>
                    </button>
                  ) : (
                    <div className="flex-1" />
                  )}

                  {nextNote && (
                    <button
                      onClick={() => {
                        if (!noteProg?.isCompleted) {
                          progressMutation.mutate({
                            noteId: note.id,
                            payload: { isCompleted: true, progressPercent: 100 },
                          });
                        }
                        selectNote(nextNote.id);
                      }}
                      className="flex-1 p-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-95 text-right flex items-center justify-end gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase opacity-70">Complete & Next Topic</div>
                        <div className="text-xs font-bold truncate">{nextNote.title}</div>
                      </div>
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}
                </div>
              </footer>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
