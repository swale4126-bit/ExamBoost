import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Clock,
  Gamepad2,
  History,
  Layers,
  Lock,
  Play,
  Search,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { CircularRing } from '../components/CourseVisuals';
import BrainDetectiveGame from '../components/games/BrainDetectiveGame';
import QuizRushGame from '../components/games/QuizRushGame';
import MatchConceptsGame from '../components/games/MatchConceptsGame';
import BossBattleGame from '../components/games/BossBattleGame';

const GAME_CARDS = [
  {
    id: 'BRAIN_DETECTIVE',
    title: 'Brain Detective',
    subtitle: 'Unlock clues through reasoning & crack the conceptual mystery.',
    icon: Search,
    gradient: 'from-[#281b4b] via-[#3e2678] to-[#5b2f91]',
    badge: 'Investigation',
  },
  {
    id: 'QUIZ_RUSH',
    title: 'Quiz Rush',
    subtitle: '5 or 10 rapid conceptual questions with streak rewards & timer.',
    icon: Zap,
    gradient: 'from-blue-600 via-blue-700 to-indigo-800',
    badge: 'Timed Rush',
  },
  {
    id: 'MATCH_CONCEPTS',
    title: 'Match the Concepts',
    subtitle: 'Drag & drop or connect verified concepts, definitions & theories.',
    icon: Layers,
    gradient: 'from-emerald-600 via-teal-600 to-cyan-700',
    badge: 'Drag & Match',
  },
  {
    id: 'BOSS_BATTLE',
    title: 'Boss Battle',
    subtitle: '4 progressive mastery tiers from Understanding to Final Boss.',
    icon: Swords,
    gradient: 'from-rose-600 via-red-700 to-purple-800',
    badge: '4 Boss Tiers',
  },
];

export default function GameArenaPage() {
  const [selectedGame, setSelectedGame] = useState('BRAIN_DETECTIVE');
  const [courseId, setCourseId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [quizCount, setQuizCount] = useState(5);
  const [bossLevel, setBossLevel] = useState(1);
  const [activeSession, setActiveSession] = useState(null); // { mode, data }
  const [errorMsg, setErrorMsg] = useState('');

  const { data: catalog, isLoading } = useQuery({
    queryKey: ['game-catalog', courseId, chapterId, topicId],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (courseId) qs.set('courseId', courseId);
      if (chapterId) qs.set('chapterId', chapterId);
      if (topicId) qs.set('topicId', topicId);
      return apiFetch(`/games/catalog?${qs.toString()}`);
    },
  });

  const { data: gamification } = useQuery({
    queryKey: ['gamification-profile'],
    queryFn: () => apiFetch('/analytics/gamification'),
  });

  const { data: overview } = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: () => apiFetch('/analytics/overview'),
  });

  useEffect(() => {
    if (!courseId && catalog?.selectedScope?.courseId) {
      setCourseId(catalog.selectedScope.courseId);
    }
  }, [catalog?.selectedScope?.courseId, courseId]);

  const courses = catalog?.courses || [];
  const activeCourse = courses.find((c) => c.id === (courseId || catalog?.selectedScope?.courseId));
  const chapters = (activeCourse?.chapters || []).filter((ch) => (ch._count?.questionLinks || 0) > 0);
  const activeChapter = chapters.find((ch) => ch.id === chapterId);
  const topics = (activeChapter?.topics || []).filter((t) => (t._count?.questionLinks || 0) > 0);

  const avail = catalog?.availability || {};
  const bossLevels = avail.bossBattle?.levels || [];
  const selectedBossLevel = bossLevels.find((l) => l.level === bossLevel) || bossLevels[0];

  const launchMutation = useMutation({
    mutationFn: ({ mode, endpoint, body }) =>
      apiFetch(endpoint, { method: 'POST', body }).then((data) => ({ mode, data })),
    onSuccess: ({ mode, data }) => {
      setErrorMsg('');
      setActiveSession({ mode, data });
    },
    onError: (err) => setErrorMsg(err.message || 'Could not start game'),
  });

  function startSelectedGame(gameId = selectedGame) {
    setErrorMsg('');
    const targetCourse = courseId || activeCourse?.id;
    if (!targetCourse) return;
    const scope = {
      courseId: targetCourse,
      chapterId: chapterId || null,
      topicId: topicId || null,
    };

    if (gameId === 'BRAIN_DETECTIVE') {
      launchMutation.mutate({ mode: gameId, endpoint: '/games/brain-detective/start', body: scope });
    } else if (gameId === 'QUIZ_RUSH') {
      launchMutation.mutate({ mode: gameId, endpoint: '/games/quiz-rush/start', body: { ...scope, limit: quizCount } });
    } else if (gameId === 'MATCH_CONCEPTS') {
      launchMutation.mutate({ mode: gameId, endpoint: '/games/match-concepts/start', body: scope });
    } else if (gameId === 'BOSS_BATTLE') {
      launchMutation.mutate({ mode: gameId, endpoint: '/games/boss-battle/start', body: { ...scope, level: bossLevel } });
    }
  }

  // Render the dedicated interactive Game View when active
  if (activeSession?.mode === 'BRAIN_DETECTIVE') {
    return (
      <BrainDetectiveGame
        session={activeSession.data}
        onExit={() => setActiveSession(null)}
        onReplay={() => startSelectedGame('BRAIN_DETECTIVE')}
      />
    );
  }
  if (activeSession?.mode === 'QUIZ_RUSH') {
    return (
      <QuizRushGame
        session={activeSession.data}
        onExit={() => setActiveSession(null)}
        onReplay={() => startSelectedGame('QUIZ_RUSH')}
      />
    );
  }
  if (activeSession?.mode === 'MATCH_CONCEPTS') {
    return (
      <MatchConceptsGame
        session={activeSession.data}
        onExit={() => setActiveSession(null)}
        onReplay={() => startSelectedGame('MATCH_CONCEPTS')}
      />
    );
  }
  if (activeSession?.mode === 'BOSS_BATTLE') {
    return (
      <BossBattleGame
        session={activeSession.data}
        onExit={() => setActiveSession(null)}
        onReplay={() => startSelectedGame('BOSS_BATTLE')}
      />
    );
  }

  const gUser = gamification?.user;
  const achievements = gamification?.achievements || [];
  const summary = overview?.summary;
  const gameHistory = catalog?.gameHistory || [];

  function isGameAvailable(id) {
    if (id === 'BRAIN_DETECTIVE') return Boolean(avail.brainDetective?.available);
    if (id === 'QUIZ_RUSH') return Boolean(avail.quizRush?.available);
    if (id === 'MATCH_CONCEPTS') return Boolean(avail.matchConcepts?.available);
    if (id === 'BOSS_BATTLE') return Boolean(avail.bossBattle?.available);
    return false;
  }

  return (
    <div className="space-y-6">
      {/* Space-Blue Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0e1f60] via-[#1c3ca8] to-[#3461f2] text-white p-6 sm:p-8 shadow-xl flex flex-col lg:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-5 z-10">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
            <Trophy className="w-10 h-10 text-amber-300" />
          </div>
          <div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Game <span className="text-amber-300">Arena</span>
            </h1>
            <div className="text-base sm:text-lg font-bold text-cyan-200 mt-0.5">Think. Play. Master!</div>
            <p className="text-xs sm:text-sm text-blue-100 mt-1 max-w-xl">
              Choose your game mode, filter down to any Course, Chapter, or Topic, and train conceptual mastery through interactive challenges.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 z-10">
          <div className="p-4 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 text-center min-w-[160px]">
            <div className="text-xs text-blue-100 font-semibold">Your XP · Lv.{gUser?.level ?? 1}</div>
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

      {/* Cascading Scope Selector: Game Mode -> Course -> Chapter -> Topic */}
      <div className="card-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-600" />
            <span>Step 1: Select Scope (Course → Chapter → Topic)</span>
          </h2>
          <span className="text-[11px] font-semibold text-slate-500">
            Only courses, chapters, and topics with verified content are shown
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Course</label>
            <select
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setChapterId('');
                setTopicId('');
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-semibold"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Chapter (Optional)</label>
            <select
              value={chapterId}
              onChange={(e) => {
                setChapterId(e.target.value);
                setTopicId('');
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-semibold"
            >
              <option value="">All Chapters in Course</option>
              {chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  Ch. {ch.chapterNumber}: {ch.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Topic (Optional)</label>
            <select
              value={topicId}
              disabled={!chapterId || topics.length === 0}
              onChange={(e) => setTopicId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-50 text-xs sm:text-sm font-semibold"
            >
              <option value="">{chapterId ? 'All Topics in Chapter' : 'Select a Chapter first'}</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t._count?.questionLinks || 0} Qs)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* 4 Official Interactive Games Grid */}
      {isLoading ? (
        <div className="h-64 card-surface animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {GAME_CARDS.map((card) => {
            const Icon = card.icon;
            const available = isGameAvailable(card.id);
            const active = selectedGame === card.id;

            return (
              <div
                key={card.id}
                onClick={() => available && setSelectedGame(card.id)}
                className={`rounded-3xl p-6 bg-gradient-to-br ${card.gradient} text-white shadow-lg flex flex-col justify-between transition-all cursor-pointer ${
                  active ? 'ring-4 ring-amber-400/80 scale-[1.01]' : 'opacity-95 hover:opacity-100'
                } ${!available ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                      <Icon className="w-6 h-6 text-amber-300" />
                    </div>
                    <span className="px-3 py-1 rounded-full bg-white/15 text-[11px] font-extrabold uppercase">
                      {available ? card.badge : 'Insufficient Content'}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-xl font-extrabold">{card.title}</h2>
                    <p className="text-xs sm:text-sm text-white/85 mt-1">{card.subtitle}</p>
                  </div>

                  {/* Game-Specific Controls */}
                  {card.id === 'BRAIN_DETECTIVE' && (
                    <div className="text-xs text-purple-100 font-semibold">
                      {available
                        ? `${avail.brainDetective?.availableCount || 0} conceptual scenarios ready · Unlock clues & solve the mystery`
                        : 'Select a broader chapter or course (requires ≥3 questions)'}
                    </div>
                  )}

                  {card.id === 'QUIZ_RUSH' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {[5, 10].map((n) => (
                          <button
                            key={n}
                            disabled={n === 10 && !avail.quizRush?.supports10}
                            onClick={() => setQuizCount(n)}
                            className={`px-3 py-1 rounded-lg text-xs font-extrabold disabled:opacity-40 ${
                              quizCount === n ? 'bg-amber-400 text-slate-950' : 'bg-white/15 text-white'
                            }`}
                          >
                            {n} Questions
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] font-semibold text-blue-100 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> {quizCount === 5 ? '3:00' : '6:00'} Timer
                      </span>
                    </div>
                  )}

                  {card.id === 'MATCH_CONCEPTS' && (
                    <div className="text-xs text-emerald-50 font-semibold">
                      {available
                        ? `${avail.matchConcepts?.availablePairsCount || 0} verified concept pairs · ${avail.matchConcepts?.roundsAvailable || 1} interactive round(s)`
                        : 'Not enough verified definition/concept pairs in this narrow topic — select a chapter or course'}
                    </div>
                  )}

                  {card.id === 'BOSS_BATTLE' && (
                    <div className="space-y-2 pt-1" onClick={(e) => e.stopPropagation()}>
                      <div className="flex flex-wrap gap-1.5">
                        {bossLevels.map((lvl) => (
                          <button
                            key={lvl.level}
                            onClick={() => setBossLevel(lvl.level)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 ${
                              bossLevel === lvl.level
                                ? 'bg-amber-400 text-slate-950'
                                : lvl.unlocked
                                ? 'bg-white/20 text-white'
                                : 'bg-black/25 text-white/60'
                            }`}
                          >
                            {!lvl.unlocked && <Lock className="w-3 h-3" />}
                            <span>{lvl.level === 4 ? 'Final Boss' : `Lv.${lvl.level}`}</span>
                          </button>
                        ))}
                      </div>
                      {selectedBossLevel && (
                        <div className="text-[11px] text-rose-100">
                          {selectedBossLevel.title}
                          {!selectedBossLevel.unlocked
                            ? ` (Score ≥${selectedBossLevel.minPrevAccuracy}% on Level ${selectedBossLevel.level - 1} to unlock)`
                            : selectedBossLevel.bestScore !== null
                            ? ` · Best: ${selectedBossLevel.bestScore}%`
                            : ' · Unlocked'}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    startSelectedGame(card.id);
                  }}
                  disabled={
                    !available ||
                    launchMutation.isPending ||
                    (card.id === 'BOSS_BATTLE' && !selectedBossLevel?.unlocked)
                  }
                  className="mt-5 w-full py-3 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 disabled:opacity-40 text-slate-950 font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  <span>
                    {card.id === 'BOSS_BATTLE' && !selectedBossLevel?.unlocked
                      ? 'Level Locked'
                      : `Launch ${card.title} →`}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom 3 Cards: Achievements, Game History, Stats */}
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

        <div className="lg:col-span-4 card-surface p-5 space-y-3">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <History className="w-4 h-4 text-blue-600" />
            <span>Recent Game History</span>
          </h3>
          {gameHistory.length === 0 ? (
            <p className="text-xs text-slate-500">Complete any of the 4 games above to see your game history here.</p>
          ) : (
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {gameHistory.slice(0, 5).map((g) => (
                <div
                  key={g.id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{g.title}</div>
                    <div className="text-[10px] text-slate-500">{g.course?.title}</div>
                  </div>
                  <span className="font-extrabold text-emerald-600 shrink-0 ml-2">{Math.round(g.percentage)}%</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-3 card-surface p-5 bg-gradient-to-br from-violet-600 to-indigo-800 text-white border-0 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-amber-300 font-extrabold text-sm">
              <Sparkles className="w-4 h-4" />
              <span>Your Stats</span>
            </div>
            <Gamepad2 className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="flex items-center justify-around my-2">
            <CircularRing value={summary?.totalAttempted ? summary.overallAccuracy : 0} size={74} stroke={7} label="Acc." />
            <div className="text-center">
              <div className="text-2xl font-extrabold">{gUser?.currentStreak ?? 0}d</div>
              <div className="text-[11px] text-violet-200">Daily Streak</div>
            </div>
          </div>
          <Link
            to="/rewards"
            className="w-full py-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 font-extrabold text-xs text-center"
          >
            View Leaderboard →
          </Link>
        </div>
      </div>
    </div>
  );
}
