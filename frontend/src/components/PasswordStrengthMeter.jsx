import React from 'react';

export function evaluatePasswordStrength(password) {
  const pw = String(password || '');
  const checks = [
    pw.length >= 8,
    /[A-Z]/.test(pw),
    /[a-z]/.test(pw),
    /[0-9]/.test(pw),
    /[^A-Za-z0-9]/.test(pw),
  ];
  const score = checks.filter(Boolean).length;
  return {
    score,
    checks,
    label:
      pw.length === 0
        ? ''
        : score <= 2
        ? 'Weak'
        : score === 3
        ? 'Fair'
        : score === 4
        ? 'Strong'
        : 'Very Strong',
  };
}

export default function PasswordStrengthMeter({ password }) {
  if (!password) return null;
  const { score, label } = evaluatePasswordStrength(password);
  const barColors = [
    'bg-rose-500',
    'bg-rose-500',
    'bg-amber-500',
    'bg-emerald-500',
    'bg-[#0F766E]',
  ];

  return (
    <div className="mt-2 space-y-1">
      <div className="grid grid-cols-5 gap-1">
        {[0, 1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className={`h-1.5 rounded-full transition-colors ${
              idx < score ? barColors[Math.max(0, score - 1)] : 'bg-[#E5E0D5]'
            }`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span>Use 8+ chars, upper/lowercase &amp; number</span>
        <span className="font-semibold text-slate-700">{label}</span>
      </div>
    </div>
  );
}
