import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Heart,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { MathText } from '../RichContent';

export default function BossBattleGame({ session, onExit, onReplay }) {
  const queryClient = useQueryClient();
  const [attempt] = useState(session.attempt);
  const [questions, setQuestions] = useState(session.questions || []);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [bossHp, setBossHp] = useState(session.attempt?.metadata?.bossHp ?? 150);
  const [bossMaxHp] = useState(session.attempt?.metadata?.bossMaxHp ?? 150);
  const [playerHp, setPlayerHp] = useState(session.attempt?.metadata?.playerHp ?? 100);
  const [playerMaxHp] = useState(session.attempt?.metadata?.playerMaxHp ?? 100);
  const [lastFeedback, setLastFeedback] = useState(null);
  const [completedData, setCompletedData] = useState(null);

  const currentQ = questions[currentIdx];

  const finishMut = useMutation({
    mutationFn: () => apiFetch(`/games/${attempt.id}/finish`, { method: 'POST' }),
    onSuccess: (res) => {
      setCompletedData(res);
      queryClient.invalidateQueries({ queryKey: ['gamification-profile'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-overview'] });
      queryClient.invalidateQueries({ queryKey: ['game-catalog'] });
    },
  });

  const answerMut = useMutation({
    mutationFn: (payload) => apiFetch(`/games/${attempt.id}/answer`, { method: 'POST', body: payload }),
    onSuccess: (res) => {
      const ev = res.evaluation;
      setQuestions((prev) =>
        prev.map((q, i) => (i === currentIdx ? { ...q, isAnswered: true, isCorrect: ev.isCorrect, options: ev.options || q.options } : q))
      );
      if (res.bossState) {
        setBossHp(res.bossState.bossHp);
        setPlayerHp(res.bossState.playerHp);
      }
      setLastFeedback({
        isCorrect: ev.isCorrect,
        explanation: ev.explanation,
        xpAwarded: res.xpAwarded || 0,
        bossState: res.bossState,
      });
    },
  });

  function attackWithAnswer(payload) {
    if (lastFeedback || answerMut.isPending || !currentQ) return;
    answerMut.mutate({ questionId: currentQ.questionId, responseTimeSec: 12, ...payload });
  }

  function nextStrike() {
    setLastFeedback(null);
    const defeated = playerHp <= 0 || bossHp <= 0 || currentIdx >= questions.length - 1;
    if (defeated) {
      finishMut.mutate();
    } else {
      setCurrentIdx((i) => i + 1);
    }
  }

  if (completedData) {
    const resAtt = completedData.attempt || completedData;
    const pct = Math.round(resAtt.percentage ?? 0);
    const victory = playerHp > 0 && pct >= 60;
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className={`max-w-2xl mx-auto card-surface overflow-hidden border-2 shadow-xl ${
          victory ? 'border-amber-400/60' : 'border-rose-400/60'
        }`}
      >
        <div
          className={`p-7 text-white text-center space-y-2 ${
            victory
              ? 'bg-gradient-to-r from-amber-500 via-orange-600 to-rose-600'
              : 'bg-gradient-to-r from-slate-800 via-rose-900 to-slate-900'
          }`}
        >
          {victory ? <Trophy className="w-16 h-16 text-amber-200 mx-auto" /> : <Skull className="w-16 h-16 text-rose-300 mx-auto" />}
          <div className="text-xs font-extrabold uppercase tracking-wider">
            {victory ? 'BOSS DEFEATED — VICTORY!' : 'SHIELD BROKEN — REGROUP & RETRY'}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold">{attempt.metadata?.levelTitle || attempt.title}</h2>
          <p className="text-xs sm:text-sm text-white/90">
            {attempt.metadata?.bossTitle} · Accuracy: {pct}%
          </p>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30">
              <div className="text-xs text-slate-500">Accuracy</div>
              <div className="text-2xl font-extrabold text-amber-600">{pct}%</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30">
              <div className="text-xs text-slate-500">Shield Left</div>
              <div className="text-2xl font-extrabold text-emerald-600">{playerHp} HP</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30">
              <div className="text-xs text-slate-500">XP Earned</div>
              <div className="text-2xl font-extrabold text-indigo-600">
                +{completedData.xpAwarded ?? resAtt.xpEarned ?? 25}
              </div>
            </div>
          </div>

          {completedData.newAchievements?.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 text-xs font-bold flex items-center gap-2 text-amber-800 dark:text-amber-200">
              <Award className="w-5 h-5 text-amber-500 shrink-0" />
              <span>Unlocked: {completedData.newAchievements.map((a) => a.name).join(', ')}</span>
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3">
            <button onClick={onExit} className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
              Level Select & Arena
            </button>
            <button
              onClick={onReplay}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 text-white text-xs font-extrabold"
            >
              Challenge Again →
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  const bossPct = Math.round((bossHp / Math.max(1, bossMaxHp)) * 100);
  const playerPct = Math.round((playerHp / Math.max(1, playerMaxHp)) * 100);

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Boss Encounter Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#280b18] via-[#4a1228] to-[#23103b] text-white p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button onClick={onExit} className="p-2 rounded-xl bg-white/10 hover:bg-white/20">
              <ArrowLeft className="w-4 h-4" />
            </button>
            {/* Boss Character Avatar */}
            <motion.div
              animate={lastFeedback?.isCorrect ? { x: [-4, 4, -4, 0] } : { y: [0, -3, 0] }}
              transition={{ duration: lastFeedback ? 0.3 : 2.5, repeat: lastFeedback ? 0 : Infinity }}
              className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 border-2 border-amber-300/60 flex items-center justify-center shadow-lg shrink-0"
            >
              <Swords className="w-7 h-7 text-white" />
            </motion.div>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                {attempt.metadata?.levelTitle} · Encounter {currentIdx + 1}/{questions.length}
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold">{attempt.metadata?.bossTitle || 'Conceptual Boss'}</h2>
            </div>
          </div>

          <div className="text-xs font-bold px-3 py-1.5 rounded-xl bg-white/10">
            {currentQ?.cognitiveLevel} Challenge
          </div>
        </div>

        {/* Dual Health Bars: Boss HP vs Student Shield */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex justify-between text-xs font-bold mb-1 text-rose-200">
              <span className="flex items-center gap-1">
                <Skull className="w-3.5 h-3.5" /> Boss Health
              </span>
              <span>
                {bossHp} / {bossMaxHp} HP
              </span>
            </div>
            <div className="h-3 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-500 to-orange-400 transition-all duration-300"
                style={{ width: `${bossPct}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold mb-1 text-cyan-200">
              <span className="flex items-center gap-1">
                <Shield className="w-3.5 h-3.5" /> Your Shield
              </span>
              <span>
                {playerHp} / {playerMaxHp} HP
              </span>
            </div>
            <div className="h-3 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${playerPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Battle Action Card */}
      {currentQ && (
        <div className="card-surface p-5 sm:p-8 space-y-5">
          <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-relaxed">
            <MathText text={currentQ.prompt} />
          </div>

          {currentQ.questionType === 'MCQ' && (
            <div className="space-y-2.5">
              {currentQ.options.map((opt) => {
                let cls = 'border-slate-200 dark:border-slate-800 hover:border-rose-400';
                if (lastFeedback) {
                  if (opt.isCorrect) cls = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40';
                  else cls = 'border-slate-200 dark:border-slate-800 opacity-60';
                }
                return (
                  <button
                    key={opt.id}
                    disabled={Boolean(lastFeedback) || answerMut.isPending}
                    onClick={() => attackWithAnswer({ studentOptionId: opt.id })}
                    className={`w-full text-left p-3.5 rounded-2xl border-2 transition-all flex items-center gap-3 ${cls}`}
                  >
                    <span className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-slate-800 text-rose-700 dark:text-rose-300 font-extrabold text-xs flex items-center justify-center shrink-0">
                      {opt.label}
                    </span>
                    <div className="text-sm flex-1">
                      <MathText text={opt.text} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {currentQ.questionType === 'TRUE_FALSE' && (
            <div className="grid grid-cols-2 gap-3">
              {[true, false].map((val) => (
                <button
                  key={String(val)}
                  disabled={Boolean(lastFeedback) || answerMut.isPending}
                  onClick={() => attackWithAnswer({ studentBool: val })}
                  className="p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-800 hover:border-rose-400 font-extrabold text-sm"
                >
                  {val ? 'TRUE' : 'FALSE'}
                </button>
              ))}
            </div>
          )}

          {lastFeedback && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className={`p-4 rounded-2xl border space-y-2 ${
                lastFeedback.isCorrect
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800'
              }`}
            >
              <div className="flex items-center justify-between font-extrabold text-sm">
                <span className="flex items-center gap-2">
                  {lastFeedback.isCorrect ? (
                    <>
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      <span className="text-emerald-800 dark:text-emerald-300">CRITICAL HIT! -25 Boss HP</span>
                    </>
                  ) : (
                    <>
                      <Heart className="w-4 h-4 text-rose-600" />
                      <span className="text-rose-800 dark:text-rose-300">Boss Counterattack! -25 Shield HP</span>
                    </>
                  )}
                </span>
                {lastFeedback.xpAwarded > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold">
                    +{lastFeedback.xpAwarded} XP
                  </span>
                )}
              </div>
              <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                <MathText text={lastFeedback.explanation} />
              </div>
              <div className="flex justify-end pt-1">
                <button
                  onClick={nextStrike}
                  disabled={finishMut.isPending}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <span>
                    {playerHp <= 0 || bossHp <= 0 || currentIdx >= questions.length - 1
                      ? 'See Battle Outcome'
                      : 'Next Encounter'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}
        </div>
      )}
    </div>
  );
}
