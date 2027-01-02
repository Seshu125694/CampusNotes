import React, { useEffect, useRef, useState } from 'react';
import { Zap, Activity, Cpu, Trash2, Wifi, CheckCircle2, RefreshCw } from 'lucide-react';
import { usePerformance } from '../context/PerformanceContext';
import { useToast } from '../context/ToastContext';

export default function PerformanceBooster({ compact = false }) {
  const {
    boostEnabled,
    lowEndDevice,
    pingMs,
    lastBoostAt,
    boosting,
    toggleBoost,
    measurePing,
    runBooster,
  } = usePerformance();
  const { showToast } = useToast();

  const [open, setOpen] = useState(false);
  const [fps, setFps] = useState(null);
  const [memoryMb, setMemoryMb] = useState(null);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    let rafId = 0;
    let frames = 0;
    let lastTime = performance.now();

    const updateMemory = () => {
      if (performance?.memory?.usedJSHeapSize) {
        setMemoryMb(Math.round(performance.memory.usedJSHeapSize / (1024 * 1024)));
      }
    };
    updateMemory();
    measurePing();

    const tick = (now) => {
      frames += 1;
      if (now - lastTime >= 500) {
        setFps(Math.min(120, Math.round((frames * 1000) / (now - lastTime))));
        frames = 0;
        lastTime = now;
        updateMemory();
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(rafId);
  }, [open, measurePing]);

  const handleBoostClick = async () => {
    const res = await runBooster();
    showToast(res.summary);
  };

  if (compact) {
    return (
      <div className="space-y-2 pt-2 mt-1 border-t border-slate-200">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5" /> Performance
          </span>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              boostEnabled ? 'bg-teal-50 text-teal-700 border border-teal-200' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {boostEnabled ? 'Lite ON' : 'Standard'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={toggleBoost}
            className={`h-9 px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
              boostEnabled
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            {boostEnabled ? 'Anti-Lag: ON' : 'Anti-Lag: OFF'}
          </button>
          <button
            type="button"
            disabled={boosting}
            onClick={handleBoostClick}
            className="h-9 px-2.5 rounded-lg text-xs font-semibold bg-slate-900 text-white flex items-center justify-center gap-1 disabled:opacity-60"
          >
            <Zap className="w-3.5 h-3.5" /> {boosting ? 'Clearing…' : 'Boost'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative notranslate shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`h-9 inline-flex items-center gap-1.5 px-2.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
          boostEnabled
            ? 'border-teal-300 bg-teal-50 text-teal-800'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
        }`}
        aria-label="Anti-Lag and Performance Booster"
        title="Performance & Cache Booster"
      >
        <Zap className={`w-3.5 h-3.5 shrink-0 ${boostEnabled ? 'text-teal-600 fill-teal-600' : 'text-slate-500'}`} />
        <span className="hidden 2xl:inline">{boostEnabled ? 'Lite ON' : 'Boost'}</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-50 animate-fade-up">
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-teal-600" />
                Performance &amp; Cache
              </p>
              <p className="text-[11px] text-slate-500">
                {lowEndDevice ? 'Lite mode recommended for device' : 'Monitor FPS, latency & memory'}
              </p>
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                boostEnabled ? 'bg-teal-100 text-teal-800' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {boostEnabled ? 'ON' : 'OFF'}
            </span>
          </div>

          <div className="p-3.5 space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-[10px] font-semibold text-slate-500 flex items-center justify-center gap-1">
                  <Activity className="w-3 h-3 text-teal-600" /> FPS
                </p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">{fps ?? '—'}</p>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-[10px] font-semibold text-slate-500 flex items-center justify-center gap-1">
                  <Wifi className="w-3 h-3 text-indigo-600" /> Ping
                </p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">
                  {pingMs !== null ? `${pingMs}ms` : '—'}
                </p>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-[10px] font-semibold text-slate-500 flex items-center justify-center gap-1">
                  <Cpu className="w-3 h-3 text-slate-500" /> RAM
                </p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">
                  {memoryMb !== null ? `${memoryMb}MB` : 'N/A'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleBoost}
              className={`w-full px-3 py-2 rounded-lg border text-xs flex items-center justify-between transition-colors ${
                boostEnabled
                  ? 'bg-teal-50 border-teal-200 text-teal-900 font-bold'
                  : 'bg-white border-slate-200 text-slate-700 font-semibold hover:bg-slate-50'
              }`}
            >
              <span>Reduced Motion / Anti-Lag</span>
              <span className="text-[11px] font-bold">{boostEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              disabled={boosting}
              onClick={handleBoostClick}
              className="w-full h-9 rounded-lg bg-slate-900 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
            >
              {boosting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Clearing Cache…
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" /> Boost &amp; Clear Cache
                </>
              )}
            </button>

            {lastBoostAt && (
              <p className="text-[10px] text-teal-700 font-medium flex items-center justify-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                Last boosted at {new Date(lastBoostAt).toLocaleTimeString()}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
