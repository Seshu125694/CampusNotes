import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { SUPPORTED_LANGUAGES, UI_TRANSLATIONS } from '../i18n/translations';

const LanguageContext = createContext(null);
const LANG_STORAGE_KEY = 'campusnotes_lang';
const INCLUDED_LANGUAGES = 'en,te,hi,ta,kn,ml,mr';

function setGoogTransCookie(langCode) {
  const val = langCode === 'en' ? '' : `/en/${langCode}`;
  const expire = langCode === 'en' ? 'Thu, 01 Jan 1970 00:00:00 GMT' : '';
  if (val) {
    document.cookie = `googtrans=${val};path=/`;
    if (window.location.hostname && window.location.hostname !== 'localhost') {
      document.cookie = `googtrans=${val};path=/;domain=.${window.location.hostname}`;
    }
  } else {
    document.cookie = `googtrans=;expires=${expire};path=/`;
    if (window.location.hostname && window.location.hostname !== 'localhost') {
      document.cookie = `googtrans=;expires=${expire};path=/;domain=.${window.location.hostname}`;
    }
  }
}

function triggerGoogleCombo(langCode) {
  const combo = document.querySelector('select.goog-te-combo');
  if (!combo) return false;
  combo.value = langCode;
  combo.dispatchEvent(new Event('change'));
  return true;
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'en';
  });
  const [isTranslating, setIsTranslating] = useState(false);
  const scriptLoadedRef = useRef(false);

  const ensureGoogleTranslateScript = useCallback((targetLang) => {
    if (typeof window === 'undefined') return;
    if (scriptLoadedRef.current) {
      if (targetLang) triggerGoogleCombo(targetLang);
      return;
    }

    if (!document.getElementById('google_translate_element')) {
      const container = document.createElement('div');
      container.id = 'google_translate_element';
      container.style.display = 'none';
      container.setAttribute('aria-hidden', 'true');
      document.body.appendChild(container);
    }

    window.campusNotesGoogleTranslateInit = () => {
      try {
        if (window.google?.translate?.TranslateElement) {
          new window.google.translate.TranslateElement(
            {
              pageLanguage: 'en',
              includedLanguages: INCLUDED_LANGUAGES,
              autoDisplay: false,
            },
            'google_translate_element'
          );
          let attempts = 0;
          const timer = setInterval(() => {
            attempts += 1;
            const active = localStorage.getItem(LANG_STORAGE_KEY) || targetLang || 'en';
            if (active === 'en' || triggerGoogleCombo(active) || attempts >= 20) {
              clearInterval(timer);
              setIsTranslating(false);
            }
          }, 250);
        }
      } catch {
        setIsTranslating(false);
      }
    };

    if (!document.getElementById('google-translate-script')) {
      const script = document.createElement('script');
      script.id = 'google-translate-script';
      script.src = 'https://translate.google.com/translate_a/element.js?cb=campusNotesGoogleTranslateInit';
      script.async = true;
      script.onerror = () => setIsTranslating(false);
      document.body.appendChild(script);
    }
    scriptLoadedRef.current = true;
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    if (language !== 'en') {
      setGoogTransCookie(language);
      ensureGoogleTranslateScript(language);
    }
  }, [language, ensureGoogleTranslateScript]);

  const setLanguage = useCallback(
    (nextLang) => {
      if (!SUPPORTED_LANGUAGES.some((l) => l.code === nextLang)) return;
      try {
        localStorage.setItem(LANG_STORAGE_KEY, nextLang);
      } catch {
        // Ignore storage errors
      }
      document.documentElement.lang = nextLang;

      if (nextLang === 'en') {
        const prev = language;
        setGoogTransCookie('en');
        setLanguageState('en');
        if (prev !== 'en' && document.documentElement.classList.contains('translated-ltr')) {
          window.location.reload();
        }
        return;
      }

      setIsTranslating(true);
      setGoogTransCookie(nextLang);
      setLanguageState(nextLang);

      if (triggerGoogleCombo(nextLang)) {
        setTimeout(() => setIsTranslating(false), 600);
      } else {
        ensureGoogleTranslateScript(nextLang);
        setTimeout(() => setIsTranslating(false), 3500);
      }
    },
    [language, ensureGoogleTranslateScript]
  );

  const t = useCallback(
    (key, fallback) => {
      const dict = UI_TRANSLATIONS[language] || UI_TRANSLATIONS.en;
      return dict[key] || UI_TRANSLATIONS.en[key] || fallback || key;
    },
    [language]
  );

  const currentLanguage = SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];

  return (
    <LanguageContext.Provider
      value={{
        language,
        currentLanguage,
        languages: SUPPORTED_LANGUAGES,
        setLanguage,
        isTranslating,
        t,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
