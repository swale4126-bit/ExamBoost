import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  MessageSquareHeart,
  MessageSquareReply,
  Send,
  Sparkles,
  Star,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const RATING_LABELS_AM = {
  1: 'በጣም ዝቅተኛ (1/5)',
  2: 'ዝቅተኛ (2/5)',
  3: 'መካከለኛ (3/5)',
  4: 'ጥሩ (4/5)',
  5: 'በጣም ጥሩ (5/5)',
};

const CATEGORIES_AM = [
  { id: 'GENERAL', label: 'አጠቃላይ አስተያየት' },
  { id: 'PRAISE', label: 'የተወደደ / ምስጋና' },
  { id: 'IMPROVEMENT', label: 'ማሻሻያ ጥቆማ' },
  { id: 'BUG', label: 'ያጋጠመ ችግር' },
  { id: 'FEATURE_REQUEST', label: 'አዲስ ባህሪ ጥያቄ' },
];

const STATUS_BADGES_AM = {
  NEW: { label: 'አዲስ (New)', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' },
  REVIEWED: { label: 'ታይቷል (Reviewed)', cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' },
  IN_PROGRESS: { label: 'በሂደት ላይ (In Progress)', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  RESOLVED: { label: 'ተፈትቷል (Resolved)', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
};

export default function FeedbackPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [category, setCategory] = useState('GENERAL');
  const [likedMost, setLikedMost] = useState('');
  const [improvements, setImprovements] = useState('');
  const [issuesFaced, setIssuesFaced] = useState('');
  const [featureRequest, setFeatureRequest] = useState('');
  const [freeComment, setFreeComment] = useState('');
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const { data: myFeedbackData, isLoading } = useQuery({
    queryKey: ['my-feedback'],
    queryFn: () => apiFetch('/feedback/my'),
  });

  const submitMut = useMutation({
    mutationFn: (payload) => apiFetch('/feedback', { method: 'POST', body: payload }),
    onSuccess: (res) => {
      setSuccessMsg(res.message || 'አስተያየትዎን ስላጋሩን እናመሰግናለን!');
      setErrorMsg('');
      setRating(0);
      setCategory('GENERAL');
      setLikedMost('');
      setImprovements('');
      setIssuesFaced('');
      setFeatureRequest('');
      setFreeComment('');
      queryClient.invalidateQueries({ queryKey: ['my-feedback'] });
    },
    onError: (err) => {
      setSuccessMsg('');
      setErrorMsg(err.message || 'አስተያየቱን መላክ አልተቻለም። እባክዎ እንደገና ይሞክሩ።');
    },
  });

  function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (rating < 1 || rating > 5) {
      setErrorMsg('እባክዎ መጀመሪያ ከ1 እስከ 5 ኮከብ በመምረጥ የእርካታ ደረጃዎን ይስጡ።');
      return;
    }

    if (
      !freeComment.trim() &&
      !likedMost.trim() &&
      !improvements.trim() &&
      !issuesFaced.trim() &&
      !featureRequest.trim()
    ) {
      setErrorMsg('እባክዎ ቢያንስ ከጥያቄዎቹ አንዱን ወይም ዝርዝር አስተያየትዎን ይጻፉ።');
      return;
    }

    submitMut.mutate({
      rating,
      category,
      likedMost: likedMost.trim() || null,
      improvements: improvements.trim() || null,
      issuesFaced: issuesFaced.trim() || null,
      featureRequest: featureRequest.trim() || null,
      freeComment: freeComment.trim(),
      contactEmail: contactEmail.trim() || '',
    });
  }

  const items = myFeedbackData?.items || [];
  const activeStars = hoverRating || rating;

  return (
    <div className="space-y-6" lang="am">
      {/* Hero Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#0e1f60] via-[#1c3ca8] to-[#3461f2] text-white p-6 sm:p-8 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-cyan-200 text-xs font-bold">
              <MessageSquareHeart className="w-4 h-4" />
              <span>Feedback &amp; Suggestions · አስተያየት እና ጥቆማ</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              የተማሪዎች አስተያየት እና ጥቆማዎች
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed">
              ThinkPrepን ለዩኒቨርሲቲ ተማሪዎች ይበልጥ ጠቃሚና ምቹ ለማድረግ የእርስዎ ሀሳብ ወሳኝ ነው። ያጋጠሙዎትን ችግሮች፣
              የሚወዱትን ክፍል እና እንዲጨመር የሚፈልጉትን አገልግሎት በአማርኛ ወይም በእንግሊዝኛ በነጻነት ያጋሩን።
            </p>
          </div>
          <div className="px-4 py-3 rounded-2xl bg-white/10 border border-white/15 text-xs space-y-1 shrink-0">
            <div className="text-blue-200">ተማሪ (Student)</div>
            <div className="font-extrabold text-sm">{user?.fullName}</div>
            <div className="text-cyan-300 font-semibold">{items.length} የተላኩ አስተያየቶች</div>
          </div>
        </div>
      </div>

      {/* Main Split: Amharic Form + Student's Submitted History & Replies */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-7 card-surface p-5 sm:p-7 space-y-5">
          {successMsg && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border-2 border-emerald-400 text-emerald-800 dark:text-emerald-200 flex items-center gap-3 shadow-sm">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div>
                <div className="font-extrabold text-sm sm:text-base">{successMsg}</div>
                <div className="text-xs opacity-85 mt-0.5">
                  አስተያየትዎ ተመዝግቧል። የአስተዳዳሪ ምላሽ ሲኖር እዚህ ገጽ ላይ ማየት ይችላሉ።
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* Question 1: 1-5 Star Rating */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-3">
            <label className="block font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
              1. በThinkPrep አጠቃላይ አጠቃቀም ምን ያህል ረክተዋል? <span className="text-rose-500">*</span>
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Satisfaction rating">
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const filled = starVal <= activeStars;
                  return (
                    <button
                      key={starVal}
                      type="button"
                      onMouseEnter={() => setHoverRating(starVal)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setRating(starVal)}
                      aria-label={`${starVal} star`}
                      className="p-1.5 rounded-xl transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    >
                      <Star
                        className={`w-8 h-8 transition-colors ${
                          filled
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              {activeStars > 0 ? (
                <span className="px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-extrabold">
                  {RATING_LABELS_AM[activeStars]}
                </span>
              ) : (
                <span className="text-xs text-slate-500">ከ1 እስከ 5 ኮከብ ይምረጡ</span>
              )}
            </div>
          </div>

          {/* Feedback Category */}
          <div className="space-y-2">
            <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
              የአስተያየት ምድብ (Feedback Category)
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES_AM.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                    category === cat.id
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Prompt 2 */}
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
              2. በጣም የወደዱት ምንድን ነው?
            </label>
            <textarea
              rows={2}
              value={likedMost}
              onChange={(e) => setLikedMost(e.target.value)}
              placeholder="ለምሳሌ፡ የጥያቄዎቹ ማብራሪያ፣ የክለሳ ማስታወሻዎች፣ ጨዋታዎች..."
              className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {/* Prompt 3 */}
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
              3. ምን እንዲሻሻል ይፈልጋሉ?
            </label>
            <textarea
              rows={2}
              value={improvements}
              onChange={(e) => setImprovements(e.target.value)}
              placeholder="በዲዛይን፣ በፈተና አቀራረብ ወይም በጥያቄዎች ላይ እንዲሻሻል የሚፈልጉት..."
              className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {/* Prompt 4 */}
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
              4. ምን ችግር አጋጥሞዎታል?
            </label>
            <textarea
              rows={2}
              value={issuesFaced}
              onChange={(e) => setIssuesFaced(e.target.value)}
              placeholder="ያጋጠመዎት ቴክኒካዊ ስህተት ወይም ግልጽ ያልሆነ ነገር ካለ ይግለጹ..."
              className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {/* Prompt 5 */}
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
              5. ምን አዲስ ባህሪ እንዲጨመር ይፈልጋሉ?
            </label>
            <textarea
              rows={2}
              value={featureRequest}
              onChange={(e) => setFeatureRequest(e.target.value)}
              placeholder="በቀጣይ እንዲጨመሩ የሚፈልጓቸው አዳዲስ አገልግሎቶች ወይም ኮርሶች..."
              className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {/* Large Free Comment Box */}
          <div className="space-y-1.5">
            <label className="block text-sm font-extrabold text-slate-900 dark:text-white">
              ተጨማሪ ዝርዝር አስተያየት (በአማርኛ ወይም በእንግሊዝኛ በነጻነት ይጻፉ)
            </label>
            <textarea
              rows={5}
              value={freeComment}
              onChange={(e) => setFreeComment(e.target.value)}
              placeholder="ማንኛውንም ሀሳብዎን፣ ጥቆማዎን ወይም መልእክትዎን በአማርኛ ወይም በእንግሊዝኛ እዚህ በሰፊው ይጻፉ..."
              className="w-full p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm sm:text-[15px] text-slate-900 dark:text-white leading-relaxed focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
            />
          </div>

          {/* Optional Email for reply notice */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
              ኢሜይል አድራሻ (አማራጭ / Optional Email)
            </label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitMut.isPending}
            className="w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 disabled:opacity-60 text-white font-extrabold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 shadow-lg shadow-blue-500/25 transition-all"
          >
            <Send className="w-4 h-4" />
            <span>{submitMut.isPending ? 'በመላክ ላይ...' : 'አስተያየት ላክ'}</span>
          </button>
        </form>

        {/* Right Column: Student's Submitted Feedback & Admin Replies */}
        <div className="lg:col-span-5 space-y-4">
          <div className="card-surface p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <span>የእኔ አስተያየቶች እና ምላሾች</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  የእርስዎ አስተያየቶችና ከአስተዳዳሪው የተሰጡ ምላሾች ብቻ እዚህ ይታያሉ።
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold">
                {items.length}
              </span>
            </div>

            {isLoading ? (
              <div className="space-y-3">
                {[1, 2].map((n) => (
                  <div key={n} className="h-24 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 space-y-2">
                <MessageSquareHeart className="w-8 h-8 text-slate-300 mx-auto" />
                <p>እስካሁን ምንም አስተያየት አልላኩም። የመጀመሪያ አስተያየትዎን በግራ በኩል ይላኩ!</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[42rem] overflow-y-auto pr-1">
                {items.map((item) => {
                  const st = STATUS_BADGES_AM[item.status] || STATUS_BADGES_AM.NEW;
                  const cat = CATEGORIES_AM.find((c) => c.id === item.category)?.label || item.category;
                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                s <= item.rating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                              }`}
                            />
                          ))}
                          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 ml-1">
                            {item.rating}/5
                          </span>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${st.cls}`}>
                          {st.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="font-semibold text-blue-600 dark:text-blue-400">{cat}</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(item.createdAt).toLocaleDateString()}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                        {item.likedMost && (
                          <p>
                            <span className="font-bold">የተወደደ:</span> {item.likedMost}
                          </p>
                        )}
                        {item.improvements && (
                          <p>
                            <span className="font-bold">ማሻሻያ:</span> {item.improvements}
                          </p>
                        )}
                        {item.issuesFaced && (
                          <p>
                            <span className="font-bold">ችግር:</span> {item.issuesFaced}
                          </p>
                        )}
                        {item.featureRequest && (
                          <p>
                            <span className="font-bold">አዲስ ባህሪ:</span> {item.featureRequest}
                          </p>
                        )}
                        {item.freeComment && (
                          <p className="pt-1 border-t border-slate-200/70 dark:border-slate-700 whitespace-pre-line leading-relaxed">
                            {item.freeComment}
                          </p>
                        )}
                      </div>

                      {item.adminReply && (
                        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                            <span className="inline-flex items-center gap-1.5">
                              <MessageSquareReply className="w-3.5 h-3.5" />
                              <span>የአስተዳዳሪ ምላሽ (Admin Reply)</span>
                            </span>
                            {item.repliedAt && <span>{new Date(item.repliedAt).toLocaleDateString()}</span>}
                          </div>
                          <p className="text-xs text-slate-800 dark:text-slate-100 whitespace-pre-line leading-relaxed">
                            {item.adminReply}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
