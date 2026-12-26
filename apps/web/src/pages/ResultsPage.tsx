import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { money, type Locale } from '@netfix/shared';
import type { FindingStatus, RuleFinding } from '@netfix/rules';
import { ApiError, getReport, type MeasurementRecord, type Report, type ReportResponse } from '../api';
import { useI18n } from '../i18n/translate';
import { Link, useRouter } from '../router';
import { clearStoredSession, loadStoredSession } from '../storage';
import { Icon, type IconName } from '../components/Icons';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'notFound' }
  | { kind: 'error' }
  | { kind: 'ready'; report: Report };

const STATUS_STYLE: Record<FindingStatus, { icon: IconName; chip: string; tile: string }> = {
  possible_issue: { icon: 'warn', chip: 'border-[#edc9c4] bg-[#fdf2f0] text-[#7a2e27]', tile: 'bg-[#fbe3df] text-[#8f352d]' },
  insufficient_evidence: { icon: 'info', chip: 'border-[#e8d7bd] bg-[#fbf5ea] text-[#6b4513]', tile: 'bg-[#f9e8c9] text-[#6b4513]' },
  healthy_for_tested_metrics: { icon: 'check', chip: 'border-forest-200 bg-forest-50 text-forest-800', tile: 'bg-forest-700 text-white' },
  guidance: { icon: 'list', chip: 'border-forest-200 bg-forest-50 text-forest-800', tile: 'bg-forest-100 text-forest-800' },
  external_possible: { icon: 'globe', chip: 'border-[#e8d7bd] bg-[#fbf5ea] text-[#6b4513]', tile: 'bg-[#f9e8c9] text-[#6b4513]' },
};

function formatDateTime(iso: string, locale: Locale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(locale === 'ms' ? 'ms-MY' : 'en-MY', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return iso;
  }
}

function mb(bytes: number): string {
  return (bytes / 1_000_000).toFixed(2);
}

function ResultsTop({
  title,
  summary,
  meta,
  actions,
}: {
  title: string;
  summary?: string;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <section className="relative isolate overflow-hidden border-b border-forest-900/[0.07] bg-[#fbfaf6]">
      <div className="pointer-events-none absolute -right-32 -top-44 -z-10 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(circle,rgba(200,241,105,0.34),transparent_65%)]" aria-hidden="true" />
      <div className="pointer-events-none absolute -left-20 bottom-0 -z-10 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(20,92,67,0.09),transparent_65%)]" aria-hidden="true" />
      <div className="mx-auto max-w-5xl px-5 pb-8 pt-9 sm:px-8 sm:pb-10 sm:pt-12">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="section-eyebrow">{t('results.eyebrow')}</p>
            <h1 className="mt-3 max-w-3xl font-display text-3xl font-medium leading-[1.08] tracking-[-0.03em] text-forest-950 sm:text-4xl lg:text-[2.85rem]">{title}</h1>
            {summary ? <p className="mt-4 max-w-3xl text-[0.95rem] leading-7 text-forest-900/65">{summary}</p> : null}
            {meta ? <div className="mt-5 flex flex-wrap items-center gap-2">{meta}</div> : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap gap-2 print:hidden">{actions}</div> : null}
        </div>
      </div>
    </section>
  );
}

function MetaChip({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-forest-900/10 bg-white/70 px-3 py-1.5 text-[0.7rem] font-semibold text-forest-900/65">
      <Icon name={icon} className="h-3.5 w-3.5 text-forest-600" />
      {children}
    </span>
  );
}

function evidenceLabel(raw: string, t: (key: string, vars?: Record<string, string | number>) => string): string {
  if (raw === 'measurement:none') return t('evidence.measurement.none');
  const missing = raw.endsWith(':missing');
  const base = missing ? raw.slice(0, -':missing'.length) : raw;
  const key = `evidence.${base}`;
  const translated = t(key);
  const label = translated === key ? base.replaceAll('.', ' · ') : translated;
  return missing ? t('evidence.missingSuffix', { label }) : label;
}

function FindingCard({ finding, index }: { finding: RuleFinding; index: number }) {
  const { t } = useI18n();
  const style = STATUS_STYLE[finding.status];
  const confidenceLabel = t(`confidence.${finding.confidence}`);
  return (
    <article className="relative py-6 first:pt-0 last:pb-0">
      <div className="flex items-start gap-4">
        <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${style.tile}`}>
          <Icon name={style.icon} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-base italic text-forest-900/30">{String(index + 1).padStart(2, '0')}</span>
            <h3 className="min-w-0 flex-1 text-base font-bold leading-6 tracking-[-0.015em] text-forest-950 sm:text-[1.05rem]">{t(finding.titleKey)}</h3>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.68rem] font-bold ${style.chip}`}>
              <Icon name={style.icon} className="h-3 w-3" />
              {t(`status.${finding.status}`)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-forest-900/10 bg-white px-2.5 py-1 text-[0.68rem] font-semibold text-forest-900/60">
              {t('results.findings.confidence', { value: confidenceLabel })}
            </span>
          </div>
          <p className="mt-3 text-[0.92rem] leading-7 text-forest-900/72">{t(finding.explanationKey)}</p>
          {finding.evidence.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[0.68rem] font-bold uppercase tracking-[0.12em] text-forest-900/40">{t('results.findings.evidence')}</span>
              {finding.evidence.map((item) => (
                <span key={item} className="rounded-lg bg-forest-900/[0.045] px-2.5 py-1 text-[0.7rem] font-medium text-forest-900/65">
                  {evidenceLabel(item, t)}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function MeasurementCard({ measurement, locale }: { measurement: MeasurementRecord; locale: Locale }) {
  const { t } = useI18n();
  const m = measurement.metrics;
  const isLocal = measurement.scope === 'local-development';
  const used = measurement.bytesDownloaded + measurement.bytesUploaded;
  const qualityLabel = measurement.quality.complete
    ? t('results.measurement.complete')
    : measurement.quality.cancelled
      ? t('results.measurement.cancelled')
      : measurement.quality.timedOut
        ? t('results.measurement.timedOut')
        : t('results.measurement.incomplete');

  const metrics: { icon: IconName; label: string; value: string }[] = [
    {
      icon: 'download',
      label: t('results.measurement.download'),
      value: m.downloadMbps !== null ? `${m.downloadMbps.toFixed(2)} Mbps` : t('results.measurement.noValue'),
    },
    {
      icon: 'upload',
      label: t('results.measurement.upload'),
      value: m.uploadMbps !== null ? `${m.uploadMbps.toFixed(2)} Mbps` : t('results.measurement.noValue'),
    },
    {
      icon: 'clock',
      label: t('results.measurement.rtt'),
      value: m.httpRttMs !== null ? `${m.httpRttMs.toFixed(2)} ms` : t('results.measurement.noValue'),
    },
    {
      icon: 'signal',
      label: t('results.measurement.variation'),
      value: m.httpVariationMs !== null ? `${m.httpVariationMs.toFixed(2)} ms` : t('results.measurement.noValue'),
    },
  ];

  return (
    <section className="rounded-[1.9rem] border border-forest-900/[0.08] bg-white p-5 shadow-[0_30px_60px_-50px_rgba(8,31,23,0.35)] sm:p-8" aria-labelledby="measurement-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.17em] text-forest-600">{t('results.findings.evidence')}</p>
          <h2 id="measurement-heading" className="mt-1.5 text-xl font-bold tracking-[-0.02em] text-forest-950">
            {t('results.measurement.title')}
          </h2>
        </div>
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold ${
            isLocal ? 'border-[#e8d7bd] bg-[#fbf5ea] text-[#6b4513]' : 'border-forest-200 bg-forest-50 text-forest-800'
          }`}
        >
          <Icon name={isLocal ? 'eye-off' : 'shield'} className="h-4 w-4" />
          {isLocal ? t('results.measurement.localBadge') : t('results.measurement.scope.internet')}
        </span>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="rounded-2xl border border-forest-900/[0.07] bg-forest-50/55 p-4">
            <dt className="flex items-center gap-2 text-[0.7rem] font-semibold leading-4 text-forest-900/55">
              <Icon name={metric.icon} className="h-4 w-4 shrink-0 text-forest-600" />
              {metric.label}
            </dt>
            <dd className="mt-2.5 break-words text-lg font-extrabold tracking-[-0.02em] text-forest-950 sm:text-xl">{metric.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 grid gap-4 border-t border-forest-900/[0.07] pt-5 sm:grid-cols-2">
        <div>
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.12em] text-forest-900/40">{t('results.measurement.provenance')}</p>
          <p className="mt-1.5 text-sm font-semibold leading-6 text-forest-950">{t(`results.measurement.provenance.${measurement.provenance}`)}</p>
        </div>
        <div>
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.12em] text-forest-900/40">{t('results.measurement.dataUsed')}</p>
          <p className="mt-1.5 text-sm font-semibold leading-6 text-forest-950">
            {t('results.measurement.dataUsedValue', { used: mb(used), budget: mb(measurement.budgetBytes) })}
          </p>
        </div>
      </div>

      {isLocal ? (
        <p className="mt-5 flex items-start gap-2.5 rounded-2xl border border-[#e8d7bd] bg-[#fbf5ea] px-4 py-3 text-xs leading-5 text-[#5d451f]">
          <Icon name="warn" className="mt-0.5 h-4 w-4 shrink-0" />
          {t('results.measurement.localNote')}
        </p>
      ) : null}

      <details className="group mt-5 rounded-2xl border border-forest-900/[0.08] bg-[#fdfdfb] px-4 py-3">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-xs font-bold text-forest-900/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-600 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <Icon name="info" className="h-4 w-4 text-forest-600" />
            {t('results.measurement.flags')}
            <span className="rounded-full bg-forest-900/[0.055] px-2 py-0.5 text-[0.65rem] font-bold text-forest-900/55">{qualityLabel}</span>
          </span>
          <Icon name="arrow-right" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90" />
        </summary>
        <div className="mt-4 space-y-2 border-t border-forest-900/[0.07] pt-3 text-xs leading-5 text-forest-900/60">
          <p>{t('results.measurement.methodLine', { method: measurement.method, version: measurement.adapterVersion })}</p>
          <p>
            {t('results.measurement.samples', {
              download: m.downloadSampleCount,
              upload: m.uploadSampleCount,
              rtt: m.idleRttSampleCount,
            })}
          </p>
          <p>
            {t('results.measurement.loadedRtt')}: {m.loadedRttMs !== null && m.loadedRttMs !== undefined ? `${m.loadedRttMs.toFixed(2)} ms` : t('results.measurement.noValue')}
          </p>
          {measurement.quality.throughputConfidence ? (
            <p>
              {t('results.measurement.confidence', {
                value: t(`confidence.${measurement.quality.throughputConfidence}`),
              })}
            </p>
          ) : null}
          <p>{t('results.measurement.received', { time: formatDateTime(measurement.receivedAt, locale) })}</p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {measurement.quality.flags.map((flag) => (
              <code key={flag} className="rounded-md bg-forest-900/[0.055] px-2 py-1 font-mono text-[0.68rem] text-forest-900/65">
                {flag}
              </code>
            ))}
          </div>
        </div>
      </details>
    </section>
  );
}

function ResultsPage() {
  const { locale, t } = useI18n();
  const { navigate } = useRouter();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const current = loadStoredSession();
    if (!current) {
      setState({ kind: 'notFound' });
      return;
    }
    let cancelled = false;
    setState({ kind: 'loading' });
    getReport(current.id, current.token)
      .then((response: ReportResponse) => {
        if (!cancelled) setState({ kind: 'ready', report: response.report });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError) {
          if (error.code === 'analysis_not_run') {
            navigate('/diagnose/test', { replace: true });
            return;
          }
          if (error.status === 404) {
            clearStoredSession();
            setState({ kind: 'notFound' });
            return;
          }
        }
        setState({ kind: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [navigate, reloadKey]);

  const startNewCheck = useCallback(() => {
    clearStoredSession();
    navigate('/diagnose');
  }, [navigate]);

  if (state.kind === 'loading') {
    return (
      <>
        <ResultsTop title={t('results.loading')} />
        <section className="bg-cream pb-24 pt-8">
          <div className="mx-auto max-w-5xl px-5 sm:px-8">
            <div className="flex min-h-[16rem] items-center justify-center rounded-[1.9rem] border border-forest-900/[0.08] bg-white">
              <span className="h-8 w-8 animate-spin rounded-full border-2 border-forest-700/20 border-t-forest-700 motion-reduce:animate-none" aria-hidden="true" />
              <span className="sr-only" role="status">{t('results.loading')}</span>
            </div>
          </div>
        </section>
      </>
    );
  }

  if (state.kind === 'notFound') {
    return (
      <>
        <ResultsTop title={t('results.eyebrow')} />
        <section className="bg-cream pb-24 pt-8">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <div className="rounded-[1.9rem] border border-forest-900/[0.08] bg-white p-7 text-center sm:p-10" role="alert">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-forest-50 text-forest-700">
                <Icon name="clock" className="h-6 w-6" />
              </span>
              <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-forest-900/65">{t('results.notFound')}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button type="button" onClick={startNewCheck} className="btn btn-primary px-5">
                  {t('home.cta')}
                  <Icon name="arrow-right" className="h-4 w-4" />
                </button>
                <Link to="/" className="btn btn-outline px-5">
                  {t('results.actions.home')}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </>
    );
  }

  if (state.kind === 'error') {
    return (
      <>
        <ResultsTop title={t('results.loadError')} />
        <section className="bg-cream pb-24 pt-8">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <div className="rounded-[1.9rem] border border-forest-900/[0.08] bg-white p-7 text-center sm:p-10" role="alert">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fbf0d8] text-[#7a4a12]">
                <Icon name="warn" className="h-6 w-6" />
              </span>
              <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-forest-900/65">{t('results.loadError')}</p>
              <button type="button" onClick={() => setReloadKey((value) => value + 1)} className="btn btn-primary mt-6 px-5">
                <Icon name="refresh" className="h-4 w-4" />
                {t('common.retry')}
              </button>
            </div>
          </div>
        </section>
      </>
    );
  }

  const { report } = state;
  const { diagnosis } = report;
  const outcome = report.outcome;
  const paymentReasons = diagnosis.paymentEligibility.reasons.map((reason) => {
    const key = `eligibility.${reason}`;
    const translated = t(key);
    return translated === key ? reason : translated;
  });

  return (
    <>
      <ResultsTop
        title={t(`results.title.${outcome}`)}
        summary={t(`result.summary.${outcome}`)}
        meta={
          <>
            <MetaChip icon="clock">{t('results.generated', { time: formatDateTime(report.generatedAt, locale) })}</MetaChip>
            <MetaChip icon="chip">{t('results.rulesVersion', { version: report.rulesVersion })}</MetaChip>
            <MetaChip icon="lock">{t('results.anonymous')}</MetaChip>
          </>
        }
        actions={
          <>
            <button type="button" onClick={() => window.print()} className="btn btn-outline min-h-10 px-4 text-xs">
              <Icon name="print" className="h-4 w-4" />
              {t('results.actions.print')}
            </button>
            <button type="button" onClick={startNewCheck} className="btn btn-primary min-h-10 px-4 text-xs">
              <Icon name="refresh" className="h-4 w-4" />
              {t('results.actions.newCheck')}
            </button>
          </>
        }
      />

      <section className="bg-cream pb-20 pt-6 sm:pb-24 sm:pt-8">
        <div className="mx-auto max-w-5xl space-y-5 px-5 sm:px-8">
          {report.measurement ? <MeasurementCard measurement={report.measurement} locale={locale} /> : null}

          {/* --------------------------------------------------------- Findings */}
          <section className="rounded-[1.9rem] border border-forest-900/[0.08] bg-white p-5 shadow-[0_30px_60px_-50px_rgba(8,31,23,0.35)] sm:p-8" aria-labelledby="findings-heading">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.17em] text-forest-600">{t('results.eyebrow')}</p>
                <h2 id="findings-heading" className="mt-1.5 text-xl font-bold tracking-[-0.02em] text-forest-950">
                  {t('results.findings.title')}
                </h2>
              </div>
              <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-forest-900/[0.055] px-2.5 text-xs font-extrabold text-forest-800">
                {diagnosis.findings.length}
              </span>
            </div>

            <div className="mt-6 divide-y divide-forest-900/[0.075]">
              {diagnosis.findings.map((finding, index) => (
                <FindingCard key={finding.ruleId} finding={finding} index={index} />
              ))}
            </div>
          </section>

          {diagnosis.nextTests.length > 0 ? (
            <section className="rounded-[1.9rem] border border-forest-900/[0.08] bg-white p-5 shadow-[0_30px_60px_-50px_rgba(8,31,23,0.35)] sm:p-8" aria-labelledby="next-heading">
              <h2 id="next-heading" className="text-xl font-bold tracking-[-0.02em] text-forest-950">
                {t('results.next.title')}
              </h2>
              <ol className="mt-5 grid gap-3 sm:grid-cols-2">
                {diagnosis.nextTests.map((testKey, index) => {
                  const key = `nextTest.${testKey}`;
                  const label = t(key);
                  return (
                    <li key={testKey} className="flex items-start gap-3 rounded-2xl border border-forest-900/[0.07] bg-forest-50/45 p-4">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest-900 text-[0.68rem] font-extrabold text-signal">
                        {index + 1}
                      </span>
                      <span className="text-[0.9rem] font-medium leading-6 text-forest-950">{label === key ? testKey : label}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : null}

          {/* ------------------------------------------------------ Limitations */}
          {diagnosis.limitations.length > 0 ? (
            <section className="rounded-[1.9rem] border border-forest-900/[0.08] bg-[#fdfdfb] p-5 sm:p-8" aria-labelledby="limitations-heading">
              <div className="flex items-start gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-forest-900/[0.055] text-forest-800">
                  <Icon name="eye-off" className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 id="limitations-heading" className="text-base font-bold tracking-[-0.01em] text-forest-950">
                    {t('results.limitations.title')}
                  </h2>
                  <ul className="mt-3 space-y-2.5">
                    {diagnosis.limitations.map((limitKey) => (
                      <li key={limitKey} className="flex items-start gap-2.5 text-sm leading-6 text-forest-900/65">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-forest-600/70" aria-hidden="true" />
                        {t(limitKey)}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          ) : null}

          {/* ---------------------------------------------------------- Payment */}
          <section className="relative isolate overflow-hidden rounded-[1.9rem] bg-forest-900 p-6 text-white sm:p-8" aria-labelledby="payment-heading">
            <div className="pointer-events-none absolute -right-24 -top-28 -z-10 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(200,241,105,0.22),transparent_65%)]" aria-hidden="true" />
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-signal text-forest-950">
                  <Icon name="lock" className="h-5 w-5" />
                </span>
                <h2 id="payment-heading" className="text-xl font-bold tracking-[-0.02em] text-white">
                  {t('results.payment.title')}
                </h2>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#f2c879]/35 bg-[#f2c879]/15 px-3.5 py-2 text-xs font-bold text-[#f9dfad]">
                <Icon name="lock" className="h-4 w-4" />
                {t('results.payment.closed')}
              </span>
            </div>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-forest-50/80">{t('results.payment.body')}</p>

            <div className="mt-6 rounded-2xl border border-white/12 bg-white/[0.045] p-4 sm:p-5">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.15em] text-forest-100/50">{t('results.payment.reasonsTitle')}</p>
              <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {paymentReasons.map((reason, index) => (
                  <li key={`${index}-${reason}`} className="flex items-start gap-2.5 text-[0.82rem] leading-6 text-forest-50/80">
                    <span className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/10 text-forest-100/70">
                      <Icon name="check" className="h-2.5 w-2.5" />
                    </span>
                    {reason}
                  </li>
                ))}
              </ul>
            </div>

            <p className="mt-5 flex items-start gap-2.5 rounded-2xl border border-signal/25 bg-signal/[0.08] px-4 py-3 text-[0.85rem] leading-6 text-signal">
              <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
              {t('results.payment.futurePrice', { price: money(diagnosis.priceSen) })}
            </p>
          </section>

          <p className="px-2 text-center text-xs leading-6 text-forest-900/45">{t('results.footerNote')}</p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2 print:hidden">
            <button type="button" onClick={startNewCheck} className="btn btn-primary px-5">
              <Icon name="refresh" className="h-4 w-4" />
              {t('results.actions.newCheck')}
            </button>
            <button type="button" onClick={() => window.print()} className="btn btn-outline px-5">
              <Icon name="print" className="h-4 w-4" />
              {t('results.actions.print')}
            </button>
            <Link to="/" className="btn btn-quiet px-5">
              {t('results.actions.home')}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

export default ResultsPage;
