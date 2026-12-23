import React, { useEffect } from 'react';
import { X, Download, ShieldCheck, FileText, ExternalLink } from 'lucide-react';
import { api } from '../services/api';

export default function PreviewModal({ note, onClose }) {
  useEffect(() => {
    if (!note) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [note, onClose]);

  if (!note) return null;

  const isPdf = String(note.fileType).toUpperCase() === 'PDF';
  const previewSrc = api.previewUrl(note.id);
  const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/55 backdrop-blur-xs overscroll-contain">
      <div className="bg-white border border-[#E5E0D5] rounded-2xl max-w-4xl w-full h-[88dvh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E5E0D5] flex items-center justify-between gap-3 bg-[#FAF8F4]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-code text-xs font-semibold px-2 py-0.5 rounded bg-[#13294B]/10 text-[#13294B]">
                {note.subjectCode}
              </span>
              <h3 className="text-sm font-bold text-[#141B29] truncate">{note.title}</h3>
            </div>
            {note.fileHash && (
              <p className="text-[11px] font-code text-slate-500 mt-0.5 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E]" />
                SHA-256 Verified: {note.fileHash.slice(0, 16)}…
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isPdf && (
              <a
                href={previewSrc}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#E5E0D5] bg-white text-xs font-semibold text-slate-700 hover:bg-[#EFECE4]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New Tab</span>
              </a>
            )}
            <a
              href={api.downloadUrl(note.id)}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg bg-[#13294B] text-white text-xs font-semibold hover:bg-[#1E3D6E]"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-[#EFECE4]"
              aria-label="Close preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-[#EAE6DC] flex flex-col items-center justify-center overflow-y-auto overscroll-contain">
          {isPdf && !isMobile ? (
            <iframe
              title={`Preview of ${note.title}`}
              src={previewSrc}
              className="w-full h-full border-0 bg-white"
            />
          ) : (
            <div className="bg-white border border-[#E5E0D5] rounded-2xl p-6 sm:p-8 max-w-md text-center m-4 sm:m-6">
              <FileText className="w-10 h-10 text-[#13294B] mx-auto mb-3" />
              <p className="font-editorial text-xl font-bold text-[#13294B]">
                {note.fileType} Document Ready
              </p>
              <p className="text-sm text-slate-600 mt-2">
                {isPdf
                  ? 'Tap Open PDF or Download below to read and scroll cleanly in your device PDF viewer.'
                  : `Download this ${note.fileType} file to view it in Word, PowerPoint, or your mobile office viewer.`}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {isPdf && (
                  <a
                    href={previewSrc}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 text-sm font-semibold"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Open PDF
                  </a>
                )}
                <a
                  href={api.downloadUrl(note.id)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#13294B] text-white text-sm font-semibold"
                >
                  <Download className="w-4 h-4" />
                  Download
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
