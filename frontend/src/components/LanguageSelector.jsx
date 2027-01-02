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
      <div className="notranslate space-y-1.5 pt-2 mt-1 border-t border-slate-200">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 px-1">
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
                className={`h-9 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-between border transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span className="truncate">{lang.nativeName}</span>
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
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
        className="h-9 inline-flex items-center gap-1.5 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap"
        aria-label="Select website language"
        title="Translate website language"
      >
        {isTranslating ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-indigo-600" />
        ) : (
          <Globe className="w-3.5 h-3.5 shrink-0 text-slate-500" />
        )}
        <span className="hidden 2xl:inline">{currentLanguage.nativeName}</span>
        <span className="2xl:hidden">{currentLanguage.short}</span>
        <ChevronDown className="w-3 h-3 shrink-0 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-50 animate-fade-up">
          <div className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
              {t('lang.title', 'Language')}
            </p>
            <p className="text-[11px] text-slate-500">{t('lang.subtitle', 'Translate entire website')}</p>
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
                  className={`w-full px-3 py-2 rounded-lg text-left text-xs flex items-center justify-between transition-colors ${
                    active
                      ? 'bg-indigo-50 text-indigo-700 font-bold'
                      : 'text-slate-700 hover:bg-slate-50 font-medium'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-md text-[11px] font-bold flex items-center justify-center shrink-0 ${
                        active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {lang.short}
                    </span>
                    <div className="leading-tight truncate">
                      <span className="block">{lang.nativeName}</span>
                      <span className="text-[10px] text-slate-400">{lang.name}</span>
                    </div>
                  </div>
                  {active && <Check className="w-3.5 h-3.5 shrink-0 text-indigo-600" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
