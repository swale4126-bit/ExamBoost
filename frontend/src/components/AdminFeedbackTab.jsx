import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  MessageSquareHeart,
  MessageSquareReply,
  Phone,
  Search,
  Send,
  Star,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

const STATUS_META = {
  NEW: { label: 'New', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' },
  REVIEWED: { label: 'Reviewed', cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' },
  IN_PROGRESS: { label: 'In Progress', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  RESOLVED: { label: 'Resolved', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
};

const CATEGORY_LABELS = {
  GENERAL: 'General',
  PRAISE: 'Liked / Praise',
  IMPROVEMENT: 'Improvement',
  BUG: 'Issue / Bug',
  FEATURE_REQUEST: 'Feature Request',
};

export default function AdminFeedbackTab() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [ratingFilter, setRatingFilter] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);

  const [draftStatus, setDraftStatus] = useState('NEW');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftReply, setDraftReply] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-feedback', search, statusFilter, categoryFilter, ratingFilter, page],
    queryFn: () => {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('pageSize', '15');
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (categoryFilter) params.set('category', categoryFilter);
      if (ratingFilter) params.set('rating', ratingFilter);
      return apiFetch(`/admin/feedback?${params.toString()}`);
    },
  });

  const items = data?.items || [];
  const summary = data?.summary || {
    totalSubmissions: 0,
    averageRating: 0,
    countsByStatus: { NEW: 0, REVIEWED: 0, IN_PROGRESS: 0, RESOLVED: 0 },
    repliedCount: 0,
  };
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };

  const selectedItem = items.find((i) => i.id === selectedId) || items[0] || null;

  useEffect(() => {
    if (selectedItem) {
      setDraftStatus(selectedItem.status);
      setDraftNotes(selectedItem.adminNotes || '');
      setDraftReply(selectedItem.adminReply || '');
      setSavedNotice('');
    }
  }, [selectedItem?.id]);

  const updateMut = useMutation({
    mutationFn: ({ id, payload }) => apiFetch(`/admin/feedback/${id}`, { method: 'PATCH', body: payload }),
    onSuccess: (res) => {
      setSavedNotice('Feedback status, private notes, and reply saved.');
      if (res.feedback) {
        setDraftStatus(res.feedback.status);
        setDraftNotes(res.feedback.adminNotes || '');
        setDraftReply(res.feedback.adminReply || '');
      }
      queryClient.invalidateQueries({ queryKey: ['admin-feedback'] });
    },
  });

  function handleSaveAdminAction(e) {
    e.preventDefault();
    if (!selectedItem) return;
    setSavedNotice('');
    updateMut.mutate({
      id: selectedItem.id,
      payload: {
        status: draftStatus,
        adminNotes: draftNotes,
        adminReply: draftReply,
      },
    });
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="card-surface p-4">
          <div className="text-xs font-semibold text-slate-500">Total Submissions</div>
          <div className="text-2xl font-extrabold mt-1 text-slate-900 dark:text-white">
            {summary.totalSubmissions}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{summary.repliedCount} replied</div>
        </div>

        <div className="card-surface p-4">
          <div className="text-xs font-semibold text-slate-500">Average Satisfaction</div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">
              {summary.averageRating || 0}
            </span>
            <span className="text-xs font-bold text-slate-400">/ 5.0</span>
          </div>
          <div className="flex items-center gap-0.5 mt-1">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                className={`w-3.5 h-3.5 ${
                  s <= Math.round(summary.averageRating || 0) ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="text-xs font-semibold text-slate-500">New / Pending Review</div>
          <div className="text-2xl font-extrabold mt-1 text-blue-600">
            {summary.countsByStatus?.NEW ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {summary.countsByStatus?.REVIEWED ?? 0} reviewed
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="text-xs font-semibold text-slate-500">In Progress / Resolved</div>
          <div className="text-2xl font-extrabold mt-1 text-emerald-600">
            {summary.countsByStatus?.IN_PROGRESS ?? 0} / {summary.countsByStatus?.RESOLVED ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Issue resolution tracking</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="card-surface p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search Amharic/English comments, student name, or email..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
        >
          <option value="">All Statuses</option>
          <option value="NEW">New</option>
          <option value="REVIEWED">Reviewed</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="RESOLVED">Resolved</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
        >
          <option value="">All Categories</option>
          <option value="GENERAL">General</option>
          <option value="PRAISE">Liked / Praise</option>
          <option value="IMPROVEMENT">Improvement</option>
          <option value="BUG">Issue / Bug</option>
          <option value="FEATURE_REQUEST">Feature Request</option>
        </select>

        <select
          value={ratingFilter}
          onChange={(e) => {
            setRatingFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
        >
          <option value="">All Ratings</option>
          <option value="5">5 Stars</option>
          <option value="4">4 Stars</option>
          <option value="3">3 Stars</option>
          <option value="2">2 Stars</option>
          <option value="1">1 Star</option>
        </select>
      </div>

      {/* Main Split: Feedback Submissions List + Detailed Inspector / Reply */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-3">
          {isLoading ? (
            <div className="card-surface p-6 text-xs text-slate-500">Loading feedback submissions...</div>
          ) : items.length === 0 ? (
            <div className="card-surface p-8 text-center text-xs text-slate-500 space-y-2">
              <MessageSquareHeart className="w-8 h-8 text-slate-300 mx-auto" />
              <p>No feedback submissions match your filters yet.</p>
            </div>
          ) : (
            items.map((item) => {
              const st = STATUS_META[item.status] || STATUS_META.NEW;
              const isSelected = selectedItem?.id === item.id;
              const previewText =
                item.freeComment || item.improvements || item.issuesFaced || item.likedMost || item.featureRequest || '';
              return (
                <button
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left card-surface p-4 space-y-2 transition-all ${
                    isSelected ? 'ring-2 ring-indigo-600 border-indigo-500' : 'hover:border-indigo-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {item.user?.fullName || 'Student'}
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${st.cls}`}>
                      {st.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="truncate max-w-[200px]">
                      {item.studentEmail || item.user?.phoneNumber || 'No email'}
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-bold text-amber-600">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                      {item.rating}/5
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-200 line-clamp-2 leading-relaxed">
                    {previewText}
                  </p>

                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {CATEGORY_LABELS[item.category] || item.category}
                    </span>
                    <span>{new Date(item.createdAt).toLocaleString()}</span>
                  </div>
                </button>
              );
            })
          )}

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-40 font-semibold"
              >
                Previous
              </button>
              <span className="text-slate-500">
                Page {pagination.page} / {pagination.totalPages} ({pagination.total})
              </span>
              <button
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-40 font-semibold"
              >
                Next
              </button>
            </div>
          )}
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-7">
          {!selectedItem ? (
            <div className="card-surface p-10 text-center text-xs text-slate-500">
              Select a feedback submission on the left to inspect details, add private notes, or reply to the student.
            </div>
          ) : (
            <div className="card-surface p-5 sm:p-6 space-y-5">
              {/* Header Info */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-lg text-slate-900 dark:text-white">
                      {selectedItem.user?.fullName}
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                      {CATEGORY_LABELS[selectedItem.category] || selectedItem.category}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" />
                      {selectedItem.studentEmail || 'No email on profile'}
                    </span>
                    {selectedItem.user?.phoneNumber && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5" />
                        {selectedItem.user.phoneNumber}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(selectedItem.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${
                        s <= selectedItem.rating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                      }`}
                    />
                  ))}
                  <span className="text-xs font-extrabold text-amber-800 dark:text-amber-300 ml-1">
                    {selectedItem.rating}/5
                  </span>
                </div>
              </div>

              {/* Verbatim Original Language Responses */}
              <div className="space-y-3 text-sm">
                {selectedItem.likedMost && (
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900">
                    <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mb-1">
                      በጣም የወደዱት ምንድን ነው? (Liked Most)
                    </div>
                    <p className="text-slate-800 dark:text-slate-100 whitespace-pre-line leading-relaxed">
                      {selectedItem.likedMost}
                    </p>
                  </div>
                )}

                {selectedItem.improvements && (
                  <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200/70 dark:border-blue-900">
                    <div className="text-[11px] font-bold text-blue-700 dark:text-blue-300 mb-1">
                      ምን እንዲሻሻል ይፈልጋሉ? (Improvements)
                    </div>
                    <p className="text-slate-800 dark:text-slate-100 whitespace-pre-line leading-relaxed">
                      {selectedItem.improvements}
                    </p>
                  </div>
                )}

                {selectedItem.issuesFaced && (
                  <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/70 dark:border-rose-900">
                    <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300 mb-1">
                      ምን ችግር አጋጥሞዎታል? (Issues Faced)
                    </div>
                    <p className="text-slate-800 dark:text-slate-100 whitespace-pre-line leading-relaxed">
                      {selectedItem.issuesFaced}
                    </p>
                  </div>
                )}

                {selectedItem.featureRequest && (
                  <div className="p-3.5 rounded-xl bg-violet-50/70 dark:bg-violet-950/25 border border-violet-200/70 dark:border-violet-900">
                    <div className="text-[11px] font-bold text-violet-700 dark:text-violet-300 mb-1">
                      ምን አዲስ ባህሪ እንዲጨመር ይፈልጋሉ? (Feature Request)
                    </div>
                    <p className="text-slate-800 dark:text-slate-100 whitespace-pre-line leading-relaxed">
                      {selectedItem.featureRequest}
                    </p>
                  </div>
                )}

                {selectedItem.freeComment && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                    <div className="text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Full Comment (Original Language)
                    </div>
                    <p className="text-slate-900 dark:text-white whitespace-pre-line leading-relaxed">
                      {selectedItem.freeComment}
                    </p>
                  </div>
                )}
              </div>

              {/* Admin Action Form: Status + Private Notes + Reply */}
              <form onSubmit={handleSaveAdminAction} className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                {savedNotice && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{savedNotice}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      Workflow Status
                    </label>
                    <select
                      value={draftStatus}
                      onChange={(e) => setDraftStatus(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold"
                    >
                      <option value="NEW">New</option>
                      <option value="REVIEWED">Reviewed</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="RESOLVED">Resolved</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Private Admin Notes (Hidden from Students)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    placeholder="Internal triage notes, priority, or developer follow-up notes..."
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    <MessageSquareReply className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Reply to Student (Amharic or English — visible in student&apos;s account)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={draftReply}
                    onChange={(e) => setDraftReply(e.target.value)}
                    placeholder="ለተማሪው የሚላክ ምላሽ በአማርኛ ወይም በእንግሊዝኛ ይጻፉ..."
                    className="w-full p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={updateMut.isPending}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{updateMut.isPending ? 'Saving...' : 'Save Status & Send Reply'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
