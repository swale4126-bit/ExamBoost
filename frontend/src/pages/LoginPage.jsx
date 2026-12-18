import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Brain,
  GraduationCap,
  Lock,
  Phone,
  Rocket,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(identifier, password);
      navigate(user.role === 'ADMIN' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err.message || 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#0b1b4d] via-[#1739a8] to-[#2e5ef2]">
      <div className="w-full max-w-5xl rounded-3xl overflow-hidden shadow-2xl grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-slate-900">
        {/* Left Deep Royal-Blue Showcase (No personal photo) */}
        <div className="lg:col-span-6 p-7 sm:p-9 bg-gradient-to-br from-[#0c1d52] via-[#1738a3] to-[#2855e8] text-white flex flex-col justify-between relative overflow-hidden">
          <div>
            <Link to="/" className="inline-flex items-center gap-2.5 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center shadow-md">
                <GraduationCap className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="font-extrabold text-xl leading-none">ThinkPrep</div>
                <div className="text-[11px] text-blue-200">Think · Practice · Excel</div>
              </div>
            </Link>

            <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
              Don’t Just Memorize.
              <br />
              Understand. <span className="text-amber-300 underline decoration-amber-400">Think.</span> Succeed.
            </h1>
            <p className="mt-3 text-xs sm:text-sm text-blue-100 leading-relaxed">
              Prepare smarter for your university exams with conceptual questions, mock exams, and personalized
              practice.
            </p>

            <div className="mt-5 space-y-2.5 text-xs font-medium">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center">
                  <Brain className="w-4 h-4 text-cyan-300" />
                </span>
                <span>Conceptual Question Practice</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center">
                  <Trophy className="w-4 h-4 text-amber-300" />
                </span>
                <span>Realistic Mock Exams</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center">
                  <BarChart3 className="w-4 h-4 text-emerald-300" />
                </span>
                <span>Track Your Progress</span>
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <div className="flex items-center gap-4 p-4 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15">
              <div className="w-12 h-12 rounded-2xl bg-cyan-400/20 border border-cyan-300/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-6 h-6 text-cyan-300" />
              </div>
              <div className="text-xs">
                <div className="font-bold text-white">Ready for Conceptual Excellence</div>
                <div className="text-blue-200 mt-0.5">
                  Practice Logic & Critical Thinking across Topic, Inter-Topic, Inter-Chapter, and Mock Modes.
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-blue-100 pt-2 border-t border-white/15">
              <span className="flex items-center gap-1.5">
                <Rocket className="w-3.5 h-3.5 text-amber-300" /> 5 Freshman Courses
              </span>
              <span>282+ Logic Questions</span>
              <span>Study Smarter</span>
            </div>
          </div>
        </div>

        {/* Right Crisp White Form Panel */}
        <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center bg-white dark:bg-slate-900">
          <div className="mb-4">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </Link>
          </div>

          <div className="text-center mb-6">
            <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">Welcome Back!</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Sign in with your phone number or email to continue
            </p>
            <div className="w-14 h-1 rounded-full bg-gradient-to-r from-blue-600 to-violet-600 mx-auto mt-3" />
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <Phone className="w-4 h-4 text-blue-600 absolute left-3.5 top-3.5" />
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Phone Number or Email"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="relative">
              <Lock className="w-4 h-4 text-blue-600 absolute left-3.5 top-3.5" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-500/25 transition-all"
            >
              <span>{submitting ? 'Signing in...' : 'Login'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
            Don’t have an account?{' '}
            <Link to="/register" className="font-bold text-blue-600 dark:text-blue-400 hover:underline">
              Register Now →
            </Link>
          </div>

          <div className="mt-5 p-3 rounded-xl bg-slate-100/80 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <div className="font-semibold text-slate-700 dark:text-slate-200">Default Accounts:</div>
            <div>Student: <code>student@thinkprep.edu</code> / <code>Student@1234</code></div>
            <div>Admin: <code>admin@thinkprep.edu</code> / <code>Admin@1234</code></div>
          </div>
        </div>
      </div>
    </div>
  );
}
