import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { MathText } from '../RichContent';

const OPTION_COLORS = [
  'border-blue-300 hover:border-blue-500 bg-blue-50/60 dark:bg-blue-950/30',
  'border-purple-300 hover:border-purple-500 bg-purple-50/60 dark:bg-purple-950/30',
  'border-teal-300 hover:border-teal-500 bg-teal-50/60 dark:bg-teal-950/30',
  'border-amber-300 hover:border-amber-500 bg-amber-50/60 dark:bg-amber-950/30',
];

export default function QuizRushGame({ session, onExit, onReplay }) {
  const queryClient = useQueryClient();
  const [attempt] = useState(session.attempt);
  const [questions, setQuestions] = useState(session.questions || []);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [correctTotal, setCorrectTotal] = useState(0);
  const [lastFeedback, setLastFeedback] = useState(null);
  const [completedData, setCompletedData] = useState(null);
  const [remainingSec, setRemainingSec] = useState(attempt.durationLimitSec || 180);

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

  useEffect(() => {
    if (completedData) return;
    const t = setInterval(() => {
      setRemainingSec((s) => {
        if (s <= 1) {
          clearInterval(t);
          finishMut.mutate();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [completedData]);

  const answerMut = useMutation({
    mutationFn: (payload) => apiFetch(`/games/${attempt.id}/answer`, { method: 'POST', body: payload }),
    onSuccess: (res) => {
      const ev = res.evaluation;
      setQuestions((prev) =>
        prev.map((q, i) => (i === currentIdx ? { ...q, isAnswered: true, isCorrect: ev.isCorrect, options: ev.options || q.options } : q))
      );

      // Accuracy matters most (+10 per accurate answer, modest +2 per consecutive streak; 0 for wrong answers)
      if (ev.isCorrect) {
        const nextStreak = streak + 1;
        const gained = 10 + (nextStreak >= 2 ? 2 : 0);
        setScore((s) => s + gained);
        setStreak(nextStreak);
        setBestStreak((b) => Math.max(b, nextStreak));
        setCorrectTotal((c) => c + 1);
      } else {
        setStreak(0);
      }

      setLastFeedback({
        isCorrect: ev.isCorrect,
        explanation: ev.explanation,
        correctedStatement: ev.correctedStatement,
        xpAwarded: res.xpAwarded || 0,
      });
    },
  });

  function pickAnswer(payload) {
    if (lastFeedback || answerMut.isPending || !currentQ) return;
    answerMut.mutate({ questionId: currentQ.questionId, responseTimeSec: 8, ...payload });
  }

  function advance() {
    setLastFeedback(null);
    if (currentIdx < questions.length - 1) {
      setCurrentIdx((i) => i + 1);
    } else {
      finishMut.mutate();
    }
  }

  if (completedData) {
    const accuracy = questions.length ? Math.round((correctTotal / questions.length) * 100) : 0;
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-2xl mx-auto card-surface overflow-hidden border-2 border-blue-500/40 shadow-xl"
      >
        <div className="p-7 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white text-center space-y-2">
          <Trophy className="w-14 h-14 text-amber-300 mx-auto" />
          <div className="text-xs font-extrabold uppercase tracking-wider text-cyan-200">Quiz Rush Complete!</div>
          <h2 className="text-3xl font-extrabold">{score} Points</h2>
          <p className="text-xs sm:text-sm text-blue-100">
            Accuracy-first rush: {correctTotal} of {questions.length} conceptual questions answered accurately.
          </p>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30">
              <div className="text-xs text-slate-500">Accuracy</div>
              <div className="text-2xl font-extrabold text-emerald-600">{accuracy}%</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-orange-50 dark:bg-orange-950/30">
              <div className="text-xs text-slate-500">Best Streak</div>
              <div className="text-2xl font-extrabold text-orange-500">{bestStreak}x</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30">
              <div className="text-xs text-slate-500">XP Reward</div>
              <div className="text-2xl font-extrabold text-indigo-600">
                +{completedData.xpAwarded ?? Math.max(10, correctTotal * 5)}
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
              Back to Game Arena
            </button>
            <button
              onClick={onReplay}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-extrabold"
            >
              Play Quiz Rush Again →
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');
  const progressPct = Math.round(((currentIdx + (lastFeedback ? 1 : 0)) / Math.max(1, questions.length)) * 100);

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Arcade Scoreboard Header */}
      <div className="rounded-3xl bg-gradient-to-r from-blue-700 via-indigo-700 to-violet-700 text-white p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button onClick={onExit} className="p-2 rounded-xl bg-white/10 hover:bg-white/20">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="text-xs font-bold uppercase text-cyan-200 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-amber-300" /> Quiz Rush
              </div>
              <div className="font-extrabold text-base sm:text-lg">
                Question {currentIdx + 1} / {questions.length}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-3.5 py-2 rounded-2xl bg-white/10 text-center">
              <div className="text-[10px] uppercase text-blue-200 font-bold">Score</div>
              <div className="text-lg font-extrabold text-amber-300">{score}</div>
            </div>
            <div className="px-3.5 py-2 rounded-2xl bg-white/10 text-center">
              <div className="text-[10px] uppercase text-blue-200 font-bold">Streak</div>
              <div className="text-lg font-extrabold text-orange-300 flex items-center gap-1">
                <Flame className="w-4 h-4 fill-orange-400" /> {streak}x
              </div>
            </div>
            <div className="px-4 py-2 rounded-2xl bg-slate-950/50 border border-white/20 text-center">
              <div className="text-[10px] uppercase text-cyan-200 font-bold flex items-center gap-1 justify-center">
                <Clock className="w-3 h-3" /> Timer
              </div>
              <div className={`font-mono text-xl font-extrabold ${remainingSec <= 30 ? 'text-rose-300 animate-pulse' : 'text-white'}`}>
                {mm}:{ss}
              </div>
            </div>
          </div>
        </div>

        <div className="h-2.5 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-cyan-300 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Question Card */}
      {currentQ && (
        <div className="card-surface p-5 sm:p-8 space-y-5">
          <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-relaxed">
            <MathText text={currentQ.prompt} />
          </div>

          {currentQ.questionType === 'MCQ' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentQ.options.map((opt, idx) => {
                let cls = OPTION_COLORS[idx % OPTION_COLORS.length];
                if (lastFeedback) {
                  if (opt.isCorrect) cls = 'border-emerald-500 bg-emerald-100 dark:bg-emerald-950/60 ring-2 ring-emerald-500';
                  else cls = 'border-slate-200 dark:border-slate-800 opacity-60';
                }
                return (
                  <button
                    key={opt.id}
                    disabled={Boolean(lastFeedback) || answerMut.isPending}
                    onClick={() => pickAnswer({ studentOptionId: opt.id })}
                    className={`p-4 rounded-2xl border-2 text-left transition-all flex items-start gap-3 ${cls}`}
                  >
                    <span className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 font-extrabold text-xs flex items-center justify-center shrink-0 shadow-sm">
                      {opt.label}
                    </span>
                    <div className="text-sm font-medium">
                      <MathText text={opt.text} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {currentQ.questionType === 'TRUE_FALSE' && (
            <div className="grid grid-cols-2 gap-4">
              {[true, false].map((val, idx) => {
                let cls = OPTION_COLORS[idx];
                if (lastFeedback) {
                  cls = 'border-slate-200 dark:border-slate-800';
                }
                return (
                  <button
                    key={String(val)}
                    disabled={Boolean(lastFeedback) || answerMut.isPending}
                    onClick={() => pickAnswer({ studentBool: val })}
                    className={`p-5 rounded-2xl border-2 font-extrabold text-base transition-all ${cls}`}
                  >
                    {val ? 'TRUE' : 'FALSE'}
                  </button>
                );
              })}
            </div>
          )}

          {lastFeedback && (
            <div
              className={`p-4 rounded-2xl border space-y-2 ${
                lastFeedback.isCorrect
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm flex items-center gap-1.5">
                  {lastFeedback.isCorrect ? (
                    <>
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      <span className="text-emerald-800 dark:text-emerald-300">
                        Spot On! (+{streak >= 2 ? '12' : '10'} pts)
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-5 h-5 text-rose-600" />
                      <span className="text-rose-800 dark:text-rose-300">Not Quite — Review Explanation</span>
                    </>
                  )}
                </span>
                {lastFeedback.xpAwarded > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-xs font-bold">
                    +{lastFeedback.xpAwarded} XP
                  </span>
                )}
              </div>
              <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                <MathText text={lastFeedback.explanation} />
              </div>
              <div className="flex justify-end pt-1">
                <button
                  onClick={advance}
                  disabled={finishMut.isPending}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <span>{currentIdx < questions.length - 1 ? 'Next Question' : 'See Final Score'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
