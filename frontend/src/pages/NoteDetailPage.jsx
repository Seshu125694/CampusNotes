import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Bookmark,
  Star,
  Flag,
  Sparkles,
  FileText,
  Calendar,
  Layers,
  User,
  Eye,
  ShieldCheck,
  MessageSquare,
  ThumbsUp,
  Reply,
  Send,
  FolderPlus,
  Share2,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import AiAssistantModal from '../components/AiAssistantModal';
import PreviewModal from '../components/PreviewModal';
import CollectionPickerModal from '../components/CollectionPickerModal';

export default function NoteDetailPage() {
  const { id } = useParams();
  const { isStudent } = useAuth();
  const { showToast } = useToast();

  const [note, setNote] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [discussions, setDiscussions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [discussionBody, setDiscussionBody] = useState('');
  const [replyTo, setReplyTo] = useState(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Broken or unreadable file');
  const [reportDetails, setReportDetails] = useState('');

  const [aiOpen, setAiOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(false);

  const loadNote = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [noteData, discData] = await Promise.all([
        api.get(`/notes/${id}`),
        api.get(`/notes/${id}/discussions`),
      ]);
      setNote(noteData.note);
      setReviews(noteData.reviews || []);
      setDiscussions(discData.discussions || []);
    } catch (err) {
      setError(err.message || 'Could not load note');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadNote();
  }, [loadNote]);

  const handleBookmark = async () => {
    try {
      const res = await api.post(`/notes/${id}/bookmark`, {});
      setNote((prev) => (prev ? { ...prev, isBookmarked: res.bookmarked } : prev));
      showToast(res.bookmarked ? 'Bookmarked note.' : 'Removed bookmark.');
    } catch (err) {
      showToast(err.message || 'Failed to toggle bookmark', 'error');
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/notes/${id}/reviews`, { rating, comment });
      setComment('');
      showToast('Review published!');
      await loadNote();
    } catch (err) {
      showToast(err.message || 'Could not submit review', 'error');
    }
  };

  const handleSubmitDiscussion = async (e) => {
    e.preventDefault();
    if (!discussionBody.trim()) return;
    try {
      await api.post(`/notes/${id}/discussions`, {
        body: discussionBody,
        parentId: replyTo?.id || null,
      });
      setDiscussionBody('');
      setReplyTo(null);
      showToast('Posted to peer Q&A.');
      const discData = await api.get(`/notes/${id}/discussions`);
      setDiscussions(discData.discussions || []);
    } catch (err) {
      showToast(err.message || 'Could not post message', 'error');
    }
  };

  const handleUpvote = async (discussionId) => {
    if (!isStudent) {
      showToast('Sign in as a student to upvote helpful answers.', 'info');
      return;
    }
    try {
      await api.post(`/notes/discussions/${discussionId}/upvote`, {});
      const discData = await api.get(`/notes/${id}/discussions`);
      setDiscussions(discData.discussions || []);
    } catch (err) {
      showToast(err.message || 'Upvote failed', 'error');
    }
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/notes/${id}/report`, { reason: reportReason, details: reportDetails });
      showToast('Report submitted to moderators.');
      setReportDetails('');
      setReportOpen(false);
    } catch (err) {
      showToast(err.message || 'Failed to submit report', 'error');
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="h-64 bg-white border border-[#E5E0D5] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error || !note) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="font-editorial text-2xl text-[#13294B]">{error || 'Note not found'}</p>
        <Link to="/" className="inline-flex items-center gap-1.5 mt-4 text-sm font-semibold text-[#0F766E] hover:underline">
          <ArrowLeft className="w-4 h-4" /> Back to Library
        </Link>
      </div>
    );
  }

  const rootThreads = discussions.filter((d) => !d.parentId);
  const repliesByParent = discussions.reduce((acc, d) => {
    if (d.parentId) {
      acc[d.parentId] = acc[d.parentId] || [];
      acc[d.parentId].push(d);
    }
    return acc;
  }, {});

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#13294B] mb-6">
        <ArrowLeft className="w-4 h-4" />
        Back to Library
      </Link>

      <div className="bg-white border border-[#E5E0D5] rounded-2xl p-6 sm:p-8 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span className="font-code text-xs font-semibold px-2.5 py-1 rounded-md bg-[#13294B]/10 text-[#13294B]">
            {note.subjectCode}
          </span>
          <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-[#EFECE4] text-slate-700">
            {note.departmentName}
          </span>
          <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-[#EFECE4] text-slate-700">
            {note.semesterLabel}
          </span>
          <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-emerald-50 text-[#0F766E] inline-flex items-center gap-1">
            <Layers className="w-3.5 h-3.5" />
            Unit {note.unitNumber}
          </span>
          <span className="font-code text-xs font-semibold px-2.5 py-1 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
            {note.fileType}
          </span>
          {note.fileHash && (
            <span className="font-code text-[11px] font-medium px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              SHA-256: {note.fileHash.slice(0, 12)}…
            </span>
          )}
        </div>

        <h1 className="font-editorial text-2xl sm:text-4xl font-bold text-[#13294B] leading-tight">
          {note.title}
        </h1>

        <p className="text-sm font-semibold text-[#0F766E] mt-2">
          {note.subjectName} • {note.categoryName}
        </p>

        <p className="text-slate-700 mt-5 leading-relaxed whitespace-pre-line">
          {note.description}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 p-4 rounded-xl bg-[#FAF8F4] border border-[#EFECE4]">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Shared By</p>
            <p className="text-sm font-semibold text-slate-800 mt-0.5 inline-flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-slate-400" />
              {note.authorName}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Downloads</p>
            <p className="text-sm font-semibold text-slate-800 mt-0.5">{note.downloadCount}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Rating</p>
            <p className="text-sm font-semibold text-amber-600 mt-0.5 inline-flex items-center gap-1">
              <Star className="w-3.5 h-3.5 fill-amber-400" />
              {note.avgRating > 0 ? `${note.avgRating.toFixed(1)} (${note.reviewCount})` : 'No ratings yet'}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">File Info</p>
            <p className="text-sm font-code text-slate-700 mt-0.5 inline-flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              {Math.max(1, Math.round(note.fileSizeBytes / 1024))} KB
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-bold hover:from-emerald-600 hover:to-teal-700 transition-all shadow-md shadow-emerald-500/20 active:scale-95"
          >
            <Eye className="w-4 h-4" />
            Preview Document
          </button>

          <a
            href={api.downloadUrl(note.id)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-sm font-bold hover:from-indigo-700 hover:to-blue-700 transition-all shadow-md shadow-indigo-500/25 active:scale-95"
          >
            <Download className="w-4 h-4" />
            Download {note.fileType}
          </a>

          <button
            type="button"
            onClick={() => setAiOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-sm font-bold hover:from-violet-700 hover:to-fuchsia-700 transition-all shadow-md shadow-violet-500/25 active:scale-95"
          >
            <Sparkles className="w-4 h-4" />
            AI Study Studio
          </button>

          <button
            type="button"
            onClick={() => {
              const citation = `${note.title} — ${note.subjectCode} (${note.authorName}) | ${window.location.href}`;
              navigator.clipboard?.writeText(citation);
              showToast('Share link & academic citation copied!');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50/60 text-indigo-800 text-sm font-semibold hover:bg-indigo-100 transition-colors"
          >
            <Share2 className="w-4 h-4" />
            Share / Cite
          </button>

          {isStudent && (
            <>
              <button
                type="button"
                onClick={() => setCollectionOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-200 bg-white text-indigo-700 text-sm font-semibold hover:bg-indigo-50 transition-colors"
              >
                <FolderPlus className="w-4 h-4" />
                Save to Folder
              </button>
              <button
                type="button"
                onClick={handleBookmark}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors ${
                  note.isBookmarked
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-white border-[#E5E0D5] text-slate-700 hover:bg-[#FAF8F4]'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${note.isBookmarked ? 'fill-amber-500' : ''}`} />
                {note.isBookmarked ? 'Bookmarked' : 'Bookmark'}
              </button>

              <button
                type="button"
                onClick={() => setReportOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] text-slate-600 text-sm hover:text-rose-700 hover:border-rose-200 ml-auto"
              >
                <Flag className="w-4 h-4" />
                Report
              </button>
            </>
          )}
        </div>

        {reportOpen && (
          <form onSubmit={handleSubmitReport} className="mt-5 p-4 rounded-xl bg-rose-50/50 border border-rose-200 space-y-3">
            <p className="text-sm font-semibold text-rose-900">Report Academic Material</p>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-rose-200 bg-white text-sm"
            >
              <option>Broken or unreadable file</option>
              <option>Incorrect subject or unit tag</option>
              <option>Inappropriate or copyrighted content</option>
              <option>Formatting check</option>
            </select>
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              rows={2}
              placeholder="Optional details for the moderator…"
              className="w-full px-3 py-2 rounded-lg border border-rose-200 bg-white text-sm"
            />
            <div className="flex justify-end">
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-semibold">
                Submit Report
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Interactive Peer Q&A Discussion */}
      <div className="mt-8 bg-white border border-[#E5E0D5] rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-editorial text-2xl font-bold text-[#13294B] inline-flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#0F766E]" />
            Peer Q&amp;A Discussion ({discussions.length})
          </h2>
        </div>

        {isStudent ? (
          <form onSubmit={handleSubmitDiscussion} className="mb-6 space-y-2">
            {replyTo && (
              <div className="flex items-center justify-between text-xs bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
                <span>
                  Replying to <strong>{replyTo.studentName}</strong>
                </span>
                <button type="button" onClick={() => setReplyTo(null)} className="text-rose-700 font-semibold">
                  Cancel
                </button>
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={discussionBody}
                onChange={(e) => setDiscussionBody(e.target.value)}
                placeholder={replyTo ? 'Write your reply…' : 'Ask a doubt about this unit or share an exam tip…'}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#DCD5C7] text-sm focus:outline-none focus:border-[#13294B]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#13294B] text-white text-xs font-semibold hover:bg-[#1E3D6E]"
              >
                <Send className="w-3.5 h-3.5" />
                Post
              </button>
            </div>
          </form>
        ) : (
          <p className="text-xs text-slate-500 mb-5">
            <Link to="/auth" className="font-semibold text-[#13294B] underline">
              Sign in as a student
            </Link>{' '}
            to ask questions, reply, or upvote helpful answers.
          </p>
        )}

        {rootThreads.length === 0 ? (
          <p className="text-sm text-slate-500">No discussion questions yet. Start the conversation!</p>
        ) : (
          <div className="space-y-4">
            {rootThreads.map((thread) => (
              <div key={thread.id} className="p-4 rounded-xl bg-[#FAF8F4] border border-[#EFECE4]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center"
                      style={{ backgroundColor: thread.studentColor || '#13294B' }}
                    >
                      {thread.studentName[0]}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{thread.studentName}</p>
                      <p className="text-[11px] text-slate-500">{thread.studentRoll || 'Student'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleUpvote(thread.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${
                        thread.hasUpvoted
                          ? 'bg-[#13294B] text-white border-[#13294B]'
                          : 'bg-white border-[#E5E0D5] text-slate-600 hover:bg-[#EFECE4]'
                      }`}
                    >
                      <ThumbsUp className="w-3 h-3" />
                      {thread.upvotes}
                    </button>
                    {isStudent && (
                      <button
                        type="button"
                        onClick={() => setReplyTo(thread)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5E0D5] bg-white text-xs font-medium text-slate-600 hover:text-[#13294B]"
                      >
                        <Reply className="w-3 h-3" /> Reply
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-sm text-slate-800 mt-2.5 leading-relaxed">{thread.body}</p>

                {(repliesByParent[thread.id] || []).length > 0 && (
                  <div className="mt-3 pl-4 border-l-2 border-[#DCD5C7] space-y-2.5">
                    {repliesByParent[thread.id].map((rep) => (
                      <div key={rep.id} className="bg-white p-3 rounded-xl border border-[#EFECE4]">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800">{rep.studentName}</span>
                          <button
                            type="button"
                            onClick={() => handleUpvote(rep.id)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${
                              rep.hasUpvoted
                                ? 'bg-[#13294B] text-white border-[#13294B]'
                                : 'bg-[#FAF8F4] border-[#E5E0D5] text-slate-600'
                            }`}
                          >
                            <ThumbsUp className="w-2.5 h-2.5" />
                            {rep.upvotes}
                          </button>
                        </div>
                        <p className="text-xs text-slate-700 mt-1">{rep.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reviews Section */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E5E0D5] rounded-2xl p-6">
          <h2 className="font-editorial text-2xl font-bold text-[#13294B] mb-4">
            Student Reviews ({reviews.length})
          </h2>
          {reviews.length === 0 ? (
            <p className="text-sm text-slate-500">No reviews yet. Be the first student to rate this note.</p>
          ) : (
            <div className="space-y-4">
              {reviews.map((rev) => (
                <div key={rev.id} className="p-4 rounded-xl bg-[#FAF8F4] border border-[#EFECE4]">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center"
                        style={{ backgroundColor: rev.studentColor || '#13294B' }}
                      >
                        {rev.studentName[0]}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{rev.studentName}</p>
                        <p className="text-[11px] text-slate-500">{rev.studentRoll || 'Student'}</p>
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-amber-400" />
                      ))}
                    </div>
                  </div>
                  {rev.comment && <p className="text-sm text-slate-700 mt-2.5">{rev.comment}</p>}
                  <p className="text-[11px] text-slate-400 mt-2 inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {new Date(rev.createdAt).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E5E0D5] rounded-2xl p-6 h-fit">
          <h3 className="font-editorial text-xl font-bold text-[#13294B] mb-3">Rate This Resource</h3>
          {isStudent ? (
            <form onSubmit={handleSubmitReview} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Your Rating</label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button key={star} type="button" onClick={() => setRating(star)} className="p-1">
                      <Star
                        className={`w-6 h-6 ${
                          star <= rating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Review Comment</label>
                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Was this helpful for exam preparation?"
                  className="w-full px-3 py-2 rounded-xl border border-[#DCD5C7] text-sm focus:outline-none focus:border-[#13294B]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#13294B] text-white text-sm font-semibold hover:bg-[#1E3D6E] transition-colors"
              >
                Publish Review
              </button>
            </form>
          ) : (
            <p className="text-sm text-slate-600">
              <Link to="/auth" className="font-semibold text-[#13294B] underline">
                Sign in as a student
              </Link>{' '}
              to post ratings and reviews.
            </p>
          )}
        </div>
      </div>

      <AiAssistantModal note={aiOpen ? note : null} onClose={() => setAiOpen(false)} />
      <PreviewModal note={previewOpen ? note : null} onClose={() => setPreviewOpen(false)} />
      <CollectionPickerModal note={collectionOpen ? note : null} onClose={() => setCollectionOpen(false)} />
    </div>
  );
}
