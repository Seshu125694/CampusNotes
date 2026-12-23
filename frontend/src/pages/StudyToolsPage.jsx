import React, { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Calculator,
  Download,
  FileText,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Timer,
  Trash2,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';
import { FORMULA_SHEETS, OFFLINE_STARTER_PDFS } from '../data/formulaSheets';
import { useToast } from '../context/ToastContext';

const POMODORO_MODES = [
  { id: 'focus', label: 'Focus', minutes: 25, color: '#4F46E5' },
  { id: 'short', label: 'Short Break', minutes: 5, color: '#0F766E' },
  { id: 'long', label: 'Long Break', minutes: 15, color: '#7C3AED' },
];

const GRADE_POINTS = [
  { label: 'O (10)', value: 10 },
  { label: 'A+ (9)', value: 9 },
  { label: 'A (8)', value: 8 },
  { label: 'B+ (7)', value: 7 },
  { label: 'B (6)', value: 6 },
  { label: 'C (5)', value: 5 },
  { label: 'P (4)', value: 4 },
  { label: 'F (0)', value: 0 },
];

const STUDY_STATS_KEY = 'campusnotes_pomodoro_stats';
const SGPA_ROWS_KEY = 'campusnotes_sgpa_rows';

export default function StudyToolsPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('formulas');
  const [query, setQuery] = useState('');

  // Pomodoro state
  const [modeId, setModeId] = useState('focus');
  const currentMode = POMODORO_MODES.find((m) => m.id === modeId) || POMODORO_MODES[0];
  const [secondsLeft, setSecondsLeft] = useState(currentMode.minutes * 60);
  const [running, setRunning] = useState(false);
  const [stats, setStats] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STUDY_STATS_KEY)) || { sessions: 0, minutes: 0 };
    } catch {
      return { sessions: 0, minutes: 0 };
    }
  });

  // SGPA calculator state
  const [rows, setRows] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SGPA_ROWS_KEY));
      if (Array.isArray(saved) && saved.length > 0) return saved;
    } catch {
      // Fallback below
    }
    return [
      { id: 1, name: 'Data Structures & Algorithms', credits: 4, grade: 9 },
      { id: 2, name: 'Database Management Systems', credits: 4, grade: 8 },
      { id: 3, name: 'Operating Systems', credits: 4, grade: 9 },
      { id: 4, name: 'Cloud Computing Lab', credits: 2, grade: 10 },
    ];
  });

  useEffect(() => {
    localStorage.setItem(SGPA_ROWS_KEY, JSON.stringify(rows));
  }, [rows]);

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (modeId === 'focus') {
            setStats((st) => {
              const next = { sessions: st.sessions + 1, minutes: st.minutes + currentMode.minutes };
              localStorage.setItem(STUDY_STATS_KEY, JSON.stringify(next));
              return next;
            });
            showToast('Focus session complete! Take a short break.');
          } else {
            showToast('Break finished! Ready for your next focus sprint.');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [running, modeId, currentMode.minutes, showToast]);

  const switchMode = (nextMode) => {
    setRunning(false);
    setModeId(nextMode.id);
    setSecondsLeft(nextMode.minutes * 60);
  };

  const filteredSheets = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FORMULA_SHEETS;
    return FORMULA_SHEETS.filter(
      (sheet) =>
        sheet.title.toLowerCase().includes(q) ||
        sheet.subjectCode.toLowerCase().includes(q) ||
        sheet.items.some(
          (item) =>
            item.heading.toLowerCase().includes(q) ||
            (item.points || []).some((p) => p.toLowerCase().includes(q)) ||
            (item.rows || []).some((r) => r.join(' ').toLowerCase().includes(q))
        )
    );
  }, [query]);

  const { totalCredits, sgpa } = useMemo(() => {
    let creditsSum = 0;
    let weightedSum = 0;
    for (const r of rows) {
      const c = Number(r.credits) || 0;
      const g = Number(r.grade) || 0;
      creditsSum += c;
      weightedSum += c * g;
    }
    return {
      totalCredits: creditsSum,
      sgpa: creditsSum > 0 ? weightedSum / creditsSum : 0,
    };
  }, [rows]);

  const totalModeSeconds = currentMode.minutes * 60;
  const pct = totalModeSeconds > 0 ? (totalModeSeconds - secondsLeft) / totalModeSeconds : 0;
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-indigo-900 via-violet-800 to-fuchsia-700 text-white rounded-3xl p-7 shadow-lg shadow-indigo-900/15 animate-fade-up">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold text-emerald-200 mb-3">
          <WifiOff className="w-3.5 h-3.5" />
          Works 100% Offline Inside the App
        </div>
        <h1 className="font-editorial text-3xl sm:text-4xl font-bold">
          Study Tools &amp; Offline Reference Hub
        </h1>
        <p className="text-indigo-100 mt-2 max-w-2xl text-sm sm:text-base">
          Revise core engineering formula sheets, stay focused with the Pomodoro timer, compute your SGPA/CGPA, and access bundled starter PDFs anytime.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'formulas', label: 'Formula & Cheat Sheets', icon: BookMarked },
          { id: 'pomodoro', label: 'Pomodoro Timer', icon: Timer },
          { id: 'sgpa', label: 'SGPA / CGPA Calculator', icon: Calculator },
          { id: 'offline', label: `Offline Starter PDFs (${OFFLINE_STARTER_PDFS.length})`, icon: FileText },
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
      </div>

      {tab === 'formulas' ? (
        <div className="space-y-6">
          <div className="relative max-w-lg">
            <Search className="w-4 h-4 text-indigo-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search formulas (e.g. AVL, BCNF, Carnot, ReLU, AWS)…"
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-indigo-100 text-sm shadow-xs focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {filteredSheets.map((sheet) => (
              <div
                key={sheet.id}
                className="bg-white/95 border border-indigo-100 rounded-2xl overflow-hidden shadow-sm flex flex-col"
              >
                <div className={`h-1.5 w-full bg-gradient-to-r ${sheet.color}`} />
                <div className="p-6 space-y-4 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className={`font-code text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${sheet.badge}`}>
                        {sheet.subjectCode}
                      </span>
                      <h2 className="font-editorial text-xl font-bold text-slate-900 mt-2">
                        {sheet.title}
                      </h2>
                    </div>
                    <a
                      href={`/offline-library/${sheet.pdfFile}`}
                      download
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" /> PDF
                    </a>
                  </div>

                  {sheet.items.map((section, idx) => (
                    <div key={idx} className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        {section.heading}
                      </h3>
                      {section.rows ? (
                        <div className="overflow-x-auto rounded-xl border border-slate-100">
                          <table className="w-full text-left text-xs">
                            <tbody className="divide-y divide-slate-100">
                              {section.rows.map((row, rIdx) => (
                                <tr key={rIdx} className="hover:bg-indigo-50/40">
                                  <td className="px-3 py-2 font-semibold text-slate-800">{row[0]}</td>
                                  <td className="px-3 py-2 font-code text-indigo-700">{row[1]}</td>
                                  <td className="px-3 py-2 text-slate-600">{row[2]}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <ul className="space-y-1.5">
                          {section.points.map((pt, pIdx) => (
                            <li
                              key={pIdx}
                              className="flex items-start gap-2 text-xs text-slate-700 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'pomodoro' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-indigo-100 rounded-3xl p-8 flex flex-col items-center shadow-sm">
            <div className="flex flex-wrap gap-2 mb-6">
              {POMODORO_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => switchMode(m)}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    modeId === m.id
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                  }`}
                >
                  {m.label} ({m.minutes}m)
                </button>
              ))}
            </div>

            <div className="relative w-52 h-52 flex items-center justify-center">
              <svg className="w-52 h-52 -rotate-90" viewBox="0 0 200 200">
                <circle cx="100" cy="100" r={radius} stroke="#E0E7FF" strokeWidth="12" fill="none" />
                <circle
                  cx="100"
                  cy="100"
                  r={radius}
                  stroke={currentMode.color}
                  strokeWidth="12"
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - pct)}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute text-center">
                <p className="font-code text-4xl font-extrabold text-slate-900">
                  {mins}:{secs}
                </p>
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 mt-1">
                  {currentMode.label}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 mt-7">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-md shadow-indigo-500/25 active:scale-95 transition-all"
              >
                {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {running ? 'Pause' : 'Start Focus'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setSecondsLeft(currentMode.minutes * 60);
                }}
                className="p-3 rounded-xl border border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50"
                aria-label="Reset timer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="bg-white border border-indigo-100 rounded-3xl p-6 space-y-4 h-fit shadow-sm">
            <h2 className="font-editorial text-2xl font-bold text-indigo-950">Your Study Log</h2>
            <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white">
              <p className="text-xs uppercase font-bold text-indigo-100">Completed Sprints</p>
              <p className="text-3xl font-extrabold mt-1">{stats.sessions}</p>
            </div>
            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white">
              <p className="text-xs uppercase font-bold text-emerald-100">Focused Minutes</p>
              <p className="text-3xl font-extrabold mt-1">{stats.minutes} min</p>
            </div>
            <button
              type="button"
              onClick={() => {
                const reset = { sessions: 0, minutes: 0 };
                setStats(reset);
                localStorage.setItem(STUDY_STATS_KEY, JSON.stringify(reset));
                showToast('Study log reset.');
              }}
              className="w-full py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Reset Local Log
            </button>
          </div>
        </div>
      ) : tab === 'sgpa' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-indigo-100 rounded-2xl p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-bold text-indigo-950">Semester Courses</h2>
              <button
                type="button"
                onClick={() =>
                  setRows((prev) => [
                    ...prev,
                    { id: Date.now(), name: `Course ${prev.length + 1}`, credits: 3, grade: 8 },
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Course
              </button>
            </div>

            <div className="space-y-3">
              {rows.map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center p-3 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, name: e.target.value } : r))
                      )
                    }
                    className="sm:col-span-6 px-3 py-2 rounded-lg border border-indigo-100 bg-white text-sm"
                  />
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={row.credits}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, credits: e.target.value } : r))
                      )
                    }
                    className="sm:col-span-2 px-3 py-2 rounded-lg border border-indigo-100 bg-white text-sm font-code"
                  />
                  <select
                    value={row.grade}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) =>
                          r.id === row.id ? { ...r, grade: Number(e.target.value) } : r
                        )
                      )
                    }
                    className="sm:col-span-3 px-2.5 py-2 rounded-lg border border-indigo-100 bg-white text-xs font-semibold"
                  >
                    {GRADE_POINTS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                    className="sm:col-span-1 p-2 rounded-lg text-rose-600 hover:bg-rose-50 flex justify-center"
                    aria-label="Remove course"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-gradient-to-br from-indigo-900 via-violet-800 to-fuchsia-700 text-white rounded-3xl p-7 flex flex-col justify-between shadow-lg">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                Estimated Semester GPA
              </p>
              <p className="text-6xl font-extrabold mt-2">{sgpa.toFixed(2)}</p>
              <p className="text-sm text-indigo-100 mt-1">Out of 10.00 scale</p>
            </div>
            <div className="mt-6 pt-5 border-t border-white/20 space-y-1 text-sm">
              <p>
                Total Credits: <span className="font-bold">{totalCredits}</span>
              </p>
              <p>
                Courses Counted: <span className="font-bold">{rows.length}</span>
              </p>
              <p className="text-xs text-indigo-200 pt-2">
                Saved automatically in this device for offline access.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {OFFLINE_STARTER_PDFS.map((pdf) => (
            <div
              key={pdf.file}
              className="bg-white border border-indigo-100 rounded-2xl p-5 flex items-center justify-between gap-3 shadow-xs hover:shadow-md transition-all"
            >
              <div className="min-w-0">
                <span className="font-code text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                  {pdf.code}
                </span>
                <p className="text-sm font-bold text-slate-900 mt-2 truncate">{pdf.title}</p>
                <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                  Bundled offline PDF
                </p>
              </div>
              <a
                href={`/offline-library/${pdf.file}`}
                download
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold shrink-0"
              >
                <Download className="w-3.5 h-3.5" /> Save
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
