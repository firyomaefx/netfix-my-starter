import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CONSENT_VERSION,
  LIMITS,
  PRODUCTS,
  PRODUCT_IDS,
  SYMPTOMS,
  type Locale,
  type ProductId,
  type Symptom,
} from '@netfix/shared';
import {
  ApiError,
  createSession,
  getNetworkContext,
  getProviders,
  identifyDevice,
  searchDevices,
  type DeviceCatalogEntry,
  type NetworkContextResponse,
  type ProviderCatalogEntry,
} from '../api';
import { DEVICE_IMAGE_LIMITS, preprocessDeviceImage } from '@netfix/measurement';
import { useI18n } from '../i18n/translate';
import { Link, useRouter } from '../router';
import { saveStoredSession } from '../storage';
import { Icon, type IconName } from '../components/Icons';

const STEP_KEYS = ['wizard.step.type', 'wizard.step.provider', 'wizard.step.device', 'wizard.step.consent'] as const;
const TOTAL_STEPS = STEP_KEYS.length;

const PRODUCT_ICONS: Record<ProductId, IconName> = {
  mobile: 'smartphone',
  home_wifi: 'wifi',
  mobile_broadband: 'router',
};

const PRODUCT_TILE: Record<ProductId, string> = {
  mobile: 'bg-[#e3eefc] text-[#194a7a]',
  home_wifi: 'bg-[#e4f5c4] text-forest-900',
  mobile_broadband: 'bg-[#fdebd2] text-[#7a4a12]',
};

const SYMPTOM_ICONS: Record<Symptom, IconName> = {
  slow: 'download',
  lag: 'gauge',
  drops: 'signal',
  coverage: 'home',
  check: 'shield',
};

function initialProduct(search: string): ProductId | null {
  const candidate = new URLSearchParams(search).get('product');
  return candidate && (PRODUCT_IDS as readonly string[]).includes(candidate) ? (candidate as ProductId) : null;
}

function DiagnosePage() {
  const { locale, t } = useI18n();
  const { search, navigate } = useRouter();

  const [step, setStep] = useState(0);
  const [product, setProduct] = useState<ProductId | null>(() => initialProduct(search));
  const [symptom, setSymptom] = useState<Symptom | null>(null);

  const [providerName, setProviderName] = useState('');
  const [providerConfirmed, setProviderConfirmed] = useState(false);
  const [suggestionApplied, setSuggestionApplied] = useState(false);
  const [planInput, setPlanInput] = useState('');

  const [networkContext, setNetworkContext] = useState<NetworkContextResponse | null>(null);
  const [networkLoading, setNetworkLoading] = useState(false);
  const [networkFailed, setNetworkFailed] = useState(false);
  const [providers, setProviders] = useState<ProviderCatalogEntry[]>([]);
  const [providersLoading, setProvidersLoading] = useState(false);
  const [providersFailed, setProvidersFailed] = useState(false);

  const [deviceModel, setDeviceModel] = useState('');
  const [deviceFirmware, setDeviceFirmware] = useState('');
  const [identifyMethod, setIdentifyMethod] = useState<'manual' | 'catalog_search'>('manual');
  const [deviceQuery, setDeviceQuery] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoStatus, setPhotoStatus] = useState<'idle' | 'processing' | 'ready' | 'failed'>('idle');
  const [deviceResults, setDeviceResults] = useState<DeviceCatalogEntry[]>([]);
  const [deviceSearching, setDeviceSearching] = useState(false);
  const [deviceSearchFailed, setDeviceSearchFailed] = useState(false);
  const [pickedDeviceId, setPickedDeviceId] = useState<string | null>(null);

  const [consentChecked, setConsentChecked] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const lastFocusedStep = useRef(step);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Move focus to the step heading when the step changes, so keyboard and screen-reader
  // users start at the new question instead of the old footer button.
  useEffect(() => {
    if (lastFocusedStep.current !== step) {
      lastFocusedStep.current = step;
      headingRef.current?.focus({ preventScroll: false });
    }
  }, [step]);

  // Provider step: fetch the probable network context and the unverified provider seed list.
  useEffect(() => {
    if (step !== 1) return;
    let cancelled = false;
    setNetworkLoading(true);
    setNetworkFailed(false);
    getNetworkContext()
      .then((context) => {
        if (!cancelled) setNetworkContext(context);
      })
      .catch(() => {
        if (!cancelled) {
          setNetworkContext(null);
          setNetworkFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) setNetworkLoading(false);
      });

    setProvidersLoading(true);
    setProvidersFailed(false);
    getProviders()
      .then((list) => {
        if (!cancelled) setProviders(list);
      })
      .catch(() => {
        if (!cancelled) {
          setProviders([]);
          setProvidersFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) setProvidersLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [step]);

  // Device step: debounced, cancellable catalog search. The customer can always type a model.
  useEffect(() => {
    if (step !== 2) return;
    const q = deviceQuery.trim();
    if (q.length < 2) {
      setDeviceResults([]);
      setDeviceSearching(false);
      setDeviceSearchFailed(false);
      return;
    }
    const controller = new AbortController();
    setDeviceSearching(true);
    setDeviceSearchFailed(false);
    const timer = window.setTimeout(() => {
      searchDevices(q, controller.signal)
        .then((results) => {
          if (controller.signal.aborted) return;
          setDeviceResults(results);
          setDeviceSearching(false);
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setDeviceResults([]);
          setDeviceSearchFailed(true);
          setDeviceSearching(false);
        });
    }, 280);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [deviceQuery, step]);

  const suggestedName = networkContext?.source === 'estimated_from_edge' ? networkContext.estimated?.providerName ?? null : null;
  const estimated = networkContext?.source === 'estimated_from_edge' ? networkContext.estimated : null;
  const trimmedProvider = providerName.trim();
  const planValue = planInput.trim();
  const parsedPlan = planValue === '' ? null : Number(planValue);

  function clearErrors() {
    setStepError(null);
    setSubmitError(null);
  }

  function goNext() {
    clearErrors();
    if (step === 0) {
      if (!product) {
        setStepError(t('wizard.error.chooseProduct'));
        return;
      }
      if (!symptom) {
        setStepError(t('wizard.error.chooseSymptom'));
        return;
      }
      setStep(1);
      return;
    }
    if (step === 1) {
      if (trimmedProvider !== '' && !providerConfirmed) {
        setStepError(t('wizard.provider.confirmError'));
        return;
      }
      if (planValue !== '') {
        if (!Number.isFinite(parsedPlan) || parsedPlan === null || parsedPlan < 1 || parsedPlan > LIMITS.maxPlanMbps) {
          setStepError(t('wizard.provider.planError'));
          return;
        }
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (deviceModel.trim() === '' && deviceFirmware.trim() !== '') {
        setDeviceFirmware('');
      }
      setStep(3);
    }
  }

  function goBack() {
    clearErrors();
    if (step > 0) setStep(step - 1);
  }

  function useSuggestion() {
    if (!suggestedName) return;
    setProviderName(suggestedName);
    setProviderConfirmed(false);
    setSuggestionApplied(true);
    clearErrors();
  }

  function chooseProvider(name: string) {
    setProviderName(name);
    setProviderConfirmed(false);
    setSuggestionApplied(false);
    clearErrors();
  }

  function selectDevice(entry: DeviceCatalogEntry) {
    setDeviceModel(`${entry.brand} ${entry.model}`.replace(/\s+/g, ' ').trim());
    setIdentifyMethod('catalog_search');
    setPickedDeviceId(entry.id);
    clearErrors();
  }

  async function handleDevicePhoto(file: File | undefined) {
    if (!file) return;
    setPhotoError(null);
    setPhotoStatus('processing');
    if (file.size > DEVICE_IMAGE_LIMITS.maxInputBytes) {
      setPhotoStatus('failed');
      setPhotoError(t('wizard.device.photoTooLarge'));
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoStatus('failed');
      setPhotoError(t('wizard.device.photoUnsupported'));
      return;
    }
    const result = await preprocessDeviceImage(file);
    if (!result.ok) {
      setPhotoStatus('failed');
      setPhotoError(t('wizard.device.photoProcessFailed'));
      return;
    }
    const previous = photoPreview;
    if (previous) URL.revokeObjectURL(previous);
    const preview = URL.createObjectURL(result.blob);
    setPhotoPreview(preview);
    setPhotoStatus('ready');
  }

  function skipDevice() {
    clearErrors();
    setDeviceModel('');
    setDeviceFirmware('');
    setIdentifyMethod('manual');
    setPickedDeviceId(null);
    setStep(3);
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    clearErrors();
    if (!product || !symptom || !consentChecked) return;

    const providerPayload =
      trimmedProvider === ''
        ? { name: '', source: 'none' as const }
        : { name: trimmedProvider, source: 'user_confirmed' as const };
    const model = deviceModel.trim();
    const firmware = model === '' ? '' : deviceFirmware.trim();
    const devicePayload =
      model === ''
        ? { model: '', firmwareOrOs: '', source: 'unknown' as const }
        : { model, firmwareOrOs: firmware, source: 'self_reported' as const };

    const plan = planValue === '' || parsedPlan === null || !Number.isFinite(parsedPlan) ? null : parsedPlan;

    setSubmitting(true);
    try {
      const created = await createSession({
        locale: locale as Locale,
        product,
        symptom,
        provider: providerPayload,
        planMbps: plan,
        device: devicePayload,
        consent: { accepted: true, version: CONSENT_VERSION },
      });
      saveStoredSession({ id: created.session.id, token: created.token });

      // Record how the model was confirmed when the customer supplied one. The session already
      // exists at this point; an identify failure must not block the free check.
      if (devicePayload.source === 'self_reported') {
        try {
          await identifyDevice(created.session.id, created.token, {
            method: identifyMethod,
            model: devicePayload.model,
            firmwareOrOs: devicePayload.firmwareOrOs,
            confirmedByUser: true,
          });
        } catch {
          // The session still holds the user-confirmed model and firmware from creation.
        }
      }
      navigate('/diagnose/test');
    } catch (error) {
      if (error instanceof ApiError) {
        setSubmitError(error.code === 'network_error' ? t('common.networkError') : `${t('wizard.error.create')} ${t('error.code', { code: error.code })}`);
      } else {
        setSubmitError(t('wizard.error.create'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  const summaryProvider = trimmedProvider === ''
    ? '—'
    : providerConfirmed
      ? trimmedProvider
      : `${trimmedProvider} · ${t('stage.value.estimatedNotConfirmed')}`;
  const summaryPlan = planValue !== '' && parsedPlan !== null && Number.isFinite(parsedPlan) ? t('stage.value.planMbps', { value: parsedPlan }) : '—';
  const summaryRows: { label: string; value: string }[] = [
    { label: t('stage.row.connection'), value: product ? t(PRODUCTS[product].nameKey) : '—' },
    { label: t('stage.row.symptom'), value: symptom ? t(`symptom.${symptom}`) : '—' },
    { label: t('stage.row.provider'), value: summaryProvider },
    { label: t('stage.row.plan'), value: summaryPlan },
    { label: t('stage.row.device'), value: deviceModel.trim() || '—' },
    { label: t('stage.row.firmware'), value: deviceModel.trim() && deviceFirmware.trim() ? deviceFirmware.trim() : '—' },
  ];

  return (
    <>
      {/* ------------------------------------------------------------ Page heading */}
      <section className="relative isolate overflow-hidden border-b border-forest-900/[0.07] bg-[#fbfaf6]">
        <div className="pointer-events-none absolute -right-32 -top-44 -z-10 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(circle,rgba(200,241,105,0.35),transparent_65%)]" aria-hidden="true" />
        <div className="pointer-events-none absolute -left-24 top-10 -z-10 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(20,92,67,0.1),transparent_65%)]" aria-hidden="true" />
        <div className="mx-auto max-w-6xl px-5 pb-8 pt-9 sm:px-8 sm:pb-10 sm:pt-12 lg:px-10">
          <p className="section-eyebrow">{t('wizard.eyebrow')}</p>
          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <h1 className="font-display text-3xl font-medium leading-[1.08] tracking-[-0.03em] text-forest-950 sm:text-4xl lg:text-[2.9rem]">
              {t('wizard.title')}
            </h1>
            <p className="shrink-0 text-sm font-semibold text-forest-900/55">{t('wizard.stepOf', { current: step + 1, total: TOTAL_STEPS })}</p>
          </div>

          <ol className="mt-8 grid grid-cols-4 gap-2 sm:gap-3" aria-label={t('wizard.progressLabel')}>
            {STEP_KEYS.map((key, index) => {
              const state = index < step ? 'done' : index === step ? 'current' : 'upcoming';
              return (
                <li key={key} className="flex flex-col gap-2" aria-current={state === 'current' ? 'step' : undefined}>
                  <span
                    className={`h-1.5 rounded-full transition-colors duration-300 ${
                      state === 'upcoming' ? 'bg-forest-900/10' : state === 'current' ? 'bg-forest-700' : 'bg-signal-strong'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="flex items-center gap-1.5">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[0.65rem] font-extrabold ${
                        state === 'current'
                          ? 'bg-forest-800 text-white'
                          : state === 'done'
                            ? 'bg-signal text-forest-950'
                            : 'bg-forest-900/[0.07] text-forest-900/45'
                      }`}
                      aria-hidden="true"
                    >
                      {state === 'done' ? <Icon name="check" className="h-3 w-3" /> : index + 1}
                    </span>
                    <span
                      className={`text-[0.68rem] font-semibold leading-tight sm:text-xs ${
                        state === 'current' ? 'text-forest-950' : state === 'done' ? 'text-forest-800' : 'text-forest-900/40'
                      }`}
                    >
                      {t(key)}
                      {state === 'done' ? <span className="sr-only"> — {t('common.next')}</span> : null}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* --------------------------------------------------------------- Wizard body */}
      <section className="bg-cream pb-20 pt-8 sm:pb-24 sm:pt-10">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 sm:px-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8 lg:px-10 xl:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="rounded-[1.9rem] border border-forest-900/[0.08] bg-white p-5 shadow-[0_30px_60px_-48px_rgba(8,31,23,0.35)] sm:p-8 lg:p-9">
            <form onSubmit={handleCreate} noValidate>
              {/* ---------------------------------------------------------- Step 1 */}
              {step === 0 ? (
                <div>
                  <h2 id="wizard-step-title" ref={headingRef} tabIndex={-1} className="text-[1.35rem] font-bold tracking-[-0.025em] text-forest-950 outline-none sm:text-2xl">
                    {t('wizard.type.title')}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-forest-900/60">{t('wizard.type.freeNote')}</p>

                  <fieldset className="mt-7">
                    <legend className="sr-only">{t('wizard.type.title')}</legend>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {PRODUCT_IDS.map((id) => {
                        const definition = PRODUCTS[id];
                        const selected = product === id;
                        return (
                          <label key={id} className="block cursor-pointer rounded-2xl focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-forest-600">
                            <input
                              type="radio"
                              name="product"
                              value={id}
                              checked={selected}
                              onChange={() => {
                                setProduct(id);
                                clearErrors();
                              }}
                              className="peer sr-only"
                            />
                            <span
                              className={`flex h-full flex-col rounded-2xl border p-4 transition duration-200 ${
                                selected
                                  ? 'border-forest-700 bg-forest-50/80 shadow-[0_0_0_1px_#18513a]'
                                  : 'border-forest-900/10 bg-white hover:border-forest-900/25 hover:bg-forest-50/30'
                              }`}
                            >
                              <span className="flex items-center justify-between">
                                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${PRODUCT_TILE[id]}`}>
                                  <Icon name={PRODUCT_ICONS[id]} className="h-5 w-5" />
                                </span>
                                <span
                                  className={`flex h-5 w-5 items-center justify-center rounded-full border transition ${
                                    selected ? 'border-forest-700 bg-forest-700 text-white' : 'border-forest-900/20 bg-white text-transparent'
                                  }`}
                                  aria-hidden="true"
                                >
                                  <Icon name="check" className="h-3 w-3" />
                                </span>
                              </span>
                              <span className="mt-4 block text-base font-bold text-forest-950">{t(definition.nameKey)}</span>
                              <span className="mt-1 block text-xs leading-5 text-forest-900/58">{t(definition.shortNameKey)}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  <fieldset className="mt-8">
                    <legend className="text-sm font-bold text-forest-900">{t('wizard.type.symptomTitle')}</legend>
                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      {SYMPTOMS.map((id) => {
                        const selected = symptom === id;
                        return (
                          <label
                            key={id}
                            className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition duration-200 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-forest-600 ${
                              selected ? 'border-forest-700 bg-forest-50/80 shadow-[0_0_0_1px_#18513a]' : 'border-forest-900/10 bg-white hover:border-forest-900/25 hover:bg-forest-50/30'
                            }`}
                          >
                            <input
                              type="radio"
                              name="symptom"
                              value={id}
                              checked={selected}
                              onChange={() => {
                                setSymptom(id);
                                clearErrors();
                              }}
                              className="mt-0.5 h-4 w-4 shrink-0 accent-forest-700"
                            />
                            <span className="min-w-0">
                              <span className="flex items-center gap-2 text-[0.95rem] font-bold text-forest-950">
                                <Icon name={SYMPTOM_ICONS[id]} className="h-4 w-4 shrink-0 text-forest-600" />
                                {t(`symptom.${id}`)}
                              </span>
                              <span className="mt-1 block text-xs leading-5 text-forest-900/58">{t(`symptom.${id}.hint`)}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                </div>
              ) : null}

              {/* ---------------------------------------------------------- Step 2 */}
              {step === 1 ? (
                <div>
                  <h2 id="wizard-step-title" ref={headingRef} tabIndex={-1} className="text-[1.35rem] font-bold tracking-[-0.025em] text-forest-950 outline-none sm:text-2xl">
                    {t('wizard.provider.title')}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-forest-900/60">{t('wizard.provider.intro')}</p>

                  <div className="mt-6 rounded-2xl border border-forest-900/[0.09] bg-forest-50/60 p-4 sm:p-5">
                    <div className="flex items-start gap-3.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-forest-700 shadow-[0_1px_0_rgba(8,31,23,0.06)]">
                        <Icon name="signal" className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-[0.13em] text-forest-700">{t('wizard.provider.estimateTitle')}</p>
                        {networkLoading ? (
                          <p className="mt-2 flex items-center gap-2 text-sm text-forest-900/60">
                            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-forest-700/25 border-t-forest-700 motion-reduce:animate-none" aria-hidden="true" />
                            {t('common.loading')}
                          </p>
                        ) : networkFailed || networkContext?.source !== 'estimated_from_edge' || !estimated ? (
                          <p className="mt-2 text-sm leading-6 text-forest-900/70">{t('wizard.provider.estimateNone')}</p>
                        ) : suggestedName ? (
                          <p className="mt-2 text-sm leading-6 text-forest-900/70">
                            {t('wizard.provider.estimateBody', {
                              asn: estimated.asn ?? '—',
                              org: estimated.organization ?? '—',
                            })}
                          </p>
                        ) : (
                          <p className="mt-2 text-sm leading-6 text-forest-900/70">
                            {t('wizard.provider.estimateNoName', {
                              asn: estimated.asn ?? '—',
                              org: estimated.organization ?? '—',
                            })}
                          </p>
                        )}

                        {suggestedName && !networkLoading ? (
                          <div className="mt-3">
                            <button type="button" onClick={useSuggestion} className="btn btn-outline min-h-10 px-4 text-xs">
                              <Icon name="sparkle" className="h-4 w-4 text-forest-600" />
                              {t('wizard.provider.useSuggestion')}
                            </button>
                            {suggestionApplied ? (
                              <p className="mt-2.5 flex items-start gap-2 text-xs leading-5 text-forest-700" role="status">
                                <Icon name="info" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                {t('wizard.provider.suggestionApplied')}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="provider-name" className="field-label mb-0">
                        {t('wizard.provider.chooseLabel')}
                      </label>
                      {trimmedProvider !== '' ? (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.68rem] font-bold ${
                            providerConfirmed ? 'bg-forest-700 text-white' : 'bg-[#fbf0d8] text-[#6b4513]'
                          }`}
                        >
                          <Icon name={providerConfirmed ? 'check' : 'info'} className="h-3 w-3" />
                          {providerConfirmed
                            ? t('wizard.provider.chipConfirmed')
                            : suggestionApplied || trimmedProvider === suggestedName
                              ? t('wizard.provider.chipEstimated')
                              : t('wizard.provider.chipEntered')}
                        </span>
                      ) : null}
                    </div>
                    <input
                      id="provider-name"
                      name="provider"
                      type="text"
                      autoComplete="off"
                      maxLength={LIMITS.maxProviderLength}
                      className="input mt-1.5"
                      placeholder={t('wizard.provider.placeholder')}
                      value={providerName}
                      onChange={(event) => {
                        setProviderName(event.target.value);
                        setProviderConfirmed(false);
                        setSuggestionApplied(false);
                        clearErrors();
                      }}
                      aria-describedby="provider-hint"
                    />
                    <p id="provider-hint" className="mt-2 text-xs leading-5 text-forest-900/55">
                      {t('wizard.provider.hint')}
                    </p>

                    <label
                      className={`mt-4 flex items-start gap-3 rounded-2xl border p-3.5 transition ${
                        trimmedProvider === ''
                          ? 'cursor-not-allowed border-forest-900/[0.07] bg-forest-900/[0.025] opacity-60'
                          : 'cursor-pointer border-forest-900/12 bg-white hover:bg-forest-50/50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-forest-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 shrink-0 accent-forest-700"
                        checked={providerConfirmed}
                        disabled={trimmedProvider === ''}
                        onChange={(event) => {
                          setProviderConfirmed(event.target.checked);
                          clearErrors();
                        }}
                      />
                      <span className="text-sm font-semibold leading-5 text-forest-950">{t('wizard.provider.confirmLabel')}</span>
                    </label>
                  </div>

                  <div className="mt-6">
                    <p className="text-[0.7rem] font-bold uppercase tracking-[0.15em] text-forest-900/45">{t('wizard.provider.listLabel')}</p>
                    {providersLoading ? (
                      <p className="mt-2 flex items-center gap-2 text-sm text-forest-900/55">
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-forest-700/25 border-t-forest-700 motion-reduce:animate-none" aria-hidden="true" />
                        {t('common.loading')}
                      </p>
                    ) : providersFailed ? (
                      <p className="mt-2 text-xs leading-5 text-forest-900/55">{t('wizard.provider.hint')}</p>
                    ) : (
                      <>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {providers.map((provider) => {
                            const active = provider.name === trimmedProvider;
                            return (
                              <button
                                key={provider.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => chooseProvider(provider.name)}
                                className={`min-h-10 rounded-full border px-3.5 py-1.5 text-[0.82rem] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-600 ${
                                  active
                                    ? 'border-forest-700 bg-forest-700 text-white'
                                    : 'border-forest-900/12 bg-white text-forest-900/80 hover:border-forest-900/30 hover:bg-forest-50'
                                }`}
                              >
                                {provider.name}
                              </button>
                            );
                          })}
                        </div>
                        <p className="mt-2.5 text-xs leading-5 text-forest-900/50">{t('wizard.provider.listNote')}</p>
                      </>
                    )}
                  </div>

                  <div className="mt-7 max-w-sm">
                    <label htmlFor="plan-mbps" className="field-label">
                      {t('wizard.provider.planLabel')} <span className="font-normal text-forest-900/45">· {t('common.optional')}</span>
                    </label>
                    <div className="relative">
                      <input
                        id="plan-mbps"
                        name="planMbps"
                        type="number"
                        inputMode="decimal"
                        min={1}
                        max={LIMITS.maxPlanMbps}
                        step="any"
                        className="input pr-20"
                        placeholder={t('wizard.provider.planPlaceholder')}
                        value={planInput}
                        onChange={(event) => {
                          setPlanInput(event.target.value);
                          clearErrors();
                        }}
                        aria-describedby="plan-hint"
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm font-semibold text-forest-900/45">Mbps</span>
                    </div>
                    <p id="plan-hint" className="mt-2 text-xs leading-5 text-forest-900/55">
                      {product === 'mobile' ? t('wizard.provider.planForMobile') : t('wizard.provider.planHint')}
                    </p>
                  </div>
                </div>
              ) : null}

              {/* ---------------------------------------------------------- Step 3 */}
              {step === 2 ? (
                <div>
                  <h2 id="wizard-step-title" ref={headingRef} tabIndex={-1} className="text-[1.35rem] font-bold tracking-[-0.025em] text-forest-950 outline-none sm:text-2xl">
                    {t('wizard.device.title')}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-forest-900/60">{t('wizard.device.intro')}</p>

                  <div className="mt-6">
                    <label htmlFor="device-model" className="field-label">
                      {product === 'mobile' ? t('wizard.device.modelLabelPhone') : t('wizard.device.modelLabelRouter')}{' '}
                      <span className="font-normal text-forest-900/45">· {t('common.optional')}</span>
                    </label>
                    <input
                      id="device-model"
                      name="deviceModel"
                      type="text"
                      autoComplete="off"
                      maxLength={LIMITS.maxModelLength}
                      className="input"
                      placeholder={product === 'mobile' ? t('wizard.device.modelPlaceholderPhone') : t('wizard.device.modelPlaceholderRouter')}
                      value={deviceModel}
                      onChange={(event) => {
                        setDeviceModel(event.target.value);
                        setIdentifyMethod('manual');
                        setPickedDeviceId(null);
                        clearErrors();
                      }}
                    />
                  </div>

                  <div className="mt-5">
                    <label htmlFor="device-search" className="field-label">
                      {t('wizard.device.searchLabel')}
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-forest-900/40">
                        <Icon name="search" className="h-4 w-4" />
                      </span>
                      <input
                        id="device-search"
                        name="deviceSearch"
                        type="search"
                        autoComplete="off"
                        maxLength={80}
                        className="input pl-11"
                        placeholder={t('wizard.device.searchPlaceholder')}
                        value={deviceQuery}
                        onChange={(event) => setDeviceQuery(event.target.value)}
                        aria-describedby="device-search-status"
                      />
                    </div>
                    <div id="device-search-status" aria-live="polite">
                      {deviceQuery.trim().length < 2 ? (
                        <p className="mt-2 text-xs leading-5 text-forest-900/55">{t('wizard.device.searchHint')}</p>
                      ) : deviceSearching ? (
                        <p className="mt-2 flex items-center gap-2 text-xs text-forest-900/55">
                          <span className="h-3 w-3 animate-spin rounded-full border-2 border-forest-700/25 border-t-forest-700 motion-reduce:animate-none" aria-hidden="true" />
                          {t('wizard.device.searching')}
                        </p>
                      ) : deviceSearchFailed ? (
                        <p className="mt-2 text-xs leading-5 text-[#7a4a12]">{t('wizard.device.searchError')}</p>
                      ) : deviceResults.length === 0 ? (
                        <p className="mt-2 text-xs leading-5 text-forest-900/55">{t('wizard.device.noResults')}</p>
                      ) : null}
                    </div>

                    {deviceResults.length > 0 && deviceQuery.trim().length >= 2 ? (
                      <ul className="mt-3 space-y-2">
                        {deviceResults.map((entry) => {
                          const picked = pickedDeviceId === entry.id;
                          return (
                            <li key={entry.id}>
                              <button
                                type="button"
                                onClick={() => selectDevice(entry)}
                                aria-pressed={picked}
                                className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-600 ${
                                  picked ? 'border-forest-700 bg-forest-50/80' : 'border-forest-900/10 bg-white hover:border-forest-900/25 hover:bg-forest-50/40'
                                }`}
                              >
                                <span className="min-w-0">
                                  <span className="block truncate text-sm font-bold text-forest-950">
                                    {entry.brand} {entry.model}
                                  </span>
                                  <span className="mt-0.5 block text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-forest-900/45">
                                    {t('wizard.device.resultBadge')}
                                  </span>
                                </span>
                                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${picked ? 'bg-forest-700 text-white' : 'bg-forest-900/[0.055] text-forest-800'}`}>
                                  <Icon name={picked ? 'check' : 'arrow-right'} className="h-3.5 w-3.5" />
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                    {pickedDeviceId ? (
                      <p className="mt-2.5 flex items-start gap-2 text-xs leading-5 text-forest-700" role="status">
                        <Icon name="info" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {t('wizard.device.resultConfirm')}
                      </p>
                    ) : null}
                  </div>

                  <div className="mt-5">
                    <label htmlFor="device-firmware" className="field-label">
                      {t('wizard.device.firmwareLabel')} <span className="font-normal text-forest-900/45">· {t('common.optional')}</span>
                    </label>
                    <input
                      id="device-firmware"
                      name="deviceFirmware"
                      type="text"
                      autoComplete="off"
                      maxLength={LIMITS.maxFirmwareLength}
                      className="input"
                      placeholder={product === 'mobile' ? t('wizard.device.firmwarePlaceholderPhone') : t('wizard.device.firmwarePlaceholderRouter')}
                      value={deviceFirmware}
                      onChange={(event) => {
                        setDeviceFirmware(event.target.value);
                        clearErrors();
                      }}
                    />
                  </div>

                  <details className="group mt-6 rounded-2xl border border-forest-900/[0.09] bg-forest-50/50 p-4 open:bg-forest-50/80">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-sm font-bold text-forest-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-600 [&::-webkit-details-marker]:hidden">
                      <span className="flex items-center gap-2.5">
                        <Icon name="info" className="h-4 w-4 text-forest-600" />
                        {t('wizard.device.whereTitle')}
                      </span>
                      <Icon name="arrow-right" className="h-4 w-4 shrink-0 text-forest-900/45 transition-transform group-open:rotate-90" />
                    </summary>
                    <ul className="mt-3 space-y-2.5 text-xs leading-5 text-forest-900/68">
                      <li className="flex gap-2.5"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-forest-600" aria-hidden="true" />{t('wizard.device.where1')}</li>
                      <li className="flex gap-2.5"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-forest-600" aria-hidden="true" />{t('wizard.device.where2')}</li>
                      <li className="flex gap-2.5"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-forest-600" aria-hidden="true" />{t('wizard.device.where3')}</li>
                    </ul>
                  </details>

                  <div className="mt-5 rounded-2xl border border-[#e8d7bd] bg-[#fbf5ea] p-4">
                    <div className="flex items-start gap-2.5 text-xs leading-5 text-[#5d451f]">
                      <Icon name="eye-off" className="mt-0.5 h-4 w-4 shrink-0 text-[#7a5a24]" />
                      <p>{t('wizard.device.photoPrivacy')}</p>
                    </div>
                    <label htmlFor="device-photo" className="mt-3 block text-xs font-bold text-forest-900/70">
                      {t('wizard.device.photoLabel')}
                    </label>
                    <input
                      id="device-photo"
                      name="devicePhoto"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      className="mt-2 block w-full text-xs text-forest-900/60 file:mr-3 file:rounded-xl file:border-0 file:bg-forest-700 file:px-3 file:py-2 file:text-xs file:font-bold file:text-white"
                      onChange={(event) => void handleDevicePhoto(event.target.files?.[0])}
                    />
                    {photoStatus === 'processing' ? <p className="mt-2 text-xs text-forest-900/55" role="status">{t('wizard.device.photoProcessing')}</p> : null}
                    {photoStatus === 'ready' && photoPreview ? (
                      <div className="mt-3">
                        <img src={photoPreview} alt={t('wizard.device.photoPreviewAlt')} className="max-h-48 w-full rounded-xl border border-forest-900/10 object-contain bg-white" />
                        <p className="mt-2 text-xs leading-5 text-forest-900/60">{t('wizard.device.photoReady')}</p>
                        <button
                          type="button"
                          onClick={() => {
                            URL.revokeObjectURL(photoPreview);
                            setPhotoPreview(null);
                            setPhotoStatus('idle');
                          }}
                          className="btn btn-outline mt-2 min-h-9 px-3 text-xs"
                        >
                          {t('wizard.device.photoRemove')}
                        </button>
                      </div>
                    ) : null}
                    {photoError ? <p className="mt-2 text-xs font-semibold text-[#7a2e27]" role="alert">{photoError}</p> : null}
                  </div>
                </div>
              ) : null}

              {/* ---------------------------------------------------------- Step 4 */}
              {step === 3 ? (
                <div>
                  <h2 id="wizard-step-title" ref={headingRef} tabIndex={-1} className="text-[1.35rem] font-bold tracking-[-0.025em] text-forest-950 outline-none sm:text-2xl">
                    {t('wizard.consent.title')}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-forest-900/60">{t('wizard.consent.intro')}</p>

                  <div className="mt-6 grid gap-4 sm:grid-cols-2">
                    {[
                      { title: t('wizard.consent.collectTitle'), body: t('wizard.consent.collectBody'), icon: 'list' as IconName },
                      { title: t('wizard.consent.purposeTitle'), body: t('wizard.consent.purposeBody'), icon: 'shield' as IconName },
                      {
                        title: t('wizard.consent.storageTitle'),
                        body: t('wizard.consent.storageBody', { hours: LIMITS.anonymousSessionTtlHours }),
                        icon: 'clock' as IconName,
                      },
                      { title: t('wizard.consent.neverTitle'), body: t('wizard.consent.neverBody'), icon: 'lock' as IconName },
                    ].map((item) => (
                      <section key={item.title} className="rounded-2xl border border-forest-900/[0.08] bg-[#fdfdfb] p-4">
                        <h3 className="flex items-center gap-2 text-sm font-bold text-forest-950">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                            <Icon name={item.icon} className="h-4 w-4" />
                          </span>
                          {item.title}
                        </h3>
                        <p className="mt-2.5 text-[0.82rem] leading-6 text-forest-900/65">{item.body}</p>
                      </section>
                    ))}
                  </div>

                  <section className="mt-4 rounded-2xl border border-[#e8d7bd] bg-[#fbf5ea] p-4">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-[#3a2a12]">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#f2c879]/45 text-[#6b4513]">
                        <Icon name="gauge" className="h-4 w-4" />
                      </span>
                      {t('wizard.consent.measureTitle')}
                    </h3>
                    <p className="mt-2.5 text-[0.82rem] leading-6 text-[#5d451f]">{t('wizard.consent.measureBody')}</p>
                  </section>

                  <section className="mt-4">
                    <h3 className="text-sm font-bold text-forest-950">{t('wizard.consent.rightsTitle')}</h3>
                    <p className="mt-1.5 text-[0.82rem] leading-6 text-forest-900/65">{t('wizard.consent.rightsBody')}</p>
                  </section>

                  <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border border-forest-700/25 bg-forest-50/70 p-4 transition hover:bg-forest-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-forest-600">
                    <input
                      type="checkbox"
                      name="consent"
                      className="mt-0.5 h-5 w-5 shrink-0 accent-forest-700"
                      checked={consentChecked}
                      onChange={(event) => {
                        setConsentChecked(event.target.checked);
                        clearErrors();
                      }}
                    />
                    <span className="text-sm font-semibold leading-6 text-forest-950">
                      {t('wizard.consent.checkbox', { version: CONSENT_VERSION })}
                    </span>
                  </label>

                  {submitError ? (
                    <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#edc9c4] bg-[#fdf2f0] px-4 py-3 text-sm leading-6 text-[#7a2e27]">
                      <Icon name="warn" className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {stepError ? (
                <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-2xl border border-[#edc9c4] bg-[#fdf2f0] px-4 py-3 text-sm leading-6 text-[#7a2e27]">
                  <Icon name="warn" className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{stepError}</span>
                </div>
              ) : null}

              {/* ------------------------------------------------------- Step actions */}
              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-forest-900/[0.08] pt-6">
                {step === 0 ? (
                  <Link to="/" className="btn btn-quiet -ml-3 px-3">
                    <Icon name="arrow-left" className="h-4 w-4" />
                    {t('common.back')}
                  </Link>
                ) : (
                  <button type="button" onClick={goBack} disabled={submitting} className="btn btn-quiet -ml-3 px-3 disabled:opacity-50">
                    <Icon name="arrow-left" className="h-4 w-4" />
                    {t('common.back')}
                  </button>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {step === 2 ? (
                    <button type="button" onClick={skipDevice} disabled={submitting} className="btn btn-quiet px-3 text-center text-xs sm:text-sm">
                      {t('wizard.device.skip')}
                    </button>
                  ) : null}

                  {step < 3 ? (
                    <button type="button" onClick={goNext} className="btn btn-primary px-5">
                      {t('common.next')}
                      <Icon name="arrow-right" className="h-4 w-4" />
                    </button>
                  ) : (
                    <button type="submit" disabled={!consentChecked || submitting} className="btn btn-primary px-5 disabled:cursor-not-allowed disabled:opacity-45">
                      {submitting ? (
                        <>
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" aria-hidden="true" />
                          {t('wizard.consent.submitting')}
                        </>
                      ) : (
                        <>
                          {t('wizard.consent.submit')}
                          <Icon name="arrow-right" className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>

          {/* --------------------------------------------------------------- Aside */}
          <aside className="space-y-4 lg:sticky lg:top-24" aria-label={t('stage.summaryTitle')}>
            <div className="rounded-[1.6rem] border border-forest-900/[0.08] bg-white p-5 shadow-[0_24px_50px_-44px_rgba(8,31,23,0.35)]">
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
            </div>

            <div className="hidden rounded-[1.6rem] bg-forest-900 p-5 text-white lg:block">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-signal text-forest-950">
                <Icon name="shield" className="h-5 w-5" />
              </span>
              <p className="mt-3.5 text-sm font-bold">{t('home.privacy.title')}</p>
              <ul className="mt-3 space-y-2.5 text-xs leading-5 text-forest-50/72">
                {[t('home.trust1'), t('home.trust2'), t('home.trust3')].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-signal" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}

export default DiagnosePage;
