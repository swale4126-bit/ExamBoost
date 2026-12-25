import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  BookOpenCheck,
  FolderOpen,
  HelpCircle,
  Loader2,
  Search,
  Target,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

export default function GlobalSearchBar({ mobile = false, onNavigate }) {
  const navigate = useNavigate();
  const containerRef = useRef(null);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const { data, isFetching, isError, error } = useQuery({
    queryKey: ['global-search', debounced],
    queryFn: () => apiFetch(`/search?q=${encodeURIComponent(debounced)}`),
    enabled: debounced.length >= 2,
    staleTime: 10000,
  });

  function goTo(url) {
    setOpen(false);
    setQuery('');
    navigate(url);
    if (onNavigate) onNavigate();
  }

  return (
    <div ref={containerRef} className={`relative ${mobile ? 'w-full' : 'w-full max-w-md'}`}>
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search courses, chapters, topics, notes, questions..."
          aria-label="Global search"
          className={`w-full pl-10 pr-9 py-2 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${
            mobile
              ? 'bg-white/10 text-white placeholder:text-blue-200 border border-white/15'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400'
          }`}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDebounced('');
            }}
            className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Live Dropdown Results */}
      {open && debounced.length >= 2 && (
        <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl z-50 max-h-[70vh] overflow-y-auto p-2.5 space-y-2">
          {isFetching && (
            <div className="p-4 text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>Searching ThinkPrep library...</span>
            </div>
          )}

          {isError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-600 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error?.message || 'Search failed. Please try again.'}</span>
            </div>
          )}

          {!isFetching && !isError && data && data.totalCount === 0 && (
            <div className="p-5 text-center space-y-1">
              <div className="font-bold text-xs text-slate-700 dark:text-slate-200">
                No matches found for &ldquo;{debounced}&rdquo;
              </div>
              <p className="text-[11px] text-slate-500">
                Try keywords like &ldquo;fallacy&rdquo;, &ldquo;utility&rdquo;, &ldquo;memory&rdquo;, &ldquo;climate&rdquo;, or &ldquo;blockchain&rdquo;.
              </p>
            </div>
          )}

          {!isFetching && !isError && data && data.totalCount > 0 && (
            <div className="space-y-2.5">
              {data.courses?.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Courses ({data.courses.length})
                  </div>
                  {data.courses.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => goTo(`/courses?courseId=${c.id}`)}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <BookOpen className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        {c.title}
                      </span>
                      <span className="text-[11px] text-slate-400 shrink-0">{c.code}</span>
                    </button>
                  ))}
                </div>
              )}

              {data.chapters?.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Chapters ({data.chapters.length})
                  </div>
                  {data.chapters.map((ch) => (
                    <button
                      key={ch.id}
                      onClick={() => goTo(`/courses?courseId=${ch.courseId}&chapterId=${ch.id}&mode=TOPIC_PRACTICE`)}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2 truncate">
                        <FolderOpen className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        <span className="truncate">Ch. {ch.chapterNumber}: {ch.title}</span>
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">{ch.course?.code}</span>
                    </button>
                  ))}
                </div>
              )}

              {data.topics?.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Topics — Ready to Practice ({data.topics.length})
                  </div>
                  {data.topics.map((t) => (
                    <button
                      key={t.id}
                      onClick={() =>
                        goTo(
                          `/courses?courseId=${t.chapter.courseId}&chapterId=${t.chapterId}&topicId=${t.id}&mode=TOPIC_PRACTICE&prepareTopic=1`
                        )
                      }
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <Target className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">{t.title}</div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {t.chapter.course.title} · Ch.{t.chapter.chapterNumber}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-blue-600 shrink-0">
                        {t._count?.questionLinks || 0} Qs
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {data.revisionNotes?.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Revision Notes ({data.revisionNotes.length})
                  </div>
                  {data.revisionNotes.map((rn) => (
                    <button
                      key={rn.id}
                      onClick={() => goTo(`/revision/${rn.courseId}?noteId=${rn.id}`)}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <BookOpenCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">{rn.title}</div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {rn.course?.title}
                            {rn.chapter ? ` · Ch.${rn.chapter.chapterNumber}` : ''}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">~{rn.readingMinutes}m</span>
                    </button>
                  ))}
                </div>
              )}

              {data.questions?.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Practice Questions ({data.questions.length})
                  </div>
                  {data.questions.map((q) => (
                    <button
                      key={q.id}
                      onClick={() =>
                        goTo(
                          q.topicId
                            ? `/courses?courseId=${q.courseId}&chapterId=${q.chapterId || ''}&topicId=${q.topicId}&mode=TOPIC_PRACTICE&prepareTopic=1`
                            : `/courses?courseId=${q.courseId}`
                        )
                      }
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 dark:hover:bg-slate-800 flex items-start gap-2 text-xs"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-violet-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-slate-800 dark:text-slate-100 line-clamp-2">{q.promptSnippet}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {q.courseTitle} {q.topicTitle ? `· ${q.topicTitle}` : ''} · {q.questionType.replace('_', ' ')}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
