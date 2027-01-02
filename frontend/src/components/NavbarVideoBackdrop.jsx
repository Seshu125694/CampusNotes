import React, { useEffect, useRef } from 'react';
import { usePerformance } from '../context/PerformanceContext';

/**
 * Lightweight GPU-friendly video-like animated backdrop rendered inside the top navbar.
 * Automatically pauses/unmounts when Anti-Lag Boost Mode or Pause Weather FX is active.
 */
export default function NavbarVideoBackdrop() {
  const { boostEnabled, pauseWeather } = usePerformance();
  const canvasRef = useRef(null);
  const disabled = boostEnabled || pauseWeather;

  useEffect(() => {
    if (disabled) return undefined;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let width = canvas.parentElement?.clientWidth || window.innerWidth;
    let height = 64;
    let t = 0;

    const resize = () => {
      width = canvas.parentElement?.clientWidth || window.innerWidth;
      height = canvas.parentElement?.clientHeight || 64;
      canvas.width = Math.max(1, Math.floor(width));
      canvas.height = Math.max(1, Math.floor(height));
    };
    resize();
    window.addEventListener('resize', resize);

    const orbs = Array.from({ length: 7 }, (_, i) => ({
      x: (width / 7) * i + Math.random() * 80,
      y: 12 + Math.random() * 40,
      r: 22 + Math.random() * 28,
      vx: (0.28 + Math.random() * 0.35) * (i % 2 === 0 ? 1 : -1),
      phase: Math.random() * Math.PI * 2,
      color: [
        '99, 102, 241',  // indigo
        '139, 92, 246',  // violet
        '6, 182, 212',   // cyan
        '236, 72, 153',  // pink/fuchsia
        '16, 185, 129',  // emerald
        '56, 189, 248',  // sky
        '245, 158, 11',  // amber
      ][i % 7],
    }));

    const sparks = Array.from({ length: 18 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1 + Math.random() * 1.4,
      vx: 0.4 + Math.random() * 0.7,
      alpha: 0.25 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    }));

    const render = () => {
      t += 0.018;
      ctx.clearRect(0, 0, width, height);

      // 1. Drifting cinematic bokeh orbs
      for (let i = 0; i < orbs.length; i += 1) {
        const o = orbs[i];
        o.x += o.vx;
        if (o.x < -o.r * 2) o.x = width + o.r;
        if (o.x > width + o.r * 2) o.x = -o.r;
        const py = o.y + Math.sin(t + o.phase) * 7;

        const grad = ctx.createRadialGradient(o.x, py, 2, o.x, py, o.r);
        grad.addColorStop(0, `rgba(${o.color}, 0.22)`);
        grad.addColorStop(0.6, `rgba(${o.color}, 0.08)`);
        grad.addColorStop(1, `rgba(${o.color}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(o.x, py, o.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Smooth flowing dual aurora ribbon waves
      const drawWave = (amp, freq, speed, yBase, strokeColor, lineWidth) => {
        ctx.beginPath();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = lineWidth;
        for (let x = 0; x <= width; x += 12) {
          const y = yBase + Math.sin(x * freq + t * speed) * amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };

      drawWave(9, 0.0085, 1.35, height * 0.56, 'rgba(99, 102, 241, 0.22)', 2.2);
      drawWave(7, 0.011, -1.1, height * 0.44, 'rgba(6, 182, 212, 0.20)', 1.8);
      drawWave(6, 0.014, 1.65, height * 0.65, 'rgba(217, 70, 239, 0.17)', 1.4);

      // 3. Tiny drifting luminous motes
      for (let i = 0; i < sparks.length; i += 1) {
        const s = sparks[i];
        s.x += s.vx;
        if (s.x > width + 6) {
          s.x = -6;
          s.y = Math.random() * height;
        }
        const twinkle = 0.45 + 0.55 * Math.sin(t * 2.2 + s.phase);
        ctx.fillStyle = `rgba(99, 102, 241, ${s.alpha * twinkle * 0.55})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [disabled]);

  if (disabled) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-0"
    >
      {/* Flowing prismatic film backdrop */}
      <div className="absolute inset-0 bg-gradient-to-r from-indigo-100/40 via-sky-100/35 to-fuchsia-100/40 navbar-video-gradient" />

      {/* Live canvas bokeh + aurora wave animation */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full opacity-95" />

      {/* Cinematic diagonal light-sweep sheen */}
      <div className="absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/55 to-transparent -skew-x-24 navbar-light-sweep" />

      {/* Bottom glowing prismatic energy bar */}
      <div className="absolute bottom-0 inset-x-0 h-[2.5px] navbar-energy-bar" />
    </div>
  );
}
