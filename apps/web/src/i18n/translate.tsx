import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Locale } from '@netfix/shared';
import { en, type MessageKey } from './en';
import { ms } from './ms';

export type { MessageKey };

const catalogs: Record<Locale, Readonly<Record<string, string>>> = {
  en,
  ms: ms as unknown as Readonly<Record<string, string>>,
};

/** Translate a key with optional `{name}` substitutions; falls back to English, then the key. */
export function translate(locale: Locale, key: string, vars?: Record<string, string | number>): string {
  const template = catalogs[locale]?.[key] ?? (en as Readonly<Record<string, string>>)[key] ?? key;
  if (!vars) return template;
  let out = template;
  for (const [name, value] of Object.entries(vars)) {
    out = out.replaceAll(`{${name}}`, String(value));
  }
  return out;
}

interface I18nValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue | null>(null);
const STORAGE_KEY = 'netfix.locale.v1';

function initialLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'ms' || stored === 'en') return stored;
  } catch {
    // Storage may be unavailable in private modes; fall back to English.
  }
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ms')) return 'ms';
  return 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => initialLocale());

  useEffect(() => {
    document.documentElement.lang = locale === 'ms' ? 'ms' : 'en';
    try {
      window.localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // Ignore storage failures; language still applies for this page view.
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => setLocaleState(next), []);
  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars),
    [locale],
  );
  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside I18nProvider');
  return value;
}
