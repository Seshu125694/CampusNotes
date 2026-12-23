import React, { useState } from 'react';
import { Lock, Fingerprint, ShieldCheck, Delete, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { detectClientPlatform, hasRegisteredPasskey } from '../utils/biometricPass';

export default function SecurityLockOverlay() {
  const { user, isAppLocked, securityPass, unlockWithPin, unlockWithBiometric, logout } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!isAppLocked || !user) return null;

  const platform = detectClientPlatform();
  const canBiometric = securityPass.biometricEnabled && hasRegisteredPasskey();

  const submitPin = async (candidatePin) => {
    setError('');
    setBusy(true);
    try {
      await unlockWithPin(candidatePin);
      setPin('');
    } catch (err) {
      setError(err.message || 'Incorrect Security Pass PIN');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const handleDigit = (digit) => {
    if (busy || pin.length >= 8) return;
    setError('');
    const next = `${pin}${digit}`;
    setPin(next);
  };

  const handleBiometric = async () => {
    setError('');
    setBusy(true);
    try {
      await unlockWithBiometric();
    } catch (err) {
      setError(err.message || 'Biometric unlock failed. Enter your PIN.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-gradient-to-br from-indigo-950 via-violet-900 to-fuchsia-900 flex items-center justify-center p-4 overflow-y-auto overscroll-contain">
      <div className="my-auto w-full max-w-sm bg-white/95 backdrop-blur-xl rounded-3xl p-6 sm:p-7 shadow-2xl border border-white/40 text-center animate-fade-up">
        <img
          src="/icon-192.png"
          alt="CampusNotes"
          className="w-16 h-16 rounded-2xl mx-auto shadow-lg shadow-indigo-900/30 mb-4"
        />
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold mb-2">
          <ShieldCheck className="w-3.5 h-3.5" />
          Security Pass • {platform}
        </div>
        <h2 className="font-editorial text-2xl font-bold text-slate-900">Unlock CampusNotes</h2>
        <p className="text-xs text-slate-500 mt-1">
          Signed in as <span className="font-semibold text-slate-700">{user.fullName}</span>
        </p>

        {/* PIN Display Dots */}
        <div className="flex items-center justify-center gap-2.5 my-5 min-h-[24px]">
          {Array.from({ length: Math.max(4, pin.length) }).map((_, idx) => (
            <span
              key={idx}
              className={`w-3.5 h-3.5 rounded-full transition-all ${
                idx < pin.length
                  ? 'bg-gradient-to-r from-indigo-600 to-fuchsia-600 scale-110'
                  : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl py-2 px-3 mb-4">
            {error}
          </p>
        )}

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2.5 max-w-[240px] mx-auto">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="h-12 rounded-2xl bg-indigo-50/70 hover:bg-indigo-100 text-lg font-bold text-slate-900 active:scale-95 transition-all"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            className="h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center active:scale-95"
            aria-label="Backspace"
          >
            <Delete className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-12 rounded-2xl bg-indigo-50/70 hover:bg-indigo-100 text-lg font-bold text-slate-900 active:scale-95 transition-all"
          >
            0
          </button>
          <button
            type="button"
            disabled={busy || pin.length < 4}
            onClick={() => submitPin(pin)}
            className="h-12 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold disabled:opacity-40 active:scale-95 transition-all flex items-center justify-center gap-1"
          >
            <Lock className="w-3.5 h-3.5" /> Go
          </button>
        </div>

        {canBiometric && (
          <button
            type="button"
            disabled={busy}
            onClick={handleBiometric}
            className="mt-5 w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-emerald-500/25 active:scale-95 transition-all"
          >
            <Fingerprint className="w-4 h-4" />
            Unlock with {platform === 'Windows 10/11' ? 'Windows Hello' : platform === 'iOS' ? 'Face ID / Touch ID' : 'Device Biometrics'}
          </button>
        )}

        <button
          type="button"
          onClick={logout}
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign out of account
        </button>
      </div>
    </div>
  );
}
