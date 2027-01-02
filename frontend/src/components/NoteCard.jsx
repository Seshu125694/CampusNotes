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
  PDF: 'bg-rose-50 text-rose-700 border border-rose-200',
  DOCX: 'bg-blue-50 text-blue-700 border border-blue-200',
  PPT: 'bg-amber-50 text-amber-800 border border-amber-200',
  PPTX: 'bg-amber-50 text-amber-800 border border-amber-200',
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
  const badgeStyle = FILE_BADGE_STYLES[note.fileType] || 'bg-slate-100 text-slate-700 border border-slate-200';

  return (
    <article
      style={{ animationDelay: `${Math.min(index * 40, 240)}ms` }}
      className="animate-fade-up group bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 hover:shadow-md transition-all duration-200"
    >
      <div>
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-code text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200">
              {note.subjectCode}
            </span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700">
              {note.departmentCode} · Sem {note.semesterNumber}
            </span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-50 text-slate-600 inline-flex items-center gap-1">
              <Layers className="w-3 h-3 text-slate-400" />
              Unit {note.unitNumber}
            </span>
          </div>

          <span className={`font-code text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${badgeStyle}`}>
            {note.fileType}
          </span>
        </div>

        <Link to={`/notes/${note.id}`} className="block">
          <h3 className="text-[15px] font-bold text-slate-900 group-hover:text-indigo-700 leading-snug line-clamp-2 transition-colors">
            {note.title}
          </h3>
        </Link>

        <p className="text-xs font-medium text-teal-700 mt-1">
          {note.subjectName} · {note.categoryName}
        </p>

        <p className="text-[13px] text-slate-600 mt-2 line-clamp-2 leading-relaxed">
          {note.description || 'Verified academic study resource shared by campus peers.'}
        </p>

        {note.tags && note.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {note.tags.slice(0, 3).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onSelectTag && onSelectTag(tag)}
                className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition-colors"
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
          <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
            {note.avgRating > 0 ? note.avgRating.toFixed(1) : 'New'}
          </span>
          <span className="inline-flex items-center gap-1">
            <Download className="w-3.5 h-3.5 text-slate-400" />
            {note.downloadCount}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 font-code text-[11px]">
            <FileText className="w-3 h-3 text-slate-400" />
            {formatBytes(note.fileSizeBytes)}
          </span>
          {note.fileHash && (
            <span title={`SHA-256 Verified: ${note.fileHash.slice(0, 12)}…`}>
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {onPreview && (
            <button
              type="button"
              onClick={() => onPreview(note)}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-600 border border-slate-200 bg-white hover:bg-slate-50 hover:text-slate-900 transition-colors"
              title="Quick Preview"
              aria-label="Quick Preview"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}
          {onOpenAi && (
            <button
              type="button"
              onClick={() => onOpenAi(note)}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-indigo-700 border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 transition-colors"
              title="AI Study Studio (Summary, Flashcards & Quiz)"
              aria-label="AI Study Studio"
            >
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          )}
          {canBookmark && onAddToCollection && (
            <button
              type="button"
              onClick={() => onAddToCollection(note)}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              title="Save to Study Collection"
              aria-label="Save to Study Collection"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          )}
          {canBookmark && (
            <button
              type="button"
              onClick={() => onToggleBookmark(note.id)}
              className={`h-8 w-8 inline-flex items-center justify-center rounded-lg border transition-colors ${
                note.isBookmarked
                  ? 'bg-amber-50 border-amber-300 text-amber-600'
                  : 'bg-white border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
              title={note.isBookmarked ? 'Remove bookmark' : 'Bookmark note'}
              aria-label={note.isBookmarked ? 'Remove bookmark' : 'Bookmark note'}
            >
              <Bookmark className={`w-3.5 h-3.5 ${note.isBookmarked ? 'fill-amber-500' : ''}`} />
            </button>
          )}
          <a
            href={api.downloadUrl(note.id)}
            className="h-8 inline-flex items-center gap-1 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Get
          </a>
        </div>
      </div>
    </article>
  );
}
