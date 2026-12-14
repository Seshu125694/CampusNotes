import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  MessageSquarePlus,
  ThumbsUp,
  CheckCircle2,
  Flame,
  Star,
  Download,
  BookOpen,
  Send,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function CommunityPage() {
  const { taxonomy, isStudent } = useAuth();
  const { showToast } = useToast();

  const [contributors, setContributors] = useState([]);
  const [trendingSubjects, setTrendingSubjects] = useState([]);
  const [requests, setRequests] = useState([]);
  const [approvedNotes, setApprovedNotes] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [newReq, setNewReq] = useState({
    title: '',
    details: '',
    departmentId: '',
    subjectId: '',
  });
  const [fulfillingId, setFulfillingId] = useState(null);
  const [selectedNoteId, setSelectedNoteId] = useState('');

  const loadCommunity = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter !== 'all' ? `?status=${statusFilter}` : '';
      const [lbRes, reqRes, notesRes] = await Promise.all([
        api.get('/notes/leaderboard'),
        api.get(`/notes/requests${qs}`),
        api.get('/notes?sort=newest'),
      ]);
      setContributors(lbRes.contributors || []);
      setTrendingSubjects(lbRes.trendingSubjects || []);
      setRequests(reqRes.requests || []);
      setApprovedNotes(notesRes.notes || []);
    } catch (err) {
      showToast(err.message || 'Could not load community board', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showToast]);

  useEffect(() => {
    loadCommunity();
  }, [loadCommunity]);

  const filteredSubjects = newReq.departmentId
    ? taxonomy.subjects.filter((s) => String(s.department_id) === String(newReq.departmentId))
    : taxonomy.subjects;

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    try {
      await api.post('/notes/requests', newReq);
      setNewReq({ title: '', details: '', departmentId: '', subjectId: '' });
      showToast('Study note request posted!');
      await loadCommunity();
    } catch (err) {
      showToast(err.message || 'Failed to post request', 'error');
    }
  };

  const handleToggleUpvote = async (requestId) => {
    if (!isStudent) {
      showToast('Sign in as a student to upvote requests.', 'info');
      return;
    }
    try {
      await api.post(`/notes/requests/${requestId}/upvote`, {});
      await loadCommunity();
    } catch (err) {
      showToast(err.message || 'Upvote failed', 'error');
    }
  };

  const handleFulfill = async (requestId) => {
    try {
      await api.patch(`/notes/requests/${requestId}/fulfill`, {
        noteId: selectedNoteId ? Number(selectedNoteId) : null,
      });
      setFulfillingId(null);
      setSelectedNoteId('');
      showToast('Request marked fulfilled!');
      await loadCommunity();
    } catch (err) {
      showToast(err.message || 'Could not fulfill request', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-indigo-900 via-violet-800 to-fuchsia-700 text-white rounded-3xl p-7 shadow-lg shadow-indigo-900/15 animate-fade-up">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold text-amber-200 mb-3">
          <Trophy className="w-3.5 h-3.5 text-amber-300" />
          Campus Study Commons
        </div>
        <h1 className="font-editorial text-3xl sm:text-4xl font-bold">
          Note Request Board &amp; Top Contributors
        </h1>
        <p className="text-indigo-100 mt-2 max-w-2xl text-sm sm:text-base">
          Request missing unit notes or exam solutions, upvote what your class needs most, and celebrate top campus contributors.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-7">
        {/* Left 2 Columns: Request Board */}
        <div className="lg:col-span-2 space-y-6">
          {isStudent ? (
            <form
              onSubmit={handleCreateRequest}
              className="bg-white/95 border border-indigo-100 rounded-2xl p-6 shadow-sm space-y-4"
            >
              <h2 className="font-editorial text-xl font-bold text-indigo-950 inline-flex items-center gap-2">
                <MessageSquarePlus className="w-5 h-5 text-indigo-600" />
                Request Study Material
              </h2>
              <input
                type="text"
                required
                value={newReq.title}
                onChange={(e) => setNewReq({ ...newReq, title: e.target.value })}
                placeholder="e.g. CS501 Unit 4 Deadlock & Banker's Algorithm solved examples"
                className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-100 text-sm focus:outline-none focus:border-indigo-500"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={newReq.departmentId}
                  onChange={(e) => setNewReq({ ...newReq, departmentId: e.target.value, subjectId: '' })}
                  className="px-3 py-2.5 rounded-xl border border-indigo-100 bg-indigo-50/40 text-xs font-semibold text-slate-700"
                >
                  <option value="">Any Department</option>
                  {taxonomy.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={newReq.subjectId}
                  onChange={(e) => setNewReq({ ...newReq, subjectId: e.target.value })}
                  className="px-3 py-2.5 rounded-xl border border-indigo-100 bg-indigo-50/40 text-xs font-semibold text-slate-700"
                >
                  <option value="">Any Subject</option>
                  {filteredSubjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code} — {sub.name}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                value={newReq.details}
                onChange={(e) => setNewReq({ ...newReq, details: e.target.value })}
                placeholder="Add helpful context (exam syllabus, unit number, or preferred format)…"
                className="w-full px-3.5 py-2 rounded-xl border border-indigo-100 text-sm focus:outline-none focus:border-indigo-500"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold hover:from-indigo-700 hover:to-violet-700 shadow-sm active:scale-95 transition-all"
                >
                  <Send className="w-3.5 h-3.5" />
                  Post Request
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-white border border-indigo-100 rounded-2xl p-5 flex items-center justify-between gap-4">
              <p className="text-sm text-slate-600">
                Sign in with a student account to post note requests, upvote, or link helpful notes.
              </p>
              <Link
                to="/auth"
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold shrink-0"
              >
                Sign In
              </Link>
            </div>
          )}

          {/* Filter Pills */}
          <div className="flex items-center gap-2">
            {[
              { id: 'all', label: 'All Requests' },
              { id: 'open', label: 'Open Needs' },
              { id: 'fulfilled', label: 'Fulfilled' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStatusFilter(item.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                  statusFilter === item.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white border border-indigo-100 text-slate-700 hover:bg-indigo-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="h-52 bg-white/80 border border-indigo-100 rounded-2xl animate-pulse" />
          ) : requests.length === 0 ? (
            <div className="bg-white border border-indigo-100 rounded-2xl p-10 text-center text-sm text-slate-500">
              No note requests match this filter yet.
            </div>
          ) : (
            <div className="space-y-4">
              {requests.map((reqItem) => (
                <div
                  key={reqItem.id}
                  className="bg-white/95 border border-indigo-100 rounded-2xl p-5 shadow-xs hover:border-indigo-200 transition-all"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-2">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                            reqItem.status === 'fulfilled'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {reqItem.status === 'fulfilled' ? '✓ Fulfilled' : 'Open Request'}
                        </span>
                        {reqItem.departmentCode && (
                          <span className="font-code text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                            {reqItem.departmentCode}
                          </span>
                        )}
                        {reqItem.subjectCode && (
                          <span className="font-code text-[11px] font-semibold px-2 py-0.5 rounded bg-fuchsia-50 text-fuchsia-700">
                            {reqItem.subjectCode}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900">{reqItem.title}</h3>
                      {reqItem.details && (
                        <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{reqItem.details}</p>
                      )}
                      <p className="text-xs text-slate-500 mt-2.5">
                        Requested by <span className="font-semibold text-slate-700">{reqItem.studentName}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleUpvote(reqItem.id)}
                      className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex flex-col items-center min-w-[54px] transition-all active:scale-90 ${
                        reqItem.hasUpvoted
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-indigo-50/50 text-indigo-800 border-indigo-100 hover:bg-indigo-100'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5 mb-0.5" />
                      {reqItem.upvotes}
                    </button>
                  </div>

                  {reqItem.status === 'fulfilled' && reqItem.fulfilledNoteId && (
                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-xs text-emerald-700 font-semibold inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        Fulfilled with: {reqItem.fulfilledNoteTitle || `Note #${reqItem.fulfilledNoteId}`}
                      </span>
                      <Link
                        to={`/notes/${reqItem.fulfilledNoteId}`}
                        className="text-xs font-bold text-indigo-700 hover:underline"
                      >
                        Open Note →
                      </Link>
                    </div>
                  )}

                  {isStudent && reqItem.status === 'open' && (
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      {fulfillingId === reqItem.id ? (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <select
                            value={selectedNoteId}
                            onChange={(e) => setSelectedNoteId(e.target.value)}
                            className="flex-1 px-3 py-1.5 rounded-lg border border-indigo-200 text-xs bg-white"
                          >
                            <option value="">Mark fulfilled without linking (optional)</option>
                            {approvedNotes.map((n) => (
                              <option key={n.id} value={n.id}>
                                [{n.subjectCode}] {n.title}
                              </option>
                            ))}
                          </select>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleFulfill(reqItem.id)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setFulfillingId(null)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setFulfillingId(reqItem.id)}
                            className="text-xs font-bold text-emerald-700 hover:underline"
                          >
                            ✓ Link existing note &amp; mark fulfilled
                          </button>
                          <Link to="/upload" className="text-xs font-bold text-indigo-700 hover:underline">
                            + Upload new note
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Leaderboard & Trending Subjects */}
        <div className="space-y-6">
          <div className="bg-white/95 border border-indigo-100 rounded-2xl p-6 shadow-sm">
            <h2 className="font-editorial text-xl font-bold text-indigo-950 inline-flex items-center gap-2 mb-4">
              <Trophy className="w-5 h-5 text-amber-500" />
              Top Contributors
            </h2>
            {contributors.length === 0 ? (
              <p className="text-xs text-slate-500">No approved contributors yet.</p>
            ) : (
              <div className="space-y-3">
                {contributors.map((c, idx) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-gradient-to-r from-indigo-50/70 to-fuchsia-50/40 border border-indigo-100/70"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 ${
                          idx === 0
                            ? 'bg-amber-400 text-slate-950'
                            : idx === 1
                            ? 'bg-slate-300 text-slate-900'
                            : idx === 2
                            ? 'bg-amber-700 text-white'
                            : 'bg-indigo-100 text-indigo-800'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{c.fullName}</p>
                        <p className="text-[11px] text-slate-500">
                          {c.departmentCode} • {c.uploadsCount} notes
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold text-indigo-700 inline-flex items-center gap-1">
                        <Download className="w-3 h-3" /> {c.totalDownloads}
                      </p>
                      {c.avgRating > 0 && (
                        <p className="text-[11px] font-semibold text-amber-600 flex items-center justify-end gap-0.5">
                          <Star className="w-3 h-3 fill-amber-400" /> {c.avgRating}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white/95 border border-indigo-100 rounded-2xl p-6 shadow-sm">
            <h2 className="font-editorial text-xl font-bold text-indigo-950 inline-flex items-center gap-2 mb-4">
              <Flame className="w-5 h-5 text-rose-500" />
              Trending Subjects
            </h2>
            <div className="space-y-2.5">
              {trendingSubjects.map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <div className="min-w-0">
                    <span className="font-code text-xs font-bold text-indigo-700">{sub.code}</span>
                    <p className="text-xs font-semibold text-slate-800 truncate">{sub.name}</p>
                  </div>
                  <div className="text-right text-[11px] text-slate-600 shrink-0">
                    <span className="inline-flex items-center gap-1 font-bold text-teal-700">
                      <BookOpen className="w-3 h-3" /> {sub.notesCount}
                    </span>
                    <p>{sub.totalDownloads} dl</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
