import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, SlidersHorizontal, Upload, Crown, UserPlus, BookMarked, RotateCcw, Smartphone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNotes } from '../hooks/useNotes';
import { api } from '../services/api';
import NoteCard from '../components/NoteCard';
import AiAssistantModal from '../components/AiAssistantModal';
import PreviewModal from '../components/PreviewModal';
import CollectionPickerModal from '../components/CollectionPickerModal';

const DEPT_PILL_COLORS = [
  'bg-indigo-100 text-indigo-800 border-indigo-200 hover:bg-indigo-200/70',
  'bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-200/70',
  'bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-200/70',
  'bg-rose-100 text-rose-800 border-rose-200 hover:bg-rose-200/70',
  'bg-cyan-100 text-cyan-800 border-cyan-200 hover:bg-cyan-200/70',
];

export default function HomePage() {
  const { taxonomy, isStudent } = useAuth();
  const { showToast } = useToast();
  const { filters, updateFilter, resetFilters, notes, setNotes, loading, error } = useNotes();
  const [aiNote, setAiNote] = useState(null);
  const [previewNote, setPreviewNote] = useState(null);
  const [collectionNote, setCollectionNote] = useState(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if ((e.key === '/' && !isTyping) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filteredSubjects = filters.departmentId
    ? taxonomy.subjects.filter((s) => String(s.department_id) === String(filters.departmentId))
    : taxonomy.subjects;

  const handleToggleBookmark = async (noteId) => {
    try {
      const res = await api.post(`/notes/${noteId}/bookmark`, {});
      setNotes((prev) =>
        prev.map((n) => (n.id === noteId ? { ...n, isBookmarked: res.bookmarked } : n))
      );
      showToast(res.bookmarked ? 'Saved to your bookmarks.' : 'Removed from bookmarks.');
    } catch (err) {
      showToast(err.message || 'Could not update bookmark', 'error');
    }
  };

  return (
    <div>
      {/* Vibrant Animated Gradient Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-indigo-900 via-violet-800 to-fuchsia-700 animate-gradient text-white">
        {/* Floating glowing ambient orbs */}
        <div className="pointer-events-none absolute -top-20 -left-16 w-72 h-72 rounded-full bg-cyan-400/25 blur-3xl animate-float-slow" />
        <div className="pointer-events-none absolute -bottom-24 right-10 w-80 h-80 rounded-full bg-amber-400/25 blur-3xl animate-float-reverse" />
        <div className="pointer-events-none absolute top-10 right-1/3 w-56 h-56 rounded-full bg-pink-400/20 blur-3xl animate-float-slow" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="max-w-3xl animate-fade-up">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 border border-white/25 backdrop-blur-md text-xs font-bold text-amber-200 mb-4 shadow-sm">
              <BookMarked className="w-3.5 h-3.5 text-amber-300" />
              Centralized College Academic Repository
            </div>
            <h1 className="font-editorial text-3xl sm:text-5xl font-bold tracking-tight leading-[1.12] text-white drop-shadow-sm">
              Unit-wise notes, lab manuals, and solved exam papers—
              <span className="bg-gradient-to-r from-amber-200 via-yellow-200 to-cyan-200 bg-clip-text text-transparent">
                verified by your campus.
              </span>
            </h1>
            <p className="text-indigo-100 mt-4 text-base sm:text-lg leading-relaxed max-w-2xl">
              Preview PDFs inline, study with interactive AI flashcards and timed quizzes, discuss tricky topics with peers, and share verified notes.
            </p>
          </div>

          <div className="mt-8 flex flex-col sm:flex-row gap-3 max-w-3xl animate-fade-up">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-indigo-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={filters.search}
                onChange={(e) => updateFilter('search', e.target.value)}
                placeholder="Search by topic, subject code (CS301), or keyword… (Press /)"
                className="w-full pl-10 pr-16 py-3.5 rounded-xl bg-white/95 text-slate-900 placeholder:text-slate-400 border border-white/50 text-sm shadow-lg shadow-indigo-950/20 focus:outline-none focus:ring-2 focus:ring-amber-300"
              />
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded border border-indigo-100 bg-indigo-50 text-[10px] font-code text-indigo-700 absolute right-3 top-1/2 -translate-y-1/2">
                Ctrl+K
              </span>
            </div>

            {isStudent ? (
              <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
                <Link
                  to="/upload"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 text-sm font-bold hover:from-emerald-300 hover:to-teal-400 transition-all shadow-lg shadow-emerald-900/20 active:scale-95 shrink-0"
                >
                  <Upload className="w-4 h-4" />
                  Share Notes
                </Link>
                <Link
                  to="/plans"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-white/15 border border-white/30 backdrop-blur-md text-white text-sm font-bold hover:bg-white/25 transition-all active:scale-95 shrink-0"
                >
                  <Crown className="w-4 h-4 text-amber-300" />
                  View Plans
                </Link>
                <a
                  href="/downloads/CampusNotes-v4.0-hilo-release.apk"
                  download="CampusNotes-v4.0-hilo.apk"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-slate-950/70 border border-cyan-400/60 text-cyan-200 text-sm font-bold hover:bg-slate-900 shadow-[0_0_16px_rgba(0,245,255,0.28)] transition-all shrink-0"
                >
                  <Smartphone className="w-4 h-4 text-cyan-300" />
                  Get APK
                </a>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
                <Link
                  to="/auth?mode=register"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 text-sm font-bold hover:from-amber-300 hover:to-orange-300 transition-all shadow-lg shadow-amber-900/25 active:scale-95 shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  Join Now
                </Link>
                <Link
                  to="/plans"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-white/15 border border-white/30 backdrop-blur-md text-white text-sm font-bold hover:bg-white/25 transition-all active:scale-95 shrink-0"
                >
                  <Crown className="w-4 h-4 text-amber-300" />
                  View Plans
                </Link>
                <a
                  href="/downloads/CampusNotes-v4.0-hilo-release.apk"
                  download="CampusNotes-v4.0-hilo.apk"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-slate-950/70 border border-cyan-400/60 text-cyan-200 text-sm font-bold hover:bg-slate-900 shadow-[0_0_16px_rgba(0,245,255,0.28)] transition-all shrink-0"
                >
                  <Smartphone className="w-4 h-4 text-cyan-300" />
                  Get APK
                </a>
              </div>
            )}
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => updateFilter('departmentId', '')}
              className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 ${
                !filters.departmentId
                  ? 'bg-white text-indigo-900 shadow-md'
                  : 'bg-white/15 border border-white/25 text-white hover:bg-white/25'
              }`}
            >
              All Departments
            </button>
            {taxonomy.departments.map((dept, idx) => {
              const active = String(filters.departmentId) === String(dept.id);
              const colorClass = DEPT_PILL_COLORS[idx % DEPT_PILL_COLORS.length];
              return (
                <button
                  key={dept.id}
                  type="button"
                  onClick={() => updateFilter('departmentId', String(dept.id))}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold border transition-all active:scale-95 ${
                    active
                      ? `${colorClass} ring-2 ring-white shadow-md`
                      : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
                  }`}
                >
                  {dept.code} — {dept.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white/90 backdrop-blur-md border border-indigo-100 rounded-2xl p-4 mb-7 flex flex-wrap items-center gap-3 shadow-sm">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-700 mr-1">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filters
          </div>

          <select
            value={filters.semesterId}
            onChange={(e) => updateFilter('semesterId', e.target.value)}
            className="px-3 py-2 rounded-xl border border-indigo-100 bg-indigo-50/50 text-xs font-semibold text-slate-700"
          >
            <option value="">All Semesters</option>
            {taxonomy.semesters.map((sem) => (
              <option key={sem.id} value={sem.id}>
                {sem.label}
              </option>
            ))}
          </select>

          <select
            value={filters.subjectId}
            onChange={(e) => updateFilter('subjectId', e.target.value)}
            className="w-full sm:w-auto px-3 py-2 rounded-xl border border-indigo-100 bg-indigo-50/50 text-xs font-semibold text-slate-700 sm:max-w-[220px]"
          >
            <option value="">All Subjects</option>
            {filteredSubjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.code} — {sub.name}
              </option>
            ))}
          </select>

          <select
            value={filters.categoryId}
            onChange={(e) => updateFilter('categoryId', e.target.value)}
            className="px-3 py-2 rounded-xl border border-indigo-100 bg-indigo-50/50 text-xs font-semibold text-slate-700"
          >
            <option value="">All Categories</option>
            {taxonomy.categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={filters.unit}
            onChange={(e) => updateFilter('unit', e.target.value)}
            className="px-3 py-2 rounded-xl border border-indigo-100 bg-indigo-50/50 text-xs font-semibold text-slate-700"
          >
            <option value="">All Units</option>
            {[1, 2, 3, 4, 5].map((u) => (
              <option key={u} value={u}>
                Unit {u}
              </option>
            ))}
          </select>

          <select
            value={filters.fileType}
            onChange={(e) => updateFilter('fileType', e.target.value)}
            className="px-3 py-2 rounded-xl border border-indigo-100 bg-indigo-50/50 text-xs font-semibold text-slate-700"
          >
            <option value="">All Formats</option>
            <option value="PDF">PDF</option>
            <option value="DOCX">DOCX</option>
            <option value="PPT">PPT / PPTX</option>
          </select>

          <div className="ml-auto flex items-center gap-2">
            <select
              value={filters.sort}
              onChange={(e) => updateFilter('sort', e.target.value)}
              className="px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs font-bold text-indigo-800"
            >
              <option value="newest">Newest First</option>
              <option value="popular">Most Downloaded</option>
              <option value="rating">Highest Rated</option>
              <option value="oldest">Oldest First</option>
            </select>

            <button
              type="button"
              onClick={resetFilters}
              className="p-2 rounded-xl border border-indigo-100 text-indigo-600 hover:bg-indigo-50 transition-all active:scale-90"
              title="Reset filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-slate-600">
            Showing <span className="font-bold text-indigo-700">{notes.length}</span> verified academic{' '}
            {notes.length === 1 ? 'resource' : 'resources'}
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm mb-6">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="h-60 rounded-2xl bg-white/80 border border-indigo-100 animate-pulse p-5"
              />
            ))}
          </div>
        ) : notes.length === 0 ? (
          <div className="bg-white border border-indigo-100 rounded-2xl p-12 text-center shadow-sm">
            <p className="font-editorial text-2xl text-indigo-900">No matching study materials</p>
            <p className="text-sm text-slate-500 mt-1">
              Try clearing a filter or searching with another subject keyword.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold shadow-sm"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {notes.map((note, idx) => (
              <NoteCard
                key={note.id}
                index={idx}
                note={note}
                canBookmark={isStudent}
                onToggleBookmark={handleToggleBookmark}
                onOpenAi={setAiNote}
                onPreview={setPreviewNote}
                onAddToCollection={setCollectionNote}
                onSelectTag={(tag) => updateFilter('search', tag)}
              />
            ))}
          </div>
        )}
      </section>

      <AiAssistantModal note={aiNote} onClose={() => setAiNote(null)} />
      <PreviewModal note={previewNote} onClose={() => setPreviewNote(null)} />
      <CollectionPickerModal note={collectionNote} onClose={() => setCollectionNote(null)} />
    </div>
  );
}
