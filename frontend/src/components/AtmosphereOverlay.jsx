import React, { useEffect, useRef, useState } from 'react';

function createBoltSegments(startX, width, height) {
  const segments = [];
  let x = startX;
  let y = 0;
  const maxY = height * (0.48 + Math.random() * 0.28);

  while (y < maxY) {
    const nextX = x + (Math.random() - 0.5) * 74;
    const nextY = y + 24 + Math.random() * 34;
    segments.push({ x1: x, y1: y, x2: nextX, y2: nextY, width: 2.5 });

    // Natural forked branch
    if (Math.random() < 0.36) {
      let bx = nextX;
      let by = nextY;
      const branchSteps = 2 + Math.floor(Math.random() * 3);
      for (let b = 0; b < branchSteps; b += 1) {
        const bnx = bx + (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 34);
        const bny = by + 16 + Math.random() * 26;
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
  const [flashing, setFlashing] = useState(false);
  const [shaking, setShaking] = useState(false);

  const canvasRef = useRef(null);
  const boltRef = useRef(null);

  useEffect(() => {
    document.documentElement.dataset.atmosphere = 'storm';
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

    const triggerStrike = () => {
      const startX = width * (0.1 + Math.random() * 0.8);
      boltRef.current = {
        segments: createBoltSegments(startX, width, height),
        alpha: 0.95,
      };

      setFlashing(true);
      setShaking(true);
      window.setTimeout(() => setFlashing(false), 180);
      window.setTimeout(() => setShaking(false), 320);

      // Realistic secondary double-flash
      window.setTimeout(() => {
        if (boltRef.current) boltRef.current.alpha = 0.72;
        setFlashing(true);
        window.setTimeout(() => setFlashing(false), 95);
      }, 220);
    };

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

    // Gentle slanted rain streaks
    const rainDrops = Array.from({ length: width < 640 ? 44 : 84 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      len: 14 + Math.random() * 18,
      speed: 7.5 + Math.random() * 5.5,
      wind: -2.0 - Math.random() * 1.4,
      opacity: 0.14 + Math.random() * 0.22,
    }));

    // Synced natural drifting motes (indigo storm glow + emerald/amber fireflies)
    const ambientMotes = Array.from({ length: width < 640 ? 18 : 32 }, () => {
      const roll = Math.random();
      const hue =
        roll < 0.4
          ? 'rgba(99, 102, 241,' // indigo mist glow
          : roll < 0.72
          ? 'rgba(16, 185, 129,' // emerald nature glow
          : 'rgba(245, 158, 11,'; // sunlit amber firefly
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1.8 + Math.random() * 2.8,
        speedY: -0.18 + Math.random() * 0.55,
        driftPhase: Math.random() * Math.PI * 2,
        driftSpeed: 0.008 + Math.random() * 0.014,
        hue,
        opacity: 0.2 + Math.random() * 0.32,
      };
    });

    // Organic periodic thunder & lightning strikes synced continuously
    const scheduleNextStrike = () => {
      const delay = 4800 + Math.random() * 6200;
      strikeTimer = window.setTimeout(() => {
        triggerStrike();
        scheduleNextStrike();
      }, delay);
    };

    strikeTimer = window.setTimeout(() => {
      triggerStrike();
      scheduleNextStrike();
    }, 1500);

    const render = () => {
      ctx.clearRect(0, 0, width, height);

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
        ctx.shadowColor = `rgba(125, 211, 252, ${alpha})`;
        ctx.shadowBlur = 24;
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

      // Natural drifting fireflies / mist motes
      for (let i = 0; i < ambientMotes.length; i += 1) {
        const m = ambientMotes[i];
        m.driftPhase += m.driftSpeed;
        m.x += Math.sin(m.driftPhase) * 0.65;
        m.y += m.speedY;

        if (m.y > height + 16) {
          m.y = -12;
          m.x = Math.random() * width;
        } else if (m.y < -16) {
          m.y = height + 12;
          m.x = Math.random() * width;
        }

        const pulse = 0.68 + 0.32 * Math.sin(m.driftPhase * 2);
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
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden ${
        shaking ? 'animate-thunder-shake' : ''
      }`}
    >
      {/* Drifting storm clouds & natural ambient mist */}
      <div className="absolute -top-24 -left-24 w-96 h-72 rounded-full bg-indigo-500/14 blur-3xl animate-cloud-drift" />
      <div className="absolute top-14 -right-28 w-[28rem] h-72 rounded-full bg-violet-500/12 blur-3xl animate-cloud-drift-reverse" />
      <div className="absolute bottom-0 left-1/4 w-80 h-64 rounded-full bg-emerald-400/10 blur-3xl animate-cloud-drift" />

      {/* Synced lightning flash glow */}
      {flashing && (
        <div className="fixed inset-0 bg-gradient-to-b from-cyan-100/38 via-indigo-200/22 to-transparent animate-lightning-flash" />
      )}

      {/* Background HTML5 canvas */}
      <canvas ref={canvasRef} className="fixed inset-0 w-full h-full" />
    </div>
  );
}
