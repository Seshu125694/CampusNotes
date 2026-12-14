import React from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Download, Star, Sparkles, FileText, Layers, Eye, ShieldCheck, FolderPlus } from 'lucide-react';
import { api } from '../services/api';

function formatBytes(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const FILE_BADGE_STYLES = {
  PDF: 'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-xs shadow-rose-500/20',
  DOCX: 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-xs shadow-blue-500/20',
  PPT: 'bg-gradient-to-r from-amber-500 to-pink-500 text-white shadow-xs shadow-amber-500/20',
  PPTX: 'bg-gradient-to-r from-amber-500 to-pink-500 text-white shadow-xs shadow-amber-500/20',
};

const TOP_STRIP_STYLES = {
  PDF: 'from-rose-500 via-orange-400 to-amber-400',
  DOCX: 'from-blue-600 via-cyan-500 to-teal-400',
  PPT: 'from-amber-500 via-pink-500 to-violet-500',
  PPTX: 'from-amber-500 via-pink-500 to-violet-500',
};

export default function NoteCard({
  note,
  onToggleBookmark,
  onOpenAi,
  onPreview,
  onAddToCollection,
  onSelectTag,
  canBookmark,
  index = 0,
}) {
  const badgeStyle = FILE_BADGE_STYLES[note.fileType] || 'bg-slate-700 text-white';
  const topStrip = TOP_STRIP_STYLES[note.fileType] || 'from-indigo-500 via-violet-500 to-fuchsia-500';

  return (
    <article
      style={{ animationDelay: `${Math.min(index * 60, 360)}ms` }}
      className="animate-fade-up group relative bg-white/95 backdrop-blur-xs border border-indigo-100 rounded-2xl overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-xl hover:shadow-indigo-500/15 hover:-translate-y-1.5 hover:border-indigo-300 transition-all duration-300"
    >
      {/* Colourful Top Gradient Accent Strip */}
      <div className={`h-1.5 w-full bg-gradient-to-r ${topStrip}`} />

      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-code text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                {note.subjectCode}
              </span>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200/60">
                {note.departmentCode} • Sem {note.semesterNumber}
              </span>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/60 inline-flex items-center gap-1">
                <Layers className="w-3 h-3" />
                Unit {note.unitNumber}
              </span>
            </div>

            <span className={`font-code text-[11px] font-bold px-2.5 py-0.5 rounded-md ${badgeStyle}`}>
              {note.fileType}
            </span>
          </div>

          <Link to={`/notes/${note.id}`} className="block">
            <h3 className="text-base font-bold text-slate-900 group-hover:text-indigo-700 leading-snug line-clamp-2 transition-colors">
              {note.title}
            </h3>
          </Link>
          <p className="text-xs font-semibold text-teal-700 mt-1">
            {note.subjectName} — {note.categoryName}
          </p>

          <p className="text-sm text-slate-600 mt-2.5 line-clamp-2 leading-relaxed">
            {note.description || 'Academic study resource shared by campus peers.'}
          </p>

          {note.tags && note.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {note.tags.slice(0, 3).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag && onSelectTag(tag)}
                  className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-gradient-to-r from-indigo-50/80 to-violet-50/80 border border-indigo-100 text-indigo-700 hover:from-indigo-100 hover:to-violet-100 transition-colors"
                  title={`Filter by #${tag}`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 font-bold text-amber-600">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              {note.avgRating > 0 ? note.avgRating.toFixed(1) : 'New'}
            </span>
            <span className="inline-flex items-center gap-1 font-medium">
              <Download className="w-3.5 h-3.5 text-indigo-500" />
              {note.downloadCount}
            </span>
            <span className="inline-flex items-center gap-1 font-code text-[11px]">
              <FileText className="w-3 h-3 text-slate-400" />
              {formatBytes(note.fileSizeBytes)}
            </span>
            {note.fileHash && (
              <span title={`SHA-256 Verified: ${note.fileHash.slice(0, 12)}…`}>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {onPreview && (
              <button
                type="button"
                onClick={() => onPreview(note)}
                className="p-2 rounded-xl text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 transition-all active:scale-90"
                title="Quick Preview"
              >
                <Eye className="w-4 h-4" />
              </button>
            )}
            {onOpenAi && (
              <button
                type="button"
                onClick={() => onOpenAi(note)}
                className="p-2 rounded-xl text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 shadow-xs shadow-violet-500/25 transition-all active:scale-90"
                title="AI Study Studio (Summary, Flashcards & Quiz)"
              >
                <Sparkles className="w-4 h-4" />
              </button>
            )}
            {canBookmark && onAddToCollection && (
              <button
                type="button"
                onClick={() => onAddToCollection(note)}
                className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-indigo-700 hover:border-indigo-200 transition-all active:scale-90"
                title="Save to Study Collection"
              >
                <FolderPlus className="w-4 h-4" />
              </button>
            )}
            {canBookmark && (
              <button
                type="button"
                onClick={() => onToggleBookmark(note.id)}
                className={`p-2 rounded-xl border transition-all active:scale-90 ${
                  note.isBookmarked
                    ? 'bg-amber-50 border-amber-300 text-amber-600 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-500 hover:text-indigo-700 hover:border-indigo-200'
                }`}
                title={note.isBookmarked ? 'Remove bookmark' : 'Bookmark note'}
              >
                <Bookmark className={`w-4 h-4 ${note.isBookmarked ? 'fill-amber-500' : ''}`} />
              </button>
            )}
            <a
              href={api.downloadUrl(note.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-semibold hover:from-indigo-700 hover:to-blue-700 shadow-xs shadow-indigo-500/25 transition-all active:scale-95"
            >
              <Download className="w-3.5 h-3.5" />
              Get
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
