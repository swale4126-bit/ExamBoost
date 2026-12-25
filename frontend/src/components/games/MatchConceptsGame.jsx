import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  GripVertical,
  Layers,
  Link2,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

export default function MatchConceptsGame({ session, onExit, onReplay }) {
  const queryClient = useQueryClient();
  const [data, setData] = useState(session);
  const rounds = data.rounds || [];
  const [roundIdx, setRoundIdx] = useState(0);
  const currentRound = rounds[roundIdx];

  // State inside current round:
  // pairedMap: { [leftId]: rightId }, selectedLeftId for click-to-match on mobile/desktop, draggedLeftId for drag-and-drop
  const [pairedMap, setPairedMap] = useState({});
  const [selectedLeftId, setSelectedLeftId] = useState(null);
  const [draggedLeftId, setDraggedLeftId] = useState(null);
  const [mistakesCount, setMistakesCount] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(null); // { leftId, rightId }
  const [roundReview, setRoundReview] = useState(null);
  const [finalSummary, setFinalSummary] = useState(null);

  useEffect(() => {
    setPairedMap({});
    setSelectedLeftId(null);
    setDraggedLeftId(null);
    setMistakesCount(0);
    setWrongFlash(null);
  }, [roundIdx]);

  const checkRoundMut = useMutation({
    mutationFn: (payload) =>
      apiFetch(`/games/match-concepts/${data.attempt.id}/check-round`, {
        method: 'POST',
        body: payload,
      }),
    onSuccess: (res) => {
      setRoundReview(res.roundResult);
      if (res.session) setData(res.session);
      if (res.allCompleted) {
        setFinalSummary({
          xpAwarded: res.xpAwarded,
          newAchievements: res.newAchievements || [],
          attempt: res.session.attempt,
        });
        queryClient.invalidateQueries({ queryKey: ['gamification-profile'] });
        queryClient.invalidateQueries({ queryKey: ['analytics-overview'] });
        queryClient.invalidateQueries({ queryKey: ['game-catalog'] });
      }
    },
  });

  function submitCurrentRound(nextMap = pairedMap) {
    if (!currentRound || checkRoundMut.isPending || roundReview) return;
    const submissions = Object.entries(nextMap).map(([l, r]) => ({ leftId: l, rightId: r }));
    checkRoundMut.mutate({ roundIndex: roundIdx, submissions, mistakesCount });
  }

  function attemptPair(leftId, rightId) {
    if (!leftId || !rightId || roundReview || checkRoundMut.isPending) return;
    if (pairedMap[leftId] || Object.values(pairedMap).includes(rightId)) return;

    // Immediate feedback: in Match the Concepts each pair's leftCard & rightCard share the canonical pair id
    if (leftId === rightId) {
      const next = { ...pairedMap, [leftId]: rightId };
      setPairedMap(next);
      setSelectedLeftId(null);
      setDraggedLeftId(null);

      // Auto-verify round cleanly when all pairs are matched!
      if (currentRound && Object.keys(next).length === currentRound.leftCards.length) {
        submitCurrentRound(next);
      }
    } else {
      setMistakesCount((m) => m + 1);
      setWrongFlash({ leftId, rightId });
      setTimeout(() => setWrongFlash(null), 650);
    }
  }

  function advanceRound() {
    setRoundReview(null);
    if (roundIdx < rounds.length - 1) {
      setRoundIdx((i) => i + 1);
    }
  }

  // FINAL COMPLETION VIEW (after reviewing final round explanations)
  if (finalSummary && !roundReview) {
    const att = finalSummary.attempt;
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-2xl mx-auto card-surface overflow-hidden border-2 border-emerald-500/40 shadow-xl"
      >
        <div className="p-7 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white text-center space-y-2">
          <Trophy className="w-14 h-14 text-amber-300 mx-auto" />
          <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-100">
            All Concept Rounds Complete!
          </div>
          <h2 className="text-3xl font-extrabold">{att.totalPoints} Points</h2>
          <p className="text-xs sm:text-sm text-emerald-50">
            Verified conceptual relationships mastered across {att.totalRounds} round(s).
          </p>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30">
              <div className="text-xs text-slate-500">Accuracy</div>
              <div className="text-2xl font-extrabold text-emerald-600">{att.percentage}%</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/30">
              <div className="text-xs text-slate-500">Pairs Matched</div>
              <div className="text-2xl font-extrabold text-blue-600">{att.correctCount}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30">
              <div className="text-xs text-slate-500">XP Earned</div>
              <div className="text-2xl font-extrabold text-indigo-600">+{finalSummary.xpAwarded}</div>
            </div>
          </div>

          {finalSummary.newAchievements?.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 text-xs font-bold flex items-center gap-2 text-amber-800 dark:text-amber-200">
              <Award className="w-5 h-5 text-amber-500 shrink-0" />
              <span>Unlocked: {finalSummary.newAchievements.map((a) => a.name).join(', ')}</span>
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3">
            <button onClick={onExit} className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
              Back to Game Arena
            </button>
            <button
              onClick={onReplay}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-extrabold"
            >
              Play Match Concepts Again →
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  const matchedRightSet = new Set(Object.values(pairedMap));
  const matchedCount = Object.keys(pairedMap).length;
  const totalInRound = currentRound?.leftCards?.length || 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700 text-white p-5 sm:p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button onClick={onExit} className="p-2 rounded-xl bg-white/10 hover:bg-white/20">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="text-xs font-bold uppercase text-emerald-100 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" /> Match the Concepts · Round {roundIdx + 1} of {rounds.length}
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold">
                {currentRound?.difficultyLabel || 'Concept Connections'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-xl bg-white/15">
              Matched: {matchedCount}/{totalInRound}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950">
              Score: {roundReview ? (data.attempt.totalPoints || 0) : (data.attempt.totalPoints || 0) + matchedCount * 15} pts
            </span>
          </div>
        </div>
        <p className="text-xs text-emerald-50/90 mt-2.5">
          Drag a concept card on the left onto its verified match on the right — or click a left card then click its match!
        </p>
      </div>

      {!roundReview && matchedCount === totalInRound && totalInRound > 0 && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-200">
            {checkRoundMut.isPending
              ? 'Verifying all matched concepts & loading relationship explanations...'
              : 'All pairs matched!'}
          </div>
          <button
            onClick={() => submitCurrentRound()}
            disabled={checkRoundMut.isPending}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <span>{checkRoundMut.isPending ? 'Loading Explanations...' : 'Review Explanations & Next Round →'}</span>
          </button>
        </div>
      )}

      {checkRoundMut.isError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs font-bold text-rose-700 dark:text-rose-300">
          Could not verify round: {checkRoundMut.error?.message || 'Please try clicking Review Explanations above.'}
        </div>
      )}

      {/* Post-Round Relationship Explanation Screen */}
      {roundReview ? (
        <div className="card-surface p-5 sm:p-7 space-y-5 border-2 border-emerald-400/50">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-xs font-extrabold uppercase text-emerald-600">Round {roundIdx + 1} Verified!</div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Why These Concepts Connect ({roundReview.roundAccuracy}% Accuracy · +{roundReview.roundPoints} pts)
              </h3>
            </div>
            <button
              onClick={() => {
                if (roundIdx < rounds.length - 1) advanceRound();
                else setRoundReview(null);
              }}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5"
            >
              <span>{roundIdx < rounds.length - 1 ? `Start Round ${roundIdx + 2}` : 'View Final Rewards'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {roundReview.explanations.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  <span>{item.category}</span>
                  <span className="text-slate-400 truncate max-w-[160px]">{item.sourceTitle}</span>
                </div>
                <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{item.left}</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">{item.explanation}</p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Interactive 2-Column Drag & Tap Matching Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Left Cards: Concepts (Draggable + Tappable) */}
          <div className="space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
              1. Concepts & Terms (Drag or Tap)
            </div>
            {currentRound?.leftCards.map((card) => {
              const isMatched = Boolean(pairedMap[card.id]);
              const isSelected = selectedLeftId === card.id;
              const isWrong = wrongFlash?.leftId === card.id;
              return (
                <div
                  key={card.id}
                  draggable={!isMatched}
                  onDragStart={() => {
                    setDraggedLeftId(card.id);
                    setSelectedLeftId(card.id);
                  }}
                  onClick={() => !isMatched && setSelectedLeftId(isSelected ? null : card.id)}
                  className={`p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 ${
                    isMatched
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-800 dark:text-emerald-200 opacity-80'
                      : isWrong
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 animate-pulse cursor-pointer'
                      : isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-600 ring-2 ring-blue-500/40 cursor-pointer shadow-md'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-teal-400 cursor-grab active:cursor-grabbing'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {!isMatched ? (
                      <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-teal-600 dark:text-teal-400">
                        {card.category}
                      </div>
                      <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">{card.text}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Cards: Verified Explanations / Targets (Dropzone + Tappable) */}
          <div className="space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
              2. Matching Definitions & Relationships (Drop or Tap)
            </div>
            {currentRound?.rightCards.map((rcard) => {
              const isMatched = matchedRightSet.has(rcard.id);
              const isWrong = wrongFlash?.rightId === rcard.id;
              return (
                <div
                  key={rcard.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => attemptPair(draggedLeftId || selectedLeftId, rcard.id)}
                  onClick={() => !isMatched && selectedLeftId && attemptPair(selectedLeftId, rcard.id)}
                  className={`p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 ${
                    isMatched
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-800 dark:text-emerald-200 opacity-85'
                      : isWrong
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 animate-pulse'
                      : selectedLeftId
                      ? 'bg-teal-50/40 dark:bg-teal-950/20 border-dashed border-teal-500 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed flex-1">
                    {rcard.text}
                  </div>
                  {isMatched && <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />}
                  {isWrong && <XCircle className="w-4 h-4 text-rose-500 shrink-0" />}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
