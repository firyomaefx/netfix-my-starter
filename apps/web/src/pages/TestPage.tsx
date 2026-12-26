import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MEASUREMENT_PROFILES,
  buildTicketLimits,
  runHttpMeter,
  type MeasurementProgress,
} from '@netfix/measurement';
import { PRODUCTS } from '@netfix/shared';
import {
  ApiError,
  analyzeSession,
  createMeasurementTicket,
  getHealth,
  getSession,
  submitLocalTestResult,
  type DiagnosticSession,
  type HealthResponse,
} from '../api';
import { useI18n } from '../i18n/translate';
import { Link, useRouter } from '../router';
import { clearStoredSession, loadStoredSession, type StoredSession } from '../storage';
import { Icon } from '../components/Icons';

type LoadState = 'loading' | 'ready' | 'missing' | 'error';
type IncompleteNotice = { kind: 'cancelled' | 'failed' } | null;

/** Local development uses the smallest screening profile. Internet profiles never run here. */
const LOCAL_PROFILE_ID = 'mobile_quick_health';
const LOCAL_PROFILE_BUDGET_BYTES = buildTicketLimits(MEASUREMENT_PROFILES[LOCAL_PROFILE_ID]).budgetBytes;

function mb(bytes: number): string {
  return (bytes / 1_000_000).toFixed(2);
}

function TestPage() {
  const { t } = useI18n();
  const { navigate } = useRouter();

  const [stored, setStored] = useState<StoredSession | null>(() => loadStoredSession());
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [session, setSession] = useState<DiagnosticSession | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [hasMeasurement, setHasMeasurement] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [running, setRunning] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState<MeasurementProgress | null>(null);
  const [ticketBudgetBytes, setTicketBudgetBytes] = useState<number | null>(null);
  const [notice, setNotice] = useState<IncompleteNotice>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const current = loadStoredSession();
    setStored(current);
    if (!current) {
      setLoadState('missing');
      return;
    }
    let cancelled = false;
    setLoadState('loading');

    Promise.allSettled([getSession(current.id, current.token), getHealth()]).then(([sessionResult, healthResult]) => {
      if (cancelled) return;
      if (healthResult.status === 'fulfilled') setHealth(healthResult.value);
      else setHealth(null);

      if (sessionResult.status === 'fulfilled') {
        const state = sessionResult.value;
        if (state.analysisAvailable) {
          navigate('/diagnose/results', { replace: true });
          return;
        }
        setSession(state.session);
        setHasMeasurement(state.latestMeasurementId !== null);
        setLoadState('ready');
      } else if (sessionResult.reason instanceof ApiError && sessionResult.reason.status === 404) {
        clearStoredSession();
        setStored(null);
        setLoadState('missing');
      } else {
        setLoadState('error');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [navigate, reloadKey]);

  // Abort any in-flight probe when the page unmounts.
  useEffect(() => () => abortRef.current?.abort(), []);

  const runAnalysis = useCallback(async () => {
    if (!stored) return;
    setAnalyzing(true);
    setActionError(null);
    try {
      await analyzeSession(stored.id, stored.token);
      navigate('/diagnose/results');
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        clearStoredSession();
        setStored(null);
        setLoadState('missing');
        return;
      }
      setActionError(
        error instanceof ApiError && error.code !== 'network_error'
          ? `${t('stage.analyzeError')} ${t('error.code', { code: error.code })}`
          : t('stage.analyzeError'),
      );
    } finally {
      setAnalyzing(false);
    }
  }, [navigate, stored, t]);

  async function runLocalTest() {
    if (!stored || running) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setCancelling(false);
    setSubmitting(false);
    setNotice(null);
    setActionError(null);
    setProgress(null);

    try {
      // The Worker issues a one-use ticket with hard byte and request limits. The local
      // runtime only issues tickets on a loopback host with LOCAL_MEASUREMENTS enabled.
      const { ticket } = await createMeasurementTicket(stored.id, stored.token, LOCAL_PROFILE_ID);
      setTicketBudgetBytes(ticket.limits.budgetBytes);
      if (controller.signal.aborted) {
        setNotice({ kind: 'cancelled' });
        return;
      }
      const result = await runHttpMeter(ticket, {
        signal: controller.signal,
        onProgress: (next) => setProgress(next),
      });

      if (controller.signal.aborted || result.quality.cancelled) {
        setNotice({ kind: 'cancelled' });
        return;
      }
      if (!result.quality.complete) {
        setNotice({ kind: 'failed' });
        return;
      }

      setSubmitting(true);
      await submitLocalTestResult(stored.id, stored.token, result);
      setHasMeasurement(true);
      setSubmitting(false);
      await runAnalysis();
    } catch (error) {
      setSubmitting(false);
      if (error instanceof ApiError && error.status === 404) {
        clearStoredSession();
        setStored(null);
        setLoadState('missing');
        return;
      }
      setNotice({ kind: 'failed' });
      if (error instanceof ApiError) {
        setActionError(
          error.code === 'network_error'
            ? t('stage.submitError')
            : `${t('stage.submitError')} ${t('error.code', { code: error.code })}`,
        );
      } else {
        setActionError(t('stage.submitError'));
      }
    } finally {
      setRunning(false);
      setCancelling(false);
      setSubmitting(false);
      abortRef.current = null;
    }
  }

  function cancelLocalTest() {
    if (!running) return;
    setCancelling(true);
    abortRef.current?.abort();
  }

  const localEnabled = health?.measurement.localDevelopmentEnabled === true;
  const budgetMb = mb(ticketBudgetBytes ?? LOCAL_PROFILE_BUDGET_BYTES);

  if (loadState === 'loading') {
    return (
      <>
        <PageHeading title={t('stage.title')} eyebrow={t('stage.eyebrow')} />
        <section className="bg-cream pb-24">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <div className="flex min-h-[18rem] flex-col items-center justify-center rounded-[1.9rem] border border-forest-900/[0.08] bg-white p-8 text-center">
              <span className="h-8 w-8 animate-spin rounded-full border-2 border-forest-700/20 border-t-forest-700 motion-reduce:animate-none" aria-hidden="true" />
              <p className="mt-4 text-sm font-semibold text-forest-900/60" role="status">
                {t('stage.restoring')}
              </p>
            </div>
          </div>
        </section>
      </>
    );
  }

  if (loadState === 'missing') {
    return (
      <>
        <PageHeading title={t('stage.title')} eyebrow={t('stage.eyebrow')} />
        <section className="bg-cream pb-24">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <div className="rounded-[1.9rem] border border-forest-900/[0.08] bg-white p-7 text-center sm:p-10">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-forest-50 text-forest-700">
                <Icon name="search" className="h-6 w-6" />
              </span>
              <h2 className="mt-5 font-display text-2xl font-medium tracking-[-0.02em] text-forest-950 sm:text-3xl">{t('stage.noSessionTitle')}</h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-forest-900/60">{t('stage.noSessionBody')}</p>
              <Link to="/diagnose" className="btn btn-primary mt-6 px-6">
                {t('stage.noSessionCta')}
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </>
    );
  }

  if (loadState === 'error' || !session) {
    return (
      <>
        <PageHeading title={t('stage.title')} eyebrow={t('stage.eyebrow')} />
        <section className="bg-cream pb-24">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <div className="rounded-[1.9rem] border border-forest-900/[0.08] bg-white p-7 text-center sm:p-10" role="alert">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fbf0d8] text-[#7a4a12]">
                <Icon name="warn" className="h-6 w-6" />
              </span>
              <h2 className="mt-5 text-xl font-bold text-forest-950">{t('common.errorTitle')}</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-forest-900/60">{t('common.networkError')}</p>
              <button type="button" onClick={() => setReloadKey((value) => value + 1)} className="btn btn-primary mt-6 px-6">
                <Icon name="refresh" className="h-4 w-4" />
                {t('common.retry')}
              </button>
            </div>
          </div>
        </section>
      </>
    );
  }

  const provider = session.provider.source === 'user_confirmed' ? session.provider.name : '—';
  const summaryRows: { label: string; value: string }[] = [
    { label: t('stage.row.connection'), value: t(PRODUCTS[session.product].nameKey) },
    { label: t('stage.row.symptom'), value: t(`symptom.${session.symptom}`) },
    { label: t('stage.row.provider'), value: provider },
    { label: t('stage.row.plan'), value: session.planMbps !== null ? t('stage.value.planMbps', { value: session.planMbps }) : '—' },
    { label: t('stage.row.device'), value: session.device.model || '—' },
    { label: t('stage.row.firmware'), value: session.device.firmwareOrOs || '—' },
  ];

  const progressPercent = progress ? Math.min(100, Math.round((progress.completed / Math.max(1, progress.total)) * 100)) : 0;
  const busy = running || analyzing;
  const showActions = !running && !hasMeasurement;

  return (
    <>
      <PageHeading title={t('stage.title')} eyebrow={t('stage.eyebrow')} />

      <section className="bg-cream pb-20 pt-6 sm:pb-24 sm:pt-8">
        <div className="mx-auto grid max-w-5xl gap-6 px-5 sm:px-8 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
          <div className="space-y-5">
            {/* ------------------------------------------------ No internet test yet */}
            <div className="flex items-start gap-4 rounded-[1.6rem] border border-[#e8d7bd] bg-[#fbf5ea] p-5 sm:p-6">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f2c879]/45 text-[#6b4513]">
                <Icon name="eye-off" className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-bold tracking-[-0.01em] text-[#3a2a12]">{t('stage.noInternetTitle')}</h2>
                <p className="mt-1.5 text-sm leading-6 text-[#5d451f]">{t('stage.noInternetBody')}</p>
              </div>
            </div>

            {/* ------------------------------------------------------- Main card */}
            <div className="rounded-[1.9rem] border border-forest-900/[0.08] bg-white p-5 shadow-[0_30px_60px_-48px_rgba(8,31,23,0.35)] sm:p-8">
              {running ? (
                <div aria-live="polite">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-[0.68rem] font-bold uppercase tracking-[0.17em] text-forest-600">{t('stage.localTitle')}</p>
                      <h2 className="mt-2 text-xl font-bold tracking-[-0.02em] text-forest-950">
                        {submitting ? t('stage.submitting') : progress ? t(`stage.phase.${progress.phase}`) : t('stage.phase.ping')}
                      </h2>
                    </div>
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-forest-900 text-signal">
                      {submitting ? (
                        <span className="h-5 w-5 animate-spin rounded-full border-2 border-signal/30 border-t-signal motion-reduce:animate-none" aria-hidden="true" />
                      ) : (
                        <Icon name="gauge" className="h-5 w-5" />
                      )}
                    </span>
                  </div>

                  <div className="mt-6">
                    <div className="flex items-center justify-between text-xs font-semibold text-forest-900/55">
                      <span>{progress ? `${progress.completed} / ${progress.total}` : '—'}</span>
                      <span>{progressPercent}%</span>
                    </div>
                    <div
                      className="mt-2 h-2.5 overflow-hidden rounded-full bg-forest-900/[0.07]"
                      role="progressbar"
                      aria-label={t('stage.localTitle')}
                      aria-valuemin={0}
                      aria-valuemax={progress?.total ?? 7}
                      aria-valuenow={progress?.completed ?? 0}
                    >
                      <div className="h-full rounded-full bg-forest-600 transition-[width] duration-500" style={{ width: `${Math.max(4, progressPercent)}%` }} />
                    </div>
                    <p className="mt-3 text-xs leading-5 text-forest-900/55">
                      {t('stage.bytesUsed', { used: mb(progress?.bytesUsed ?? 0), budget: budgetMb })}
                    </p>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-forest-900/[0.07] pt-5">
                    <p className="flex items-center gap-2 text-xs text-forest-900/50">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#d99a2b]" aria-hidden="true" />
                      {t('results.measurement.localBadge')}
                    </p>
                    <button type="button" onClick={cancelLocalTest} disabled={cancelling || submitting} className="btn btn-outline min-h-10 px-4 text-xs disabled:opacity-50">
                      {cancelling ? (
                        <>
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-forest-700/25 border-t-forest-700 motion-reduce:animate-none" aria-hidden="true" />
                          {t('stage.cancelling')}
                        </>
                      ) : (
                        <>
                          <Icon name="stop" className="h-3.5 w-3.5" />
                          {t('stage.cancelTest')}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {notice ? (
                    <div
                      role="status"
                      className={`mb-5 flex items-start gap-3 rounded-2xl border p-4 text-sm leading-6 ${
                        notice.kind === 'cancelled' ? 'border-forest-900/10 bg-forest-50/70 text-forest-900/75' : 'border-[#edc9c4] bg-[#fdf2f0] text-[#7a2e27]'
                      }`}
                    >
                      <Icon name={notice.kind === 'cancelled' ? 'info' : 'warn'} className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{notice.kind === 'cancelled' ? t('stage.cancelledNotice') : t('stage.testFailed')}</span>
                    </div>
                  ) : null}

                  {hasMeasurement ? (
                    <div>
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-700 text-white">
                        <Icon name="check" className="h-5 w-5" />
                      </span>
                      <h2 className="mt-4 text-xl font-bold tracking-[-0.02em] text-forest-950">{t('stage.alreadyMeasured')}</h2>
                      <p className="mt-2 text-sm leading-6 text-forest-900/60">{t('stage.localBody', { budget: budgetMb })}</p>
                      <div className="mt-6 flex flex-wrap items-center gap-3">
                        <button type="button" onClick={runAnalysis} disabled={analyzing || busy} className="btn btn-primary px-5 disabled:opacity-60">
                          {analyzing ? (
                            <>
                              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" aria-hidden="true" />
                              {t('stage.analyzing')}
                            </>
                          ) : (
                            <>
                              {t('stage.continueAnalysis')}
                              <Icon name="arrow-right" className="h-4 w-4" />
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ) : localEnabled ? (
                    <div>
                      <p className="text-[0.68rem] font-bold uppercase tracking-[0.17em] text-forest-600">{t('stage.localTitle')}</p>
                      <h2 className="mt-2 text-xl font-bold tracking-[-0.02em] text-forest-950 sm:text-2xl">{t('home.steps.3.title')}</h2>
                      <p className="mt-3 text-sm leading-7 text-forest-900/65">{t('stage.localBody', { budget: budgetMb })}</p>

                      <div className="mt-5 flex flex-wrap gap-2">
                        <span className="inline-flex items-center gap-2 rounded-full border border-forest-900/10 bg-forest-50/70 px-3.5 py-2 text-xs font-semibold text-forest-800">
                          <Icon name="gauge" className="h-4 w-4 text-forest-600" />
                          {t('stage.budget', { budget: budgetMb })}
                        </span>
                        <span className="inline-flex items-center gap-2 rounded-full border border-[#e8d7bd] bg-[#fbf5ea] px-3.5 py-2 text-xs font-semibold text-[#6b4513]">
                          <Icon name="eye-off" className="h-4 w-4" />
                          {t('results.measurement.localBadge')}
                        </span>
                      </div>

                      <div className="mt-7 flex flex-col gap-3 border-t border-forest-900/[0.08] pt-6 sm:flex-row sm:items-center">
                        <button type="button" onClick={runLocalTest} disabled={busy} className="btn btn-primary px-5 disabled:opacity-60">
                          <Icon name="play" className="h-4 w-4" />
                          {notice ? t('stage.tryAgain') : t('stage.runLocal')}
                        </button>
                        <button type="button" onClick={runAnalysis} disabled={busy} className="btn btn-quiet px-4 disabled:opacity-60">
                          {analyzing ? t('stage.analyzing') : notice ? t('stage.continueGuidance') : t('stage.skipLocal')}
                          <Icon name="arrow-right" className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-900 text-signal">
                        <Icon name="list" className="h-5 w-5" />
                      </span>
                      <h2 className="mt-4 text-xl font-bold tracking-[-0.02em] text-forest-950">{t('home.honesty.can3')}</h2>
                      <p className="mt-2 text-sm leading-6 text-forest-900/60">{t('home.steps.4.body')}</p>
                      <button type="button" onClick={runAnalysis} disabled={analyzing || busy} className="btn btn-primary mt-6 px-5 disabled:opacity-60">
                        {analyzing ? (
                          <>
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" aria-hidden="true" />
                            {t('stage.analyzing')}
                          </>
                        ) : (
                          <>
                            {t('stage.getGuidance')}
                            <Icon name="arrow-right" className="h-4 w-4" />
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}

              {actionError ? (
                <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-2xl border border-[#edc9c4] bg-[#fdf2f0] px-4 py-3 text-sm leading-6 text-[#7a2e27]">
                  <Icon name="warn" className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              ) : null}
            </div>

            {showActions && notice ? (
              <p className="px-1 text-xs leading-5 text-forest-900/50">{t('stage.localBody', { budget: budgetMb })}</p>
            ) : null}
          </div>

          {/* ---------------------------------------------------------- Summary */}
          <aside className="rounded-[1.6rem] border border-forest-900/[0.08] bg-white p-5 shadow-[0_24px_50px_-44px_rgba(8,31,23,0.35)] lg:sticky lg:top-24" aria-label={t('stage.summaryTitle')}>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-forest-900/45">{t('stage.summaryTitle')}</p>
            <dl className="mt-4 space-y-3">
              {summaryRows.map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-4 border-b border-forest-900/[0.06] pb-3 last:border-b-0 last:pb-0">
                  <dt className="shrink-0 text-xs font-semibold text-forest-900/50">{row.label}</dt>
                  <dd className="min-w-0 break-words text-right text-xs font-bold leading-5 text-forest-950">{row.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-forest-50/70 px-3 py-2.5 text-[0.7rem] leading-5 text-forest-900/60">
              <Icon name="info" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-600" />
              {t('stage.editNote')}
            </p>
          </aside>
        </div>
      </section>
    </>
  );
}

function PageHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <section className="relative isolate overflow-hidden border-b border-forest-900/[0.07] bg-[#fbfaf6]">
      <div className="pointer-events-none absolute -right-28 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle,rgba(200,241,105,0.32),transparent_65%)]" aria-hidden="true" />
      <div className="mx-auto max-w-5xl px-5 pb-8 pt-9 sm:px-8 sm:pb-10 sm:pt-12">
        <p className="section-eyebrow">{eyebrow}</p>
        <h1 className="mt-3 max-w-2xl font-display text-3xl font-medium leading-[1.08] tracking-[-0.03em] text-forest-950 sm:text-4xl lg:text-[2.9rem]">{title}</h1>
      </div>
    </section>
  );
}

export default TestPage;
