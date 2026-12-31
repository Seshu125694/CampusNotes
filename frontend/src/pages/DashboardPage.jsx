import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  Upload,
  History,
  UserCog,
  Trash2,
  Download,
  Clock,
  CheckCircle2,
  XCircle,
  Lock,
  Folder,
  CalendarClock,
  Plus,
  Fingerprint,
  ShieldCheck,
  Crown,
  Award,
  AlertTriangle,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, setStoredToken } from '../services/api';
import NoteCard from '../components/NoteCard';
import PasswordStrengthMeter from '../components/PasswordStrengthMeter';
import {
  clearRegisteredPasskey,
  detectClientPlatform,
  isBiometricAvailable,
  registerPlatformPasskey,
} from '../utils/biometricPass';

export default function DashboardPage() {
  const { user, stats, taxonomy, isStudent, refreshProfile, securityPass, refreshSecurityPass, lockApp, subscription } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState('uploads');
  const [pinInput, setPinInput] = useState('');
  const [bioToggle, setBioToggle] = useState(false);
  const [bioSupported, setBioSupported] = useState(false);

  useEffect(() => {
    isBiometricAvailable().then(setBioSupported);
  }, []);
  const [myNotes, setMyNotes] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [history, setHistory] = useState([]);
  const [collections, setCollections] = useState([]);
  const [activeCollection, setActiveCollection] = useState(null);
  const [collectionNotes, setCollectionNotes] = useState([]);
  const [newColForm, setNewColForm] = useState({ name: '', color: 'indigo' });

  const [exams, setExams] = useState([]);
  const [newExam, setNewExam] = useState({ subjectCode: '', title: '', examDate: '' });
  const [standing, setStanding] = useState(null);
  const [maintenance, setMaintenance] = useState({ enabled: false, message: '' });
  const [loading, setLoading] = useState(true);

  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    rollNumber: user?.rollNumber || '',
    departmentId: user?.departmentId ? String(user.departmentId) : '',
    semesterId: user?.semesterId ? String(user.semesterId) : '',
    bio: user?.bio || '',
  });

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });

  useEffect(() => {
    if (user) {
      setProfileForm({
        fullName: user.fullName || '',
        rollNumber: user.rollNumber || '',
        departmentId: user.departmentId ? String(user.departmentId) : '',
        semesterId: user.semesterId ? String(user.semesterId) : '',
        bio: user.bio || '',
      });
    }
  }, [user]);

  const loadWorkspace = useCallback(async () => {
    if (!isStudent) return;
    setLoading(true);
    try {
      const [uploadsRes, bookmarksRes, historyRes, colRes, examRes, standingRes, healthRes] = await Promise.all([
        api.get('/notes?mine=true'),
        api.get('/notes/bookmarks'),
        api.get('/notes/downloads/history'),
        api.get('/notes/collections'),
        api.get('/auth/exams'),
        api.get('/auth/standing'),
        api.get('/health'),
      ]);
      setMyNotes(uploadsRes.notes || []);
      setBookmarks(bookmarksRes.notes || []);
      setHistory(historyRes.history || []);
      setCollections(colRes.collections || []);
      setExams(examRes.exams || []);
      setStanding(standingRes?.standing || null);
      if (healthRes?.maintenance) setMaintenance(healthRes.maintenance);
    } finally {
      setLoading(false);
    }
  }, [isStudent]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleDeleteNote = async (noteId) => {
    try {
      await api.delete(`/notes/${noteId}`);
      setMyNotes((prev) => prev.filter((n) => n.id !== noteId));
      showToast('Upload deleted.');
      await refreshProfile();
    } catch (err) {
      showToast(err.message || 'Delete failed', 'error');
    }
  };

  const handleToggleBookmark = async (noteId) => {
    try {
      await api.post(`/notes/${noteId}/bookmark`, {});
      setBookmarks((prev) => prev.filter((n) => n.id !== noteId));
      showToast('Removed from bookmarks.');
      await refreshProfile();
    } catch (err) {
      showToast(err.message || 'Failed to update bookmark', 'error');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await api.put('/auth/profile', profileForm);
      await refreshProfile();
      showToast('Profile updated successfully.');
    } catch (err) {
      showToast(err.message || 'Update failed', 'error');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/auth/change-password', pwForm);
      if (res.token) setStoredToken(res.token);
      setPwForm({ currentPassword: '', newPassword: '' });
      showToast('Password updated and active session token rotated.');
    } catch (err) {
      showToast(err.message || 'Password change failed', 'error');
    }
  };

  const handleCreateCollection = async (e) => {
    e.preventDefault();
    if (!newColForm.name.trim()) return;
    try {
      await api.post('/notes/collections', newColForm);
      setNewColForm({ name: '', color: 'indigo' });
      showToast('Study folder created!');
      await loadWorkspace();
    } catch (err) {
      showToast(err.message || 'Could not create folder', 'error');
    }
  };

  const handleOpenCollection = async (col) => {
    setActiveCollection(col);
    try {
      const res = await api.get(`/notes/collections/${col.id}/notes`);
      setCollectionNotes(res.notes || []);
    } catch (err) {
      showToast(err.message || 'Could not load folder notes', 'error');
    }
  };

  const handleDeleteCollection = async (colId) => {
    try {
      await api.delete(`/notes/collections/${colId}`);
      if (activeCollection?.id === colId) {
        setActiveCollection(null);
        setCollectionNotes([]);
      }
      showToast('Study folder deleted.');
      await loadWorkspace();
    } catch (err) {
      showToast(err.message || 'Delete failed', 'error');
    }
  };

  const handleCreateExam = async (e) => {
    e.preventDefault();
    try {
      await api.post('/auth/exams', newExam);
      setNewExam({ subjectCode: '', title: '', examDate: '' });
      showToast('Exam deadline added!');
      await loadWorkspace();
    } catch (err) {
      showToast(err.message || 'Could not add exam', 'error');
    }
  };

  const handleToggleExam = async (examId) => {
    try {
      await api.patch(`/auth/exams/${examId}/toggle`, {});
      await loadWorkspace();
    } catch (err) {
      showToast(err.message || 'Update failed', 'error');
    }
  };

  const handleDeleteExam = async (examId) => {
    try {
      await api.delete(`/auth/exams/${examId}`);
      showToast('Exam removed.');
      await loadWorkspace();
    } catch (err) {
      showToast(err.message || 'Delete failed', 'error');
    }
  };

  if (!isStudent) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <p className="font-editorial text-2xl text-[#13294B]">Please sign in with a student account.</p>
        <Link to="/auth" className="inline-block mt-4 px-5 py-2 rounded-xl bg-[#13294B] text-white text-sm font-semibold">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {maintenance?.enabled && (
        <div className="mb-6 bg-indigo-50 border-2 border-indigo-300 rounded-2xl p-4 flex items-start gap-3 shadow-sm animate-fade-up">
          <Wrench className="w-5 h-5 text-indigo-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-extrabold text-indigo-950">Account Maintenance Notice</p>
            <p className="text-xs text-indigo-800 mt-0.5">{maintenance.message}</p>
          </div>
        </div>
      )}

      {standing?.isBlocked && (
        <div className="mb-6 bg-rose-50 border-2 border-rose-300 rounded-2xl p-4 flex items-start gap-3 shadow-sm animate-fade-up">
          <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-extrabold text-rose-900">
              Account Blocked for 24 Hours ({standing.warningsCount} Warnings — Limit is 7)
            </p>
            <p className="text-xs text-rose-800 mt-0.5">
              Remaining time: {standing.remainingText}. Last reason: {standing.lastReason || 'Policy violation'}.
            </p>
          </div>
        </div>
      )}

      {subscription?.onHold && (
        <div className="mb-6 bg-amber-50 border-2 border-amber-300 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm animate-fade-up">
          <div>
            <p className="text-sm font-extrabold text-amber-900">
              ⚠️ Payment Required: Your {subscription.planName} Plan Is On Hold
            </p>
            <p className="text-xs text-amber-800 mt-1">
              We found no verified Razorpay transaction for your upgraded account. Complete your ₹
              {Number(subscription.requiredAmountInr || 499).toLocaleString('en-IN')} payment to restore full access.
            </p>
          </div>
          <Link
            to="/plans"
            className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 text-center"
          >
            Pay ₹{Number(subscription.requiredAmountInr || 499).toLocaleString('en-IN')} with Razorpay →
          </Link>
        </div>
      )}

      <div className="bg-gradient-to-r from-indigo-900 via-violet-800 to-fuchsia-700 text-white rounded-3xl p-6 sm:p-7 mb-7 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-lg shadow-indigo-900/15 animate-fade-up">
        <div className="flex items-center gap-4">
          <div
            className="w-16 h-16 rounded-2xl text-white text-2xl font-bold flex items-center justify-center shrink-0 ring-4 ring-white/25 shadow-md"
            style={{ backgroundColor: user?.avatarColor || '#4F46E5' }}
          >
            {user?.fullName?.[0] || 'S'}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-white">
                {user?.fullName}
              </h1>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                  subscription?.onHold
                    ? 'bg-amber-500/25 border-amber-300 text-amber-100'
                    : subscription?.planCode === 'campus'
                    ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                    : subscription?.planCode === 'pro'
                    ? 'bg-emerald-400/20 border-emerald-300/60 text-emerald-200'
                    : 'bg-white/15 border-white/25 text-indigo-100'
                }`}
              >
                <Crown className="w-3 h-3" />
                {subscription?.onHold
                  ? `${subscription.planCode.toUpperCase()} — ON HOLD`
                  : (subscription?.planCode || 'free').toUpperCase()}
              </span>
            </div>
            <p className="text-xs text-indigo-100 mt-0.5">
              {user?.email} • {user?.rollNumber || 'Roll # unset'} • {user?.departmentCode || 'Dept unset'}
            </p>
            <Link
              to="/plans"
              className="inline-flex items-center gap-1.5 mt-2.5 px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-bold text-white transition-all active:scale-95"
            >
              <Crown className="w-3.5 h-3.5 text-amber-300" />
              {subscription?.planCode && subscription.planCode !== 'free'
                ? 'Manage Plan & Receipts'
                : 'Upgrade with Razorpay'}
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setTab('uploads')}
            className={`text-left px-4 py-3 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 border border-white/25 kpi-indigo-flow hover:-translate-y-0.5 transition-all cursor-pointer ${
              tab === 'uploads' ? 'ring-2 ring-white/80' : ''
            }`}
          >
            <p className="text-[11px] uppercase font-bold text-indigo-100">Uploads</p>
            <p className="text-2xl font-extrabold text-white">{stats?.uploadsCount ?? myNotes.length}</p>
            <p className="text-[10px] text-indigo-100/85 mt-0.5">Flow • View uploads</p>
          </button>
          <button
            type="button"
            onClick={() => setTab('standing')}
            className={`text-left px-4 py-3 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 border border-white/25 kpi-emerald-shimmer hover:-translate-y-0.5 transition-all cursor-pointer ${
              tab === 'standing' ? 'ring-2 ring-white/80' : ''
            }`}
          >
            <p className="text-[11px] uppercase font-bold text-emerald-100">Impact</p>
            <p className="text-2xl font-extrabold text-white">{stats?.totalDownloadsReceived ?? 0}</p>
            <p className="text-[10px] text-emerald-100/85 mt-0.5">Shimmer • Standing</p>
          </button>
          <button
            type="button"
            onClick={() => setTab('bookmarks')}
            className={`text-left px-4 py-3 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 border border-white/25 kpi-amber-pulse hover:-translate-y-0.5 transition-all cursor-pointer ${
              tab === 'bookmarks' ? 'ring-2 ring-white/80' : ''
            }`}
          >
            <p className="text-[11px] uppercase font-bold text-amber-100">Bookmarks</p>
            <p className="text-2xl font-extrabold text-white">{bookmarks.length}</p>
            <p className="text-[10px] text-amber-100/85 mt-0.5">Scan • Saved notes</p>
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`text-left px-4 py-3 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 border border-white/25 kpi-sky-wave hover:-translate-y-0.5 transition-all cursor-pointer ${
              tab === 'history' ? 'ring-2 ring-white/80' : ''
            }`}
          >
            <p className="text-[11px] uppercase font-bold text-sky-100">Downloads</p>
            <p className="text-2xl font-extrabold text-white">{history.length}</p>
            <p className="text-[10px] text-sky-100/85 mt-0.5">Wave • View history</p>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-6">
        {[
          { id: 'uploads', label: 'My Uploads', icon: Upload },
          { id: 'collections', label: `Study Folders (${collections.length})`, icon: Folder },
          { id: 'exams', label: `Exam Countdown (${exams.filter((x) => !x.isCompleted).length})`, icon: CalendarClock },
          { id: 'bookmarks', label: 'Bookmarked Notes', icon: Bookmark },
          { id: 'history', label: 'Download History', icon: History },
          { id: 'standing', label: `Rewards & Warnings (${standing?.warningsCount ?? 0}/7)`, icon: Award },
          { id: 'profile', label: 'Profile & Security', icon: UserCog },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                tab === item.id
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25'
                  : 'bg-white border border-indigo-100 text-slate-700 hover:bg-indigo-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}

        <Link
          to="/upload"
          className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-bold hover:from-emerald-600 hover:to-teal-700 shadow-md shadow-emerald-500/20 active:scale-95 transition-all"
        >
          <Upload className="w-3.5 h-3.5" /> New Upload
        </Link>
      </div>

      {loading ? (
        <div className="h-48 bg-white border border-[#E5E0D5] rounded-2xl animate-pulse" />
      ) : tab === 'uploads' ? (
        myNotes.length === 0 ? (
          <div className="bg-white border border-[#E5E0D5] rounded-2xl p-10 text-center">
            <p className="text-slate-600 text-sm">You haven&apos;t uploaded any study notes yet.</p>
            <Link to="/upload" className="inline-block mt-3 px-4 py-2 rounded-lg bg-[#13294B] text-white text-xs font-semibold">
              Upload Your First Resource
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {myNotes.map((note) => (
              <div
                key={note.id}
                className="bg-white border border-[#E5E0D5] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-code text-xs font-semibold px-2 py-0.5 rounded bg-[#13294B]/8 text-[#13294B]">
                      {note.subjectCode}
                    </span>
                    {note.status === 'approved' && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                        <CheckCircle2 className="w-3 h-3" /> Approved
                      </span>
                    )}
                    {note.status === 'pending' && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">
                        <Clock className="w-3 h-3" /> Pending Review
                      </span>
                    )}
                    {note.status === 'rejected' && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
                        <XCircle className="w-3 h-3" /> Rejected
                      </span>
                    )}
                  </div>
                  <Link to={`/notes/${note.id}`} className="font-bold text-slate-900 hover:underline">
                    {note.title}
                  </Link>
                  {note.rejectionReason && (
                    <p className="text-xs text-rose-700 mt-1">Reason: {note.rejectionReason}</p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500">{note.downloadCount} downloads</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(note.id)}
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50"
                    title="Delete upload"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'collections' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateCollection}
            className="bg-white border border-indigo-100 rounded-2xl p-5 flex flex-wrap items-center gap-3"
          >
            <input
              type="text"
              required
              value={newColForm.name}
              onChange={(e) => setNewColForm({ ...newColForm, name: e.target.value })}
              placeholder="New study folder name (e.g. Semester 4 Finals)…"
              className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-indigo-100 text-sm"
            />
            <select
              value={newColForm.color}
              onChange={(e) => setNewColForm({ ...newColForm, color: e.target.value })}
              className="px-3 py-2 rounded-xl border border-indigo-100 text-xs font-semibold bg-white"
            >
              <option value="indigo">Indigo</option>
              <option value="emerald">Emerald</option>
              <option value="amber">Amber</option>
              <option value="rose">Rose</option>
              <option value="violet">Violet</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" /> Create Folder
            </button>
          </form>

          {collections.length === 0 ? (
            <div className="bg-white border border-indigo-100 rounded-2xl p-10 text-center text-sm text-slate-500">
              No study folders yet. Create one above or click the folder icon on any note card!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {collections.map((col) => (
                <div
                  key={col.id}
                  className={`bg-white border rounded-2xl p-4 flex items-center justify-between transition-all ${
                    activeCollection?.id === col.id ? 'border-indigo-500 ring-2 ring-indigo-200' : 'border-indigo-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenCollection(col)}
                    className="flex items-center gap-3 text-left flex-1 min-w-0"
                  >
                    <span className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                      <Folder className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{col.name}</p>
                      <p className="text-xs text-slate-500">{col.notesCount} saved notes</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCollection(col.id)}
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50"
                    title="Delete folder"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeCollection && (
            <div className="space-y-3 pt-2">
              <h3 className="font-editorial text-xl font-bold text-indigo-950">
                Notes in &ldquo;{activeCollection.name}&rdquo; ({collectionNotes.length})
              </h3>
              {collectionNotes.length === 0 ? (
                <p className="text-sm text-slate-500 bg-white border border-indigo-100 rounded-2xl p-6">
                  This folder is empty. Use &ldquo;Save to Folder&rdquo; on any note in the Library to add it here.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {collectionNotes.map((note, idx) => (
                    <NoteCard key={note.id} index={idx} note={note} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : tab === 'exams' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateExam}
            className="bg-white border border-indigo-100 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3"
          >
            <input
              type="text"
              value={newExam.subjectCode}
              onChange={(e) => setNewExam({ ...newExam, subjectCode: e.target.value })}
              placeholder="Code (e.g. CS501)"
              className="px-3.5 py-2 rounded-xl border border-indigo-100 text-sm font-code"
            />
            <input
              type="text"
              required
              value={newExam.title}
              onChange={(e) => setNewExam({ ...newExam, title: e.target.value })}
              placeholder="Exam / Lab title…"
              className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-indigo-100 text-sm"
            />
            <div className="flex gap-2">
              <input
                type="date"
                required
                value={newExam.examDate}
                onChange={(e) => setNewExam({ ...newExam, examDate: e.target.value })}
                className="flex-1 px-3 py-2 rounded-xl border border-indigo-100 text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-bold shrink-0"
              >
                Add
              </button>
            </div>
          </form>

          {exams.length === 0 ? (
            <div className="bg-white border border-indigo-100 rounded-2xl p-10 text-center text-sm text-slate-500">
              No upcoming exams scheduled. Add your next exam above to track your countdown!
            </div>
          ) : (
            <div className="space-y-3">
              {exams.map((ex) => {
                const daysLeft = Math.ceil(
                  (new Date(`${ex.examDate}T23:59:59`).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
                );
                return (
                  <div
                    key={ex.id}
                    className={`bg-white border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      ex.isCompleted ? 'border-emerald-200 opacity-75' : 'border-indigo-100'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={ex.isCompleted}
                        onChange={() => handleToggleExam(ex.id)}
                        className="w-4 h-4 accent-emerald-600 cursor-pointer"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          {ex.subjectCode && (
                            <span className="font-code text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                              {ex.subjectCode}
                            </span>
                          )}
                          <p className={`text-sm font-bold ${ex.isCompleted ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                            {ex.title}
                          </p>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">Exam Date: {ex.examDate}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`text-xs font-bold px-3 py-1 rounded-full ${
                          ex.isCompleted
                            ? 'bg-emerald-50 text-emerald-700'
                            : daysLeft <= 3
                            ? 'bg-rose-100 text-rose-700'
                            : daysLeft <= 10
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-indigo-50 text-indigo-700'
                        }`}
                      >
                        {ex.isCompleted
                          ? 'Completed'
                          : daysLeft < 0
                          ? 'Past Due'
                          : daysLeft === 0
                          ? 'Today!'
                          : `${daysLeft} days left`}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteExam(ex.id)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : tab === 'bookmarks' ? (
        bookmarks.length === 0 ? (
          <div className="bg-white border border-[#E5E0D5] rounded-2xl p-10 text-center text-sm text-slate-500">
            No bookmarked notes yet. Bookmark any resource from the library for quick exam revision.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {bookmarks.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                canBookmark
                onToggleBookmark={handleToggleBookmark}
              />
            ))}
          </div>
        )
      ) : tab === 'history' ? (
        <div className="bg-white border border-[#E5E0D5] rounded-2xl overflow-hidden">
          {history.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No downloads recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-[#FAF8F4] border-b border-[#E5E0D5] text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Resource</th>
                  <th className="px-5 py-3">Subject</th>
                  <th className="px-5 py-3">Format</th>
                  <th className="px-5 py-3">Downloaded</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE3]">
                {history.map((item) => (
                  <tr key={item.download_id} className="hover:bg-[#FAF8F4]/70">
                    <td className="px-5 py-3.5 font-medium text-slate-800">
                      <Link to={`/notes/${item.note_id}`} className="hover:underline">
                        {item.title}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 font-code text-xs text-slate-600">{item.subject_code}</td>
                    <td className="px-5 py-3.5 font-code text-xs">{item.file_type}</td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {new Date(item.downloaded_at).toLocaleString()}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <a
                        href={api.downloadUrl(item.note_id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#13294B] hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" /> Re-download
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </div>
      ) : tab === 'standing' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-2xl p-5 shadow-md">
              <p className="text-[11px] font-bold uppercase text-emerald-100">Reward Points</p>
              <p className="text-3xl font-extrabold mt-1">+{standing?.rewardPoints ?? 0}</p>
              <p className="text-[11px] text-emerald-100 mt-1">Tier: {standing?.tier || 'Starter'}</p>
            </div>
            <div className="bg-gradient-to-br from-rose-500 to-pink-600 text-white rounded-2xl p-5 shadow-md">
              <p className="text-[11px] font-bold uppercase text-rose-100">Penalty Points</p>
              <p className="text-3xl font-extrabold mt-1">-{standing?.penaltyPoints ?? 0}</p>
              <p className="text-[11px] text-rose-100 mt-1">Net Score: {standing?.netScore ?? 0}</p>
            </div>
            <div className="bg-gradient-to-br from-amber-500 to-orange-500 text-white rounded-2xl p-5 shadow-md">
              <p className="text-[11px] font-bold uppercase text-amber-100">Warnings</p>
              <p className="text-3xl font-extrabold mt-1">{standing?.warningsCount ?? 0} / 7</p>
              <p className="text-[11px] text-amber-100 mt-1">&gt;7 warnings = 24h auto-block</p>
            </div>
            <div className="bg-white border border-indigo-100 rounded-2xl p-5 shadow-sm">
              <p className="text-[11px] font-bold uppercase text-indigo-600">Account Status</p>
              <p className={`text-xl font-extrabold mt-1.5 ${standing?.isBlocked ? 'text-rose-700' : 'text-emerald-700'}`}>
                {standing?.isBlocked ? 'Blocked (24h)' : 'Good Standing'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {standing?.isBlocked
                  ? `Unlocks in ${standing.remainingText}`
                  : `${standing?.warningsRemainingBeforeBlock ?? 8} left before 24h block`}
              </p>
            </div>
          </div>

          <div className="bg-white border border-indigo-100 rounded-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-indigo-50 bg-indigo-50/50 text-xs font-bold uppercase text-indigo-800">
              Rewards, Penalties &amp; Warnings Ledger
            </div>
            {!standing?.events?.length ? (
              <p className="p-8 text-center text-sm text-slate-500">
                Clean record! No penalties or warnings recorded on your account.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-100 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Type</th>
                      <th className="px-5 py-3">Points</th>
                      <th className="px-5 py-3">Reason</th>
                      <th className="px-5 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {standing.events.map((ev) => (
                      <tr key={ev.id}>
                        <td className="px-5 py-3 font-bold uppercase text-[11px]">
                          <span
                            className={`px-2 py-0.5 rounded-full ${
                              ev.event_type === 'reward'
                                ? 'bg-emerald-50 text-emerald-700'
                                : ev.event_type === 'unblock'
                                ? 'bg-indigo-50 text-indigo-700'
                                : ev.event_type === 'warning'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {ev.event_type}
                          </span>
                        </td>
                        <td className="px-5 py-3 font-code font-bold">
                          {ev.points_delta > 0 ? `+${ev.points_delta}` : ev.points_delta === 0 ? '—' : ev.points_delta}
                        </td>
                        <td className="px-5 py-3 text-slate-700">{ev.reason}</td>
                        <td className="px-5 py-3 text-xs text-slate-500">
                          {new Date(ev.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSaveProfile} className="bg-white border border-[#E5E0D5] rounded-2xl p-6 space-y-4">
            <h2 className="font-editorial text-xl font-bold text-[#13294B]">Profile Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                <input
                  type="text"
                  value={profileForm.fullName}
                  onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DCD5C7] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Roll Number</label>
                <input
                  type="text"
                  value={profileForm.rollNumber}
                  onChange={(e) => setProfileForm({ ...profileForm, rollNumber: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DCD5C7] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Department</label>
                <select
                  value={profileForm.departmentId}
                  onChange={(e) => setProfileForm({ ...profileForm, departmentId: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DCD5C7] text-sm bg-white"
                >
                  <option value="">Select Department</option>
                  {taxonomy.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Semester</label>
                <select
                  value={profileForm.semesterId}
                  onChange={(e) => setProfileForm({ ...profileForm, semesterId: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DCD5C7] text-sm bg-white"
                >
                  <option value="">Select Semester</option>
                  {taxonomy.semesters.map((sem) => (
                    <option key={sem.id} value={sem.id}>
                      {sem.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Academic Bio</label>
              <textarea
                rows={3}
                value={profileForm.bio}
                onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#DCD5C7] text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#13294B] text-white text-sm font-semibold hover:bg-[#1E3D6E]"
            >
              Save Changes
            </button>
          </form>

          <form onSubmit={handleChangePassword} className="bg-white border border-[#E5E0D5] rounded-2xl p-6 space-y-4 h-fit">
            <h2 className="font-editorial text-xl font-bold text-[#13294B] inline-flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#0F766E]" />
              Account Security
            </h2>
            <p className="text-xs text-slate-500">
              Changing your password revokes your old JWT session token and issues a new rotated token.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#DCD5C7] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">New Password</label>
              <input
                type="password"
                required
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#DCD5C7] text-sm"
              />
              <PasswordStrengthMeter password={pwForm.newPassword} />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D635C]"
            >
              Update Password
            </button>
          </form>

          {/* App Security Pass (Android, iOS & Windows 10/11) */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const platform = detectClientPlatform();
                if (bioToggle && bioSupported) {
                  await registerPlatformPasskey(user);
                }
                await api.post('/auth/security-pass/setup', {
                  pin: pinInput,
                  biometricEnabled: bioToggle,
                  platformLabel: platform,
                });
                setPinInput('');
                await refreshSecurityPass();
                showToast(`Security Pass enabled for ${platform}!`);
              } catch (err) {
                showToast(err.message || 'Could not save Security Pass', 'error');
              }
            }}
            className="lg:col-span-2 bg-white border border-indigo-100 rounded-2xl p-6 space-y-4 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-editorial text-xl font-bold text-indigo-950 inline-flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-indigo-600" />
                  App Security Pass (Android, iOS &amp; Windows 10/11)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Protect your study workspace with a 4–8 digit Security PIN and optional device biometrics (Windows Hello, Face ID, or Android Fingerprint).
                </p>
              </div>
              <span
                className={`text-xs font-bold px-3 py-1 rounded-full ${
                  securityPass?.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {securityPass?.enabled ? `Active (${securityPass.platformLabel || detectClientPlatform()})` : 'Not Configured'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {securityPass?.enabled ? 'New Security PIN (4–8 digits)' : 'Set Security PIN (4–8 digits)'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4,8}"
                  required
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  placeholder="Enter 4–8 digit PIN"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-100 text-sm font-code"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-indigo-50/50 border border-indigo-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bioToggle}
                  disabled={!bioSupported}
                  onChange={(e) => setBioToggle(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
                <Fingerprint className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="text-xs font-semibold text-slate-700">
                  {bioSupported
                    ? `Enable Biometric / ${detectClientPlatform() === 'Windows 10/11' ? 'Windows Hello' : 'Passkey'} Unlock`
                    : 'Biometric Passkey unavailable on this browser (PIN active)'}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold hover:from-indigo-700 hover:to-violet-700"
              >
                {securityPass?.enabled ? 'Update Security Pass' : 'Enable Security Pass'}
              </button>

              {securityPass?.enabled && (
                <>
                  <button
                    type="button"
                    onClick={lockApp}
                    className="px-4 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-bold"
                  >
                    Lock App Now
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.delete('/auth/security-pass');
                      clearRegisteredPasskey();
                      await refreshSecurityPass();
                      showToast('Security Pass disabled.');
                    }}
                    className="px-4 py-2.5 rounded-xl border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-50"
                  >
                    Disable Security Pass
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
