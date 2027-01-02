import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Upload,
  LayoutDashboard,
  ShieldCheck,
  Bell,
  LogOut,
  LogIn,
  CheckCheck,
  Menu,
  X,
  Trophy,
  Lock,
  Wrench,
  Crown,
  UserPlus,
  User,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/api';
import SecurityLockOverlay from '../components/SecurityLockOverlay';
import LanguageSelector from '../components/LanguageSelector';
import PerformanceBooster from '../components/PerformanceBooster';

export default function MainLayout({ children }) {
  const { user, isAdmin, isStudent, notifications, markAllNotificationsRead, logout, taxonomy, securityPass, lockApp } = useAuth();
  const { t } = useLanguage();
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [apiHealth, setApiHealth] = useState({ status: 'checking', database: '', autoMaintenance: null, maintenance: null });
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    setNotifOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    api
      .get('/health')
      .then((res) =>
        setApiHealth({
          status: 'ok',
          database: res.database || 'postgres',
          autoMaintenance: res.autoMaintenance || null,
          maintenance: res.maintenance || null,
        })
      )
      .catch(() => setApiHealth({ status: 'offline', database: '', autoMaintenance: null, maintenance: null }));
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    `h-9 inline-flex items-center gap-1.5 px-3 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F8FAFC] text-slate-900 pb-[env(safe-area-inset-bottom)]">
      {/* Clean SaaS Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <Link to="/" className="flex items-center gap-2.5 group shrink-0">
              <img
                src="/icon-192.png"
                alt="CampusNotes"
                className="w-8 h-8 rounded-lg ring-1 ring-slate-200 shrink-0"
              />
              <div className="leading-none shrink-0">
                <span className="notranslate text-[17px] font-extrabold tracking-tight text-slate-900 block whitespace-nowrap">
                  Campus<span className="text-indigo-700">Notes</span>
                </span>
                <span className="hidden sm:block text-[10px] font-semibold text-slate-500 tracking-wide mt-0.5 whitespace-nowrap">
                  Academic Library
                </span>
              </div>
            </Link>

            <nav aria-label="Primary navigation" className="notranslate hidden md:flex items-center gap-0.5">
              <NavLink to="/" end className={navLinkClass}>
                <BookOpen className="w-4 h-4 shrink-0" />
                {t('nav.library', 'Library')}
              </NavLink>
              <NavLink to="/community" className={navLinkClass}>
                <Trophy className="w-4 h-4 shrink-0" />
                {t('nav.community', 'Community')}
              </NavLink>
              <NavLink to="/tools" className={navLinkClass}>
                <Wrench className="w-4 h-4 shrink-0" />
                {t('nav.tools', 'Study Tools')}
              </NavLink>
              <NavLink to="/plans" className={navLinkClass}>
                <Crown className="w-4 h-4 shrink-0" />
                {t('nav.plans', 'Plans')}
              </NavLink>
              {isStudent && (
                <>
                  <NavLink to="/upload" className={navLinkClass}>
                    <Upload className="w-4 h-4 shrink-0" />
                    {t('nav.upload', 'Upload')}
                  </NavLink>
                  <NavLink to="/dashboard" className={navLinkClass}>
                    <LayoutDashboard className="w-4 h-4 shrink-0" />
                    {t('nav.dashboard', 'Dashboard')}
                  </NavLink>
                </>
              )}
              {isAdmin && (
                <NavLink to="/admin" className={navLinkClass}>
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  {t('nav.admin', 'Admin')}
                </NavLink>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:block shrink-0">
              <PerformanceBooster />
            </div>
            <div className="hidden md:block shrink-0">
              <LanguageSelector />
            </div>

            {isStudent && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="relative h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[4.25rem] sm:top-auto sm:mt-2 w-auto sm:w-80 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-50 animate-fade-up">
                    <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Notifications
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-xs text-indigo-700 hover:underline inline-flex items-center gap-1 font-semibold"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          Mark read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <p className="p-4 text-sm text-slate-500 text-center">No notifications yet.</p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`p-3.5 text-sm ${!n.is_read ? 'bg-indigo-50/50' : 'bg-white'}`}
                          >
                            <p className="font-semibold text-slate-900">{n.title}</p>
                            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{n.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {user ? (
              <div className="hidden sm:flex items-center gap-1.5 pl-2.5 ml-0.5 border-l border-slate-200 shrink-0">
                <Link
                  to="/profile"
                  className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-slate-100 transition-colors shrink-0"
                  title="View Profile & Details"
                >
                  <div
                    className="notranslate w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                    style={{ backgroundColor: user.avatarColor || '#0F172A' }}
                  >
                    {user.fullName
                      .split(' ')
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()}
                  </div>
                  <div className="leading-tight min-w-0 hidden lg:block">
                    <p className="text-[13px] font-semibold text-slate-900 whitespace-nowrap truncate max-w-[130px]">
                      {user.fullName}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                      {isAdmin ? t('nav.adminProfile', 'Admin Profile') : t('nav.studentProfile', `${user.departmentCode || 'Student'} Profile`)}
                    </p>
                  </div>
                </Link>
                {securityPass?.enabled && (
                  <button
                    type="button"
                    onClick={lockApp}
                    className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 transition-colors shrink-0"
                    title="Lock App with Security Pass"
                    aria-label="Lock App"
                  >
                    <Lock className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="notranslate flex items-center gap-2 shrink-0">
                <Link
                  to="/auth?mode=login"
                  className="hidden sm:inline-flex h-9 items-center gap-1.5 px-3.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-[13px] font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  {t('nav.signIn', 'Sign In')}
                </Link>
                <Link
                  to="/auth?mode=register"
                  className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-slate-900 text-white text-[13px] font-semibold hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  {t('nav.joinNow', 'Join Now')}
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="md:hidden h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              aria-label="Toggle menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1.5 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain shadow-lg">
            <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
              <BookOpen className="w-4 h-4 shrink-0" /> {t('nav.library', 'Library')}
            </NavLink>
            <NavLink to="/community" className={navLinkClass} onClick={() => setMobileOpen(false)}>
              <Trophy className="w-4 h-4 shrink-0" /> {t('nav.community', 'Community')}
            </NavLink>
            <NavLink to="/tools" className={navLinkClass} onClick={() => setMobileOpen(false)}>
              <Wrench className="w-4 h-4 shrink-0" /> {t('nav.tools', 'Study Tools')}
            </NavLink>
            <NavLink to="/plans" className={navLinkClass} onClick={() => setMobileOpen(false)}>
              <Crown className="w-4 h-4 shrink-0" /> {t('nav.plans', 'Plans')}
            </NavLink>
            {isStudent && (
              <>
                <NavLink to="/upload" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <Upload className="w-4 h-4 shrink-0" /> {t('nav.upload', 'Upload Notes')}
                </NavLink>
                <NavLink to="/dashboard" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <LayoutDashboard className="w-4 h-4 shrink-0" /> {t('nav.dashboard', 'Dashboard')}
                </NavLink>
              </>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                <ShieldCheck className="w-4 h-4 shrink-0" /> {t('nav.admin', 'Admin Console')}
              </NavLink>
            )}
            {user && (
              <NavLink to="/profile" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                <User className="w-4 h-4 shrink-0" /> {t('nav.profile', 'My Profile')}
              </NavLink>
            )}

            <PerformanceBooster compact />
            <LanguageSelector compact />

            <a
              href="/downloads/CampusNotes-v4.0-hilo.apk"
              download="CampusNotes-v4.0-hilo.apk"
              onClick={() => setMobileOpen(false)}
              className="mt-2 h-10 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-900 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors"
            >
              <Smartphone className="w-4 h-4" />
              Download Android APK (v4.0-hilo)
            </a>

            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="w-full text-left px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 rounded-lg"
              >
                {t('nav.signOut', 'Sign Out')}
              </button>
            ) : (
              <div className="pt-2 mt-1 border-t border-slate-200 flex items-center gap-2">
                <Link
                  to="/auth?mode=login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold"
                >
                  <LogIn className="w-4 h-4" /> {t('nav.signIn', 'Sign In')}
                </Link>
                <Link
                  to="/auth?mode=register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg bg-slate-900 text-white text-sm font-semibold"
                >
                  <UserPlus className="w-4 h-4" /> {t('nav.joinNow', 'Join Now')}
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Global Maintenance Banner */}
      {apiHealth.maintenance?.enabled && (
        <div role="status" className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs font-semibold text-amber-900">
          Maintenance Notice: {apiHealth.maintenance.message}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Professional SaaS Multi-Column Footer */}
      <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2 space-y-3">
              <div className="flex items-center gap-2.5">
                <img src="/icon-192.png" alt="CampusNotes" className="w-8 h-8 rounded-lg" />
                <span className="notranslate text-lg font-extrabold text-white tracking-tight">
                  CampusNotes
                </span>
              </div>
              <p className="text-sm text-slate-400 max-w-md leading-relaxed">
                Your academic resources on one organized platform. Discover, preview, and share verified unit-wise notes, previous question papers, and lab manuals.
              </p>
              <div className="pt-1">
                <a
                  href="/downloads/CampusNotes-v4.0-hilo.apk"
                  download="CampusNotes-v4.0-hilo.apk"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-slate-900 text-xs font-bold hover:bg-indigo-50 transition-colors"
                >
                  <Smartphone className="w-4 h-4 text-indigo-700" />
                  Download APK (v4.0-hilo)
                </a>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-white">Platform</p>
              <ul className="space-y-2 text-sm text-slate-400">
                <li><Link to="/" className="hover:text-white transition-colors">Resource Library</Link></li>
                <li><Link to="/community" className="hover:text-white transition-colors">Community &amp; Requests</Link></li>
                <li><Link to="/tools" className="hover:text-white transition-colors">SGPA / CGPA &amp; Tools</Link></li>
                <li><Link to="/plans" className="hover:text-white transition-colors">Plans &amp; Membership</Link></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-white">Account &amp; Status</p>
              <ul className="space-y-2 text-sm text-slate-400">
                <li><Link to="/auth?mode=login" className="hover:text-white transition-colors">Sign In</Link></li>
                <li><Link to="/auth?mode=register" className="hover:text-white transition-colors">Create Account</Link></li>
                <li><Link to="/profile" className="hover:text-white transition-colors">My Profile</Link></li>
              </ul>
              <div className="pt-2 space-y-1.5 text-xs">
                <p className="inline-flex items-center gap-1.5 text-slate-300">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      apiHealth.status === 'ok'
                        ? 'bg-emerald-400'
                        : apiHealth.status === 'offline'
                        ? 'bg-rose-400'
                        : 'bg-amber-400'
                    }`}
                  />
                  API: {apiHealth.status === 'ok' ? `Operational (${apiHealth.database.toUpperCase()})` : apiHealth.status}
                </p>
                <p className="text-slate-500">
                  Storage: {taxonomy.storage?.provider === 's3' ? 'AWS S3 Private' : 'Cloud Ready'}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} CampusNotes. Built for academic collaboration and learning.</p>
            <p>
              {apiHealth.autoMaintenance?.enabled
                ? `Auto-maintenance: ${apiHealth.autoMaintenance.scheduleLabel || 'Monthly 1–4 (20 min)'}`
                : 'Verified HTTPS & Role-Based Security'}
            </p>
          </div>
        </div>
      </footer>

      <SecurityLockOverlay />
    </div>
  );
}
