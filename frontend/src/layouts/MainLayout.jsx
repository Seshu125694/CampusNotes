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
  Cloud,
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
import AtmosphereOverlay from '../components/AtmosphereOverlay';
import LanguageSelector from '../components/LanguageSelector';
import PerformanceBooster from '../components/PerformanceBooster';
import NavbarVideoBackdrop from '../components/NavbarVideoBackdrop';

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
          database: res.database || 'sqlite',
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
    `h-9 inline-flex items-center gap-1.5 px-2.5 rounded-xl text-[13px] font-semibold whitespace-nowrap shrink-0 transition-all duration-200 ${
      isActive
        ? 'bg-gradient-to-r from-cyan-500/25 via-fuchsia-500/25 to-violet-500/30 text-white border border-cyan-400/70 shadow-[0_0_16px_rgba(0,245,255,0.45)]'
        : 'text-slate-200 hover:bg-white/10 hover:text-cyan-200 border border-transparent'
    }`;

  return (
    <div
      className="relative isolate min-h-[100dvh] flex flex-col overflow-x-clip bg-gradient-to-br from-indigo-50/70 via-sky-50/50 to-fuchsia-50/60 text-slate-900 select-none pb-[env(safe-area-inset-bottom)]"
    >
      {/* Dark Cyberpunk Neon Lighting Navbar */}
      <header className="sticky top-0 z-40 border-b border-cyan-400/40 bg-slate-950/92 backdrop-blur-xl shadow-[0_4px_26px_rgba(0,245,255,0.18)] pt-[env(safe-area-inset-top)]">
        <NavbarVideoBackdrop />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 lg:gap-5 min-w-0">
            <Link to="/" className="flex items-center gap-2.5 group shrink-0">
              <img
                src="/icon-192.png"
                alt="CampusNotes logo"
                className="w-9 h-9 rounded-xl ring-2 ring-cyan-400/60 shadow-[0_0_16px_rgba(0,245,255,0.45)] group-hover:scale-105 group-hover:rotate-3 transition-all duration-200 shrink-0"
              />
              <div className="leading-tight shrink-0">
                <span className="notranslate font-editorial text-[18px] sm:text-[19px] font-bold tracking-tight bg-gradient-to-r from-cyan-300 via-white to-fuchsia-300 bg-clip-text text-transparent block leading-none whitespace-nowrap drop-shadow-[0_0_10px_rgba(0,245,255,0.5)]">
                  CampusNotes
                </span>
                <span className="hidden sm:block text-[9px] font-bold text-cyan-300/90 tracking-[0.14em] uppercase mt-0.5 whitespace-nowrap">
                  Academic Commons
                </span>
              </div>
            </Link>

            <nav className="notranslate hidden md:flex items-center gap-1">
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
                    {t('nav.upload', 'Upload Notes')}
                  </NavLink>
                  <NavLink to="/dashboard" className={navLinkClass}>
                    <LayoutDashboard className="w-4 h-4 shrink-0" />
                    {t('nav.dashboard', 'My Study Space')}
                  </NavLink>
                </>
              )}
              {isAdmin && (
                <NavLink to="/admin" className={navLinkClass}>
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  {t('nav.admin', 'Admin Console')}
                </NavLink>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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
                  className="relative h-9 w-9 inline-flex items-center justify-center rounded-xl border border-cyan-400/45 bg-slate-900/75 hover:bg-cyan-500/20 text-cyan-200 shadow-[0_0_12px_rgba(0,245,255,0.25)] transition-all"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 text-white text-[10px] font-bold flex items-center justify-center animate-pulse">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[4.25rem] sm:top-auto sm:mt-2 w-auto sm:w-80 bg-white border border-indigo-100 rounded-2xl shadow-2xl shadow-indigo-900/10 overflow-hidden z-50 animate-fade-up">
                    <div className="px-4 py-2.5 border-b border-indigo-50 flex items-center justify-between bg-gradient-to-r from-indigo-50 to-fuchsia-50">
                      <span className="text-xs font-bold uppercase tracking-wider text-indigo-800">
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
                            <p className="font-semibold text-slate-800">{n.title}</p>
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
              <div className="hidden sm:flex items-center gap-1.5 pl-2.5 ml-0.5 border-l border-cyan-400/25 shrink-0">
                <Link
                  to="/profile"
                  className="flex items-center gap-2 rounded-xl px-1.5 py-1 hover:bg-white/10 transition-colors shrink-0"
                  title="View Profile & Details"
                >
                  <div
                    className="notranslate w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-[0_0_12px_rgba(0,245,255,0.4)] ring-2 ring-cyan-300/70 shrink-0"
                    style={{ backgroundColor: user.avatarColor || '#4F46E5' }}
                  >
                    {user.fullName
                      .split(' ')
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()}
                  </div>
                  <div className="leading-tight min-w-0 hidden lg:block">
                    <p className="text-[13px] font-bold text-white whitespace-nowrap truncate max-w-[125px]">{user.fullName}</p>
                    <p className="text-[10px] font-semibold text-cyan-300 whitespace-nowrap">
                      {isAdmin ? t('nav.adminProfile', 'Admin Profile') : t('nav.studentProfile', `${user.departmentCode || 'Student'} Profile`)}
                    </p>
                  </div>
                </Link>
                {securityPass?.enabled && (
                  <button
                    type="button"
                    onClick={lockApp}
                    className="h-9 w-9 inline-flex items-center justify-center rounded-xl text-cyan-300 hover:bg-white/10 transition-all shrink-0"
                    title="Lock App with Security Pass"
                  >
                    <Lock className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="h-9 w-9 inline-flex items-center justify-center rounded-xl text-slate-300 hover:text-rose-400 hover:bg-rose-500/15 transition-all shrink-0"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="notranslate flex items-center gap-1.5 shrink-0">
                <Link
                  to="/auth?mode=login"
                  className="hidden sm:inline-flex h-9 items-center gap-1.5 px-3 rounded-xl border border-fuchsia-400/55 bg-slate-900/75 text-fuchsia-200 text-xs font-bold shadow-[0_0_12px_rgba(255,46,196,0.28)] hover:bg-fuchsia-500/20 hover:border-fuchsia-300 transition-all whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  {t('nav.signIn', 'Sign In')}
                </Link>
                <Link
                  to="/auth?mode=register"
                  className="h-9 inline-flex items-center gap-1.5 px-3 sm:px-3.5 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 text-slate-950 text-xs font-extrabold border border-cyan-200/70 shadow-[0_0_16px_rgba(0,255,163,0.48)] hover:brightness-110 transition-all whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  {t('nav.joinNow', 'Join Now')}
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="md:hidden h-9 w-9 inline-flex items-center justify-center rounded-xl border border-cyan-400/45 bg-slate-900/75 text-cyan-200 shadow-[0_0_12px_rgba(0,245,255,0.22)]"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="relative z-10 md:hidden border-t border-cyan-400/25 bg-slate-950/98 px-4 py-3 space-y-1.5 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain">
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
                  <LayoutDashboard className="w-4 h-4 shrink-0" /> {t('nav.dashboard', 'My Study Space')}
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
              href="/downloads/CampusNotes-v4.0-hilo-release.apk"
              download="CampusNotes-v4.0-hilo.apk"
              onClick={() => setMobileOpen(false)}
              className="mt-2 h-10 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-teal-400 to-emerald-400 text-slate-950 text-xs font-extrabold shadow-[0_0_14px_rgba(0,245,255,0.4)]"
            >
              <Smartphone className="w-4 h-4" />
              Download Android APK (v4.0-hilo • 2.7 MB)
            </a>
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="w-full text-left px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50 rounded-lg"
              >
                {t('nav.signOut', 'Sign Out')}
              </button>
            ) : (
              <div className="pt-2 mt-1 border-t border-indigo-100 flex items-center gap-2">
                <Link
                  to="/auth?mode=login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 bg-white text-indigo-700 text-sm font-semibold"
                >
                  <LogIn className="w-4 h-4" /> {t('nav.signIn', 'Sign In')}
                </Link>
                <Link
                  to="/auth?mode=register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-bold shadow-sm"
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
        <div className="relative z-20 bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs font-semibold text-amber-900">
          Maintenance Notice: {apiHealth.maintenance.message}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 relative z-10">{children}</main>

      {/* Colourful Footer */}
      <footer className="relative z-10 border-t border-indigo-100 bg-white/80 backdrop-blur-md mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <p className="font-editorial text-lg font-bold bg-gradient-to-r from-indigo-700 to-fuchsia-600 bg-clip-text text-transparent">
              CampusNotes — Share Knowledge, Learn Together
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Centralized College Academic Repository • React, Node.js, Express, PostgreSQL, MySQL &amp; Cloud Storage
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <a
              href="/downloads/CampusNotes-v4.0-hilo-release.apk"
              download="CampusNotes-v4.0-hilo.apk"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-950 border border-cyan-400/60 text-cyan-200 font-bold shadow-[0_0_12px_rgba(0,245,255,0.28)] hover:bg-slate-900 transition-colors"
            >
              <Smartphone className="w-3.5 h-3.5 text-cyan-300" />
              Download APK (v4.0-hilo • 2.7 MB)
            </a>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
              <span
                className={`w-2 h-2 rounded-full ${
                  apiHealth.status === 'ok'
                    ? 'bg-emerald-500 animate-pulse'
                    : apiHealth.status === 'offline'
                    ? 'bg-rose-500'
                    : 'bg-amber-400'
                }`}
              />
              API: {apiHealth.status === 'ok' ? `Connected (${apiHealth.database.toUpperCase()})` : apiHealth.status}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 font-semibold">
              <Cloud className="w-3.5 h-3.5 text-indigo-600" />
              Storage: {taxonomy.storage?.provider === 's3' ? 'AWS S3' : 'Local / S3 Ready'}
            </span>
            {apiHealth.autoMaintenance?.enabled && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 font-semibold">
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                Maint: {apiHealth.autoMaintenance.scheduleLabel || 'Monthly 1–4 (20 min)'}
              </span>
            )}
          </div>
        </div>
      </footer>
      <SecurityLockOverlay />
      <AtmosphereOverlay />
    </div>
  );
}
