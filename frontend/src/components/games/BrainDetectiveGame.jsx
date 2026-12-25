import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  FileSearch,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Unlock,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { MathText } from '../RichContent';

export default function BrainDetectiveGame({ session, onExit, onReplay }) {
  const queryClient = useQueryClient();
  const [attempt, setAttempt] = useState(session.attempt);
  const [questions, setQuestions] = useState(session.questions || []);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState(null);
  const [selectedBool, setSelectedBool] = useState(null);
  const [unlockedClues, setUnlockedClues] = useState(session.attempt?.metadata?.unlockedClues || []);
  const [lastFeedback, setLastFeedback] = useState(null);
  const [completedData, setCompletedData] = useState(null);

  const currentQ = questions[currentIdx];
  const isFinalMystery = currentIdx === questions.length - 1;

  const answerMut = useMutation({
    mutationFn: (payload) => apiFetch(`/games/${attempt.id}/answer`, { method: 'POST', body: payload }),
    onSuccess: (res) => {
      const ev = res.evaluation;
      setQuestions((prev) =>
        prev.map((q, i) =>
          i === currentIdx
            ? {
                ...q,
                isAnswered: true,
                isCorrect: ev.isCorrect,
                explanation: ev.explanation,
                correctedStatement: ev.correctedStatement,
                options: ev.options || q.options,
              }
            : q
        )
      );
      if (res.unlockedClues) setUnlockedClues(res.unlockedClues);
      setLastFeedback({
        isCorrect: ev.isCorrect,
        explanation: ev.explanation,
        correctedStatement: ev.correctedStatement,
        xpAwarded: res.xpAwarded || 0,
      });
    },
  });

  const finishMut = useMutation({
    mutationFn: () => apiFetch(`/games/${attempt.id}/finish`, { method: 'POST' }),
    onSuccess: (res) => {
      setCompletedData(res);
      queryClient.invalidateQueries({ queryKey: ['gamification-profile'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-overview'] });
      queryClient.invalidateQueries({ queryKey: ['game-catalog'] });
    },
  });

  function submitClueAnswer() {
    if (!currentQ || answerMut.isPending) return;
    const payload = { questionId: currentQ.questionId, responseTimeSec: 15 };
    if (currentQ.questionType === 'MCQ') {
      if (!selectedOpt) return;
      payload.studentOptionId = selectedOpt;
    } else if (currentQ.questionType === 'TRUE_FALSE') {
      if (typeof selectedBool !== 'boolean') return;
      payload.studentBool = selectedBool;
    }
    answerMut.mutate(payload);
  }

  function nextStage() {
    setLastFeedback(null);
    setSelectedOpt(null);
    setSelectedBool(null);
    if (currentIdx < questions.length - 1) {
      setCurrentIdx((i) => i + 1);
    } else {
      finishMut.mutate();
    }
  }

  // COMPLETION SCREEN
  if (completedData) {
    const resAttempt = completedData.attempt || completedData;
    const pct = Math.round(resAttempt.percentage ?? 0);
    const solved = pct >= 60;
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-3xl mx-auto card-surface overflow-hidden border-2 border-amber-400/50 shadow-xl"
      >
        <div className="p-6 sm:p-8 bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 text-white text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center mx-auto">
            {solved ? <ShieldCheck className="w-9 h-9 text-amber-300" /> : <FileSearch className="w-9 h-9 text-amber-300" />}
          </div>
          <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
            {solved ? 'Case Mystery Solved!' : 'Investigation Closed — Review Clues'}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold">{attempt.metadata?.caseTitle || attempt.title}</h2>
          <p className="text-xs sm:text-sm text-amber-100/90 max-w-lg mx-auto">
            You uncovered {unlockedClues.length} evidence clue(s) with {pct}% investigation accuracy.
          </p>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30">
              <div className="text-xs text-slate-500">Accuracy</div>
              <div className="text-2xl font-extrabold text-amber-600">{pct}%</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30">
              <div className="text-xs text-slate-500">Clues Unlocked</div>
              <div className="text-2xl font-extrabold text-emerald-600">
                {unlockedClues.length}/{questions.length}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30">
              <div className="text-xs text-slate-500">XP Earned</div>
              <div className="text-2xl font-extrabold text-indigo-600">
                +{completedData.xpAwarded ?? resAttempt.xpEarned ?? 20}
              </div>
            </div>
          </div>

          {completedData.newAchievements?.length > 0 && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/40 dark:to-orange-950/40 border border-amber-300/60 flex items-center gap-3">
              <Award className="w-6 h-6 text-amber-600 shrink-0" />
              <div className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
                Achievement Unlocked: {completedData.newAchievements.map((a) => a.name).join(', ')}!
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3 justify-center pt-2">
            <button
              onClick={onExit}
              className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold"
            >
              Back to Game Arena
            </button>
            <button
              onClick={onReplay}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs sm:text-sm font-extrabold"
            >
              Investigate New Case →
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  const progressPct = Math.round(((currentIdx + (lastFeedback ? 1 : 0)) / Math.max(1, questions.length)) * 100);

  return (
    <div className="space-y-5">
      {/* Detective Case Header */}
      <div className="rounded-3xl bg-gradient-to-r from-[#1f1638] via-[#2b1f4d] to-[#3f2863] text-white p-5 sm:p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button onClick={onExit} className="p-2 rounded-xl bg-white/10 hover:bg-white/20" title="Exit Case">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                <Search className="w-3.5 h-3.5" /> Brain Detective Investigation
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold">{attempt.metadata?.caseTitle || attempt.title}</h2>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
              Stage {currentIdx + 1} of {questions.length}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-amber-400/20 text-amber-300 border border-amber-300/30 inline-flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" /> {unlockedClues.length} Clues
            </span>
          </div>
        </div>

        <p className="text-xs text-purple-100/90 mt-3 max-w-3xl">{attempt.metadata?.caseBrief}</p>

        <div className="mt-4">
          <div className="flex justify-between text-[11px] font-bold text-amber-200 mb-1">
            <span>Investigation Progress</span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Split: Inquiry Question (8 cols) + Evidence Board (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 card-surface p-5 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                isFinalMystery
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950'
                  : 'bg-purple-100 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300'
              }`}
            >
              {isFinalMystery ? 'FINAL MYSTERY CHALLENGE' : `CLUE INQUIRY #${currentIdx + 1}`}
            </span>
            <span className="text-xs font-bold text-slate-500">{currentQ?.cognitiveLevel}</span>
          </div>

          {currentQ && (
            <>
              <div className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-relaxed">
                <MathText text={currentQ.prompt} />
              </div>

              {currentQ.questionType === 'MCQ' && (
                <div className="space-y-2.5">
                  {currentQ.options.map((opt) => {
                    const chosen = selectedOpt === opt.id;
                    let cls = 'border-slate-200 dark:border-slate-800 hover:border-purple-400';
                    if (lastFeedback) {
                      if (opt.isCorrect) cls = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40';
                      else if (chosen) cls = 'border-rose-500 bg-rose-50 dark:bg-rose-950/40';
                    } else if (chosen) {
                      cls = 'border-purple-600 bg-purple-50 dark:bg-purple-950/40 ring-1 ring-purple-500';
                    }
                    return (
                      <button
                        key={opt.id}
                        disabled={Boolean(lastFeedback)}
                        onClick={() => setSelectedOpt(opt.id)}
                        className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-center gap-3 ${cls}`}
                      >
                        <span className="w-8 h-8 rounded-full bg-purple-100 dark:bg-slate-800 text-purple-700 dark:text-purple-300 font-extrabold text-xs flex items-center justify-center shrink-0">
                          {opt.label}
                        </span>
                        <div className="flex-1 text-sm">
                          <MathText text={opt.text} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {currentQ.questionType === 'TRUE_FALSE' && (
                <div className="grid grid-cols-2 gap-3">
                  {[true, false].map((val) => {
                    const chosen = selectedBool === val;
                    let cls = 'border-slate-200 dark:border-slate-800';
                    if (chosen && !lastFeedback) cls = 'border-purple-600 bg-purple-50 dark:bg-purple-950/40';
                    if (lastFeedback && chosen) {
                      cls = lastFeedback.isCorrect
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
                        : 'border-rose-500 bg-rose-50 dark:bg-rose-950/40';
                    }
                    return (
                      <button
                        key={String(val)}
                        disabled={Boolean(lastFeedback)}
                        onClick={() => setSelectedBool(val)}
                        className={`p-4 rounded-2xl border font-extrabold text-sm ${cls}`}
                      >
                        {val ? 'True' : 'False'}
                      </button>
                    );
                  })}
                </div>
              )}

              <AnimatePresence>
                {lastFeedback && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-4 rounded-2xl border space-y-2 ${
                      lastFeedback.isCorrect
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800'
                        : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-extrabold text-sm">
                        {lastFeedback.isCorrect ? (
                          <>
                            <Unlock className="w-4 h-4 text-emerald-600" />
                            <span className="text-emerald-800 dark:text-emerald-300">Clue Unlocked!</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 text-rose-600" />
                            <span className="text-rose-800 dark:text-rose-300">False Lead — Clue Missed</span>
                          </>
                        )}
                      </div>
                      {lastFeedback.xpAwarded > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold">
                          +{lastFeedback.xpAwarded} XP
                        </span>
                      )}
                    </div>
                    <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      <MathText text={lastFeedback.explanation} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex justify-end pt-2">
                {!lastFeedback ? (
                  <button
                    onClick={submitClueAnswer}
                    disabled={
                      answerMut.isPending ||
                      (currentQ.questionType === 'MCQ' && !selectedOpt) ||
                      (currentQ.questionType === 'TRUE_FALSE' && typeof selectedBool !== 'boolean')
                    }
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 disabled:opacity-40 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 shadow-md"
                  >
                    <Search className="w-4 h-4" />
                    <span>{answerMut.isPending ? 'Analyzing...' : isFinalMystery ? 'Solve Mystery' : 'Unlock Clue'}</span>
                  </button>
                ) : (
                  <button
                    onClick={nextStage}
                    disabled={finishMut.isPending}
                    className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm inline-flex items-center gap-2"
                  >
                    <span>{isFinalMystery ? 'View Case Verdict →' : 'Next Evidence Stage'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Detective Evidence Board */}
        <aside className="lg:col-span-4 card-surface p-5 space-y-3 bg-gradient-to-b from-amber-50/40 to-white dark:from-slate-900 dark:to-slate-900">
          <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>Evidence Clue Board</span>
          </h3>
          <div className="space-y-2.5">
            {questions.map((_, idx) => {
              const clue = unlockedClues[idx];
              return (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border text-xs ${
                    clue
                      ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                      : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-400'
                  }`}
                >
                  {clue ? (
                    <div className="space-y-1">
                      <div className="font-extrabold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Clue #{clue.clueNumber} Verified
                      </div>
                      <p className="text-slate-700 dark:text-slate-200 line-clamp-3 leading-relaxed">
                        {clue.summary}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Evidence Clue #{idx + 1} (Locked)</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
