import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Brain,
  GraduationCap,
  Lock,
  Phone,
  Sparkles,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [contextData, setContextData] = useState({ universities: [], academicYears: [] });
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    sex: 'Male',
    phoneNumber: '',
    password: '',
    universityId: '',
    departmentId: '',
    academicYearId: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch('/auth/academic-context')
      .then((data) => {
        setContextData(data);
        const firstUni = data.universities?.[0];
        const firstYear = data.academicYears?.[0];
        setForm((f) => ({
          ...f,
          universityId: firstUni?.id || '',
          departmentId: firstUni?.departments?.[0]?.id || '',
          academicYearId: firstYear?.id || '',
        }));
      })
      .catch(() => {});
  }, []);

  const selectedUni = contextData.universities.find((u) => u.id === form.universityId);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register(form);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#0b1b4d] via-[#1739a8] to-[#2e5ef2]">
      <div className="w-full max-w-5xl rounded-3xl overflow-hidden shadow-2xl grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-slate-900">
        {/* Left Deep Royal-Blue Showcase (Conceptual visual — no personal photo) */}
        <div className="lg:col-span-6 p-7 sm:p-9 bg-gradient-to-br from-[#0c1d52] via-[#1738a3] to-[#2855e8] text-white flex flex-col justify-between">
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
              Start Your Conceptual
              <br />
              <span className="text-amber-300">Examination</span> Journey.
            </h1>
            <p className="mt-3 text-xs sm:text-sm text-blue-100 leading-relaxed">
              Create your student account with your name and phone number to track topic mastery, unlock Game Arena
              challenges, and measure exam readiness.
            </p>

            <div className="mt-5 space-y-2.5 text-xs font-medium">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center">
                  <Brain className="w-4 h-4 text-cyan-300" />
                </span>
                <span>282+ Logic & Critical Thinking Questions</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center">
                  <Trophy className="w-4 h-4 text-amber-300" />
                </span>
                <span>XP, Badges, Daily Brain Challenges & Streaks</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center">
                  <BarChart3 className="w-4 h-4 text-emerald-300" />
                </span>
                <span>Weak-Topic Detection & Recommendations</span>
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-4 p-4 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15">
            <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 text-amber-300" />
            </div>
            <div className="text-xs">
              <div className="font-bold text-white">Built for Freshman Success</div>
              <div className="text-blue-200 mt-0.5">
                Every score, chart, and recommendation comes strictly from your real practice attempts.
              </div>
            </div>
          </div>
        </div>

        {/* Right Crisp Registration Panel */}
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

          <div className="text-center mb-5">
            <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">Create Student Account</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Enter your details to start practicing right away
            </p>
            <div className="w-14 h-1 rounded-full bg-gradient-to-r from-blue-600 to-violet-600 mx-auto mt-3" />
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="relative">
                <User className="w-4 h-4 text-blue-600 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  placeholder="First Name *"
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="relative">
                <User className="w-4 h-4 text-blue-600 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  placeholder="Last Name *"
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="relative">
                <Users className="w-4 h-4 text-blue-600 absolute left-3.5 top-3" />
                <select
                  required
                  value={form.sex}
                  onChange={(e) => setForm({ ...form, sex: e.target.value })}
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Male">Sex: Male</option>
                  <option value="Female">Sex: Female</option>
                </select>
              </div>

              <div className="relative">
                <Phone className="w-4 h-4 text-blue-600 absolute left-3.5 top-3" />
                <input
                  type="tel"
                  required
                  minLength={7}
                  value={form.phoneNumber}
                  onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                  placeholder="Phone Number *"
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="relative">
              <Lock className="w-4 h-4 text-blue-600 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Password (min 6 characters) *"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {contextData.universities.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={form.universityId}
                  onChange={(e) => {
                    const u = contextData.universities.find((x) => x.id === e.target.value);
                    setForm({
                      ...form,
                      universityId: e.target.value,
                      departmentId: u?.departments?.[0]?.id || '',
                    });
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                >
                  {contextData.universities.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
                <select
                  value={form.departmentId}
                  onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                >
                  {(selectedUni?.departments || []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-500/25"
            >
              <span>{submitting ? 'Creating account...' : 'Create Student Account'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-5 text-center text-sm text-slate-600 dark:text-slate-400">
            Already have an account?{' '}
            <Link to="/login" className="font-bold text-blue-600 dark:text-blue-400 hover:underline">
              Sign in →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
