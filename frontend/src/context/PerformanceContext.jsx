import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

const PerformanceContext = createContext(null);
const BOOST_KEY = 'campusnotes_perf_boost';
const WEATHER_KEY = 'campusnotes_pause_weather';

function detectLowEndDevice() {
  if (typeof navigator === 'undefined') return false;
  const mem = Number(navigator.deviceMemory || 0);
  const cores = Number(navigator.hardwareConcurrency || 0);
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return Boolean(prefersReduced || (mem > 0 && mem <= 4) || (cores > 0 && cores <= 4));
}

export function PerformanceProvider({ children }) {
  const [lowEndDevice] = useState(detectLowEndDevice);
  const [boostEnabled, setBoostEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem(BOOST_KEY);
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch {
      // Ignore storage errors
    }
    return false;
  });
  const [pauseWeather, setPauseWeather] = useState(() => {
    try {
      return localStorage.getItem(WEATHER_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [pingMs, setPingMs] = useState(null);
  const [lastBoostAt, setLastBoostAt] = useState(null);
  const [boosting, setBoosting] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.perf = boostEnabled ? 'boost' : 'standard';
    try {
      localStorage.setItem(BOOST_KEY, boostEnabled ? '1' : '0');
    } catch {
      // Ignore
    }
  }, [boostEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(WEATHER_KEY, pauseWeather ? '1' : '0');
    } catch {
      // Ignore
    }
  }, [pauseWeather]);

  const measurePing = useCallback(async () => {
    const start = performance.now();
    try {
      await api.get('/health');
      const ms = Math.round(performance.now() - start);
      setPingMs(ms);
      return ms;
    } catch {
      setPingMs(null);
      return null;
    }
  }, []);

  const toggleBoost = useCallback(() => {
    setBoostEnabled((prev) => !prev);
  }, []);

  const toggleWeather = useCallback(() => {
    setPauseWeather((prev) => !prev);
  }, []);

  const runBooster = useCallback(async () => {
    setBoosting(true);
    let clearedCaches = 0;
    try {
      // Enable Anti-Lag Boost mode
      setBoostEnabled(true);
      setPauseWeather(true);

      // Clear Cache Storage entries if present
      if (typeof window !== 'undefined' && 'caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
        clearedCaches = keys.length;
      }

      // Remove stale expired session entries safely
      try {
        sessionStorage.removeItem('campusnotes_temp_cache');
      } catch {
        // Ignore
      }

      // Warm up API connection & measure latency
      const ms = await measurePing();
      setLastBoostAt(new Date().toISOString());
      return {
        pingMs: ms,
        clearedCaches,
        summary: `Boost ON • FX paused • ${clearedCaches} cache${clearedCaches === 1 ? '' : 's'} cleared${
          ms !== null ? ` • Ping ${ms}ms` : ''
        }`,
      };
    } finally {
      setBoosting(false);
    }
  }, [measurePing]);

  return (
    <PerformanceContext.Provider
      value={{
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
      }}
    >
      {children}
    </PerformanceContext.Provider>
  );
}

export function usePerformance() {
  const ctx = useContext(PerformanceContext);
  if (!ctx) {
    return {
      boostEnabled: false,
      pauseWeather: false,
      lowEndDevice: false,
      pingMs: null,
      lastBoostAt: null,
      boosting: false,
      toggleBoost: () => {},
      toggleWeather: () => {},
      measurePing: async () => null,
      runBooster: async () => ({ summary: 'Boost unavailable' }),
    };
  }
  return ctx;
}
