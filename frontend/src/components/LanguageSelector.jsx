import React, { useState, useRef, useEffect } from 'react';
import { Globe, Check, ChevronDown, Loader2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function LanguageSelector({ compact = false }) {
  const { language, currentLanguage, languages, setLanguage, isTranslating, t } = useLanguage();
  const [open, setOpen] = useState(false);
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

  if (compact) {
    return (
      <div className="notranslate space-y-1.5 pt-2 mt-1 border-t border-cyan-400/20">
        <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5 px-1">
          <Globe className="w-3.5 h-3.5" />
          {t('lang.title', 'Language')}
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {languages.map((lang) => {
            const active = lang.code === language;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => setLanguage(lang.code)}
                className={`h-9 px-2.5 rounded-xl text-xs font-bold flex items-center justify-between border transition-colors ${
                  active
                    ? 'bg-cyan-500/25 text-white border-cyan-400/70 shadow-[0_0_10px_rgba(0,245,255,0.3)]'
                    : 'bg-slate-900/80 text-slate-200 border-slate-700 hover:bg-slate-800'
                }`}
              >
                <span className="truncate">{lang.nativeName}</span>
                {active && <Check className="w-3.5 h-3.5 shrink-0 text-cyan-300" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative notranslate shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="h-9 inline-flex items-center gap-1.5 px-2.5 rounded-xl border border-cyan-400/50 bg-slate-900/75 text-cyan-200 text-xs font-bold shadow-[0_0_12px_rgba(0,245,255,0.28)] hover:bg-cyan-500/20 hover:border-cyan-300 transition-all whitespace-nowrap"
        aria-label="Select website language"
        title="Translate website language"
      >
        {isTranslating ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : (
          <Globe className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="hidden 2xl:inline">{currentLanguage.nativeName}</span>
        <span className="2xl:hidden">{currentLanguage.short}</span>
        <ChevronDown className="w-3 h-3 shrink-0 opacity-70" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 bg-white border border-indigo-100 rounded-2xl shadow-2xl shadow-indigo-900/15 overflow-hidden z-50 animate-fade-up">
          <div className="px-3.5 py-2.5 border-b border-indigo-50 bg-gradient-to-r from-indigo-50 via-sky-50 to-fuchsia-50">
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
              {t('lang.title', 'Language')}
            </p>
            <p className="text-[10px] text-slate-600">{t('lang.subtitle', 'Translate entire website')}</p>
          </div>
          <div className="p-1.5 space-y-0.5 max-h-80 overflow-y-auto">
            {languages.map((lang) => {
              const active = lang.code === language;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => {
                    setLanguage(lang.code);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between transition-colors ${
                    active
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-bold'
                      : 'text-slate-700 hover:bg-indigo-50 font-semibold'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg text-[11px] font-extrabold flex items-center justify-center shrink-0 ${
                        active ? 'bg-white/20 text-white' : 'bg-indigo-50 text-indigo-700'
                      }`}
                    >
                      {lang.short}
                    </span>
                    <div className="leading-tight truncate">
                      <span className="block">{lang.nativeName}</span>
                      <span className={`text-[10px] ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                        {lang.name}
                      </span>
                    </div>
                  </div>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
