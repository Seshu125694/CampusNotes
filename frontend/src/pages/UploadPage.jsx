import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, FileText, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';

const ALLOWED_EXTS = ['.pdf', '.docx', '.ppt', '.pptx'];
const MAX_BYTES = 20 * 1024 * 1024;

export default function UploadPage() {
  const { taxonomy, isStudent } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [departmentId, setDepartmentId] = useState(String(taxonomy.departments[0]?.id || '1'));
  const [semesterId, setSemesterId] = useState('3');
  const [subjectId, setSubjectId] = useState('');
  const [categoryId, setCategoryId] = useState('1');
  const [unitNumber, setUnitNumber] = useState('1');
  const [tags, setTags] = useState('');
  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);

  const [progress, setProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const availableSubjects = taxonomy.subjects.filter(
    (s) => !departmentId || String(s.department_id) === String(departmentId)
  );

  if (!isStudent) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <p className="font-editorial text-2xl text-[#13294B]">Student sign-in required to upload notes.</p>
      </div>
    );
  }

  const handleSelectedFile = (candidate) => {
    setError('');
    if (!candidate) return;
    const nameLower = candidate.name.toLowerCase();
    if (!ALLOWED_EXTS.some((ext) => nameLower.endsWith(ext))) {
      setError('Invalid file type. Only PDF, DOCX, PPT, and PPTX are permitted.');
      return;
    }
    if (candidate.size > MAX_BYTES) {
      setError('File exceeds the 20 MB upload limit.');
      return;
    }
    setFile(candidate);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) handleSelectedFile(dropped);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!file) {
      setError('Please select or drop a PDF, DOCX, PPT, or PPTX file to upload.');
      return;
    }

    const chosenSubject = subjectId || (availableSubjects[0]?.id ? String(availableSubjects[0].id) : '');
    if (!chosenSubject) {
      setError('Please choose a valid subject.');
      return;
    }

    const formData = new FormData();
    formData.append('title', title);
    formData.append('description', description);
    formData.append('departmentId', departmentId);
    formData.append('semesterId', semesterId);
    formData.append('subjectId', chosenSubject);
    formData.append('categoryId', categoryId);
    formData.append('unitNumber', unitNumber);
    formData.append('tags', tags);
    formData.append('file', file);

    setSubmitting(true);
    setProgress(5);
    try {
      const res = await api.uploadWithProgress('/notes', formData, (pct) => setProgress(pct));
      setSuccess(res.message || 'Uploaded successfully!');
      showToast('File verified & submitted for admin approval!');
      setTimeout(() => navigate('/dashboard'), 1200);
    } catch (err) {
      setError(err.message || 'Upload failed');
      setProgress(0);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <div className="mb-6">
        <h1 className="font-editorial text-3xl font-bold text-[#13294B]">Upload Academic Material</h1>
        <p className="text-sm text-slate-600 mt-1">
          Files undergo magic-byte signature verification, SHA-256 duplicate checks, and the <strong>Publication Book Censor</strong> before moderation.
        </p>
        <div className="mt-3 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            <strong>Publication Book Censor Active:</strong> Full copyrighted textbooks, commercial publisher scans (Pearson, McGraw-Hill, Wiley, Springer, O&apos;Reilly, S. Chand, etc.), ISBN books, and pirated eBooks are automatically blocked. Upload original student notes, summaries, or lab records only.
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-[#E5E0D5] rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
            Resource Title *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Unit 4 — Virtual Memory & Page Replacement Algorithms"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD5C7] text-sm focus:outline-none focus:border-[#13294B]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Department *
            </label>
            <select
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setSubjectId('');
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD5C7] bg-white text-sm"
            >
              {taxonomy.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Semester *
            </label>
            <select
              value={semesterId}
              onChange={(e) => setSemesterId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD5C7] bg-white text-sm"
            >
              {taxonomy.semesters.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Subject *
            </label>
            <select
              value={subjectId || availableSubjects[0]?.id || ''}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD5C7] bg-white text-sm"
            >
              {availableSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.code} — {sub.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Category *
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#DCD5C7] bg-white text-sm"
              >
                {taxonomy.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Unit
              </label>
              <select
                value={unitNumber}
                onChange={(e) => setUnitNumber(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#DCD5C7] bg-white text-sm"
              >
                {[1, 2, 3, 4, 5].map((u) => (
                  <option key={u} value={u}>
                    Unit {u}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
            Description &amp; Topics Covered
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Summarize key concepts, chapters, or exam years included in this file…"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD5C7] text-sm focus:outline-none focus:border-[#13294B]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
            Search Tags (comma-separated)
          </label>
          <input
            type="text"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="paging, virtual-memory, os, exam-prep"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCD5C7] text-sm"
          />
        </div>

        {/* Drag-and-Drop File Zone */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
            Document File (PDF, DOCX, PPT, PPTX — max 20 MB) *
          </label>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-6 cursor-pointer transition-colors ${
              dragActive
                ? 'border-[#0F766E] bg-emerald-50/50'
                : 'border-[#D5CEBF] hover:border-[#13294B] bg-[#FAF8F4]'
            }`}
          >
            <UploadCloud className="w-8 h-8 text-[#13294B] mb-2" />
            {file ? (
              <div className="text-center">
                <p className="text-sm font-semibold text-[#0F766E] inline-flex items-center gap-1.5">
                  <FileText className="w-4 h-4" />
                  {file.name}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">{Math.max(1, Math.round(file.size / 1024))} KB</p>
              </div>
            ) : (
              <div className="text-center">
                <p className="text-sm font-semibold text-slate-700">
                  Drag &amp; drop your file here, or click to browse
                </p>
                <p className="text-xs text-slate-500 mt-0.5 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E]" />
                  Magic-byte &amp; SHA-256 verified (.pdf, .docx, .ppt, .pptx)
                </p>
              </div>
            )}
            <input
              type="file"
              accept=".pdf,.docx,.ppt,.pptx"
              onChange={(e) => handleSelectedFile(e.target.files?.[0])}
              className="hidden"
            />
          </label>
        </div>

        {submitting && (
          <div className="space-y-1">
            <div className="h-2 rounded-full bg-[#EFECE4] overflow-hidden">
              <div
                className="h-full bg-[#0F766E] transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 text-right">Uploading &amp; verifying… {progress}%</p>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {success && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {success}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white text-sm font-bold hover:from-indigo-700 hover:via-violet-700 hover:to-fuchsia-700 shadow-md shadow-indigo-500/25 transition-all active:scale-95 disabled:opacity-60"
          >
            {submitting ? 'Uploading…' : 'Submit for Approval'}
          </button>
        </div>
      </form>
    </div>
  );
}
