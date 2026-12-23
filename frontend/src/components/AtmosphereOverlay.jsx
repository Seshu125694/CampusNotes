import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CloudLightning, Leaf, Sparkles, Volume2, VolumeX, Zap, X } from 'lucide-react';

const STORAGE_KEY = 'campusnotes_atmosphere_mode';

function playThunderRumble(audioCtxRef) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const duration = 2.4;
    const sampleRate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, sampleRate * duration, sampleRate);
    const data = buffer.getChannelData(0);

    // Filtered brown-ish noise for realistic rolling thunder
    let lastOut = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 3.5;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(190, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(65, ctx.currentTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.28, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    noise.start();
    noise.stop(ctx.currentTime + duration);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

function createBoltSegments(startX, width, height) {
  const segments = [];
  let x = startX;
  let y = 0;
  const maxY = height * (0.45 + Math.random() * 0.25);

  while (y < maxY) {
    const nextX = x + (Math.random() - 0.5) * 70;
    const nextY = y + 26 + Math.random() * 34;
    segments.push({ x1: x, y1: y, x2: nextX, y2: nextY, width: 2.6 });

    // Occasional forked branch
    if (Math.random() < 0.34) {
      let bx = nextX;
      let by = nextY;
      const branchSteps = 2 + Math.floor(Math.random() * 3);
      for (let b = 0; b < branchSteps; b += 1) {
        const bnx = bx + (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 32);
        const bny = by + 18 + Math.random() * 26;
        segments.push({ x1: bx, y1: by, x2: bnx, y2: bny, width: 1.2 });
        bx = bnx;
        by = bny;
      }
    }

    x = Math.min(Math.max(nextX, 30), width - 30);
    y = nextY;
  }

  return segments;
}

export default function AtmosphereOverlay() {
  const [mode, setMode] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'nature' || saved === 'off' || saved === 'storm' ? saved : 'storm';
    } catch {
      return 'storm';
    }
  });
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [flashing, setFlashing] = useState(false);
  const [shaking, setShaking] = useState(false);

  const canvasRef = useRef(null);
  const boltRef = useRef(null);
  const audioCtxRef = useRef(null);
  const soundEnabledRef = useRef(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Ignore storage failures
    }
    document.documentElement.dataset.atmosphere = mode;
  }, [mode]);

  const triggerStrike = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const startX = width * (0.12 + Math.random() * 0.76);

    boltRef.current = {
      segments: createBoltSegments(startX, width, height),
      alpha: 1,
    };

    setFlashing(true);
    setShaking(true);
    setTimeout(() => setFlashing(false), 180);
    setTimeout(() => setShaking(false), 320);

    // Subtle secondary double-flash like real lightning
    setTimeout(() => {
      if (boltRef.current) boltRef.current.alpha = 0.75;
      setFlashing(true);
      setTimeout(() => setFlashing(false), 95);
    }, 220);

    if (soundEnabledRef.current) {
      setTimeout(() => playThunderRumble(audioCtxRef), 180 + Math.random() * 180);
    }
  }, []);

  useEffect(() => {
    if (mode === 'off') return undefined;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let strikeTimer = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Build particles synced to the active mode
    const rainDrops =
      mode === 'storm'
        ? Array.from({ length: width < 640 ? 48 : 88 }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            len: 14 + Math.random() * 18,
            speed: 8 + Math.random() * 6,
            wind: -2.2 - Math.random() * 1.4,
            opacity: 0.14 + Math.random() * 0.22,
          }))
        : [];

    const ambientMotes = Array.from({ length: width < 640 ? 18 : 30 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: mode === 'nature' ? 2.2 + Math.random() * 3.2 : 1.5 + Math.random() * 2,
      speedY: mode === 'nature' ? 0.35 + Math.random() * 0.55 : -0.15 - Math.random() * 0.2,
      driftPhase: Math.random() * Math.PI * 2,
      driftSpeed: 0.008 + Math.random() * 0.014,
      hue:
        mode === 'nature'
          ? Math.random() > 0.45
            ? 'rgba(16, 185, 129,' // emerald
            : 'rgba(245, 158, 11,' // warm sunlit amber
          : 'rgba(129, 140, 248,', // storm indigo glow
      opacity: 0.22 + Math.random() * 0.35,
    }));

    // Schedule organic periodic lightning strikes in Storm mode
    const scheduleNextStrike = () => {
      const delay = 5200 + Math.random() * 6800;
      strikeTimer = window.setTimeout(() => {
        triggerStrike();
        scheduleNextStrike();
      }, delay);
    };

    if (mode === 'storm') {
      // Gentle welcome strike shortly after load
      strikeTimer = window.setTimeout(() => {
        triggerStrike();
        scheduleNextStrike();
      }, 1800);
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      if (mode === 'storm') {
        // Rain streaks
        ctx.lineCap = 'round';
        for (let i = 0; i < rainDrops.length; i += 1) {
          const drop = rainDrops[i];
          ctx.beginPath();
          ctx.strokeStyle = `rgba(99, 102, 241, ${drop.opacity})`;
          ctx.lineWidth = 1.15;
          ctx.moveTo(drop.x, drop.y);
          ctx.lineTo(drop.x + drop.wind * 1.4, drop.y + drop.len);
          ctx.stroke();

          drop.x += drop.wind;
          drop.y += drop.speed;
          if (drop.y > height + 20 || drop.x < -30) {
            drop.y = -20 - Math.random() * 60;
            drop.x = Math.random() * (width + 120);
          }
        }

        // Active forked lightning bolt
        if (boltRef.current && boltRef.current.alpha > 0.02) {
          const { segments, alpha } = boltRef.current;
          ctx.save();
          ctx.shadowColor = `rgba(165, 243, 252, ${alpha})`;
          ctx.shadowBlur = 22;
          for (let i = 0; i < segments.length; i += 1) {
            const s = segments[i];
            ctx.beginPath();
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
            ctx.lineWidth = s.width;
            ctx.moveTo(s.x1, s.y1);
            ctx.lineTo(s.x2, s.y2);
            ctx.stroke();
          }
          ctx.restore();
          boltRef.current.alpha *= 0.87;
        }
      }

      // Natural drifting fireflies / mist motes / leaves
      for (let i = 0; i < ambientMotes.length; i += 1) {
        const m = ambientMotes[i];
        m.driftPhase += m.driftSpeed;
        m.x += Math.sin(m.driftPhase) * (mode === 'nature' ? 0.85 : 0.35);
        m.y += m.speedY;

        if (m.y > height + 16) {
          m.y = -12;
          m.x = Math.random() * width;
        } else if (m.y < -16) {
          m.y = height + 12;
          m.x = Math.random() * width;
        }

        const pulse = 0.7 + 0.3 * Math.sin(m.driftPhase * 2);
        ctx.beginPath();
        ctx.fillStyle = `${m.hue} ${m.opacity * pulse})`;
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(strikeTimer);
      window.removeEventListener('resize', resize);
    };
  }, [mode, triggerStrike]);

  return (
    <>
      {/* Drifting soft clouds / mist layer synced with active atmosphere */}
      {mode !== 'off' && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-30 overflow-hidden ${
            shaking ? 'animate-thunder-shake' : ''
          }`}
        >
          {/* Ambient drifting cloud mist */}
          <div
            className={`absolute -top-24 -left-24 w-96 h-72 rounded-full blur-3xl animate-cloud-drift ${
              mode === 'storm' ? 'bg-indigo-500/12' : 'bg-emerald-400/12'
            }`}
          />
          <div
            className={`absolute top-12 -right-28 w-[28rem] h-72 rounded-full blur-3xl animate-cloud-drift-reverse ${
              mode === 'storm' ? 'bg-violet-500/10' : 'bg-amber-300/14'
            }`}
          />

          {/* Lightning screen flash */}
          {flashing && (
            <div className="fixed inset-0 bg-gradient-to-b from-cyan-100/35 via-indigo-200/20 to-transparent animate-lightning-flash" />
          )}

          {/* Live HTML5 canvas for rain, lightning bolts & natural motes */}
          <canvas ref={canvasRef} className="fixed inset-0 w-full h-full" />
        </div>
      )}

      {/* Compact Floating Atmosphere Control Widget (Bottom-Right) */}
      <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
        {panelOpen && (
          <div className="bg-white/95 backdrop-blur-xl border border-indigo-100 rounded-2xl shadow-2xl shadow-indigo-900/15 p-3.5 w-60 animate-fade-up">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-800 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                Atmosphere Sync
              </span>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
                aria-label="Close atmosphere menu"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 mb-2.5">
              <button
                type="button"
                onClick={() => setMode('storm')}
                className={`py-2 px-1.5 rounded-xl text-[11px] font-bold flex flex-col items-center gap-1 border transition-all ${
                  mode === 'storm'
                    ? 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white border-transparent shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-indigo-50'
                }`}
              >
                <CloudLightning className="w-3.5 h-3.5" />
                Storm
              </button>
              <button
                type="button"
                onClick={() => setMode('nature')}
                className={`py-2 px-1.5 rounded-xl text-[11px] font-bold flex flex-col items-center gap-1 border transition-all ${
                  mode === 'nature'
                    ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white border-transparent shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50'
                }`}
              >
                <Leaf className="w-3.5 h-3.5" />
                Nature
              </button>
              <button
                type="button"
                onClick={() => setMode('off')}
                className={`py-2 px-1.5 rounded-xl text-[11px] font-bold flex flex-col items-center gap-1 border transition-all ${
                  mode === 'off'
                    ? 'bg-slate-800 text-white border-transparent shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Clear
              </button>
            </div>

            {mode === 'storm' && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={triggerStrike}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold transition-all active:scale-95"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Strike Now
                </button>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((prev) => !prev)}
                  className={`p-2 rounded-xl border transition-all ${
                    soundEnabled
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-indigo-50'
                  }`}
                  title={soundEnabled ? 'Mute thunder sound' : 'Enable thunder sound'}
                  aria-label={soundEnabled ? 'Mute thunder sound' : 'Enable thunder sound'}
                >
                  {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setPanelOpen((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold shadow-lg backdrop-blur-md border transition-all active:scale-95 ${
            mode === 'storm'
              ? 'bg-indigo-900/90 text-cyan-200 border-indigo-400/40 hover:bg-indigo-900'
              : mode === 'nature'
              ? 'bg-emerald-700/90 text-amber-100 border-emerald-300/40 hover:bg-emerald-700'
              : 'bg-white/90 text-slate-700 border-slate-200 hover:bg-white'
          }`}
          title="Thunder & Nature Atmosphere Controls"
        >
          {mode === 'storm' ? (
            <CloudLightning className="w-3.5 h-3.5 text-amber-300" />
          ) : mode === 'nature' ? (
            <Leaf className="w-3.5 h-3.5 text-emerald-200" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
          )}
          <span className="hidden sm:inline">
            {mode === 'storm' ? 'Thunder & Rain' : mode === 'nature' ? 'Nature Glow' : 'Effects Off'}
          </span>
        </button>
      </div>
    </>
  );
}
