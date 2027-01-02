import React, { useEffect, useRef, useState } from 'react';
import { usePerformance } from '../context/PerformanceContext';

function createBoltSegments(startX, width, height) {
  const segments = [];
  let x = startX;
  let y = 0;
  const maxY = height * (0.48 + Math.random() * 0.28);

  while (y < maxY) {
    const nextX = x + (Math.random() - 0.5) * 76;
    const nextY = y + 24 + Math.random() * 34;
    segments.push({ x1: x, y1: y, x2: nextX, y2: nextY, width: 2.6 });

    // Natural forked branch
    if (Math.random() < 0.38) {
      let bx = nextX;
      let by = nextY;
      const branchSteps = 2 + Math.floor(Math.random() * 3);
      for (let b = 0; b < branchSteps; b += 1) {
        const bnx = bx + (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 36);
        const bny = by + 16 + Math.random() * 26;
        segments.push({ x1: bx, y1: by, x2: bnx, y2: bny, width: 1.25 });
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
  const { boostEnabled, pauseWeather } = usePerformance();
  const isDisabled = boostEnabled || pauseWeather;
  const [flashing, setFlashing] = useState(false);
  const [shaking, setShaking] = useState(false);

  const canvasRef = useRef(null);
  const boltRef = useRef(null);

  useEffect(() => {
    if (isDisabled) return undefined;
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
    let shootingTimer = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const isMobile = () => width < 640;

    const triggerStrike = () => {
      const startX = width * (0.1 + Math.random() * 0.8);
      boltRef.current = {
        segments: createBoltSegments(startX, width, height),
        alpha: 0.96,
        originX: startX,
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
      const dpr = 1;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // 1. Twinkling distant starfield
    const stars = Array.from({ length: isMobile() ? 24 : 52 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height * 0.65,
      r: 0.7 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      speed: 0.015 + Math.random() * 0.03,
    }));

    // 2. Occasional shooting stars with glowing trails
    const shootingStars = [];
    const spawnShootingStar = () => {
      shootingStars.push({
        x: Math.random() * width * 0.75,
        y: Math.random() * height * 0.3,
        vx: 7 + Math.random() * 5,
        vy: 3.5 + Math.random() * 2.8,
        len: 75 + Math.random() * 55,
        alpha: 0.95,
      });
    };

    // 3. Two-depth parallax slanted rain + ripple rings
    const rainDrops = Array.from({ length: isMobile() ? 46 : 92 }, (_, idx) => {
      const near = idx % 3 === 0;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        len: near ? 18 + Math.random() * 18 : 10 + Math.random() * 12,
        speed: near ? 9.5 + Math.random() * 4.5 : 5.5 + Math.random() * 3.5,
        wind: near ? -2.4 - Math.random() * 1.2 : -1.5 - Math.random() * 0.8,
        opacity: near ? 0.22 + Math.random() * 0.16 : 0.1 + Math.random() * 0.12,
        near,
      };
    });
    const ripples = [];

    // 4. Drifting tumbling natural leaves / petals
    const leafColors = [
      'rgba(16, 185, 129, 0.38)', // emerald
      'rgba(20, 184, 166, 0.34)', // teal
      'rgba(245, 158, 11, 0.32)', // golden autumn amber
      'rgba(139, 92, 246, 0.26)', // soft violet petal
    ];
    const leaves = Array.from({ length: isMobile() ? 7 : 14 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: 5 + Math.random() * 5,
      speedY: 0.55 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: 0.014 + Math.random() * 0.018,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.035,
      color: leafColors[Math.floor(Math.random() * leafColors.length)],
    }));

    // 5. Synced glowing fireflies / ambient motes
    const ambientMotes = Array.from({ length: isMobile() ? 18 : 34 }, () => {
      const roll = Math.random();
      const hue =
        roll < 0.36
          ? 'rgba(99, 102, 241,' // indigo storm glow
          : roll < 0.68
          ? 'rgba(16, 185, 129,' // emerald nature glow
          : 'rgba(245, 158, 11,'; // sunlit amber firefly
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1.8 + Math.random() * 2.8,
        speedY: -0.18 + Math.random() * 0.5,
        driftPhase: Math.random() * Math.PI * 2,
        driftSpeed: 0.008 + Math.random() * 0.014,
        hue,
        opacity: 0.2 + Math.random() * 0.34,
      };
    });

    // Automatic lightning schedule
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

    // Automatic shooting star schedule
    const scheduleShootingStar = () => {
      const delay = 4200 + Math.random() * 5600;
      shootingTimer = window.setTimeout(() => {
        spawnShootingStar();
        scheduleShootingStar();
      }, delay);
    };
    shootingTimer = window.setTimeout(() => {
      spawnShootingStar();
      scheduleShootingStar();
    }, 2800);

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // Draw twinkling starfield
      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        s.phase += s.speed;
        const twinkle = 0.25 + 0.55 * ((Math.sin(s.phase) + 1) * 0.5);
        ctx.beginPath();
        ctx.fillStyle = `rgba(99, 102, 241, ${twinkle * 0.55})`;
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw shooting stars
      for (let i = shootingStars.length - 1; i >= 0; i -= 1) {
        const st = shootingStars[i];
        const grad = ctx.createLinearGradient(
          st.x,
          st.y,
          st.x - st.vx * (st.len / 10),
          st.y - st.vy * (st.len / 10)
        );
        grad.addColorStop(0, `rgba(255, 255, 255, ${st.alpha})`);
        grad.addColorStop(0.35, `rgba(103, 232, 249, ${st.alpha * 0.65})`);
        grad.addColorStop(1, 'rgba(99, 102, 241, 0)');

        ctx.beginPath();
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x - st.vx * (st.len / 10), st.y - st.vy * (st.len / 10));
        ctx.stroke();

        st.x += st.vx;
        st.y += st.vy;
        st.alpha -= 0.016;
        if (st.alpha <= 0 || st.x > width + 100 || st.y > height + 100) {
          shootingStars.splice(i, 1);
        }
      }

      // Draw parallax rain streaks
      ctx.lineCap = 'round';
      for (let i = 0; i < rainDrops.length; i += 1) {
        const drop = rainDrops[i];
        ctx.beginPath();
        ctx.strokeStyle = `rgba(99, 102, 241, ${drop.opacity})`;
        ctx.lineWidth = drop.near ? 1.35 : 0.9;
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x + drop.wind * 1.4, drop.y + drop.len);
        ctx.stroke();

        drop.x += drop.wind;
        drop.y += drop.speed;

        if (drop.y > height - 18 && drop.near && ripples.length < 18 && Math.random() < 0.09) {
          ripples.push({
            x: drop.x,
            y: height - 8 - Math.random() * 26,
            r: 2,
            maxR: 12 + Math.random() * 14,
            alpha: 0.34,
          });
        }

        if (drop.y > height + 20 || drop.x < -30) {
          drop.y = -20 - Math.random() * 60;
          drop.x = Math.random() * (width + 120);
        }
      }

      // Draw expanding rain ripple rings along bottom horizon
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const rp = ripples[i];
        ctx.beginPath();
        ctx.strokeStyle = `rgba(99, 102, 241, ${rp.alpha})`;
        ctx.lineWidth = 1;
        ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.32, 0, 0, Math.PI * 2);
        ctx.stroke();
        rp.r += 0.42;
        rp.alpha -= 0.008;
        if (rp.alpha <= 0 || rp.r > rp.maxR) {
          ripples.splice(i, 1);
        }
      }

      // Active forked lightning bolt + cloud origin glow
      if (boltRef.current && boltRef.current.alpha > 0.02) {
        const { segments, alpha, originX } = boltRef.current;

        const cloudGlow = ctx.createRadialGradient(originX, 20, 8, originX, 20, 180);
        cloudGlow.addColorStop(0, `rgba(186, 230, 253, ${alpha * 0.45})`);
        cloudGlow.addColorStop(1, 'rgba(99, 102, 241, 0)');
        ctx.fillStyle = cloudGlow;
        ctx.fillRect(originX - 180, 0, 360, 200);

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

      // Tumbling natural leaves / petals carried by wind
      for (let i = 0; i < leaves.length; i += 1) {
        const lf = leaves[i];
        lf.phase += lf.phaseSpeed;
        lf.rot += lf.rotSpeed;
        lf.x += Math.sin(lf.phase) * 0.9 - 0.25;
        lf.y += lf.speedY;

        if (lf.y > height + 20) {
          lf.y = -18;
          lf.x = Math.random() * width;
        }
        if (lf.x < -20) lf.x = width + 18;
        if (lf.x > width + 20) lf.x = -18;

        ctx.save();
        ctx.translate(lf.x, lf.y);
        ctx.rotate(lf.rot);
        ctx.fillStyle = lf.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, lf.size, lf.size * 0.46, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Natural glowing fireflies / mist motes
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
      window.clearTimeout(shootingTimer);
      window.removeEventListener('resize', resize);
    };
  }, [isDisabled]);

  if (isDisabled) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Dynamic undulating aurora sky ribbons */}
      <div className="pointer-events-none absolute -top-32 left-1/4 w-[44rem] h-64 rounded-full bg-gradient-to-r from-cyan-400/14 via-indigo-500/16 to-fuchsia-400/12 blur-2xl animate-aurora" />
      <div className="pointer-events-none absolute top-1/3 -left-32 w-[32rem] h-80 rounded-full bg-gradient-to-br from-emerald-400/12 via-teal-400/10 to-sky-400/10 blur-2xl animate-aurora-reverse" />

      {/* Drifting storm clouds & natural ambient mist */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-72 rounded-full bg-indigo-500/14 blur-2xl animate-cloud-drift" />
      <div className="pointer-events-none absolute top-14 -right-28 w-[28rem] h-72 rounded-full bg-violet-500/12 blur-2xl animate-cloud-drift-reverse" />
      <div className="pointer-events-none absolute bottom-0 right-1/4 w-96 h-64 rounded-full bg-amber-300/10 blur-2xl animate-cloud-drift" />

      {/* Synced lightning flash glow */}
      {flashing && (
        <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-cyan-100/38 via-indigo-200/22 to-transparent animate-lightning-flash" />
      )}

      {/* Full-viewport background canvas */}
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 w-full h-full" />
    </div>
  );
}
