import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LogIn,
  UserPlus,
  UserCheck,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Crown,
  Lock,
  Sparkles,
  FolderOpen,
  BookOpenCheck,
  Smartphone,
  Eye,
  EyeOff,
  Database,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, setStoredToken } from '../services/api';
import PasswordStrengthMeter from '../components/PasswordStrengthMeter';

const SIGN_IN_HIGHLIGHTS = [
  {
    icon: FolderOpen,
    title: 'Resume Study Folders',
    desc: 'Pick up bookmarked PDFs, saved collections, and exam countdowns right where you left off.',
  },
  {
    icon: Smartphone,
    title: 'Multi-Device Security Pass',
    desc: 'Unlock seamlessly across Web, Android, iOS, and Windows 10/11 with PIN or biometrics.',
  },
  {
    icon: Lock,
    title: 'Protected Sessions',
    desc: 'Guarded by bcrypt password hashing, brute-force lockout, rate limiting, and JWT rotation.',
  },
];

const JOIN_NOW_HIGHLIGHTS = [
  {
    icon: BookOpenCheck,
    title: 'Free Starter Plan Included',
    desc: 'Get instant access to verified unit-wise notes, lab manuals, and previous exam papers.',
  },
  {
    icon: Sparkles,
    title: 'AI Study Studio Access',
    desc: 'Turn dense PDFs into concise summaries, flip flashcards, and timed revision quizzes.',
  },
  {
    icon: Crown,
    title: 'Upgrade Anytime',
    desc: 'Start at ₹0 forever and switch to Pro Student or Campus Plus whenever exam season hits.',
  },
];

export default function AuthPage() {
  const { login, register, refreshProfile, taxonomy } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [mode, setMode] = useState(searchParams.get('mode') === 'register' ? 'register' : 'login');
  const [verifiedPayment, setVerifiedPayment] = useState(() => {
    const qOrderId = searchParams.get('paymentOrderId');
    const qToken = searchParams.get('paymentToken');
    const qPlan = searchParams.get('plan');
    const qCycle = searchParams.get('cycle') || 'monthly';
    if (qOrderId && qToken && qPlan && qPlan !== 'free') {
      return { planCode: qPlan, billingCycle: qCycle, paymentOrderId: qOrderId, paymentToken: qToken };
    }
    try {
      const saved = JSON.parse(sessionStorage.getItem('campusnotes_verified_payment') || 'null');
      if (saved?.paymentOrderId && saved?.paymentToken && saved?.planCode && saved.planCode !== 'free') {
        return saved;
      }
    } catch {
      // ignore
    }
    return null;
  });

  useEffect(() => {
    const paramMode = searchParams.get('mode');
    setMode(paramMode === 'register' ? 'register' : 'login');
    const qOrderId = searchParams.get('paymentOrderId');
    const qToken = searchParams.get('paymentToken');
    const qPlan = searchParams.get('plan');
    const qCycle = searchParams.get('cycle') || 'monthly';
    if (qOrderId && qToken && qPlan && qPlan !== 'free') {
      setVerifiedPayment({
        planCode: qPlan,
        billingCycle: qCycle,
        paymentOrderId: qOrderId,
        paymentToken: qToken,
      });
    }
    setError('');
  }, [searchParams]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    if (nextMode === 'register') {
      setRole('student');
      setSearchParams({ mode: 'register' });
    } else {
      setSearchParams({});
    }
  };

  const [role, setRole] = useState('student');
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    rollNumber: '',
    departmentId: '1',
    semesterId: '4',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [dbInfo, setDbInfo] = useState(null);
  const [adminSignup, setAdminSignup] = useState({
    loading: false,
    isOpen: false,
    remainingSeconds: 0,
    reopenDateLabel: '5/1/2027',
    reason: '',
  });

  const loadAdminSignupStatus = async () => {
    setAdminSignup((prev) => ({ ...prev, loading: true }));
    try {
      const res = await api.get('/auth/admin/signup-status');
      if (res?.adminSignup) {
        setAdminSignup({ loading: false, ...res.adminSignup });
        if (!res.adminSignup.isOpen) {
          setRole((curr) => (curr === 'admin' ? 'student' : curr));
        }
      }
    } catch {
      setAdminSignup((prev) => ({ ...prev, loading: false, isOpen: false }));
    }
  };

  useEffect(() => {
    if (isRegister) {
      loadAdminSignupStatus();
    }
  }, [isRegister]);

  useEffect(() => {
    if (!isRegister || !adminSignup.isOpen || !adminSignup.windowEndsAt) {
      return undefined;
    }
    const tick = () => {
      const secsLeft = Math.max(0, Math.ceil((Number(adminSignup.windowEndsAt) - Date.now()) / 1000));
      if (secsLeft <= 0) {
        setAdminSignup((prev) => ({
          ...prev,
          isOpen: false,
          remainingSeconds: 0,
          reason: `The 5-minute admin account creation window has closed. Reopens on ${prev.reopenDateLabel || '5/1/2027'}.`,
        }));
        setRole('student');
        return;
      }
      setAdminSignup((prev) => ({ ...prev, remainingSeconds: secsLeft }));
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [isRegister, adminSignup.isOpen, adminSignup.windowEndsAt]);

  const adminCountdownLabel = `${String(Math.floor((adminSignup.remainingSeconds || 0) / 60)).padStart(2, '0')}:${String(
    (adminSignup.remainingSeconds || 0) % 60
  ).padStart(2, '0')}`;

  const [resetOpen, setResetOpen] = useState(false);
  const [resetStep, setResetStep] = useState('request');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  useEffect(() => {
    api
      .get('/health')
      .then((res) => setDbInfo(res.databaseInfo || { client: res.database, label: String(res.database || '').toUpperCase() }))
      .catch(() => setDbInfo(null));
  }, []);

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setResetError('');
    setResetBusy(true);
    try {
      const res = await api.post('/auth/forgot-password', { email: resetEmail.trim() });
      setGeneratedCode(res.resetCode || '');
      setResetCode(res.resetCode || '');
      setResetStep('confirm');
      showToast('6-digit reset code generated.');
    } catch (err) {
      setResetError(err.message || 'Could not generate reset code');
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setResetError('');
    setResetBusy(true);
    try {
      await api.post('/auth/reset-password', {
        email: resetEmail.trim(),
        code: resetCode.trim(),
        newPassword,
      });
      showToast('Password updated! Sign in with your new password.');
      setForm((prev) => ({ ...prev, email: resetEmail.trim(), password: '' }));
      setResetOpen(false);
      setResetStep('request');
      setGeneratedCode('');
      setResetCode('');
      setNewPassword('');
    } catch (err) {
      setResetError(err.message || 'Password reset failed');
    } finally {
      setResetBusy(false);
    }
  };

  const isRegister = mode === 'register';
  const highlights = isRegister ? JOIN_NOW_HIGHLIGHTS : SIGN_IN_HIGHLIGHTS;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const user = await login({
          email: form.email.trim(),
          password: form.password,
          role,
        });
        showToast(`Welcome back, ${user.fullName}!`);
        navigate(user.role !== 'student' ? '/admin' : '/');
      } else if (role === 'admin') {
        if (!adminSignup.isOpen) {
          setRole('student');
          setError('Admin account creation window has closed and is locked until 5/1/2027.');
          return;
        }
        const res = await api.post('/auth/admin/register', {
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          password: form.password,
        });
        if (res.adminSignup) {
          setAdminSignup({ loading: false, ...res.adminSignup });
        } else {
          setAdminSignup((prev) => ({ ...prev, isOpen: false, remainingSeconds: 0 }));
        }
        setRole('student');
        setStoredToken(res.token);
        try {
          await refreshProfile();
        } catch {
          // Session token is already stored; continue to admin console
        }
        showToast('Admin account created! Option is now hidden and locked until 5/1/2027.');
        navigate('/admin');
      } else {
        const user = await register({
          ...form,
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          rollNumber: form.rollNumber.trim(),
          planCode: verifiedPayment?.planCode || 'free',
          billingCycle: verifiedPayment?.billingCycle || 'monthly',
          paymentOrderId: verifiedPayment?.paymentOrderId,
          paymentToken: verifiedPayment?.paymentToken,
        });
        sessionStorage.removeItem('campusnotes_verified_payment');
        setVerifiedPayment(null);
        showToast(
          verifiedPayment
            ? `Welcome, ${user.fullName}! Your paid ${verifiedPayment.planCode.toUpperCase()} plan is active.`
            : `Welcome to CampusNotes, ${user.fullName}! Free Starter plan activated.`
        );
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (email, password, targetRole) => {
    setError('');
    setSubmitting(true);
    try {
      const user = await login({ email, password, role: targetRole });
      showToast(`Signed in as ${user.fullName}`);
      navigate(user.role !== 'student' ? '/admin' : '/');
    } catch (err) {
      setError(err.message || 'Demo login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 animate-fade-up">
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden shadow-2xl shadow-indigo-900/15 border border-indigo-100 bg-white">
        {/* Left Variance Panel — Distinct Theme & Content per Mode */}
        <aside
          className={`lg:col-span-5 p-7 sm:p-9 text-white flex flex-col justify-between transition-all duration-300 ${
            isRegister
              ? 'bg-gradient-to-br from-emerald-700 via-teal-700 to-cyan-700'
              : 'bg-gradient-to-br from-indigo-900 via-indigo-800 to-violet-900'
          }`}
        >
          <div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                isRegister
                  ? 'bg-amber-300/20 border-amber-200/40 text-amber-100'
                  : 'bg-white/15 border-white/25 text-indigo-100'
              }`}
            >
              {isRegister ? <Sparkles className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              {isRegister ? 'New Member • Free Forever' : 'Returning Member Access'}
            </span>

            <h2 className="font-editorial text-3xl font-bold mt-4 leading-tight">
              {isRegister ? 'Build your smartest semester yet.' : 'Your study space is waiting.'}
            </h2>
            <p className="text-sm mt-2.5 text-white/80 leading-relaxed">
              {isRegister
                ? 'Join students sharing verified college notes, lab records, and exam strategies — no credit card required.'
                : 'Sign in with your college email to sync bookmarks, manage uploads, and keep your exam prep on track.'}
            </p>

            <div className="mt-7 space-y-4">
              {highlights.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                        isRegister
                          ? 'bg-white/15 border-white/20 text-amber-200'
                          : 'bg-white/10 border-white/20 text-cyan-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">{item.title}</p>
                      <p className="text-xs text-white/75 mt-0.5 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-8 pt-5 border-t border-white/20 flex items-center justify-between gap-3">
            {isRegister ? (
              <Link
                to="/plans"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-200 hover:text-white transition-colors"
              >
                <Crown className="w-4 h-4" />
                Compare Free, Pro &amp; Campus Plans
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-200 hover:text-white transition-colors"
              >
                New to CampusNotes? Join Free
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </aside>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 p-7 sm:p-9">
          <div className="flex items-center gap-3 mb-6">
            <div
              className={`w-11 h-11 rounded-2xl text-white flex items-center justify-center shadow-md ${
                isRegister
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-500/30'
                  : 'bg-gradient-to-br from-indigo-600 to-violet-600 shadow-indigo-500/30'
              }`}
            >
              {isRegister ? <UserPlus className="w-5 h-5" /> : <LogIn className="w-5 h-5" />}
            </div>
            <div>
              <h1 className="font-editorial text-2xl font-bold text-slate-900">
                {isRegister ? 'Join Now — Free Account' : 'Sign In to CampusNotes'}
              </h1>
              <p className="text-xs text-slate-500">
                {isRegister
                  ? 'Starts on Free Starter (₹0) • Instant activation'
                  : 'Access your student workspace or admin console'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 mb-5">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-2.5 rounded-lg text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 ${
                !isRegister
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-indigo-700'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`py-2.5 rounded-lg text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 ${
                isRegister
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-emerald-700'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Join Now
            </button>
          </div>

          {!isRegister && (
            <div className="flex items-center gap-2 mb-5">
              <button
                type="button"
                onClick={() => {
                  setRole('student');
                  setError('');
                }}
                className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                  role === 'student'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" /> Student Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setRole('admin');
                  setError('');
                }}
                className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                  role === 'admin'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Admin Login
              </button>
            </div>
          )}

          {isRegister && adminSignup.isOpen && (
            <div className="flex items-center gap-2 mb-4">
              <button
                type="button"
                onClick={() => {
                  setRole('student');
                  setError('');
                }}
                className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                  role === 'student'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" /> Student Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setRole('admin');
                  setError('');
                }}
                className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                  role === 'admin'
                    ? 'border-amber-600 bg-amber-50 text-amber-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Admin Account ({adminCountdownLabel})
              </button>
            </div>
          )}

          {isRegister && role === 'admin' && adminSignup.isOpen && (
            <div className="mb-5 px-3.5 py-3 rounded-xl border text-xs leading-relaxed bg-amber-50 border-amber-300 text-amber-900">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  Admin creation is <strong>OPEN</strong>. After creation or expiry, this option automatically hides until{' '}
                  <strong>{adminSignup.reopenDateLabel || '5/1/2027'}</strong>.
                </span>
                <span className="font-code font-extrabold text-sm px-2.5 py-1 rounded-lg bg-amber-200/70 text-amber-950 shrink-0">
                  {adminCountdownLabel}
                </span>
              </div>
            </div>
          )}

          {isRegister && role === 'student' && (
            <div className="mb-5 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
              {verifiedPayment ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    Razorpay Verified: <strong className="uppercase">{verifiedPayment.planCode}</strong> ({verifiedPayment.billingCycle})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      sessionStorage.removeItem('campusnotes_verified_payment');
                      setVerifiedPayment(null);
                      setSearchParams({ mode: 'register' });
                    }}
                    className="font-bold text-slate-600 hover:text-rose-600 hover:underline shrink-0"
                  >
                    Clear
                  </button>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    Included: <strong>Free Starter</strong> (₹0/mo)
                  </span>
                  <Link to="/plans" className="font-bold text-emerald-700 hover:underline shrink-0">
                    Pay for Pro/Campus First
                  </Link>
                </>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="Priya Verma"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                </div>

                {role === 'student' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Roll Number</label>
                      <input
                        type="text"
                        value={form.rollNumber}
                        onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
                        placeholder="CSE-24-101"
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Department</label>
                      <select
                        value={form.departmentId}
                        onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
                      >
                        {taxonomy.departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.code}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Semester</label>
                      <select
                        value={form.semesterId}
                        onChange={(e) => setForm({ ...form, semesterId: e.target.value })}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
                      >
                        {taxonomy.semesters.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">College Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder={!isRegister && role === 'admin' ? 'admin@campusnotes.edu' : 'student@campusnotes.edu'}
                className={`w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 ${
                  isRegister ? 'focus:ring-emerald-400' : 'focus:ring-indigo-400'
                }`}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">Password</label>
                {!isRegister && role === 'student' && (
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(form.email);
                      setResetError('');
                      setResetStep('request');
                      setGeneratedCode('');
                      setResetOpen(true);
                    }}
                    className="text-[11px] font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
                  >
                    <KeyRound className="w-3 h-3" />
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
                  className={`w-full pl-3.5 pr-11 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 ${
                    isRegister ? 'focus:ring-emerald-400' : 'focus:ring-indigo-400'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {isRegister && <PasswordStrengthMeter password={form.password} />}
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || (isRegister && role === 'admin' && !adminSignup.isOpen)}
              className={`w-full py-3 rounded-xl text-white text-sm font-bold shadow-md transition-all active:scale-95 inline-flex items-center justify-center gap-2 disabled:opacity-60 ${
                isRegister
                  ? role === 'admin'
                    ? 'bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 shadow-amber-500/25'
                    : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-emerald-500/25'
                  : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 shadow-indigo-500/25'
              }`}
            >
              {submitting
                ? 'Please wait…'
                : isRegister
                ? role === 'admin'
                  ? adminSignup.isOpen
                    ? `Create Admin Account (${adminCountdownLabel})`
                    : 'Admin Signup Locked Until 5/1/2027'
                  : 'Create Free Account'
                : `Sign In as ${role === 'admin' ? 'Admin' : 'Student'}`}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {!isRegister ? (
            <div className="mt-6 pt-5 border-t border-slate-100">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                Instant Demo Accounts
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => quickLogin('aarav@campusnotes.edu', 'Student@123', 'student')}
                  className="px-3.5 py-2.5 rounded-xl border border-indigo-100 bg-indigo-50/60 hover:bg-indigo-100/70 text-left transition-colors"
                >
                  <p className="text-xs font-bold text-indigo-800">Demo Student</p>
                  <p className="text-[11px] text-slate-500 font-code">aarav@campusnotes.edu</p>
                  <p className="text-[10px] text-indigo-600 font-code mt-0.5">Pass: Student@123</p>
                </button>
                <button
                  type="button"
                  onClick={() => quickLogin('admin@campusnotes.edu', 'Admin@123', 'admin')}
                  className="px-3.5 py-2.5 rounded-xl border border-teal-100 bg-teal-50/60 hover:bg-teal-100/70 text-left transition-colors"
                >
                  <p className="text-xs font-bold text-teal-800">Demo Admin</p>
                  <p className="text-[11px] text-slate-500 font-code">admin@campusnotes.edu</p>
                  <p className="text-[10px] text-teal-700 font-code mt-0.5">Pass: Admin@123</p>
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-6 pt-5 border-t border-slate-100 text-center text-xs text-slate-600">
              Already have a CampusNotes account?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-bold text-indigo-700 hover:underline"
              >
                Sign In here
              </button>
            </p>
          )}

          {dbInfo && (
            <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <Database className={`w-3.5 h-3.5 ${dbInfo.persistent ? 'text-emerald-600' : 'text-amber-500'}`} />
              <span>Database: {dbInfo.label}</span>
            </div>
          )}
        </div>
      </div>

      {resetOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-indigo-100 shadow-2xl w-full max-w-md p-6 animate-fade-up">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-editorial text-xl font-bold text-indigo-950 inline-flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-indigo-600" />
                Reset Student Password
              </h2>
              <button
                type="button"
                onClick={() => setResetOpen(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>

            {resetStep === 'request' ? (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Enter your registered student email to generate a 6-digit password reset code.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Registered Email</label>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="student@campusnotes.edu"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                {resetError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                    {resetError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-60"
                >
                  {resetBusy ? 'Generating…' : 'Get Reset Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-4">
                {generatedCode && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                    Reset code (valid 15 min): <strong className="font-code text-sm">{generatedCode}</strong>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">6-Digit Reset Code</label>
                  <input
                    type="text"
                    required
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-code tracking-widest"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">New Password</label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New strong password"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                  <PasswordStrengthMeter password={newPassword} />
                </div>
                {resetError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                    {resetError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 disabled:opacity-60"
                >
                  {resetBusy ? 'Updating…' : 'Update Password'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
