import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, UserCheck, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PasswordStrengthMeter from '../components/PasswordStrengthMeter';

export default function AuthPage() {
  const { login, register, taxonomy } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState(searchParams.get('mode') === 'register' ? 'register' : 'login');

  useEffect(() => {
    if (searchParams.get('mode') === 'register') {
      setMode('register');
    }
  }, [searchParams]);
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const user = await login({ email: form.email, password: form.password, role });
        showToast(`Welcome back, ${user.fullName}!`);
        navigate(user.role !== 'student' ? '/admin' : '/');
      } else {
        const user = await register(form);
        showToast(`Account created for ${user.fullName}!`);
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
    <div className="max-w-lg mx-auto px-4 py-12 animate-fade-up">
      <div className="bg-white/95 backdrop-blur-md border border-indigo-100 rounded-3xl p-7 shadow-xl shadow-indigo-900/10">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/30">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-editorial text-2xl font-bold text-[#13294B]">
              {mode === 'login' ? 'Welcome back to CampusNotes' : 'Create Student Account'}
            </h1>
            <p className="text-xs text-slate-500">
              {mode === 'login'
                ? 'Protected with rate limiting, bcrypt & JWT sessions'
                : 'Join your college academic resource library'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F4F1EA] mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'login' ? 'bg-white text-[#13294B] shadow-xs' : 'text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setRole('student');
              setError('');
            }}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'register' ? 'bg-white text-[#13294B] shadow-xs' : 'text-slate-600'
            }`}
          >
            Student Register
          </button>
        </div>

        {mode === 'login' && (
          <div className="flex items-center gap-2 mb-5">
            <button
              type="button"
              onClick={() => setRole('student')}
              className={`flex-1 py-2 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                role === 'student'
                  ? 'border-[#13294B] bg-[#13294B]/6 text-[#13294B]'
                  : 'border-[#E5E0D5] text-slate-600'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" /> Student
            </button>
            <button
              type="button"
              onClick={() => setRole('admin')}
              className={`flex-1 py-2 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                role === 'admin'
                  ? 'border-[#13294B] bg-[#13294B]/6 text-[#13294B]'
                  : 'border-[#E5E0D5] text-slate-600'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Admin
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Priya Verma"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD5C7] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Roll Number</label>
                  <input
                    type="text"
                    value={form.rollNumber}
                    onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
                    placeholder="CSE-24-101"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD5C7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Department</label>
                  <select
                    value={form.departmentId}
                    onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#DCD5C7] text-sm bg-white"
                  >
                    {taxonomy.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">College Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder={role === 'admin' ? 'admin@campusnotes.edu' : 'aarav@campusnotes.edu'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD5C7] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Password</label>
            <input
              type="password"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD5C7] text-sm"
            />
            {mode === 'register' && <PasswordStrengthMeter password={form.password} />}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white text-sm font-bold hover:from-indigo-700 hover:via-violet-700 hover:to-fuchsia-700 shadow-md shadow-indigo-500/25 transition-all active:scale-95 inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#EFECE4]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
            Instant Demo Accounts
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => quickLogin('aarav@campusnotes.edu', 'Student@123', 'student')}
              className="px-3 py-2 rounded-xl border border-[#E5E0D5] bg-[#FAF8F4] hover:bg-[#EFECE4] text-left transition-colors"
            >
              <p className="text-xs font-bold text-[#13294B]">Demo Student</p>
              <p className="text-[11px] text-slate-500 font-code">aarav@campusnotes.edu</p>
            </button>
            <button
              type="button"
              onClick={() => quickLogin('admin@campusnotes.edu', 'Admin@123', 'admin')}
              className="px-3 py-2 rounded-xl border border-[#E5E0D5] bg-[#FAF8F4] hover:bg-[#EFECE4] text-left transition-colors"
            >
              <p className="text-xs font-bold text-[#0F766E]">Demo Admin</p>
              <p className="text-[11px] text-slate-500 font-code">admin@campusnotes.edu</p>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
