import React, { useEffect, useRef } from 'react';
import { usePerformance } from '../context/PerformanceContext';

/**
 * Cyberpunk neon lighting backdrop rendered inside the top navbar.
 * Features glowing neon laser beams, plasma edge bloom, and animated RGB tube strips.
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

    const neonPalette = [
      '#00F5FF', // electric cyan
      '#FF2EC4', // hot neon magenta
      '#A855F7', // ultraviolet
      '#00FFA3', // neon mint/emerald
      '#3B82F6', // electric blue
    ];

    // Fast horizontal neon laser streaks
    const lasers = Array.from({ length: 6 }, (_, i) => ({
      x: Math.random() * width,
      y: 6 + ((height - 12) / 6) * i,
      len: 90 + Math.random() * 140,
      speed: (2.6 + Math.random() * 2.8) * (i % 2 === 0 ? 1 : -1),
      color: neonPalette[i % neonPalette.length],
    }));

    // Pulsing neon vertical energy ticks along the top bar
    const pulses = Array.from({ length: 14 }, (_, i) => ({
      x: (width / 14) * i + 20,
      phase: i * 0.65,
      color: neonPalette[i % neonPalette.length],
    }));

    const render = () => {
      t += 0.032;
      ctx.clearRect(0, 0, width, height);

      // 1. Ambient neon plasma pools drifting along the top & bottom edges
      const cyanX = width * (0.2 + 0.18 * Math.sin(t * 0.55));
      const pinkX = width * (0.78 + 0.16 * Math.cos(t * 0.48));
      const violetX = width * (0.5 + 0.22 * Math.sin(t * 0.35 + 1.2));

      const drawGlow = (gx, gy, r, rgb, alpha) => {
        const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, r);
        g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
      };

      drawGlow(cyanX, height * 0.9, 150, '0, 245, 255', 0.32);
      drawGlow(pinkX, height * 0.85, 160, '255, 46, 196', 0.28);
      drawGlow(violetX, height * 0.15, 140, '168, 85, 247', 0.24);

      // 2. Electric neon laser streaks with bloom
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < lasers.length; i += 1) {
        const l = lasers[i];
        l.x += l.speed;
        if (l.speed > 0 && l.x - l.len > width + 20) l.x = -20;
        if (l.speed < 0 && l.x + l.len < -20) l.x = width + 20;

        const xStart = l.x;
        const xEnd = l.speed > 0 ? l.x - l.len : l.x + l.len;
        const grad = ctx.createLinearGradient(xStart, l.y, xEnd, l.y);
        grad.addColorStop(0, l.color);
        grad.addColorStop(0.25, `${l.color}88`);
        grad.addColorStop(1, 'transparent');

        ctx.shadowColor = l.color;
        ctx.shadowBlur = 12;
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(xStart, l.y);
        ctx.lineTo(xEnd, l.y);
        ctx.stroke();

        // Bright white neon head spark
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(xStart, l.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3. Subtle pulsing neon floor equalizer ticks along the bottom edge
      for (let i = 0; i < pulses.length; i += 1) {
        const p = pulses[i];
        const barH = 3 + 9 * ((Math.sin(t * 2.4 + p.phase) + 1) * 0.5);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 0.28 + 0.35 * ((Math.sin(t * 2.4 + p.phase) + 1) * 0.5);
        ctx.fillRect(p.x, height - barH, 3, barH);
      }
      ctx.globalAlpha = 1;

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
      {/* Top neon hairline tube */}
      <div className="absolute top-0 inset-x-0 h-[1.5px] navbar-neon-tube opacity-80" />

      {/* Live neon laser streaks & plasma glow canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle sweeping neon scanner beam */}
      <div className="absolute inset-y-0 -left-1/4 w-1/4 bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent -skew-x-24 navbar-light-sweep" />

      {/* Bottom glowing RGB neon border tube */}
      <div className="absolute bottom-0 inset-x-0 h-[3px] navbar-neon-tube navbar-neon-bloom" />
    </div>
  );
}
