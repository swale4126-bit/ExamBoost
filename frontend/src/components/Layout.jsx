import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  BookOpenCheck,
  ClipboardCheck,
  Flame,
  Gamepad2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  Moon,
  PlayCircle,
  Search,
  ShieldCheck,
  Sun,
  Trophy,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import GlobalSearchBar from './GlobalSearchBar';

export default function Layout() {
  const { user, logout } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const urlSearch = new URLSearchParams(location.search);
  const activeUrlMode = urlSearch.get('mode') || '';
  const activeUrlCourseId = urlSearch.get('courseId') || '';

  const buildCoursesUrl = (mode) => {
    const qs = new URLSearchParams();
    if (location.pathname === '/courses' && activeUrlCourseId) {
      qs.set('courseId', activeUrlCourseId);
    }
    if (mode) qs.set('mode', mode);
    const str = qs.toString();
    return str ? `/courses?${str}` : '/courses';
  };

  const studentNav = [
    {
      to: '/dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      isActive: location.pathname === '/dashboard',
    },
    {
      to: buildCoursesUrl(''),
      label: 'My Courses',
      icon: BookOpen,
      isActive:
        location.pathname === '/courses' &&
        activeUrlMode !== 'TOPIC_PRACTICE' &&
        activeUrlMode !== 'MOCK_EXAM',
    },
    {
      to: '/revision',
      label: 'Revision Notes',
      icon: BookOpenCheck,
      isActive: location.pathname.startsWith('/revision'),
    },
    {
      to: buildCoursesUrl('TOPIC_PRACTICE'),
      label: 'Practice',
      icon: PlayCircle,
      isActive: location.pathname === '/courses' && activeUrlMode === 'TOPIC_PRACTICE',
    },
    {
      to: buildCoursesUrl('MOCK_EXAM'),
      label: 'Examinations',
      icon: ClipboardCheck,
      isActive: location.pathname === '/courses' && activeUrlMode === 'MOCK_EXAM',
    },
    {
      to: '/arena',
      label: 'Game Arena',
      icon: Gamepad2,
      isActive: location.pathname.startsWith('/arena'),
    },
    {
      to: '/progress',
      label: 'Analytics',
      icon: BarChart3,
      isActive: location.pathname.startsWith('/progress'),
    },
    {
      to: '/rewards',
      label: 'Achievements',
      icon: Trophy,
      isActive: location.pathname.startsWith('/rewards'),
    },
    {
      to: '/feedback',
      label: 'Feedback & Suggestions',
      icon: MessageSquareHeart,
      isActive: location.pathname.startsWith('/feedback'),
    },
  ];

  const adminNav = [
    { to: '/admin', label: 'Admin Console', icon: ShieldCheck, isActive: location.pathname.startsWith('/admin') },
    { to: '/dashboard', label: 'Student View', icon: LayoutDashboard, isActive: location.pathname === '/dashboard' },
    { to: '/courses', label: 'Browse Courses', icon: BookOpen, isActive: location.pathname === '/courses' },
    { to: '/revision', label: 'Revision Notes', icon: BookOpenCheck, isActive: location.pathname.startsWith('/revision') },
    { to: '/progress', label: 'Analytics', icon: BarChart3, isActive: location.pathname.startsWith('/progress') },
  ];

  const navItems = user?.role === 'ADMIN' ? adminNav : studentNav;

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#f2f6ff] dark:bg-slate-950">
      {/* Mobile Header + Functional Mobile Search */}
      <header className="md:hidden bg-[#0c1d52] text-white sticky top-0 z-30 shadow-md">
        <div className="flex items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-extrabold text-lg">
            <GraduationCap className="w-6 h-6 text-cyan-400" />
            <span>ThinkPrep</span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-white/10 text-blue-100"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setMobileOpen((o) => !o)}
              className="p-2 rounded-xl bg-white/10 text-white"
              aria-label="Open menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
        <div className="px-4 pb-3">
          <GlobalSearchBar mobile />
        </div>
      </header>

      {/* Deep Royal-Blue Sidebar (Mockups 2, 3, 6) */}
      <aside
        className={`${
          mobileOpen ? 'fixed inset-0 z-40 flex' : 'hidden'
        } md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-gradient-to-b from-[#0b1b4d] via-[#10266a] to-[#0a1640] text-white shadow-xl`}
      >
        <div className="flex flex-col flex-1 h-full p-4 justify-between overflow-y-auto">
          <div>
            <div className="flex items-center justify-between px-2 py-2 mb-6">
              <Link to="/" className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center text-white shadow-md">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-extrabold text-base tracking-tight leading-none">ThinkPrep</div>
                  <div className="text-[11px] font-medium text-blue-200">Think · Practice · Excel</div>
                </div>
              </Link>
              <button
                onClick={() => setMobileOpen(false)}
                className="md:hidden p-1.5 rounded-lg text-blue-200 hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                      item.isActive
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-500 text-white shadow-md shadow-blue-950/50'
                        : 'text-blue-100/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-3 pt-4">
            {/* Keep Going! Trophy Card from Mockups 2, 3, 6 */}
            {user?.role === 'STUDENT' && (
              <div className="p-4 rounded-2xl bg-gradient-to-br from-[#193b9c] to-[#122a74] border border-white/15 text-center space-y-2 shadow-inner">
                <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center mx-auto">
                  <Trophy className="w-6 h-6 text-amber-300" />
                </div>
                <div className="font-bold text-sm text-amber-200">Keep Going!</div>
                <div className="text-[11px] text-blue-100">
                  Level {user.level} · {user.xp} XP
                </div>
                <Link
                  to="/rewards"
                  onClick={() => setMobileOpen(false)}
                  className="block w-full py-2 rounded-xl bg-blue-500 hover:bg-blue-400 text-white text-xs font-semibold transition-colors"
                >
                  View Achievements →
                </Link>
              </div>
            )}

            <button
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-200 hover:bg-rose-500/20 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area + Top Header Bar */}
      <div className="flex-1 md:ml-64 min-h-screen flex flex-col">
        <header className="hidden md:flex items-center justify-between gap-4 px-8 py-3.5 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200/70 dark:border-slate-800 sticky top-0 z-20">
          <GlobalSearchBar />

          <div className="flex items-center gap-3">
            {user?.role === 'STUDENT' && (
              <div className="px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <Flame className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>{user.currentStreak}d Streak</span>
              </div>
            )}

            <button
              onClick={toggleTheme}
              className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors shrink-0"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>

            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200 dark:border-slate-800 shrink-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-extrabold text-xs flex items-center justify-center border border-blue-400 shrink-0">
                {(user?.fullName || 'U')
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="text-left">
                <div className="text-xs font-bold text-slate-900 dark:text-white leading-none whitespace-nowrap">
                  {user?.fullName}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{user?.role}</div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
