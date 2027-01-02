import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Check,
  X,
  Trash2,
  Users,
  BarChart3,
  BookOpen,
  Flag,
  Plus,
  ShieldAlert,
  Download,
  Award,
  AlertTriangle,
  Wrench,
  RefreshCw,
  Database,
  Eye,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';

export default function AdminPage() {
  const { isAdmin, taxonomy, loadTaxonomy } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState('moderation');
  const [noteStatusFilter, setNoteStatusFilter] = useState('all');
  const [analytics, setAnalytics] = useState(null);
  const [notes, setNotes] = useState([]);
  const [students, setStudents] = useState([]);
  const [reports, setReports] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [standingList, setStandingList] = useState([]);
  const [maintenance, setMaintenance] = useState({ enabled: false, message: '' });
  const [autoMaintenance, setAutoMaintenance] = useState({
    enabled: true,
    windowStartDay: 1,
    windowEndDay: 4,
    durationMinutes: 20,
    scheduleLabel: 'Monthly 1–4 (20 min)',
    lastRun: null,
    nextRun: null,
    lastSummary: '',
  });
  const [runningMaint, setRunningMaint] = useState(false);
  const [integrity, setIntegrity] = useState(null);
  const [cleaningDb, setCleaningDb] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [actionModal, setActionModal] = useState(null); // { type: 'reject'|'delete'|'reward'|'penalty'|'warning', targetId, title, points, reason }
  const [modalBusy, setModalBusy] = useState(false);
  const [studentDetailModal, setStudentDetailModal] = useState(null); // { loading, data, error }

  const [newDept, setNewDept] = useState({ code: '', name: '', description: '' });
  const [newSubject, setNewSubject] = useState({
    departmentId: '1',
    semesterId: '3',
    code: '',
    name: '',
    credits: '4',
  });

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [analyticsRes, notesRes, studentsRes, reportsRes, auditRes, standingRes, maintRes, intRes] = await Promise.all([
        api.get('/admin/analytics'),
        api.get('/admin/notes'),
        api.get('/admin/students'),
        api.get('/admin/reports'),
        api.get('/admin/audit-logs'),
        api.get('/admin/standing'),
        api.get('/admin/maintenance'),
        api.get('/admin/database/integrity'),
      ]);
      setAnalytics(analyticsRes);
      setNotes(notesRes.notes || []);
      setStudents(studentsRes.students || []);
      setReports(reportsRes.reports || []);
      setAuditLogs(auditRes.logs || []);
      setStandingList(standingRes.students || []);
      if (standingRes.maintenance) setMaintenance(standingRes.maintenance);
      if (maintRes?.autoMaintenance) setAutoMaintenance(maintRes.autoMaintenance);
      if (intRes?.integrity) setIntegrity(intRes.integrity);
    } catch (err) {
      showToast(err.message || 'Could not load admin dashboard data', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <p className="font-editorial text-2xl text-[#13294B]">Administrator access required.</p>
        <Link to="/auth" className="inline-block mt-4 px-5 py-2 rounded-xl bg-[#13294B] text-white text-sm font-semibold">
          Admin Sign In
        </Link>
      </div>
    );
  }

  const handleApprove = async (id) => {
    setBusyKey(`approve-${id}`);
    try {
      await api.patch(`/admin/notes/${id}/approve`, {});
      showToast('Note approved and published.');
      await loadAdminData();
    } catch (err) {
      showToast(err.message || 'Failed to approve note', 'error');
    } finally {
      setBusyKey('');
    }
  };

  const handleReject = (id) => {
    setActionModal({
      type: 'reject',
      targetId: id,
      title: 'Reject Note',
      reason: 'Incomplete unit coverage or illegible scan',
      points: 0,
    });
  };

  const handleDeleteNote = (id) => {
    setActionModal({
      type: 'delete',
      targetId: id,
      title: 'Permanently Delete Note',
      reason: '',
      points: 0,
    });
  };

  const handleToggleStudent = async (id) => {
    setBusyKey(`toggle-${id}`);
    try {
      await api.patch(`/admin/students/${id}/toggle`, {});
      showToast('Student account status updated.');
      await loadAdminData();
    } catch (err) {
      showToast(err.message || 'Failed to update student account', 'error');
    } finally {
      setBusyKey('');
    }
  };

  const handleViewStudentDetails = async (id) => {
    setStudentDetailModal({ loading: true, data: null, error: '' });
    try {
      const data = await api.get(`/admin/students/${id}/details`);
      setStudentDetailModal({ loading: false, data, error: '' });
    } catch (err) {
      setStudentDetailModal({ loading: false, data: null, error: err.message || 'Failed to load student details' });
    }
  };

  const handleResolveReport = async (id, status) => {
    setBusyKey(`report-${id}-${status}`);
    try {
      await api.patch(`/admin/reports/${id}`, { status });
      showToast(`Report ${status}.`);
      await loadAdminData();
    } catch (err) {
      showToast(err.message || 'Failed to resolve report', 'error');
    } finally {
      setBusyKey('');
    }
  };

  const handleReward = (studentId) => {
    setActionModal({
      type: 'reward',
      targetId: studentId,
      title: 'Award Reward Points',
      points: 15,
      reason: 'Helpful verified notes contribution',
    });
  };

  const handlePenalty = (studentId) => {
    setActionModal({
      type: 'penalty',
      targetId: studentId,
      title: 'Apply Penalty Points',
      points: 10,
      reason: 'Duplicate or low-quality upload',
    });
  };

  const handleWarning = (studentId) => {
    setActionModal({
      type: 'warning',
      targetId: studentId,
      title: 'Issue Account Warning (>7 = 24h Auto-Block)',
      points: 0,
      reason: 'Community guidelines violation',
    });
  };

  const handleSubmitActionModal = async (e) => {
    e.preventDefault();
    if (!actionModal) return;
    setModalBusy(true);
    try {
      if (actionModal.type === 'reject') {
        await api.patch(`/admin/notes/${actionModal.targetId}/reject`, { reason: actionModal.reason });
        showToast('Note marked as rejected.', 'info');
      } else if (actionModal.type === 'delete') {
        await api.delete(`/admin/notes/${actionModal.targetId}`);
        showToast('Note permanently removed.');
      } else if (actionModal.type === 'reward') {
        const res = await api.post(`/admin/students/${actionModal.targetId}/reward`, {
          points: Number(actionModal.points) || 10,
          reason: actionModal.reason,
        });
        showToast(res.message || 'Reward granted!');
      } else if (actionModal.type === 'penalty') {
        const res = await api.post(`/admin/students/${actionModal.targetId}/penalty`, {
          points: Number(actionModal.points) || 10,
          reason: actionModal.reason,
        });
        showToast(res.message || 'Penalty applied.', 'info');
      } else if (actionModal.type === 'warning') {
        const res = await api.post(`/admin/students/${actionModal.targetId}/warning`, {
          reason: actionModal.reason,
        });
        showToast(res.message || 'Warning issued.', res.autoBlocked ? 'error' : 'info');
      }
      setActionModal(null);
      await loadAdminData();
    } catch (err) {
      showToast(err.message || 'Action failed', 'error');
    } finally {
      setModalBusy(false);
    }
  };

  const handleUnblock = async (studentId) => {
    try {
      const res = await api.post(`/admin/students/${studentId}/unblock`, { resetWarnings: true });
      showToast(res.message || 'Student unblocked.');
      await loadAdminData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveMaintenance = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/admin/maintenance', maintenance);
      setMaintenance(res.maintenance);
      showToast(res.message || 'Maintenance status updated.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveAutoSchedule = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/admin/maintenance/schedule', {
        enabled: autoMaintenance.enabled,
        windowStartDay: Number(autoMaintenance.windowStartDay) || 1,
        windowEndDay: Number(autoMaintenance.windowEndDay) || 4,
        durationMinutes: Number(autoMaintenance.durationMinutes) || 20,
      });
      if (res.autoMaintenance) setAutoMaintenance(res.autoMaintenance);
      showToast(res.message || 'Auto-maintenance schedule saved.');
    } catch (err) {
      showToast(err.message || 'Failed to save schedule', 'error');
    }
  };

  const handleRunMaintenanceNow = async () => {
    setRunningMaint(true);
    try {
      const res = await api.post('/admin/maintenance/run-now', {});
      if (res.autoMaintenance) setAutoMaintenance(res.autoMaintenance);
      showToast(res.message || 'Maintenance cycle completed!');
      await loadAdminData();
    } catch (err) {
      showToast(err.message || 'Maintenance cycle failed', 'error');
    } finally {
      setRunningMaint(false);
    }
  };

  const handleUnlockTesting1h = async () => {
    setRunningMaint(true);
    try {
      const res = await api.post('/admin/maintenance/unlock-1h', { minutes: 60 });
      if (res.autoMaintenance) setAutoMaintenance(res.autoMaintenance);
      setMaintenance((prev) => ({ ...prev, enabled: false }));
      showToast(res.message || 'Maintenance unlocked for 1 hour of testing!');
      await loadAdminData();
    } catch (err) {
      showToast(err.message || 'Could not unlock 1-hour testing window', 'error');
    } finally {
      setRunningMaint(false);
    }
  };

  const handleCreateDept = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/departments', newDept);
      setNewDept({ code: '', name: '', description: '' });
      showToast('Department added.');
      await loadTaxonomy();
      await loadAdminData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/subjects', newSubject);
      setNewSubject({ ...newSubject, code: '', name: '' });
      showToast('Subject added.');
      await loadTaxonomy();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const s = analytics?.summary || {};

  const exportCsv = (filename, headers, rows) => {
    const escapeCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filename}`);
  };

  const formatOrdinal = (n) => {
    const num = Number(n) || 1;
    const mod100 = num % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
    const mod10 = num % 10;
    if (mod10 === 1) return `${num}st`;
    if (mod10 === 2) return `${num}nd`;
    if (mod10 === 3) return `${num}rd`;
    return `${num}th`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-7">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0F766E]">
            <ShieldCheck className="w-4 h-4" /> Admin Command Center
          </div>
          <h1 className="font-editorial text-3xl font-bold text-[#13294B] mt-1">
            Platform Moderation, Analytics &amp; Security
          </h1>
        </div>
        <button
          type="button"
          onClick={loadAdminData}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-indigo-200 bg-white text-indigo-700 text-xs font-bold hover:bg-indigo-50 transition-colors disabled:opacity-60 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Data
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-7 animate-fade-up">
        <button
          type="button"
          onClick={() => {
            setTab('moderation');
            setNoteStatusFilter('pending');
          }}
          className={`group text-left bg-gradient-to-br from-amber-500 to-orange-500 text-white rounded-2xl p-4 kpi-amber-pulse hover:-translate-y-0.5 transition-all cursor-pointer ${
            tab === 'moderation' && noteStatusFilter === 'pending' ? 'ring-2 ring-offset-2 ring-amber-400' : ''
          }`}
        >
          <p className="text-xs font-bold uppercase tracking-wider text-amber-100">Pending Review</p>
          <p className="text-3xl font-extrabold mt-1">{s.pendingNotes ?? 0}</p>
          <p className="text-[10px] font-semibold text-amber-100/90 mt-1">Pulse • Open pending queue</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('moderation');
            setNoteStatusFilter('approved');
          }}
          className={`group text-left bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-2xl p-4 shadow-md shadow-emerald-500/20 kpi-emerald-shimmer hover:-translate-y-0.5 transition-all cursor-pointer ${
            tab === 'moderation' && noteStatusFilter === 'approved' ? 'ring-2 ring-offset-2 ring-emerald-400' : ''
          }`}
        >
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">Approved Notes</p>
          <p className="text-3xl font-extrabold mt-1">{s.approvedNotes ?? 0}</p>
          <p className="text-[10px] font-semibold text-emerald-100/90 mt-1">Shimmer • View live notes</p>
        </button>
        <button
          type="button"
          onClick={() => setTab('analytics')}
          className={`group text-left bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white rounded-2xl p-4 shadow-md shadow-indigo-500/25 kpi-indigo-flow hover:-translate-y-0.5 transition-all cursor-pointer ${
            tab === 'analytics' ? 'ring-2 ring-offset-2 ring-indigo-400' : ''
          }`}
        >
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-100">Total Downloads</p>
          <p className="text-3xl font-extrabold mt-1">{s.totalDownloads ?? 0}</p>
          <p className="text-[10px] font-semibold text-indigo-100/90 mt-1">Flow • Open analytics</p>
        </button>
        <button
          type="button"
          onClick={() => setTab('students')}
          className={`group text-left bg-gradient-to-br from-sky-500 to-blue-600 text-white rounded-2xl p-4 kpi-sky-wave hover:-translate-y-0.5 transition-all cursor-pointer ${
            tab === 'students' ? 'ring-2 ring-offset-2 ring-sky-400' : ''
          }`}
        >
          <p className="text-xs font-bold uppercase tracking-wider text-sky-100">Active Students</p>
          <p className="text-3xl font-extrabold mt-1">{s.activeStudents ?? 0}</p>
          <p className="text-[10px] font-semibold text-sky-100/90 mt-1">Wave • Manage accounts</p>
        </button>
        <button
          type="button"
          onClick={() => setTab('reports')}
          className={`group text-left bg-gradient-to-br from-rose-500 to-pink-600 text-white rounded-2xl p-4 kpi-rose-beacon hover:-translate-y-0.5 transition-all cursor-pointer ${
            tab === 'reports' ? 'ring-2 ring-offset-2 ring-rose-400' : ''
          }`}
        >
          <p className="text-xs font-bold uppercase tracking-wider text-rose-100">Open Reports</p>
          <p className="text-3xl font-extrabold mt-1">{s.openReports ?? 0}</p>
          <p className="text-[10px] font-semibold text-rose-100/90 mt-1">Beacon • Review reports</p>
        </button>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        {[
          { id: 'moderation', label: `Notes Moderation (${notes.filter((n) => n.status === 'pending').length} pending)`, icon: BookOpen },
          { id: 'analytics', label: 'Analytics & Insights', icon: BarChart3 },
          { id: 'students', label: 'Student Accounts', icon: Users },
          { id: 'taxonomy', label: 'Departments & Subjects', icon: Plus },
          { id: 'reports', label: `Content Reports (${reports.filter((r) => r.status === 'open').length})`, icon: Flag },
          { id: 'standing', label: `Standing & Maintenance (${standingList.filter((st) => st.isBlocked).length} blocked)`, icon: Award },
          { id: 'audit', label: `Security Audit Logs (${auditLogs.length})`, icon: ShieldAlert },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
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
      </div>

      {loading ? (
        <div className="h-56 bg-white/95 border border-indigo-100 rounded-2xl flex flex-col items-center justify-center gap-2 text-indigo-700">
          <RefreshCw className="w-6 h-6 animate-spin" />
          <p className="text-xs font-semibold">Loading admin command center…</p>
        </div>
      ) : tab === 'moderation' ? (
        <div className="bg-white border border-[#E5E0D5] rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#E5E0D5] flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F4]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1">
                Uploaded Materials ({notes.filter((n) => noteStatusFilter === 'all' || n.status === noteStatusFilter).length})
              </span>
              {['all', 'pending', 'approved', 'rejected'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setNoteStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize transition-colors ${
                    noteStatusFilter === st
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-indigo-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                exportCsv(
                  'campusnotes-moderation.csv',
                  ['ID', 'Title', 'Author', 'Subject', 'Department', 'Format', 'Status', 'Downloads'],
                  notes.map((n) => [
                    n.id,
                    n.title,
                    n.author_name,
                    n.subject_code,
                    n.department_code,
                    n.file_type,
                    n.status,
                    n.download_count,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-bold text-indigo-700 hover:bg-indigo-50"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] text-left text-sm">
            <thead className="bg-[#FAF8F4] border-b border-[#E5E0D5] text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Note &amp; Author</th>
                <th className="px-5 py-3">Course</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE3]">
              {notes.filter((n) => noteStatusFilter === 'all' || n.status === noteStatusFilter).length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-xs text-slate-500">
                    No {noteStatusFilter} notes found.
                  </td>
                </tr>
              ) : (
                notes
                  .filter((n) => noteStatusFilter === 'all' || n.status === noteStatusFilter)
                  .map((n) => (
                <tr key={n.id} className="hover:bg-[#FAF8F4]/60">
                  <td className="px-5 py-3.5">
                    <Link to={`/notes/${n.id}`} className="font-semibold text-slate-900 hover:underline">
                      {n.title}
                    </Link>
                    <p className="text-xs text-slate-500 mt-0.5">
                      By {n.author_name} ({n.file_type}) • {n.download_count} downloads
                    </p>
                  </td>
                  <td className="px-5 py-3.5 text-xs">
                    <span className="font-code font-semibold text-[#13294B]">{n.subject_code}</span>
                    <span className="text-slate-500 block">{n.department_code} • Unit {n.unit_number}</span>
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full capitalize ${
                        n.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-700'
                          : n.status === 'pending'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {n.status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                    {n.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={busyKey === `approve-${n.id}`}
                        onClick={() => handleApprove(n.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" /> {busyKey === `approve-${n.id}` ? 'Saving…' : 'Approve'}
                      </button>
                    )}
                    {n.status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => handleReject(n.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-900 text-xs font-semibold hover:bg-amber-200"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(n.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 inline-flex items-center"
                      title="Delete permanently"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
          </div>
        </div>
      ) : tab === 'analytics' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E5E0D5] rounded-2xl p-6">
            <h3 className="font-editorial text-xl font-bold text-[#13294B] mb-4">
              Activity by Department
            </h3>
            <div className="space-y-4">
              {(analytics?.byDepartment || []).map((dept) => {
                const max = Math.max(...(analytics?.byDepartment || []).map((d) => Number(d.downloadsCount) || 1), 1);
                const dlCount = Number(dept.downloadsCount) || 0;
                const notesCnt = Number(dept.notesCount) || 0;
                const pct = dlCount > 0 ? Math.max(Math.round((dlCount / max) * 100), 6) : 0;
                return (
                  <div key={dept.code}>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span>{dept.code} — {dept.name}</span>
                      <span className="text-slate-600">
                        {notesCnt} {notesCnt === 1 ? 'note' : 'notes'} • {dlCount} {dlCount === 1 ? 'download' : 'downloads'}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#EFECE4] overflow-hidden">
                      <div className="h-full bg-[#13294B] rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-[#E5E0D5] rounded-2xl p-6">
            <h3 className="font-editorial text-xl font-bold text-[#13294B] mb-4">
              Most Downloaded Resources
            </h3>
            <div className="space-y-3">
              {(analytics?.topNotes || []).map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#FAF8F4] border border-[#EFECE4]"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#13294B] text-white text-xs font-bold flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-800 line-clamp-1">{item.title}</p>
                      <p className="text-xs font-code text-slate-500">{item.subject_code} • {item.file_type}</p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-[#0F766E]">{item.download_count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : tab === 'students' ? (
        <div className="bg-white border border-[#E5E0D5] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="bg-[#FAF8F4] border-b border-[#E5E0D5] text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Student</th>
                <th className="px-5 py-3">Roll &amp; Dept</th>
                <th className="px-5 py-3">Uploads</th>
                <th className="px-5 py-3">Account</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE3]">
              {students.map((st) => (
                <tr key={st.id}>
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-slate-900">{st.full_name}</p>
                    <p className="text-xs text-slate-500">{st.email}</p>
                  </td>
                  <td className="px-5 py-3.5 text-xs">
                    <span className="font-code">{st.roll_number || '—'}</span> • {st.department_code || 'Unassigned'}
                  </td>
                  <td className="px-5 py-3.5 text-sm font-semibold">{st.uploads_count}</td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                        st.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {st.is_active ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleViewStudentDetails(st.id)}
                        className="h-8 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100 whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" /> View Details
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `toggle-${st.id}`}
                        onClick={() => handleToggleStudent(st.id)}
                        className="h-8 inline-flex items-center justify-center px-3 rounded-lg border border-[#E5E0D5] bg-white text-slate-700 text-xs font-semibold hover:bg-[#FAF8F4] disabled:opacity-60 whitespace-nowrap"
                      >
                        {busyKey === `toggle-${st.id}` ? 'Updating…' : st.is_active ? 'Suspend' : 'Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      ) : tab === 'taxonomy' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateDept} className="bg-white border border-[#E5E0D5] rounded-2xl p-6 space-y-4">
            <h3 className="font-editorial text-xl font-bold text-[#13294B]">Add Department</h3>
            <div className="grid grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="Code (e.g. IT)"
                value={newDept.code}
                onChange={(e) => setNewDept({ ...newDept, code: e.target.value })}
                className="px-3 py-2 rounded-xl border border-[#DCD5C7] text-sm"
              />
              <input
                type="text"
                required
                placeholder="Department Name"
                value={newDept.name}
                onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
                className="col-span-2 px-3 py-2 rounded-xl border border-[#DCD5C7] text-sm"
              />
            </div>
            <input
              type="text"
              placeholder="Short description"
              value={newDept.description}
              onChange={(e) => setNewDept({ ...newDept, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#DCD5C7] text-sm"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#13294B] text-white text-xs font-semibold">
              Create Department
            </button>
          </form>

          <form onSubmit={handleCreateSubject} className="bg-white border border-[#E5E0D5] rounded-2xl p-6 space-y-4">
            <h3 className="font-editorial text-xl font-bold text-[#13294B]">Add Subject</h3>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={newSubject.departmentId}
                onChange={(e) => setNewSubject({ ...newSubject, departmentId: e.target.value })}
                className="px-3 py-2 rounded-xl border border-[#DCD5C7] text-sm bg-white"
              >
                {taxonomy.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </select>
              <select
                value={newSubject.semesterId}
                onChange={(e) => setNewSubject({ ...newSubject, semesterId: e.target.value })}
                className="px-3 py-2 rounded-xl border border-[#DCD5C7] text-sm bg-white"
              >
                {taxonomy.semesters.map((sem) => (
                  <option key={sem.id} value={sem.id}>
                    {sem.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="CS701"
                value={newSubject.code}
                onChange={(e) => setNewSubject({ ...newSubject, code: e.target.value })}
                className="px-3 py-2 rounded-xl border border-[#DCD5C7] text-sm"
              />
              <input
                type="text"
                required
                placeholder="Subject Title"
                value={newSubject.name}
                onChange={(e) => setNewSubject({ ...newSubject, name: e.target.value })}
                className="col-span-2 px-3 py-2 rounded-xl border border-[#DCD5C7] text-sm"
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold">
              Create Subject
            </button>
          </form>
        </div>
      ) : tab === 'reports' ? (
        <div className="bg-white border border-[#E5E0D5] rounded-2xl overflow-hidden">
          {reports.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No content reports filed.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-[#FAF8F4] border-b border-[#E5E0D5] text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Reported Resource</th>
                  <th className="px-5 py-3">Reason</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE3]">
                {reports.map((rep) => (
                  <tr key={rep.id}>
                    <td className="px-5 py-3.5">
                      <Link to={`/notes/${rep.note_id}`} className="font-semibold text-slate-900 hover:underline">
                        {rep.note_title}
                      </Link>
                      <p className="text-xs text-slate-500">Reported by {rep.reporter_name}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-semibold text-slate-800">{rep.reason}</p>
                      <p className="text-slate-500">{rep.details}</p>
                    </td>
                    <td className="px-5 py-3.5 capitalize text-xs font-semibold">{rep.status}</td>
                    <td className="px-5 py-3.5 text-right space-x-2">
                      {rep.status === 'open' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleResolveReport(rep.id, 'resolved')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                          >
                            Resolve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResolveReport(rep.id, 'dismissed')}
                            className="px-2.5 py-1 rounded-lg border border-[#E5E0D5] text-xs font-semibold"
                          >
                            Dismiss
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </div>
      ) : tab === 'audit' ? (
        <div className="bg-white border border-[#E5E0D5] rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#E5E0D5] flex items-center justify-between bg-[#FAF8F4]">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Recent Security Events ({auditLogs.length})
            </span>
            <button
              type="button"
              onClick={() =>
                exportCsv(
                  'campusnotes-audit-logs.csv',
                  ['ID', 'Action', 'Actor Email', 'Actor Role', 'Details', 'IP', 'Timestamp'],
                  auditLogs.map((l) => [
                    l.id,
                    l.action,
                    l.actor_email,
                    l.actor_role,
                    l.details,
                    l.ip_address,
                    l.created_at,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-bold text-indigo-700 hover:bg-indigo-50"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] text-left text-sm">
            <thead className="bg-[#FAF8F4] border-b border-[#E5E0D5] text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Event</th>
                <th className="px-5 py-3">Actor</th>
                <th className="px-5 py-3">Details</th>
                <th className="px-5 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE3]">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[#FAF8F4]/70">
                  <td className="px-5 py-3 font-code text-xs font-semibold text-[#13294B]">
                    <span
                      className={`px-2 py-0.5 rounded ${
                        log.action.includes('FAILED') || log.action.includes('BLOCKED')
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-[#13294B]/8 text-[#13294B]'
                      }`}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs">
                    <span className="font-semibold text-slate-800">{log.actor_email}</span>
                    <span className="text-slate-500 ml-1">({log.actor_role})</span>
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-600">{log.details || '—'}</td>
                  <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      ) : tab === 'standing' ? (
        <div className="space-y-6">
          {/* Global Account Maintenance Control */}
          <form
            onSubmit={handleSaveMaintenance}
            className="bg-white border border-indigo-100 rounded-2xl p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-editorial text-xl font-bold text-indigo-950 inline-flex items-center gap-2">
                <Wrench className="w-5 h-5 text-indigo-600" />
                Account Maintenance Mode
              </h3>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(maintenance.enabled)}
                  onChange={(e) => setMaintenance({ ...maintenance, enabled: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
                <span>Enable Maintenance Banner</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    maintenance.enabled ? 'bg-amber-100 text-amber-900' : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {maintenance.enabled ? 'ON' : 'OFF'}
                </span>
              </label>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={maintenance.message || ''}
                onChange={(e) => setMaintenance({ ...maintenance, message: e.target.value })}
                placeholder="Maintenance notice displayed on student dashboards…"
                className="flex-1 px-3.5 py-2 rounded-xl border border-indigo-100 text-xs sm:text-sm"
              />
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 shrink-0"
              >
                Save Maintenance
              </button>
            </div>
          </form>

          {/* Database Integrity & Duplicate Identity Cleanup */}
          <div className="bg-gradient-to-br from-indigo-50/80 via-white to-violet-50/70 border border-indigo-200 rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-editorial text-xl font-bold text-indigo-950 inline-flex items-center gap-2">
                  <Database className="w-5 h-5 text-indigo-600" />
                  Database Storage &amp; Duplicate Identity Guard
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Engine: <strong>{integrity?.database?.label || 'PostgreSQL (Persistent)'}</strong> • Detects and removes duplicate student emails, roll numbers, admin emails, and identical file hashes.
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                  (integrity?.duplicates?.total || 0) === 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {(integrity?.duplicates?.total || 0) === 0
                  ? '✓ Clean Storage (0 duplicates)'
                  : `⚠ ${integrity.duplicates.total} duplicates found`}
              </span>
            </div>

            {integrity && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs bg-white/90 border border-indigo-100 rounded-xl p-3">
                <div>
                  <p className="text-slate-500">Students</p>
                  <p className="font-bold text-slate-900">{integrity.counts.students}</p>
                </div>
                <div>
                  <p className="text-slate-500">Admins</p>
                  <p className="font-bold text-slate-900">{integrity.counts.admins}</p>
                </div>
                <div>
                  <p className="text-slate-500">Dup Emails</p>
                  <p className="font-bold text-indigo-700">
                    {integrity.duplicates.studentEmails + integrity.duplicates.adminEmails}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Dup Rolls</p>
                  <p className="font-bold text-indigo-700">{integrity.duplicates.rollNumbers}</p>
                </div>
                <div>
                  <p className="text-slate-500">Dup Files</p>
                  <p className="font-bold text-indigo-700">{integrity.duplicates.noteHashes}</p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={cleaningDb}
                onClick={async () => {
                  try {
                    const res = await api.get('/admin/database/integrity');
                    if (res?.integrity) setIntegrity(res.integrity);
                    showToast('Database integrity scan complete.');
                  } catch (err) {
                    showToast(err.message || 'Scan failed', 'error');
                  }
                }}
                className="px-4 py-2 rounded-xl border border-indigo-200 bg-white text-indigo-700 text-xs font-bold hover:bg-indigo-50 disabled:opacity-60"
              >
                Scan Integrity
              </button>
              <button
                type="button"
                disabled={cleaningDb}
                onClick={async () => {
                  setCleaningDb(true);
                  try {
                    const res = await api.post('/admin/database/cleanup', {});
                    if (res?.report) setIntegrity(res.report);
                    showToast(res.message || 'Duplicate cleanup complete!');
                    await loadAdminData();
                  } catch (err) {
                    showToast(err.message || 'Cleanup failed', 'error');
                  } finally {
                    setCleaningDb(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-60"
              >
                {cleaningDb ? 'Cleaning…' : 'Clean Duplicates & Optimize'}
              </button>
            </div>
          </div>

          {/* Monthly 1–4 (20 Min Only) Automatic Website Maintenance Scheduler */}
          <form
            onSubmit={handleSaveAutoSchedule}
            className="bg-gradient-to-br from-emerald-50/80 via-white to-sky-50/80 border border-emerald-200 rounded-2xl p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-editorial text-xl font-bold text-emerald-950 inline-flex items-center gap-2">
                  <RefreshCw className={`w-5 h-5 text-emerald-600 ${runningMaint ? 'animate-spin' : ''}`} />
                  Auto Maintenance: Every Month Days {autoMaintenance.windowStartDay}–{autoMaintenance.windowEndDay} ({autoMaintenance.durationMinutes} min only)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Runs automatically only between the {formatOrdinal(autoMaintenance.windowStartDay)} and {formatOrdinal(autoMaintenance.windowEndDay)} of each month for ~{autoMaintenance.durationMinutes} minutes. Cleans expired reset codes, lifts finished 24h blocks, expires stale checkout orders, trims logs, and optimizes PostgreSQL.
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                  autoMaintenance.enabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {autoMaintenance.enabled
                  ? `Active • Monthly ${autoMaintenance.windowStartDay}–${autoMaintenance.windowEndDay} (${autoMaintenance.durationMinutes}m)`
                  : 'Paused'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-white/90 border border-emerald-100 rounded-xl p-3.5">
              <div>
                <p className="text-slate-500 font-semibold">Last Run</p>
                <p className="font-bold text-slate-800 mt-0.5">
                  {autoMaintenance.lastRun ? new Date(autoMaintenance.lastRun).toLocaleString() : 'Scheduled (Pending)'}
                </p>
              </div>
              <div>
                <p className="text-slate-500 font-semibold">Next Monthly Window</p>
                <p className="font-bold text-emerald-700 mt-0.5">
                  {autoMaintenance.nextRun ? new Date(autoMaintenance.nextRun).toLocaleString() : '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500 font-semibold">Last Summary</p>
                <p className="text-slate-700 mt-0.5">{autoMaintenance.lastSummary || 'Not run yet'}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(autoMaintenance.enabled)}
                    onChange={(e) => setAutoMaintenance({ ...autoMaintenance, enabled: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  Auto-Run Enabled
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  Days
                  <input
                    type="number"
                    min="1"
                    max="28"
                    value={autoMaintenance.windowStartDay}
                    onChange={(e) => setAutoMaintenance({ ...autoMaintenance, windowStartDay: e.target.value })}
                    className="w-14 px-2 py-1 rounded-lg border border-emerald-200 text-xs font-bold text-slate-800 bg-white"
                  />
                  to
                  <input
                    type="number"
                    min="1"
                    max="28"
                    value={autoMaintenance.windowEndDay}
                    onChange={(e) => setAutoMaintenance({ ...autoMaintenance, windowEndDay: e.target.value })}
                    className="w-14 px-2 py-1 rounded-lg border border-emerald-200 text-xs font-bold text-slate-800 bg-white"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  Duration
                  <input
                    type="number"
                    min="5"
                    max="60"
                    value={autoMaintenance.durationMinutes}
                    onChange={(e) => setAutoMaintenance({ ...autoMaintenance, durationMinutes: e.target.value })}
                    className="w-14 px-2 py-1 rounded-lg border border-emerald-200 text-xs font-bold text-slate-800 bg-white"
                  />
                  min
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={runningMaint}
                  onClick={handleUnlockTesting1h}
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 disabled:opacity-60"
                >
                  {autoMaintenance.testingActive
                    ? `Testing Open (${autoMaintenance.testingRemainingMinutes}m left)`
                    : 'Unlock 1h Testing'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl border border-emerald-300 bg-white text-emerald-800 text-xs font-bold hover:bg-emerald-50"
                >
                  Save Schedule
                </button>
                <button
                  type="button"
                  disabled={runningMaint}
                  onClick={handleRunMaintenanceNow}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${runningMaint ? 'animate-spin' : ''}`} />
                  {runningMaint ? 'Running…' : 'Run Maintenance Now'}
                </button>
              </div>
            </div>
          </form>

          {/* Student Standing Table */}
          <div className="bg-white border border-indigo-100 rounded-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-indigo-50 bg-indigo-50/50 text-xs font-bold uppercase text-indigo-800">
              Rewards, Penalties &amp; Warnings (More than 7 warnings = 24h auto-block)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-100 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-5 py-3">Rewards</th>
                    <th className="px-5 py-3">Penalties</th>
                    <th className="px-5 py-3">Warnings</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {standingList.map((st) => (
                    <tr key={st.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3">
                        <p className="font-bold text-slate-900">{st.fullName}</p>
                        <p className="text-[11px] font-code text-slate-500">{st.email}</p>
                      </td>
                      <td className="px-5 py-3 font-bold text-emerald-700">+{st.rewardPoints}</td>
                      <td className="px-5 py-3 font-bold text-rose-700">-{st.penaltyPoints}</td>
                      <td className="px-5 py-3 font-bold text-amber-700">{st.warningsCount} / 7</td>
                      <td className="px-5 py-3">
                        {st.isBlocked ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[11px] font-bold">
                            <AlertTriangle className="w-3 h-3" /> Blocked ({st.remainingText})
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                            {st.tier}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleReward(st.id)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold"
                        >
                          + Reward
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePenalty(st.id)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold"
                        >
                          − Penalty
                        </button>
                        <button
                          type="button"
                          onClick={() => handleWarning(st.id)}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold"
                        >
                          ⚠ Warn
                        </button>
                        {st.isBlocked && (
                          <button
                            type="button"
                            onClick={() => handleUnblock(st.id)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold"
                          >
                            Unblock
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* Student Profile Details Modal */}
      {studentDetailModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-indigo-100 shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden animate-fade-up">
            <div className="px-6 py-4 bg-gradient-to-r from-indigo-700 via-violet-700 to-fuchsia-600 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-100">Student Profile &amp; Details</p>
                <h3 className="font-editorial text-xl font-bold truncate">
                  {studentDetailModal.data?.student?.fullName || 'Loading student…'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setStudentDetailModal(null)}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white shrink-0"
                aria-label="Close details modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-sm">
              {studentDetailModal.loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-indigo-700">
                  <RefreshCw className="w-6 h-6 animate-spin" />
                  <p className="text-xs font-semibold">Loading complete student profile…</p>
                </div>
              ) : studentDetailModal.error ? (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                  {studentDetailModal.error}
                </div>
              ) : studentDetailModal.data ? (() => {
                const { student, stats: stStats, standing, subscription, securityPass, payments, uploads } = studentDetailModal.data;
                return (
                  <>
                    <div className="flex flex-wrap items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100">
                      <div
                        className="w-14 h-14 rounded-2xl flex items-center justify-center text-white text-lg font-extrabold shrink-0 shadow-sm"
                        style={{ backgroundColor: student.avatarColor || '#2563EB' }}
                      >
                        {(student.fullName || 'S')
                          .split(' ')
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join('')
                          .toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-[200px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{student.fullName}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              student.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {student.isActive ? 'Active' : 'Suspended'}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 uppercase">
                            {subscription?.planCode || 'free'} ({subscription?.status || 'active'})
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">{student.email}</p>
                        <p className="text-[11px] font-code text-slate-500 mt-0.5">
                          ID #{student.id} • Roll: {student.rollNumber || '—'} • {student.departmentCode || 'Unassigned'} • {student.semesterLabel || '—'}
                        </p>
                      </div>
                      <div className="text-right text-[11px] text-slate-500">
                        <p className="font-semibold">Joined</p>
                        <p>{student.createdAt ? new Date(student.createdAt).toLocaleDateString() : '—'}</p>
                      </div>
                    </div>

                    {student.bio && (
                      <div className="p-3.5 rounded-2xl bg-indigo-50/50 border border-indigo-100 text-xs text-slate-700">
                        <span className="font-bold text-indigo-900">Bio: </span>{student.bio}
                      </div>
                    )}

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 text-center">
                      <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-100">
                        <p className="text-lg font-extrabold text-indigo-700">{stStats?.uploadsCount ?? 0}</p>
                        <p className="text-[10px] font-bold text-slate-600 uppercase">Uploads</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                        <p className="text-lg font-extrabold text-emerald-700">{stStats?.approvedUploadsCount ?? 0}</p>
                        <p className="text-[10px] font-bold text-slate-600 uppercase">Approved</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-100">
                        <p className="text-lg font-extrabold text-sky-700">{stStats?.totalDownloadsReceived ?? 0}</p>
                        <p className="text-[10px] font-bold text-slate-600 uppercase">Impact</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-100">
                        <p className="text-lg font-extrabold text-amber-700">{stStats?.bookmarksCount ?? 0}</p>
                        <p className="text-[10px] font-bold text-slate-600 uppercase">Bookmarks</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-violet-50 border border-violet-100">
                        <p className="text-lg font-extrabold text-violet-700">{stStats?.downloadsCount ?? 0}</p>
                        <p className="text-[10px] font-bold text-slate-600 uppercase">Downloads</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100">
                        <p className="text-lg font-extrabold text-rose-700">{stStats?.reviewsCount ?? 0}</p>
                        <p className="text-[10px] font-bold text-slate-600 uppercase">Reviews</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-4 rounded-2xl border border-slate-100 bg-white space-y-1.5">
                        <p className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">Standing &amp; Moderation</p>
                        <p>Tier: <strong className="text-indigo-700">{standing?.tier || 'Starter'}</strong> • Net: <strong>{standing?.netScore ?? 0}</strong></p>
                        <p>
                          Rewards: <strong className="text-emerald-700">+{standing?.rewardPoints ?? 0}</strong> •
                          Penalties: <strong className="text-rose-700"> −{standing?.penaltyPoints ?? 0}</strong> •
                          Warnings: <strong className="text-amber-700"> {standing?.warningsCount ?? 0}/7</strong>
                        </p>
                        {standing?.isBlocked && (
                          <p className="text-rose-700 font-bold">Blocked for 24h ({standing.remainingText} left)</p>
                        )}
                      </div>
                      <div className="p-4 rounded-2xl border border-slate-100 bg-white space-y-1.5">
                        <p className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">Plan &amp; Security Pass</p>
                        <p>
                          Plan: <strong className="uppercase text-indigo-700">{subscription?.planCode || 'free'}</strong>{' '}
                          ({subscription?.priceInr > 0 ? `₹${subscription.priceInr}/${subscription.billingCycle}` : 'Free'})
                        </p>
                        <p>Status: <strong className="capitalize">{subscription?.status || 'active'}</strong></p>
                        <p>
                          Security Pass: <strong>{securityPass?.enabled ? 'Enabled' : 'Not Set'}</strong>
                          {securityPass?.biometricEnabled ? ' (Biometric Active)' : ''}
                        </p>
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Payment Orders ({payments?.length || 0})
                      </p>
                      {!payments || payments.length === 0 ? (
                        <p className="text-xs text-slate-500 p-3 rounded-xl bg-slate-50">No payment orders recorded.</p>
                      ) : (
                        <div className="border border-slate-100 rounded-xl overflow-hidden">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                              <tr>
                                <th className="px-3 py-2">Order ID</th>
                                <th className="px-3 py-2">Plan</th>
                                <th className="px-3 py-2">Amount</th>
                                <th className="px-3 py-2">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {payments.map((p) => (
                                <tr key={p.id}>
                                  <td className="px-3 py-2 font-code text-[11px]">{p.orderId}</td>
                                  <td className="px-3 py-2 uppercase font-semibold">{p.planCode} ({p.billingCycle})</td>
                                  <td className="px-3 py-2 font-bold">₹{p.amountInr}</td>
                                  <td className="px-3 py-2 capitalize">{p.status}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Uploaded Notes ({uploads?.length || 0})
                      </p>
                      {!uploads || uploads.length === 0 ? (
                        <p className="text-xs text-slate-500 p-3 rounded-xl bg-slate-50">No notes uploaded yet.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {uploads.map((u) => (
                            <Link
                              key={u.id}
                              to={`/notes/${u.id}`}
                              onClick={() => setStudentDetailModal(null)}
                              className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-indigo-50/60 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-code text-[10px] font-bold text-indigo-700">{u.subjectCode || u.fileType}</span>
                                <span className="text-[10px] font-bold capitalize text-slate-600">{u.status}</span>
                              </div>
                              <p className="text-xs font-bold text-slate-900 truncate mt-0.5">{u.title}</p>
                              <p className="text-[10px] text-slate-500">{u.fileType} • {u.downloadCount} downloads</p>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                );
              })() : null}
            </div>
          </div>
        </div>
      )}

      {/* In-App Admin Action Modal (replaces window.prompt so every button works in all browsers & WebViews) */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitActionModal}
            className="bg-white rounded-3xl border border-indigo-100 shadow-2xl w-full max-w-md p-6 space-y-4 animate-fade-up"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-editorial text-xl font-bold text-slate-900">{actionModal.title}</h3>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actionModal.type === 'delete' ? (
              <p className="text-sm text-slate-600 leading-relaxed">
                This will permanently remove the note and its stored file. This action cannot be undone.
              </p>
            ) : (
              <>
                {(actionModal.type === 'reward' || actionModal.type === 'penalty') && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Points</label>
                    <input
                      type="number"
                      min="1"
                      max="1000"
                      required
                      value={actionModal.points}
                      onChange={(e) => setActionModal({ ...actionModal, points: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Reason</label>
                  <textarea
                    rows={3}
                    required
                    value={actionModal.reason}
                    onChange={(e) => setActionModal({ ...actionModal, reason: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={modalBusy}
                className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-sm disabled:opacity-60 ${
                  actionModal.type === 'delete' || actionModal.type === 'penalty'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : actionModal.type === 'warning' || actionModal.type === 'reject'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {modalBusy ? 'Processing…' : 'Confirm'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
