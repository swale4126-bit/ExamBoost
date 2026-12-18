import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  Brain,
  Calendar,
  Clock,
  Flame,
  Gamepad2,
  Heart,
  Lock,
  Search,
  Sparkles,
  Star,
  Swords,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { CircularRing } from '../components/CourseVisuals';

export default function GameArenaPage() {
  const navigate = useNavigate();
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [quickCount, setQuickCount] = useState(5);
  const [selectedMasteryLevel, setSelectedMasteryLevel] = useState(1);
  const [errorMsg, setErrorMsg] = useState('');

  const { data: coursesData } = useQuery({
    queryKey: ['courses'],
    queryFn: () => apiFetch('/courses'),
  });

  const publishedCourses = (coursesData?.courses || []).filter((c) => (c._count?.questions || 0) > 0);

  useEffect(() => {
    if (!selectedCourseId && publishedCourses.length > 0) {
      setSelectedCourseId(publishedCourses[0].id);
    }
  }, [publishedCourses.length, selectedCourseId]);

  const { data: masteryData } = useQuery({
    queryKey: ['mastery-levels', selectedCourseId],
    queryFn: () => apiFetch(`/exams/mastery-levels/${selectedCourseId}`),
    enabled: Boolean(selectedCourseId),
  });

  const { data: dailyStatus } = useQuery({
    queryKey: ['daily-status'],
    queryFn: () => apiFetch('/exams/daily-status'),
  });

  const { data: recData } = useQuery({
    queryKey: ['recommendations', selectedCourseId],
    queryFn: () => apiFetch(`/analytics/recommendations?courseId=${selectedCourseId}`),
    enabled: Boolean(selectedCourseId),
  });

  const { data: gamification } = useQuery({
    queryKey: ['gamification-profile'],
    queryFn: () => apiFetch('/analytics/gamification'),
  });

  const { data: overview } = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: () => apiFetch('/analytics/overview'),
  });

  const startMutation = useMutation({
    mutationFn: (payload) => apiFetch('/exams/start', { method: 'POST', body: payload }),
    onSuccess: (res) => navigate(`/exam/${res.attempt.id}`),
    onError: (err) => setErrorMsg(err.message || 'Failed to launch challenge'),
  });

  const weakestTopic = recData?.recommendations?.[0];
  const gUser = gamification?.user;
  const achievements = gamification?.achievements || [];
  const summary = overview?.summary;
  const masteryLevels = masteryData?.levels || [];
  const chosenLevelObj = masteryLevels.find((l) => l.level === selectedMasteryLevel) || masteryLevels[0];

  return (
    <div className="space-y-6">
      {/* Space-Blue Hero Banner (Mockup 6) */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0e1f60] via-[#1c3ca8] to-[#3461f2] text-white p-6 sm:p-8 shadow-xl flex flex-col lg:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-5 z-10">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
            <Trophy className="w-10 h-10 text-amber-300" />
          </div>
          <div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Game <span className="text-amber-300">Arena</span>
            </h1>
            <div className="text-base sm:text-lg font-bold text-cyan-200 mt-0.5">Learn. Play. Win!</div>
            <p className="text-xs sm:text-sm text-blue-100 mt-1">
              Turn your conceptual exam preparation into exciting, focused challenges.
            </p>
            <div className="mt-3">
              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="px-3.5 py-1.5 rounded-xl bg-white/15 border border-white/25 text-xs font-bold text-white focus:outline-none"
              >
                {publishedCourses.map((c) => (
                  <option key={c.id} value={c.id} className="text-slate-900">
                    Course: {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 z-10">
          <div className="hidden sm:flex w-20 h-20 rounded-3xl bg-white/15 backdrop-blur-sm border-2 border-white/25 items-center justify-center shadow-xl">
            <Gamepad2 className="w-10 h-10 text-cyan-300" />
          </div>
          <div className="p-4 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 text-center min-w-[160px]">
            <div className="text-xs text-blue-100 font-semibold">Your XP</div>
            <div className="text-2xl font-extrabold flex items-center justify-center gap-1.5 mt-0.5">
              <Star className="w-5 h-5 text-amber-300 fill-amber-300" />
              <span>{gUser?.xp ?? 0}</span>
            </div>
            <Link
              to="/progress"
              className="mt-2.5 block w-full py-1.5 px-3 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition-colors"
            >
              View Progress →
            </Link>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* 6 Vibrant Game Mode Cards (Mockup 6) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* 1. Quick Challenge */}
        <div className="rounded-3xl p-5 bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 text-white shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
                <Clock className="w-6 h-6 text-amber-300" />
              </div>
              <div className="flex gap-1.5">
                {[5, 10].map((n) => (
                  <button
                    key={n}
                    onClick={() => setQuickCount(n)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                      quickCount === n ? 'bg-amber-400 text-slate-950' : 'bg-white/15 text-white'
                    }`}
                  >
                    {n} Qs
                  </button>
                ))}
              </div>
            </div>
            <h2 className="text-lg font-extrabold mt-3 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-amber-300" /> Quick Challenge
            </h2>
            <p className="text-xs text-blue-100 mt-1">
              Answer {quickCount} randomized questions under a short timer with streak bonus XP.
            </p>
          </div>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between text-[11px] text-blue-100 font-semibold">
              <span>+Streak XP</span>
              <span>{quickCount === 5 ? '2 min' : '4 min'}</span>
            </div>
            <button
              onClick={() =>
                startMutation.mutate({
                  mode: 'QUICK_CHALLENGE',
                  courseId: selectedCourseId,
                  limit: quickCount,
                })
              }
              disabled={!selectedCourseId || startMutation.isPending}
              className="w-full py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-extrabold text-xs"
            >
              Play Now →
            </button>
          </div>
        </div>

        {/* 2. Survival Challenge */}
        <div className="rounded-3xl p-5 bg-gradient-to-br from-purple-600 via-fuchsia-600 to-pink-600 text-white shadow-lg flex flex-col justify-between">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
              <Heart className="w-6 h-6 text-rose-200 fill-rose-200" />
            </div>
            <h2 className="text-lg font-extrabold mt-3">Survival Challenge</h2>
            <p className="text-xs text-pink-100 mt-1">
              Start with 3 lives. Keep answering correctly as long as you can — one mistake costs a life!
            </p>
          </div>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between text-[11px] text-pink-100 font-semibold">
              <span>3 Lives</span>
              <span>Immediate Feedback</span>
            </div>
            <button
              onClick={() =>
                startMutation.mutate({
                  mode: 'SURVIVAL_CHALLENGE',
                  courseId: selectedCourseId,
                })
              }
              disabled={!selectedCourseId || startMutation.isPending}
              className="w-full py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-extrabold text-xs"
            >
              Play Now →
            </button>
          </div>
        </div>

        {/* 3. Daily Brain Challenge */}
        <div className="relative overflow-hidden rounded-3xl p-5 bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700 text-white shadow-lg flex flex-col justify-between">
          <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase">
            {dailyStatus?.completed ? 'Completed' : 'Today'}
          </span>
          <div>
            <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
              <Brain className="w-6 h-6 text-white" />
            </div>
            <h2 className="text-lg font-extrabold mt-3">Daily Brain Challenge</h2>
            <p className="text-xs text-emerald-50 mt-1">
              Fresh daily triad: 1 MCQ, 1 True/False, and 1 Short-Answer question without recent repeats.
            </p>
          </div>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between text-[11px] text-emerald-50 font-semibold">
              <span>+30 Bonus XP</span>
              <span>3 Questions</span>
            </div>
            <button
              onClick={() =>
                dailyStatus?.completed && dailyStatus.attemptId
                  ? navigate(`/exam/${dailyStatus.attemptId}`)
                  : startMutation.mutate({
                      mode: 'DAILY_CHALLENGE',
                      courseId: selectedCourseId,
                    })
              }
              disabled={!selectedCourseId || startMutation.isPending}
              className="w-full py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-extrabold text-xs"
            >
              {dailyStatus?.completed ? 'Review Today’s Run →' : 'Play Now →'}
            </button>
          </div>
        </div>

        {/* 4. Concept Mastery */}
        <div className="rounded-3xl p-5 bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 text-white shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
                <Target className="w-6 h-6 text-white" />
              </div>
              <div className="flex gap-1">
                {masteryLevels.map((lvl) => (
                  <button
                    key={lvl.level}
                    onClick={() => setSelectedMasteryLevel(lvl.level)}
                    className={`w-6 h-6 rounded-lg text-[11px] font-extrabold flex items-center justify-center ${
                      selectedMasteryLevel === lvl.level
                        ? 'bg-white text-orange-600'
                        : lvl.unlocked
                        ? 'bg-white/25 text-white'
                        : 'bg-black/20 text-white/60'
                    }`}
                    title={lvl.title}
                  >
                    {lvl.unlocked ? lvl.level : <Lock className="w-3 h-3" />}
                  </button>
                ))}
              </div>
            </div>
            <h2 className="text-lg font-extrabold mt-3">Concept Mastery</h2>
            <p className="text-xs text-amber-50 mt-1">
              {chosenLevelObj
                ? `${chosenLevelObj.title}${
                    chosenLevelObj.unlocked
                      ? chosenLevelObj.bestScore !== null
                        ? ` (Best: ${chosenLevelObj.bestScore}%)`
                        : ' — Ready'
                      : ` (Requires ${chosenLevelObj.minPrevAccuracy}% on Level ${chosenLevelObj.level - 1})`
                  }`
                : 'Progressive 5-level cognitive mastery.'}
            </p>
          </div>
          <button
            disabled={!chosenLevelObj?.unlocked || startMutation.isPending}
            onClick={() =>
              startMutation.mutate({
                mode: 'CONCEPT_MASTERY',
                courseId: selectedCourseId,
                masteryLevel: selectedMasteryLevel,
                limit: 8,
              })
            }
            className="mt-4 w-full py-2.5 rounded-full bg-white text-orange-600 disabled:opacity-50 font-extrabold text-xs"
          >
            {chosenLevelObj?.unlocked ? `Play Level ${selectedMasteryLevel} →` : 'Level Locked'}
          </button>
        </div>

        {/* 5. Weakness Hunter */}
        <div className="rounded-3xl p-5 bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-700 text-white shadow-lg flex flex-col justify-between">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
              <Search className="w-6 h-6 text-white" />
            </div>
            <h2 className="text-lg font-extrabold mt-3">Weakness Hunter</h2>
            <p className="text-xs text-sky-100 mt-1">
              {weakestTopic && weakestTopic.attemptsCount > 0
                ? `Targets "${weakestTopic.topicTitle}" (${weakestTopic.currentAccuracy ?? 0}% accuracy) with a 10-question drill.`
                : 'Automatically targets your weakest topic with a focused 10-question drill.'}
            </p>
          </div>
          <button
            onClick={() =>
              startMutation.mutate({
                mode: 'WEAKNESS_HUNTER',
                courseId: selectedCourseId,
              })
            }
            disabled={!selectedCourseId || startMutation.isPending}
            className="mt-4 w-full py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 font-extrabold text-xs"
          >
            Hunt Weaknesses →
          </button>
        </div>

        {/* 6. Battle Mode (Future Phase - honest, no fake multiplayer!) */}
        <div className="relative overflow-hidden rounded-3xl p-5 bg-gradient-to-br from-rose-600 via-red-600 to-purple-700 text-white shadow-lg flex flex-col justify-between opacity-90">
          <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase">
            Future Phase
          </span>
          <div>
            <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
              <Swords className="w-6 h-6 text-white" />
            </div>
            <h2 className="text-lg font-extrabold mt-3">Battle Mode</h2>
            <p className="text-xs text-rose-100 mt-1">
              Live 1v1 student matchmaking duels on randomized conceptual questions — planned for future phase.
            </p>
          </div>
          <button
            disabled
            className="mt-4 w-full py-2.5 rounded-full bg-white/20 text-white/90 font-bold text-xs cursor-not-allowed"
          >
            Coming Soon (Future Phase)
          </button>
        </div>
      </div>

      {/* Bottom 3 Cards: Your Achievements, Your Game Stats, Play. Learn. Earn. (Mockup 6) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 card-surface p-5 bg-gradient-to-br from-[#0e215e] to-[#1a3a9e] text-white border-0">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-300" />
              <span>Your Achievements</span>
            </h3>
            <Link to="/rewards" className="text-xs text-blue-200 hover:text-white font-semibold">
              View All →
            </Link>
          </div>
          <div className="grid grid-cols-5 gap-2 text-center">
            {achievements.slice(0, 5).map((ach) => (
              <div key={ach.id} className="space-y-1">
                <div
                  className={`w-11 h-11 rounded-2xl mx-auto flex items-center justify-center border ${
                    ach.earned
                      ? 'bg-amber-400/20 border-amber-300 text-amber-300'
                      : 'bg-white/10 border-white/15 text-white/40'
                  }`}
                >
                  {ach.earned ? <Award className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                </div>
                <div className="text-[10px] leading-tight line-clamp-2 text-blue-100">{ach.name}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 card-surface p-5 bg-gradient-to-br from-[#0e215e] to-[#1b3ca8] text-white border-0 flex flex-col justify-between">
          <h3 className="font-bold text-sm flex items-center gap-2 mb-3">
            <Gamepad2 className="w-4 h-4 text-cyan-300" />
            <span>Your Game Stats</span>
          </h3>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <CircularRing
                value={summary?.totalAttempted ? summary.overallAccuracy : 0}
                size={72}
                stroke={7}
                label=""
              />
              <div className="text-[11px] text-blue-200 mt-1">Accuracy</div>
            </div>
            <div>
              <div className="w-[72px] h-[72px] rounded-full border-4 border-cyan-400/60 mx-auto flex items-center justify-center text-lg font-extrabold">
                {overview?.examHistory?.length ?? 0}
              </div>
              <div className="text-[11px] text-blue-200 mt-1">Sessions</div>
            </div>
            <div>
              <div className="w-[72px] h-[72px] rounded-full border-4 border-amber-400/70 mx-auto flex items-center justify-center text-lg font-extrabold">
                {gUser?.currentStreak ?? 0}d
              </div>
              <div className="text-[11px] text-blue-200 mt-1">Streak</div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3 card-surface p-5 bg-gradient-to-br from-violet-600 to-indigo-800 text-white border-0 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-amber-300 font-extrabold text-sm">
              <Sparkles className="w-4 h-4" />
              <span>Play. Learn. Earn.</span>
            </div>
            <p className="text-xs text-violet-100 mt-1.5">
              Complete daily challenges and improve weak topics to level up your profile.
            </p>
          </div>
          <Link
            to="/rewards"
            className="mt-4 w-full py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 font-extrabold text-xs text-center"
          >
            View Rewards →
          </Link>
        </div>
      </div>
    </div>
  );
}
