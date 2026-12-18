import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  GraduationCap,
  Lightbulb,
  Moon,
  PlayCircle,
  Rocket,
  Sparkles,
  Sun,
  Target,
  Trophy,
  User,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getCourseStyle } from '../components/CourseVisuals';

export default function LandingPage() {
  const { user } = useAuth();
  const { dark, toggleTheme } = useTheme();

  const { data } = useQuery({
    queryKey: ['public-courses'],
    queryFn: () => apiFetch('/courses/public'),
  });

  const courses = data?.courses || [];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Hero + Navbar */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#0b1b4d] via-[#15359e] to-[#2856eb] text-white">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-cyan-400/15 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 w-80 h-80 rounded-full bg-indigo-400/15 blur-3xl pointer-events-none" />

        {/* Navbar — Single Auth Button (Sign In) */}
        <header className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center shadow-lg shadow-blue-950/40">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="text-xl font-extrabold tracking-tight leading-none">ThinkPrep</div>
              <div className="text-[11px] text-blue-200 font-medium">ExaBoost Freshman</div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-2 bg-white/10 backdrop-blur-md px-2 py-1.5 rounded-full border border-white/15 text-sm font-medium">
            <a href="#top" className="px-4 py-1.5 rounded-full bg-blue-600/90 text-white shadow-sm">
              Home
            </a>
            <a href="#features" className="px-4 py-1.5 rounded-full text-blue-100 hover:text-white transition-colors">
              Features
            </a>
            <a href="#courses" className="px-4 py-1.5 rounded-full text-blue-100 hover:text-white transition-colors">
              Courses
            </a>
            <a href="#about" className="px-4 py-1.5 rounded-full text-blue-100 hover:text-white transition-colors">
              About
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 transition-colors"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-blue-100" />}
            </button>
            {user ? (
              <Link
                to={user.role === 'ADMIN' ? '/admin' : '/dashboard'}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-bold text-sm inline-flex items-center gap-2 shadow-lg shadow-amber-500/25"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <Link
                to="/login"
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-bold text-sm inline-flex items-center gap-2 shadow-lg shadow-amber-500/25 transition-all"
              >
                <User className="w-4 h-4" />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </header>

        {/* Hero Content (Conceptual Examination Visual — NO personal photo) */}
        <section id="top" className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-16 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <h1 className="text-4xl sm:text-5xl lg:text-[52px] font-extrabold tracking-tight leading-[1.12]">
                Don’t Just Memorize.
                <br />
                Understand. <span className="text-amber-300 underline decoration-amber-400/70 underline-offset-8">Think.</span> Succeed.
              </h1>
              <p className="text-blue-100 text-base sm:text-lg max-w-xl leading-relaxed">
                Prepare smarter for your university freshman examinations with conceptual MCQ, True/False, and
                short-answer questions, realistic timed mock exams, detailed explanations, and personalized weak-topic
                recommendations.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <a
                  href="#courses"
                  className="px-6 py-3.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 shadow-xl shadow-amber-500/25 transition-transform hover:-translate-y-0.5"
                >
                  <Rocket className="w-4 h-4" />
                  <span>Explore Courses</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="#features"
                  className="px-6 py-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>Explore Features</span>
                </a>
              </div>
            </div>

            {/* Right Conceptual Preview Card */}
            <div className="lg:col-span-6 relative flex justify-center">
              <div className="w-full max-w-md rounded-3xl p-6 bg-white/10 backdrop-blur-md border border-white/20 shadow-2xl space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center shadow-md">
                      <Brain className="w-7 h-7 text-white" />
                    </div>
                    <div>
                      <div className="font-extrabold text-sm">Conceptual Practice Engine</div>
                      <div className="text-xs text-blue-200">Logic · Critical Thinking · Analysis</div>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold">
                    282+ Qs
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-white text-slate-900 space-y-2.5 shadow-lg">
                  <div className="flex items-center justify-between text-[11px] font-bold text-blue-600">
                    <span>SAMPLE CONCEPTUAL MODE</span>
                    <span className="text-emerald-600">Immediate Feedback</span>
                  </div>
                  <div className="text-xs font-bold text-slate-800 leading-snug">
                    Why does ThinkPrep explain every incorrect option?
                  </div>
                  <div className="space-y-1.5 text-[11px]">
                    <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>To eliminate conceptual misconceptions, not just memorize keys</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                  <div className="p-3 rounded-2xl bg-white/10 border border-white/15">
                    <div className="font-extrabold text-base text-amber-300">6</div>
                    <div className="text-[11px] text-blue-100">Exam Modes</div>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/10 border border-white/15">
                    <div className="font-extrabold text-base text-cyan-300">5</div>
                    <div className="text-[11px] text-blue-100">Arena Games</div>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/10 border border-white/15">
                    <div className="font-extrabold text-base text-emerald-300">100%</div>
                    <div className="text-[11px] text-blue-100">Real Analytics</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Prepare Across Your Courses */}
      <section id="courses" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex items-center justify-center gap-4 mb-8">
          <div className="h-px w-16 bg-gradient-to-r from-transparent to-slate-300 dark:to-slate-700" />
          <h2 className="text-2xl sm:text-3xl font-extrabold text-center text-slate-900 dark:text-white">
            Prepare Across Your Courses
          </h2>
          <div className="h-px w-16 bg-gradient-to-l from-transparent to-slate-300 dark:to-slate-700" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {courses.map((course, idx) => {
            const style = getCourseStyle(course, idx);
            const Icon = style.Icon;
            const qCount = course._count?.questions || 0;
            return (
              <Link
                key={course.id}
                to={user ? `/courses?courseId=${course.id}` : '/login'}
                className={`group rounded-2xl p-5 bg-white dark:bg-slate-900 border ${style.border} shadow-sm hover:shadow-lg transition-all flex flex-col items-center text-center justify-between`}
              >
                <div className="flex flex-col items-center">
                  <div className={`w-14 h-14 rounded-2xl ${style.softBg} flex items-center justify-center mb-3.5 group-hover:scale-105 transition-transform`}>
                    <Icon className={`w-7 h-7 ${style.iconColor}`} />
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                    {course.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {qCount > 0 ? `${qCount} Questions Ready` : style.tagline}
                  </p>
                </div>
                <span className={`mt-4 w-8 h-8 rounded-full ${style.btnBg} text-white flex items-center justify-center shadow-sm group-hover:translate-x-0.5 transition-transform`}>
                  <ArrowRight className="w-4 h-4" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Why ThinkPrep? */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14">
        <div className="flex items-center justify-center gap-4 mb-8">
          <div className="h-px w-16 bg-gradient-to-r from-transparent to-slate-300 dark:to-slate-700" />
          <h2 className="text-2xl sm:text-3xl font-extrabold text-center text-slate-900 dark:text-white">
            Why ThinkPrep?
          </h2>
          <div className="h-px w-16 bg-gradient-to-l from-transparent to-slate-300 dark:to-slate-700" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: Target,
              color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50',
              title: 'Conceptual Question Practice',
              desc: 'Go beyond memorization with inter-topic & cross-chapter reasoning questions.',
            },
            {
              icon: ClipboardCheck,
              color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/50',
              title: 'Realistic Mock Examinations',
              desc: 'Timed midterm & final simulations with hidden answers until submission.',
            },
            {
              icon: Lightbulb,
              color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50',
              title: 'Detailed Answer Explanations',
              desc: 'Learn why every distractor is wrong and study model marking guides.',
            },
            {
              icon: BarChart3,
              color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50',
              title: 'Personalized Tracking',
              desc: 'Spot weak topics automatically and calculate course exam readiness.',
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-2xl p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm text-center flex flex-col items-center"
              >
                <div className={`w-12 h-12 rounded-2xl ${f.color} flex items-center justify-center mb-3.5`}>
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">{f.title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14">
        <div className="flex items-center justify-center gap-4 mb-8">
          <div className="h-px w-16 bg-gradient-to-r from-transparent to-slate-300 dark:to-slate-700" />
          <h2 className="text-2xl sm:text-3xl font-extrabold text-center text-slate-900 dark:text-white">
            How It Works
          </h2>
          <div className="h-px w-16 bg-gradient-to-l from-transparent to-slate-300 dark:to-slate-700" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            { num: 1, icon: BookOpen, title: 'Choose Your Course', desc: 'Pick your course, chapter, topic, or cross-chapter exam mode.' },
            { num: 2, icon: Award, title: 'Practice and Challenge Yourself', desc: 'Answer MCQs, True/False, and Short Answers or play in Game Arena.' },
            { num: 3, icon: BarChart3, title: 'Track Your Progress and Improve', desc: 'Review weak topics, explanations, and readiness indicators.' },
          ].map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Icon className="w-6 h-6" />
                </div>
                <div>
                  <div className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] font-bold mb-1">
                    {step.num}
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">{step.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ABOUT SECTION: 1. About ThinkPrep + 2. Meet the Founder (ONLY place using user's photo) */}
      <section id="about" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="flex items-center justify-center gap-4 mb-8">
          <div className="h-px w-16 bg-gradient-to-r from-transparent to-slate-300 dark:to-slate-700" />
          <h2 className="text-2xl sm:text-3xl font-extrabold text-center text-slate-900 dark:text-white">
            About ThinkPrep
          </h2>
          <div className="h-px w-16 bg-gradient-to-l from-transparent to-slate-300 dark:to-slate-700" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* 1. About ThinkPrep (Mission & Vision) */}
          <div className="lg:col-span-6 card-surface p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-bold mb-3">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Our Purpose</span>
              </div>
              <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Moving Beyond Memorization
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                ThinkPrep empowers university freshman students to succeed through conceptual practice, critical
                thinking, realistic timed examinations, and transparent performance tracking.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                <div className="flex items-center gap-2 text-xs font-extrabold text-blue-600 dark:text-blue-400 mb-1">
                  <Target className="w-4 h-4" />
                  <span>Our Mission</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Replace passive cramming with structured conceptual questions, clear explanations, and weak-topic
                  guidance.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-600 dark:text-indigo-400 mb-1">
                  <Compass className="w-4 h-4" />
                  <span>Our Vision</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Help every freshman student enter university exams with genuine understanding and measurable
                  readiness.
                </p>
              </div>
            </div>
          </div>

          {/* 2. Meet the Founder (Exclusive location of Wale Solomon's photo) */}
          <div className="lg:col-span-6 rounded-2xl p-6 sm:p-8 bg-gradient-to-br from-[#0b1b4d] via-[#14308a] to-[#234dd4] text-white shadow-xl flex flex-col sm:flex-row items-center gap-6">
            <div className="shrink-0">
              <div className="w-36 h-36 sm:w-40 sm:h-40 rounded-3xl overflow-hidden border-4 border-amber-300/70 shadow-2xl">
                <img
                  src="/images/student-photo.jpg"
                  alt="Wale Solomon — Founder & Full-Stack Developer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>
            <div className="text-center sm:text-left space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Meet the Founder
              </div>
              <h3 className="text-2xl font-extrabold leading-tight">Wale Solomon</h3>
              <div className="text-xs font-semibold text-cyan-200">
                Founder &amp; Full-Stack Developer
              </div>
              <p className="text-sm text-blue-100 leading-relaxed pt-1">
                “I created ThinkPrep to help university students develop deeper conceptual understanding, think
                critically, and prepare confidently for their examinations.”
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14">
        <div className="rounded-3xl bg-gradient-to-r from-[#0c1d52] via-[#1a3da8] to-[#2d5bf0] text-white p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-xl">
          <div className="flex items-center gap-5">
            <div className="w-14 h-14 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Trophy className="w-8 h-8 text-amber-300" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold">
                Your Next Exam Starts With <span className="text-amber-300">Better Preparation.</span>
              </h2>
              <p className="text-xs sm:text-sm text-blue-100 mt-1">
                Sign in or create your student account to start mastering Logic &amp; Critical Thinking.
              </p>
            </div>
          </div>
          <Link
            to={user ? '/dashboard' : '/login'}
            className="px-6 py-3 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 shrink-0 shadow-lg"
          >
            <span>{user ? 'Go to Dashboard' : 'Sign In to Start'}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#09153c] text-blue-200 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 font-bold text-white text-sm">
            <GraduationCap className="w-5 h-5 text-cyan-400" />
            <span>ThinkPrep · Think · Practice · Excel</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#top" className="hover:text-white">Home</a>
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#courses" className="hover:text-white">Courses</a>
            <a href="#about" className="hover:text-white">About</a>
            <Link to="/login" className="hover:text-white">Sign In</Link>
          </div>
          <div className="text-blue-300/80">© 2026 ThinkPrep / ExaBoost.</div>
        </div>
      </footer>
    </div>
  );
}
