import { BookOpen, Brain, Cpu, Globe, HeartHandshake, TrendingUp } from 'lucide-react';

export function getCourseStyle(course, idx = 0) {
  const code = (course?.code || '').toUpperCase();
  const color = (course?.color || '').toLowerCase();

  if (code.includes('LOGIC') || color === 'indigo' || color === 'blue') {
    return {
      Icon: Brain,
      gradient: 'from-blue-600 via-blue-700 to-indigo-700',
      softBg: 'bg-blue-50 dark:bg-blue-950/40',
      border: 'border-blue-200 dark:border-blue-800',
      iconColor: 'text-blue-600 dark:text-blue-400',
      btnBg: 'bg-blue-600',
      tagline: 'Think Clearly',
    };
  }
  if (code.includes('EMTE') || color === 'cyan' || color === 'purple') {
    return {
      Icon: Cpu,
      gradient: 'from-violet-600 via-purple-600 to-indigo-700',
      softBg: 'bg-violet-50 dark:bg-violet-950/40',
      border: 'border-violet-200 dark:border-violet-800',
      iconColor: 'text-violet-600 dark:text-violet-400',
      btnBg: 'bg-violet-600',
      tagline: 'Stay Ahead',
    };
  }
  if (code.includes('GEOG') || color === 'emerald') {
    return {
      Icon: Globe,
      gradient: 'from-emerald-500 via-teal-600 to-emerald-700',
      softBg: 'bg-emerald-50 dark:bg-emerald-950/40',
      border: 'border-emerald-200 dark:border-emerald-800',
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      btnBg: 'bg-emerald-600',
      tagline: 'Explore Our World',
    };
  }
  if (code.includes('ECON') || color === 'amber') {
    return {
      Icon: TrendingUp,
      gradient: 'from-amber-400 via-orange-500 to-amber-600',
      softBg: 'bg-amber-50 dark:bg-amber-950/40',
      border: 'border-amber-200 dark:border-amber-800',
      iconColor: 'text-amber-600 dark:text-amber-400',
      btnBg: 'bg-amber-500',
      tagline: 'Understand Markets',
    };
  }
  if (code.includes('PSYC') || color === 'rose') {
    return {
      Icon: HeartHandshake,
      gradient: 'from-purple-500 via-fuchsia-600 to-violet-700',
      softBg: 'bg-fuchsia-50 dark:bg-fuchsia-950/40',
      border: 'border-fuchsia-200 dark:border-fuchsia-800',
      iconColor: 'text-fuchsia-600 dark:text-fuchsia-400',
      btnBg: 'bg-fuchsia-600',
      tagline: 'Know the Mind',
    };
  }

  const fallbacks = [
    {
      Icon: BookOpen,
      gradient: 'from-indigo-600 to-blue-700',
      softBg: 'bg-indigo-50 dark:bg-indigo-950/40',
      border: 'border-indigo-200 dark:border-indigo-800',
      iconColor: 'text-indigo-600 dark:text-indigo-400',
      btnBg: 'bg-indigo-600',
      tagline: 'Master Concepts',
    },
    {
      Icon: Cpu,
      gradient: 'from-cyan-600 to-blue-700',
      softBg: 'bg-cyan-50 dark:bg-cyan-950/40',
      border: 'border-cyan-200 dark:border-cyan-800',
      iconColor: 'text-cyan-600 dark:text-cyan-400',
      btnBg: 'bg-cyan-600',
      tagline: 'Apply Ideas',
    },
  ];
  return fallbacks[idx % fallbacks.length];
}

export function CircularRing({ value = 0, size = 96, stroke = 9, label = 'Complete', subLabel = null }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          className="fill-none stroke-slate-200/80 dark:stroke-slate-700/80"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="fill-none stroke-emerald-500 transition-all duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg font-extrabold leading-none">{Math.round(clamped)}%</span>
        {label && <span className="text-[10px] opacity-80 mt-0.5">{label}</span>}
        {subLabel && <span className="text-[9px] opacity-70">{subLabel}</span>}
      </div>
    </div>
  );
}
