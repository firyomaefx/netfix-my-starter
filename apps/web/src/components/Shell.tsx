import type { ReactNode } from 'react';
import { APP_VERSION, type Locale } from '@netfix/shared';
import { useI18n } from '../i18n/translate';
import { Link, useRouter } from '../router';
import { BrandMark, Icon } from './Icons';

function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useI18n();
  const options: { value: Locale; label: string }[] = [
    { value: 'en', label: t('nav.lang.en') },
    { value: 'ms', label: t('nav.lang.ms') },
  ];
  return (
    <div
      role="group"
      aria-label={t('nav.language')}
      className={`inline-flex items-center rounded-full border p-1 ${compact ? 'border-white/15 bg-white/5' : 'border-forest-900/10 bg-forest-900/[0.04]'}`}
    >
      {options.map((option) => {
        const active = locale === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => setLocale(option.value)}
            className={`min-h-[34px] min-w-[40px] rounded-full px-2.5 text-xs font-bold tracking-wide transition focus-visible:outline-2 focus-visible:outline-offset-2 ${
              active
                ? compact
                  ? 'bg-signal text-forest-950 focus-visible:outline-signal'
                  : 'bg-forest-900 text-white focus-visible:outline-forest-900'
                : compact
                  ? 'text-forest-100/75 hover:text-white focus-visible:outline-white'
                  : 'text-forest-900/60 hover:text-forest-900 focus-visible:outline-forest-900'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Header() {
  const { t } = useI18n();
  const { pathname } = useRouter();
  return (
    <header className="sticky top-0 z-50 border-b border-forest-900/[0.08] bg-[#fbfaf6]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
        <Link
          to="/"
          aria-label={`${t('app.name')} — ${t('nav.home')}`}
          className="group flex min-h-11 shrink-0 items-center gap-2.5 rounded-2xl pr-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-900"
        >
          <BrandMark className="h-10 w-10 transition-transform duration-300 group-hover:-rotate-3" />
          <span className="hidden items-baseline gap-1.5 sm:flex">
            <span className="text-[1.35rem] font-extrabold tracking-[-0.04em] text-forest-950">NetFix</span>
            <span className="rounded-md bg-signal px-1.5 py-0.5 text-[0.68rem] font-extrabold tracking-[0.12em] text-forest-950">MY</span>
          </span>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3" aria-label="Primary">
          {pathname === '/' ? (
            <a
              href="#how"
              className="hidden min-h-11 items-center rounded-full px-4 text-sm font-semibold text-forest-900/70 transition hover:bg-forest-900/[0.05] hover:text-forest-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-900 lg:inline-flex"
            >
              {t('home.ctaSecondary')}
            </a>
          ) : (
            <Link
              to="/#how"
              className="hidden min-h-11 items-center rounded-full px-4 text-sm font-semibold text-forest-900/70 transition hover:bg-forest-900/[0.05] hover:text-forest-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-900 lg:inline-flex"
            >
              {t('home.ctaSecondary')}
            </Link>
          )}
          <LanguageToggle />
          <Link to="/diagnose" className="btn btn-primary min-h-11 px-4 sm:px-5">
            {t('nav.check')}
            <Icon name="arrow-right" className="h-4 w-4" />
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  const { t } = useI18n();
  const statusItems = [
    { icon: 'lock' as const, label: t('shell.checkoutClosed') },
    { icon: 'eye-off' as const, label: t('shell.internetProbe') },
    { icon: 'clock' as const, label: t('shell.sessionExpiry') },
  ];
  return (
    <footer className="border-t border-white/10 bg-forest-950 text-forest-50">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-12 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:px-10 lg:py-16">
        <div className="max-w-xl">
          <div className="flex items-center gap-3">
            <BrandMark className="h-10 w-10" />
            <div>
              <p className="text-lg font-extrabold tracking-[-0.03em] text-white">{t('app.name')}</p>
              <p className="text-sm text-forest-100/65">{t('app.tagline')}</p>
            </div>
          </div>
          <p className="mt-5 text-sm leading-6 text-forest-100/65">{t('footer.disclaimer')}</p>
          <p className="mt-3 text-sm leading-6 text-forest-100/65">{t('home.footerNote')}</p>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-signal">{t('shell.releaseTitle')}</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {statusItems.map((item) => (
              <li
                key={item.label}
                className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-2 text-sm text-forest-50/85"
              >
                <Icon name={item.icon} className="h-4 w-4 text-signal" />
                {item.label}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-col gap-3">
            <Link
              to="/diagnose"
              className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-signal px-5 py-2.5 text-sm font-bold text-forest-950 transition hover:bg-[#d8f786] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              {t('home.cta')}
              <Icon name="arrow-right" className="h-4 w-4" />
            </Link>
            <LanguageToggle compact />
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-6 py-5 text-xs text-forest-100/50 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
          <p>© 2026 NetFix MY</p>
          <p>{t('footer.phase', { version: APP_VERSION })}</p>
        </div>
      </div>
    </footer>
  );
}

export function PageShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <a
        href="#main-content"
        className="sr-only z-[100] rounded-full bg-signal px-5 py-3 text-sm font-bold text-forest-950 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('nav.skip')}
      </a>
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <Footer />
    </div>
  );
}
