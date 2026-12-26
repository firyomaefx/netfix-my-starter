import { useEffect } from 'react';
import { PageShell } from './components/Shell';
import { Icon } from './components/Icons';
import { useI18n } from './i18n/translate';
import { Link, useRouter } from './router';
import DiagnosePage from './pages/DiagnosePage';
import HomePage from './pages/HomePage';
import ResultsPage from './pages/ResultsPage';
import TestPage from './pages/TestPage';

function NotFoundPage() {
  const { t } = useI18n();
  return (
    <section className="bg-cream">
      <div className="mx-auto flex max-w-3xl flex-col items-center px-5 py-24 text-center sm:px-8">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-forest-50 text-forest-700">
          <Icon name="signal" className="h-6 w-6" />
        </span>
        <p className="mt-5 text-sm font-bold uppercase tracking-[0.18em] text-forest-600">404</p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-[-0.03em] text-forest-950 sm:text-4xl">{t('common.errorTitle')}</h1>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/" className="btn btn-primary px-5">
            {t('nav.home')}
          </Link>
          <Link to="/diagnose" className="btn btn-outline px-5">
            {t('home.cta')}
          </Link>
        </div>
      </div>
    </section>
  );
}

function App() {
  const { pathname } = useRouter();
  const path = pathname.replace(/\/+$/, '') || '/';

  useEffect(() => {
    // Route changes move focus to the main landmark for keyboard and screen-reader users.
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [path]);

  let page = <NotFoundPage />;
  if (path === '/') page = <HomePage />;
  else if (path === '/diagnose') page = <DiagnosePage />;
  else if (path === '/diagnose/test') page = <TestPage />;
  else if (path === '/diagnose/results') page = <ResultsPage />;

  return <PageShell>{page}</PageShell>;
}

export default App;
