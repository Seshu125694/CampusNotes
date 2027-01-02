import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { SUPPORTED_LANGUAGES, UI_TRANSLATIONS } from '../i18n/translations';

const LanguageContext = createContext(null);
const LANG_STORAGE_KEY = 'campusnotes_lang';
const INCLUDED_LANGUAGES = 'en,te,hi,ta,kn,ml,mr';

function setGoogTransCookie(langCode) {
  const host = window.location.hostname;
  if (langCode && langCode !== 'en') {
    const val = `/en/${langCode}`;
    document.cookie = `googtrans=${val};path=/`;
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      document.cookie = `googtrans=${val};path=/;domain=${host}`;
      document.cookie = `googtrans=${val};path=/;domain=.${host}`;
    }
  } else {
    const expired = 'Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = `googtrans=;expires=${expired};path=/`;
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      document.cookie = `googtrans=;expires=${expired};path=/;domain=${host}`;
      document.cookie = `googtrans=;expires=${expired};path=/;domain=.${host}`;
    }
  }
}

function triggerGoogleCombo(langCode) {
  const combo = document.querySelector('select.goog-te-combo');
  if (!combo || !combo.options || combo.options.length === 0) return false;
  const hasOption = Array.from(combo.options).some((opt) => opt.value === langCode);
  if (!hasOption && langCode !== '') return false;
  combo.value = langCode;
  combo.dispatchEvent(new Event('change', { bubbles: true }));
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
  const activeLangRef = useRef(language);

  useEffect(() => {
    activeLangRef.current = language;
  }, [language]);

  const pollAndTrigger = useCallback((targetLang, maxAttempts = 25) => {
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      const desired = activeLangRef.current || targetLang;
      if (desired === 'en') {
        triggerGoogleCombo('');
        window.clearInterval(timer);
        setIsTranslating(false);
        return;
      }
      if (triggerGoogleCombo(desired) || attempts >= maxAttempts) {
        window.clearInterval(timer);
        setIsTranslating(false);
      }
    }, 220);
  }, []);

  const ensureGoogleTranslateScript = useCallback(
    (targetLang) => {
      if (typeof window === 'undefined') return;
      if (scriptLoadedRef.current) {
        if (targetLang && !triggerGoogleCombo(targetLang)) {
          pollAndTrigger(targetLang, 15);
        } else {
          setIsTranslating(false);
        }
        return;
      }

      if (!document.getElementById('google_translate_element')) {
        const container = document.createElement('div');
        container.id = 'google_translate_element';
        // Keep rendered off-screen (NOT display:none) so Google Translate reliably builds select.goog-te-combo
        container.style.position = 'fixed';
        container.style.left = '-9999px';
        container.style.top = '-9999px';
        container.style.width = '1px';
        container.style.height = '1px';
        container.style.overflow = 'hidden';
        container.style.opacity = '0';
        container.style.pointerEvents = 'none';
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
            pollAndTrigger(activeLangRef.current || targetLang || 'en', 25);
          } else {
            setIsTranslating(false);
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
    },
    [pollAndTrigger]
  );

  useEffect(() => {
    document.documentElement.lang = language;
    if (language !== 'en') {
      setGoogTransCookie(language);
      ensureGoogleTranslateScript(language);
    } else {
      setGoogTransCookie('en');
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
      activeLangRef.current = nextLang;
      document.documentElement.lang = nextLang;

      if (nextLang === 'en') {
        const wasTranslated =
          document.documentElement.classList.contains('translated-ltr') ||
          document.documentElement.classList.contains('translated-rtl') ||
          language !== 'en';
        setGoogTransCookie('en');
        setLanguageState('en');
        triggerGoogleCombo('');
        if (wasTranslated) {
          window.location.reload();
        }
        return;
      }

      setIsTranslating(true);
      setGoogTransCookie(nextLang);
      setLanguageState(nextLang);

      if (triggerGoogleCombo(nextLang)) {
        window.setTimeout(() => setIsTranslating(false), 500);
      } else {
        ensureGoogleTranslateScript(nextLang);
        window.setTimeout(() => setIsTranslating(false), 4000);
      }
    },
    [language, ensureGoogleTranslateScript]
  );

  const retranslatePage = useCallback(() => {
    if (activeLangRef.current && activeLangRef.current !== 'en') {
      triggerGoogleCombo(activeLangRef.current);
    }
  }, []);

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
        retranslatePage,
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
