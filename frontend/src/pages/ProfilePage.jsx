import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  User,
  Mail,
  ShieldCheck,
  GraduationCap,
  Calendar,
  Hash,
  Building2,
  BookOpen,
  Crown,
  Lock,
  Award,
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Save,
  X,
  KeyRound,
  Download,
  Bookmark,
  FileText,
  Upload,
  LayoutDashboard,
  Activity,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, setStoredToken } from '../services/api';

export default function ProfilePage() {
  const { user, isAdmin, isStudent, taxonomy, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    rollNumber: '',
    departmentId: '',
    semesterId: '',
    bio: '',
  });

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwSaving, setPwSaving] = useState(false);
  const [showPwForm, setShowPwForm] = useState(false);

  const loadDetails = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await api.get('/auth/profile');
      setProfileData(data);
      const u = data.user || {};
      setForm({
        fullName: u.fullName || '',
        rollNumber: u.rollNumber || '',
        departmentId: u.departmentId ? String(u.departmentId) : '',
        semesterId: u.semesterId ? String(u.semesterId) : '',
        bio: u.bio || '',
      });
    } catch (err) {
      showToast(err.message || 'Could not load profile details', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
          <User className="w-8 h-8" />
        </div>
        <h1 className="font-editorial text-2xl font-bold text-slate-900">Sign in to view your profile</h1>
        <p className="text-sm text-slate-600 mt-1">
          Access your account details, academic info, security pass, and activity summary.
        </p>
        <div className="flex items-center justify-center gap-3 mt-5">
          <Link
            to="/auth?mode=login"
            className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700"
          >
            Sign In
          </Link>
          <Link
            to="/auth?mode=register"
            className="px-5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm font-bold hover:bg-emerald-100"
          >
            Join Now
          </Link>
        </div>
      </div>
    );
  }

  const u = profileData?.user || user;
  const stats = profileData?.stats || {};
  const standing = profileData?.standing || null;
  const subscription = profileData?.subscription || { planCode: 'free', planName: 'Free Starter', billingCycle: 'monthly', status: 'active', priceInr: 0 };
  const securityPass = profileData?.securityPass || { enabled: false, biometricEnabled: false, platformLabel: '' };
  const recentUploads = profileData?.recentUploads || [];
  const recentActivity = profileData?.recentActivity || [];

  const roleLabel = String(u.role || (isAdmin ? 'admin' : 'student'))
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const initials = (u.fullName || 'CN')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = isAdmin
        ? { fullName: form.fullName }
        : {
            fullName: form.fullName,
            rollNumber: form.rollNumber,
            departmentId: form.departmentId ? Number(form.departmentId) : null,
            semesterId: form.semesterId ? Number(form.semesterId) : null,
            bio: form.bio,
          };
      const updated = await api.put('/auth/profile', payload);
      setProfileData(updated);
      setEditing(false);
      await refreshProfile();
      showToast('Profile details updated successfully!');
    } catch (err) {
      showToast(err.message || 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      showToast('New passwords do not match', 'error');
      return;
    }
    setPwSaving(true);
    try {
      const res = await api.post('/auth/change-password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      if (res.token) setStoredToken(res.token);
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setShowPwForm(false);
      showToast(res.message || 'Password updated securely!');
    } catch (err) {
      showToast(err.message || 'Password update failed', 'error');
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Hero Profile Header */}
      <div
        className={`relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-xl ${
          isAdmin
            ? 'bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-600'
            : 'bg-gradient-to-br from-emerald-600 via-teal-600 to-indigo-700'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 sm:gap-5">
            <div
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl flex items-center justify-center text-white text-2xl sm:text-3xl font-extrabold shadow-lg ring-4 ring-white/30 shrink-0"
              style={{ backgroundColor: u.avatarColor || (isAdmin ? '#4F46E5' : '#0F766E') }}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-xs text-[11px] font-bold uppercase tracking-wider">
                  {isAdmin ? <ShieldCheck className="w-3.5 h-3.5" /> : <GraduationCap className="w-3.5 h-3.5" />}
                  {isAdmin ? `${roleLabel} Account` : 'Student Account'}
                </span>
                {isStudent && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-300/25 border border-amber-200/40 text-amber-100 text-[11px] font-bold uppercase">
                    <Crown className="w-3 h-3" /> {subscription.planName || subscription.planCode}
                  </span>
                )}
                {standing?.isBlocked ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/80 text-white text-[11px] font-bold">
                    <AlertTriangle className="w-3 h-3" /> Blocked 24h
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-400/25 text-emerald-100 text-[11px] font-bold">
                    <CheckCircle2 className="w-3 h-3" /> Active
                  </span>
                )}
              </div>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold truncate">{u.fullName}</h1>
              <p className="text-xs sm:text-sm text-white/85 truncate flex items-center gap-1.5 mt-0.5">
                <Mail className="w-3.5 h-3.5 shrink-0" /> {u.email}
              </p>
              {isStudent && (u.rollNumber || u.departmentCode) && (
                <p className="text-xs text-white/80 mt-1 font-code">
                  {u.rollNumber || 'No Roll Number'} {u.departmentCode ? `• ${u.departmentCode}` : ''} {u.semesterLabel ? `• ${u.semesterLabel}` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto sm:justify-end shrink-0">
            <button
              type="button"
              onClick={loadDetails}
              disabled={loading}
              className="h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/30 transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            {isAdmin ? (
              <Link
                to="/admin"
                className="h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-white text-indigo-700 text-xs font-bold border border-white hover:bg-indigo-50 shadow-sm whitespace-nowrap transition-colors"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" /> Admin Console
              </Link>
            ) : (
              <>
                <Link
                  to="/dashboard"
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-white text-indigo-700 text-xs font-bold border border-white hover:bg-indigo-50 shadow-sm whitespace-nowrap transition-colors"
                >
                  <LayoutDashboard className="w-4 h-4 shrink-0" /> Study Space
                </Link>
                <Link
                  to="/upload"
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold border border-amber-300 hover:bg-amber-300 shadow-sm whitespace-nowrap transition-colors"
                >
                  <Upload className="w-4 h-4 shrink-0" /> Upload Notes
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* KPI Summary Strip */}
      {isAdmin ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-indigo-100 rounded-2xl p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Active Students</p>
            <p className="text-2xl font-extrabold text-indigo-700 mt-1">{stats.activeStudents ?? 0}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">of {stats.totalStudents ?? 0} total</p>
          </div>
          <div className="bg-white border border-emerald-100 rounded-2xl p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Approved Notes</p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">{stats.approvedNotes ?? 0}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">of {stats.totalNotes ?? 0} total</p>
          </div>
          <div className="bg-white border border-amber-100 rounded-2xl p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Pending Review</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">{stats.pendingNotes ?? 0}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">awaiting approval</p>
          </div>
          <div className="bg-white border border-rose-100 rounded-2xl p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Open Reports</p>
            <p className="text-2xl font-extrabold text-rose-600 mt-1">{stats.openReports ?? 0}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">{stats.auditEvents ?? 0} audit events</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-indigo-100 rounded-2xl p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-indigo-500" /> Uploads
            </p>
            <p className="text-2xl font-extrabold text-indigo-700 mt-1">{stats.uploadsCount ?? 0}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">{stats.approvedUploadsCount ?? 0} approved</p>
          </div>
          <div className="bg-white border border-emerald-100 rounded-2xl p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Download className="w-3.5 h-3.5 text-emerald-500" /> Impact
            </p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">{stats.totalDownloadsReceived ?? 0}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">downloads received</p>
          </div>
          <div className="bg-white border border-amber-100 rounded-2xl p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Bookmark className="w-3.5 h-3.5 text-amber-500" /> Bookmarks
            </p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">{stats.bookmarksCount ?? 0}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">saved materials</p>
          </div>
          <div className="bg-white border border-sky-100 rounded-2xl p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-sky-500" /> Downloads
            </p>
            <p className="text-2xl font-extrabold text-sky-700 mt-1">{stats.downloadsHistoryCount ?? 0}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">{stats.reviewsCount ?? 0} reviews written</p>
          </div>
        </div>
      )}

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Account Details + Edit + Password */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white border border-indigo-100 rounded-3xl p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-5">
              <h2 className="font-editorial text-xl font-bold text-slate-900 flex items-center gap-2">
                <User className="w-5 h-5 text-indigo-600" />
                Account Profile Details
              </h2>
              {!editing ? (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100 whitespace-nowrap shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5 shrink-0" /> Edit Profile
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="h-9 inline-flex items-center justify-center gap-1 px-3.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <X className="w-3.5 h-3.5 shrink-0" /> Cancel
                </button>
              )}
            </div>

            {editing ? (
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-200 text-sm focus:ring-2 focus:ring-indigo-200 outline-none"
                    />
                  </div>
                  {isStudent && (
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Roll Number</label>
                      <input
                        type="text"
                        value={form.rollNumber}
                        onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
                        placeholder="e.g. CS23B014"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-200 text-sm font-code focus:ring-2 focus:ring-indigo-200 outline-none"
                      />
                    </div>
                  )}
                </div>

                {isStudent && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Department</label>
                        <select
                          value={form.departmentId}
                          onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-200 text-sm bg-white focus:ring-2 focus:ring-indigo-200 outline-none"
                        >
                          <option value="">Unassigned</option>
                          {(taxonomy.departments || []).map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.code} — {d.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Semester</label>
                        <select
                          value={form.semesterId}
                          onChange={(e) => setForm({ ...form, semesterId: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-200 text-sm bg-white focus:ring-2 focus:ring-indigo-200 outline-none"
                        >
                          <option value="">Unassigned</option>
                          {(taxonomy.semesters || []).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Bio</label>
                      <textarea
                        rows={3}
                        maxLength={500}
                        value={form.bio}
                        onChange={(e) => setForm({ ...form, bio: e.target.value })}
                        placeholder="Share your subjects, interests, or study focus…"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-200 text-sm focus:ring-2 focus:ring-indigo-200 outline-none"
                      />
                    </div>
                  </>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold shadow-sm hover:opacity-95 disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <User className="w-3.5 h-3.5" /> Full Name
                  </p>
                  <p className="font-bold text-slate-900 mt-1">{u.fullName}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5" /> Email Address
                  </p>
                  <p className="font-semibold text-slate-900 mt-1 break-all">{u.email}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Account Role
                  </p>
                  <p className="font-bold text-indigo-700 mt-1">{roleLabel}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> Member Since
                  </p>
                  <p className="font-semibold text-slate-900 mt-1">
                    {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}
                  </p>
                </div>

                {isStudent && (
                  <>
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Hash className="w-3.5 h-3.5" /> Roll Number
                      </p>
                      <p className="font-code font-bold text-slate-900 mt-1">{u.rollNumber || 'Not specified'}</p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5" /> Department
                      </p>
                      <p className="font-semibold text-slate-900 mt-1">
                        {u.departmentName ? `${u.departmentCode} — ${u.departmentName}` : u.departmentCode || 'Unassigned'}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <BookOpen className="w-3.5 h-3.5" /> Semester
                      </p>
                      <p className="font-semibold text-slate-900 mt-1">{u.semesterLabel || 'Unassigned'}</p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Account ID</p>
                      <p className="font-code font-bold text-slate-900 mt-1">#{u.id}</p>
                    </div>
                    <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Bio</p>
                      <p className="text-slate-700 mt-1 leading-relaxed">{u.bio || 'No bio added yet.'}</p>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Security / Password Change */}
          <div className="bg-white border border-indigo-100 rounded-3xl p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-editorial text-lg font-bold text-slate-900 flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-indigo-600" />
                  Password &amp; Authentication
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Changing your password automatically rotates your active session token.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPwForm((prev) => !prev)}
                className="h-9 inline-flex items-center justify-center px-3.5 rounded-xl border border-indigo-200 bg-white text-indigo-700 text-xs font-bold hover:bg-indigo-50 whitespace-nowrap shrink-0"
              >
                {showPwForm ? 'Hide Form' : 'Change Password'}
              </button>
            </div>

            {showPwForm && (
              <form onSubmit={handleChangePassword} className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="password"
                  required
                  placeholder="Current password"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="password"
                  required
                  placeholder="New password"
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="password"
                  required
                  placeholder="Confirm new password"
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <div className="sm:col-span-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={pwSaving}
                    className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {pwSaving ? 'Updating…' : 'Update Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Right Column: Subscription, Standing, Security Pass / Admin Activity */}
        <div className="space-y-6">
          {/* Security Pass Status */}
          <div className="bg-white border border-indigo-100 rounded-3xl p-5 shadow-xs space-y-3">
            <h3 className="font-editorial text-lg font-bold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-indigo-600" />
              Security Pass
            </h3>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-semibold">App Lock PIN</span>
              <span
                className={`px-2.5 py-0.5 rounded-full font-bold ${
                  securityPass.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {securityPass.enabled ? 'Enabled' : 'Not Set'}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-semibold">Biometrics</span>
              <span className="font-bold text-slate-800">{securityPass.biometricEnabled ? 'Active' : 'Off'}</span>
            </div>
            {securityPass.platformLabel && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-semibold">Device</span>
                <span className="font-code text-slate-700">{securityPass.platformLabel}</span>
              </div>
            )}
          </div>

          {isStudent && (
            <>
              {/* Subscription Card */}
              <div className="bg-gradient-to-br from-indigo-50 via-white to-violet-50 border border-indigo-200 rounded-3xl p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-editorial text-lg font-bold text-indigo-950 flex items-center gap-2">
                    <Crown className="w-4 h-4 text-amber-500" />
                    Subscription Plan
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                      subscription.status === 'payment_hold'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {subscription.status === 'payment_hold' ? 'Payment Hold' : subscription.status}
                  </span>
                </div>
                <p className="text-xl font-extrabold text-indigo-700">{subscription.planName}</p>
                <p className="text-xs text-slate-600">
                  {subscription.priceInr > 0
                    ? `₹${subscription.priceInr} / ${subscription.billingCycle}`
                    : 'Free forever academic plan'}
                </p>
                <Link
                  to="/plans"
                  className="inline-flex items-center justify-center w-full px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                >
                  {subscription.planCode === 'free' ? 'Upgrade Plan' : 'Manage Plan'}
                </Link>
              </div>

              {/* Account Standing Card */}
              {standing && (
                <div className="bg-white border border-indigo-100 rounded-3xl p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-editorial text-lg font-bold text-slate-900 flex items-center gap-2">
                      <Award className="w-4 h-4 text-emerald-600" />
                      Account Standing
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                      {standing.tier}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                      <p className="text-lg font-extrabold text-emerald-700">+{standing.rewardPoints}</p>
                      <p className="text-[10px] font-bold text-emerald-800 uppercase">Rewards</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100">
                      <p className="text-lg font-extrabold text-rose-700">-{standing.penaltyPoints}</p>
                      <p className="text-[10px] font-bold text-rose-800 uppercase">Penalties</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-100">
                      <p className="text-lg font-extrabold text-amber-700">{standing.warningsCount}/7</p>
                      <p className="text-[10px] font-bold text-amber-800 uppercase">Warnings</p>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Net Score: <strong className="text-slate-800">{standing.netScore}</strong> • More than 7 warnings triggers a 24h auto-block.
                  </p>
                </div>
              )}
            </>
          )}

          {isAdmin && (
            <div className="bg-white border border-indigo-100 rounded-3xl p-5 shadow-xs space-y-3">
              <h3 className="font-editorial text-lg font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-600" />
                Recent Admin Actions
              </h3>
              {recentActivity.length === 0 ? (
                <p className="text-xs text-slate-500">No recent moderation actions recorded.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {recentActivity.map((act) => (
                    <div key={act.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                      <p className="font-code font-bold text-indigo-700">{act.action}</p>
                      {act.details && <p className="text-slate-600 mt-0.5 line-clamp-2">{act.details}</p>}
                      <p className="text-[10px] text-slate-400 mt-1">
                        {act.createdAt ? new Date(act.createdAt).toLocaleString() : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Student Recent Uploads */}
      {isStudent && (
        <div className="bg-white border border-indigo-100 rounded-3xl p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-editorial text-xl font-bold text-slate-900">Recent Uploaded Notes</h2>
            <Link to="/dashboard" className="text-xs font-bold text-indigo-600 hover:underline">
              View All in Study Space →
            </Link>
          </div>
          {recentUploads.length === 0 ? (
            <p className="text-sm text-slate-500">You haven’t uploaded any notes yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {recentUploads.map((note) => (
                <Link
                  key={note.id}
                  to={`/notes/${note.id}`}
                  className="p-4 rounded-2xl border border-slate-100 bg-slate-50/70 hover:bg-indigo-50/50 hover:border-indigo-200 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-code text-[11px] font-bold text-indigo-700">
                      {note.subjectCode || note.fileType}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${
                        note.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : note.status === 'pending'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {note.status}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 line-clamp-1">{note.title}</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {note.fileType} • {note.downloadCount} downloads
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
