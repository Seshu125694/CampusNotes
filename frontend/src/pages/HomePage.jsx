import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  SlidersHorizontal,
  Upload,
  Crown,
  UserPlus,
  RotateCcw,
  Smartphone,
  ShieldCheck,
  BookOpen,
  FileCheck2,
  Layers,
  Calculator,
  ChevronDown,
  ArrowRight,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNotes } from '../hooks/useNotes';
import { api } from '../services/api';
import NoteCard from '../components/NoteCard';
import AiAssistantModal from '../components/AiAssistantModal';
import PreviewModal from '../components/PreviewModal';
import CollectionPickerModal from '../components/CollectionPickerModal';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Discover by Academic Structure',
    desc: 'Filter resources by department, semester, subject, unit, and format with instant keyword search.',
    icon: Search,
  },
  {
    step: '02',
    title: 'Preview & Study Smarter',
    desc: 'Read PDFs inline, verify SHA-256 file integrity, and generate flashcards or quick quizzes with AI Study Studio.',
    icon: BookOpen,
  },
  {
    step: '03',
    title: 'Contribute & Track Progress',
    desc: 'Upload original notes, organize study collections, monitor downloads, and earn contributor standing.',
    icon: Upload,
  },
];

const BENEFITS = [
  {
    title: 'Moderation & Copyright Censor',
    desc: 'Every uploaded file undergoes magic-byte validation, SHA-256 duplicate detection, and copyrighted textbook screening before publishing.',
    icon: ShieldCheck,
  },
  {
    title: 'Verified Razorpay Subscriptions',
    desc: 'Paid memberships activate strictly after server-side Razorpay signature verification with duplicate-payment protection.',
    icon: Lock,
  },
  {
    title: 'SVEC SGPA & CGPA Calculator',
    desc: 'Built-in calculator aligned with B.Tech, M.Tech & MBA regulations (V18, V21, V23, V26) and official equivalent percentage formula.',
    icon: Calculator,
  },
  {
    title: 'Multi-Language & Mobile Ready',
    desc: 'Translate seamlessly across English, Telugu, Hindi, Tamil, Kannada, Malayalam, and Marathi on web or Android APK.',
    icon: Sparkles,
  },
];

const FAQS = [
  {
    q: 'Are all uploaded notes reviewed before appearing in the library?',
    a: 'Yes. Uploads go through automated file-type validation, SHA-256 duplicate checks, and the Publication Book Censor, then wait in the administrator moderation queue before becoming publicly downloadable.',
  },
  {
    q: 'How do paid plans and Razorpay verification work?',
    a: 'For new paid accounts, Razorpay payment must be completed and cryptographically verified on the backend before registration succeeds. Existing unpaid premium upgrades remain on hold until verified.',
  },
  {
    q: 'Which academic regulations does the SGPA/CGPA calculator support?',
    a: 'It supports Sri Vasavi Engineering College B.Tech, M.Tech & MBA regulations V18 (2018-2021), V21 (2021-2023), V23 (2023-2026), and V26 (2026-2029) using Equivalent Percentage = (CGPA − 0.75) × 10.',
  },
  {
    q: 'Is there an Android app available?',
    a: 'Yes. You can download CampusNotes v4.0-hilo directly from the Get APK button above or the footer link on any page.',
  },
];

export default function HomePage() {
  const { taxonomy, isStudent } = useAuth();
  const { showToast } = useToast();
  const { filters, updateFilter, resetFilters, notes, setNotes, loading, error } = useNotes();
  const [aiNote, setAiNote] = useState(null);
  const [previewNote, setPreviewNote] = useState(null);
  const [collectionNote, setCollectionNote] = useState(null);
  const [openFaq, setOpenFaq] = useState(0);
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

  const selectClass =
    'h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:border-slate-300 transition-colors';

  return (
    <div>
      {/* Clean, Trustworthy Deep Navy Hero */}
      <section className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="max-w-3xl animate-fade-up">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-200 text-xs font-semibold mb-5">
              <FileCheck2 className="w-3.5 h-3.5 text-teal-300" />
              Verified College Academic Resource Platform
            </div>
            <h1 className="font-editorial text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-tight leading-[1.08] text-white">
              Your Academic Resources.
              <span className="block text-indigo-300 mt-1">One Organized Platform.</span>
            </h1>
            <p className="text-slate-300 mt-5 text-base sm:text-lg leading-relaxed max-w-2xl">
              Discover, access, and share academic notes, question papers, lab materials, and learning resources in one place—verified and structured by department, semester, subject, and unit.
            </p>
          </div>

          <div className="mt-8 flex flex-col lg:flex-row gap-3 max-w-4xl animate-fade-up">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={filters.search}
                onChange={(e) => updateFilter('search', e.target.value)}
                placeholder="Search by topic, subject code (CS301), or keyword…"
                aria-label="Search academic resources"
                className="w-full h-12 pl-10 pr-16 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 text-sm border border-slate-200 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10px] font-code text-slate-500 absolute right-3 top-1/2 -translate-y-1/2">
                Ctrl+K
              </span>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
              {isStudent ? (
                <Link
                  to="/upload"
                  className="h-12 inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  Upload Notes
                </Link>
              ) : (
                <Link
                  to="/auth?mode=register"
                  className="h-12 inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  Join Now
                </Link>
              )}
              <Link
                to="/plans"
                className="h-12 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Crown className="w-4 h-4 text-amber-300" />
                View Plans
              </Link>
              <a
                href="/downloads/CampusNotes-v4.0-hilo.apk"
                download="CampusNotes-v4.0-hilo.apk"
                className="h-12 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Smartphone className="w-4 h-4 text-teal-300" />
                Get APK
              </a>
            </div>
          </div>

          {/* Department Quick Filter Pills */}
          <div className="mt-7 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => updateFilter('departmentId', '')}
              className={`h-8 px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                !filters.departmentId
                  ? 'bg-white text-slate-900'
                  : 'bg-slate-800/80 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              All Departments
            </button>
            {taxonomy.departments.map((dept) => {
              const active = String(filters.departmentId) === String(dept.id);
              return (
                <button
                  key={dept.id}
                  type="button"
                  onClick={() => updateFilter('departmentId', String(dept.id))}
                  className={`h-8 px-3.5 rounded-lg text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {dept.code} · {dept.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Academic Resource Library */}
      <section id="library" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">Academic Library</p>
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 mt-0.5">
              Verified Study Materials
            </h2>
          </div>
          <p className="text-sm text-slate-600">
            Showing <span className="font-bold text-slate-900">{notes.length}</span>{' '}
            {notes.length === 1 ? 'resource' : 'resources'}
          </p>
        </div>

        {/* Clean Filter Toolbar */}
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 mb-6 flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 mr-1">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filters
          </div>

          <select
            value={filters.semesterId}
            onChange={(e) => updateFilter('semesterId', e.target.value)}
            aria-label="Filter by semester"
            className={selectClass}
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
            aria-label="Filter by subject"
            className={`w-full sm:w-auto sm:max-w-[220px] ${selectClass}`}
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
            aria-label="Filter by category"
            className={selectClass}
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
            aria-label="Filter by unit"
            className={selectClass}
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
            aria-label="Filter by format"
            className={selectClass}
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
              aria-label="Sort resources"
              className="h-9 px-3 rounded-lg border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800"
            >
              <option value="newest">Newest First</option>
              <option value="popular">Most Downloaded</option>
              <option value="rating">Highest Rated</option>
              <option value="oldest">Oldest First</option>
            </select>

            <button
              type="button"
              onClick={resetFilters}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              title="Reset filters"
              aria-label="Reset filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm mb-6">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div key={idx} className="h-56 rounded-xl bg-white border border-slate-200 animate-pulse p-5" />
            ))}
          </div>
        ) : notes.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <p className="font-editorial text-2xl text-slate-900">No matching resources found</p>
            <p className="text-sm text-slate-500 mt-1">
              Try clearing a filter or searching with another subject keyword.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 h-9 px-5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors"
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

      {/* Browse by Category */}
      {taxonomy.categories.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-teal-700">Browse by Type</p>
                <h2 className="font-editorial text-2xl font-bold text-slate-900 mt-0.5">
                  Academic Resource Categories
                </h2>
              </div>
              <Link to="/community" className="text-xs font-semibold text-indigo-700 hover:underline inline-flex items-center gap-1">
                Request a missing resource <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {taxonomy.categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    updateFilter('categoryId', String(cat.id));
                    document.getElementById('library')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="text-left p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-indigo-50/60 hover:border-indigo-200 transition-colors"
                >
                  <Layers className="w-4 h-4 text-indigo-700 mb-2" />
                  <p className="text-sm font-bold text-slate-900">{cat.name}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Filter library →</p>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-7">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">Workflow</p>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 mt-0.5">
            How CampusNotes Works
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-900 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="font-code text-xs font-bold text-slate-400">{item.step}</span>
                </div>
                <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Platform Benefits */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {BENEFITS.map((b) => {
            const Icon = b.icon;
            return (
              <div key={b.title} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
                <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">{b.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{b.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* FAQ Section */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="text-center mb-7">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">Support</p>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 mt-0.5">
            Frequently Asked Questions
          </h2>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200 overflow-hidden">
          {FAQS.map((faq, idx) => {
            const open = openFaq === idx;
            return (
              <div key={faq.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? -1 : idx)}
                  aria-expanded={open}
                  className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                >
                  <span className="text-sm font-semibold text-slate-900">{faq.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                  />
                </button>
                {open && (
                  <div className="px-6 pb-4 text-sm text-slate-600 leading-relaxed">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <AiAssistantModal note={aiNote} onClose={() => setAiNote(null)} />
      <PreviewModal note={previewNote} onClose={() => setPreviewNote(null)} />
      <CollectionPickerModal note={collectionNote} onClose={() => setCollectionNote(null)} />
    </div>
  );
}
