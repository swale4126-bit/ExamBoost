import { useQuery } from '@tanstack/react-query';
import { Award, Crown, Flame, Lock, Sparkles, Trophy } from 'lucide-react';
import { apiFetch } from '../lib/api';

export default function RewardsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['gamification-profile'],
    queryFn: () => apiFetch('/analytics/gamification'),
  });

  if (isLoading) return <div className="h-96 card-surface animate-pulse" />;

  const user = data?.user;
  const achievements = data?.achievements || [];
  const recentXp = data?.recentXp || [];
  const leaderboard = data?.leaderboard || [];
  const pct = user ? Math.min(100, Math.round((user.xpIntoLevel / user.xpNeededForNextLevel) * 100)) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <Trophy className="w-6 h-6 text-amber-500" />
          <span>Rewards, Badges & Leaderboard</span>
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Earn XP for genuine conceptual mastery, improvement, and consistent daily streaks.
        </p>
      </div>

      {/* Level & Streak Banner */}
      <div className="card-surface p-6 bg-gradient-to-r from-indigo-600 to-violet-700 text-white border-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-200">Student Standing</div>
            <div className="text-3xl font-extrabold mt-1">
              Level {user?.level} · {user?.xp} XP
            </div>
            <div className="text-xs text-indigo-100 mt-1">
              {user?.xpNeededForNextLevel - user?.xpIntoLevel} XP to Level {(user?.level || 1) + 1}
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="p-3.5 rounded-2xl bg-white/10 text-center">
              <div className="text-xs text-indigo-100">Current Streak</div>
              <div className="text-2xl font-extrabold flex items-center justify-center gap-1">
                <Flame className="w-5 h-5 text-amber-300" /> {user?.currentStreak}d
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/10 text-center">
              <div className="text-xs text-indigo-100">Best Streak</div>
              <div className="text-2xl font-extrabold">{user?.longestStreak}d</div>
            </div>
          </div>
        </div>
        <div className="mt-4 h-2.5 rounded-full bg-white/20 overflow-hidden">
          <div className="h-full bg-amber-300 rounded-full transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* Achievements */}
      <section className="card-surface p-5">
        <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2 mb-4">
          <Award className="w-5 h-5 text-indigo-500" />
          <span>Achievement Badges ({achievements.filter((a) => a.earned).length}/{achievements.length})</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {achievements.map((ach) => (
            <div
              key={ach.id}
              className={`p-4 rounded-2xl border ${
                ach.earned
                  ? 'border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/20'
                  : 'border-slate-200 dark:border-slate-800 opacity-70'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 dark:text-white">{ach.name}</span>
                {ach.earned ? (
                  <Sparkles className="w-4 h-4 text-amber-500" />
                ) : (
                  <Lock className="w-4 h-4 text-slate-400" />
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{ach.description}</p>
              <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold">
                <span className="text-indigo-600 dark:text-indigo-400">+{ach.xpReward} XP</span>
                <span className="text-slate-500">
                  {ach.earned ? `Earned ${new Date(ach.earnedAt).toLocaleDateString()}` : 'Locked'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Leaderboard */}
        <section className="card-surface p-5">
          <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <Crown className="w-5 h-5 text-amber-500" />
            <span>Freshman Leaderboard</span>
          </h2>
          <div className="space-y-2">
            {leaderboard.map((row) => (
              <div
                key={row.id}
                className={`p-3 rounded-xl flex items-center justify-between text-sm ${
                  row.isCurrentUser
                    ? 'bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-700'
                    : 'bg-slate-50 dark:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 text-center font-extrabold text-slate-500">#{row.rank}</span>
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{row.fullName}</div>
                    <div className="text-[11px] text-slate-500">Level {row.level} · {row.currentStreak}d streak</div>
                  </div>
                </div>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">{row.xp} XP</span>
              </div>
            ))}
          </div>
        </section>

        {/* Recent XP Log */}
        <section className="card-surface p-5">
          <h2 className="font-bold text-base text-slate-900 dark:text-white mb-4">Recent XP Activity</h2>
          {recentXp.length === 0 ? (
            <p className="text-xs text-slate-500">Complete practice questions or daily challenges to earn XP.</p>
          ) : (
            <div className="space-y-2">
              {recentXp.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{tx.reason}</div>
                    <div className="text-slate-500">{new Date(tx.createdAt).toLocaleString()}</div>
                  </div>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">+{tx.amount} XP</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
