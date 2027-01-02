import React, { useEffect, useRef, useState } from 'react';
import { Zap, Activity, Cpu, Trash2, Sparkles, Wifi, CheckCircle2, RefreshCw } from 'lucide-react';
import { usePerformance } from '../context/PerformanceContext';
import { useToast } from '../context/ToastContext';

export default function PerformanceBooster({ compact = false }) {
  const {
    boostEnabled,
    pauseWeather,
    lowEndDevice,
    pingMs,
    lastBoostAt,
    boosting,
    toggleBoost,
    toggleWeather,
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

  // Measure FPS & memory ONLY while popover is open so the monitor causes zero idle overhead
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
      <div className="space-y-2 pt-2 mt-1 border-t border-cyan-400/20">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5" /> Anti-Lag &amp; Booster
          </span>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              boostEnabled ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {boostEnabled ? 'BOOST ON' : 'STANDARD'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={toggleBoost}
            className={`h-9 px-2.5 rounded-xl text-xs font-bold border transition-colors ${
              boostEnabled
                ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/70'
                : 'bg-slate-900/80 text-slate-200 border-slate-700'
            }`}
          >
            {boostEnabled ? 'Anti-Lag: ON' : 'Anti-Lag: OFF'}
          </button>
          <button
            type="button"
            disabled={boosting}
            onClick={handleBoostClick}
            className="h-9 px-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center gap-1 disabled:opacity-60"
          >
            <Zap className="w-3.5 h-3.5" /> {boosting ? 'Boosting…' : 'Boost Now'}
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
        className={`h-9 inline-flex items-center gap-1.5 px-2.5 rounded-xl border text-xs font-bold transition-all whitespace-nowrap ${
          boostEnabled
            ? 'border-emerald-400/80 bg-emerald-500/20 text-emerald-200 shadow-[0_0_14px_rgba(0,255,163,0.45)] hover:bg-emerald-500/30'
            : 'border-amber-400/55 bg-slate-900/75 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.3)] hover:bg-amber-500/20 hover:border-amber-300'
        }`}
        aria-label="Anti-Lag and Performance Booster"
        title="Anti-Lag & Speed Booster"
      >
        <Zap className={`w-3.5 h-3.5 shrink-0 ${boostEnabled ? 'text-emerald-300 fill-emerald-300' : 'text-amber-300'}`} />
        <span className="hidden 2xl:inline">{boostEnabled ? 'Boost ON' : 'Boost'}</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 bg-white border border-indigo-100 rounded-2xl shadow-2xl shadow-indigo-900/15 overflow-hidden z-50">
          <div className="px-4 py-3 border-b border-indigo-50 bg-gradient-to-r from-emerald-50 via-sky-50 to-amber-50 flex items-center justify-between">
            <div>
              <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                Anti-Lag &amp; Booster
              </p>
              <p className="text-[10px] text-slate-600">
                {lowEndDevice ? 'Lite device detected — Boost recommended' : 'Smooth FPS & faster response'}
              </p>
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                boostEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {boostEnabled ? 'ON' : 'OFF'}
            </span>
          </div>

          <div className="p-3.5 space-y-3">
            {/* Live Telemetry Strip */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-[10px] font-bold text-slate-500 flex items-center justify-center gap-1">
                  <Activity className="w-3 h-3 text-emerald-600" /> FPS
                </p>
                <p className="text-sm font-extrabold text-slate-900 mt-0.5">{fps ?? '—'}</p>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-[10px] font-bold text-slate-500 flex items-center justify-center gap-1">
                  <Wifi className="w-3 h-3 text-indigo-600" /> Ping
                </p>
                <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                  {pingMs !== null ? `${pingMs}ms` : '—'}
                </p>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-[10px] font-bold text-slate-500 flex items-center justify-center gap-1">
                  <Cpu className="w-3 h-3 text-violet-600" /> RAM
                </p>
                <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                  {memoryMb !== null ? `${memoryMb}MB` : 'N/A'}
                </p>
              </div>
            </div>

            {/* Toggles */}
            <div className="space-y-2 text-xs">
              <button
                type="button"
                onClick={toggleBoost}
                className={`w-full px-3 py-2.5 rounded-xl border flex items-center justify-between transition-colors ${
                  boostEnabled
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-bold'
                    : 'bg-white border-slate-200 text-slate-700 font-semibold hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Zap className="w-3.5 h-3.5 text-emerald-600" />
                  Anti-Lag Mode
                </span>
                <span className="text-[11px] font-extrabold">{boostEnabled ? 'ENABLED' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={toggleWeather}
                className={`w-full px-3 py-2.5 rounded-xl border flex items-center justify-between transition-colors ${
                  pauseWeather
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-900 font-bold'
                    : 'bg-white border-slate-200 text-slate-700 font-semibold hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  Background Weather FX
                </span>
                <span className="text-[11px] font-extrabold">{pauseWeather ? 'PAUSED' : 'ACTIVE'}</span>
              </button>
            </div>

            {/* One-Click Booster Action */}
            <button
              type="button"
              disabled={boosting}
              onClick={handleBoostClick}
              className="w-full h-10 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 text-white text-xs font-extrabold shadow-md hover:opacity-95 flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {boosting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Boosting Speed…
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" /> Boost &amp; Clear Cache
                </>
              )}
            </button>

            {lastBoostAt && (
              <p className="text-[10px] text-emerald-700 font-semibold flex items-center justify-center gap-1">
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
