import { PRODUCT_IDS, PRODUCTS, money, type ProductId } from '@netfix/shared';
import { useI18n } from '../i18n/translate';
import { Link } from '../router';
import { Icon, type IconName } from '../components/Icons';

const PRODUCT_VISUALS: Record<ProductId, { icon: IconName; index: string; wash: string; tile: string }> = {
  mobile: {
    icon: 'smartphone',
    index: '01',
    wash: 'from-[#eef5ff] via-white to-white',
    tile: 'bg-[#e3eefc] text-[#194a7a]',
  },
  home_wifi: {
    icon: 'wifi',
    index: '02',
    wash: 'from-[#f3fae4] via-white to-white',
    tile: 'bg-[#e4f5c4] text-forest-900',
  },
  mobile_broadband: {
    icon: 'router',
    index: '03',
    wash: 'from-[#fff5e8] via-white to-white',
    tile: 'bg-[#fdebd2] text-[#7a4a12]',
  },
};

function SignalVisual() {
  const { t } = useI18n();
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[330px] sm:max-w-[440px] lg:max-w-[500px]">
      <div className="absolute inset-[12%] rounded-full bg-[radial-gradient(circle_at_50%_46%,rgba(200,241,105,0.22),transparent_62%)] blur-2xl" aria-hidden="true" />
      <svg viewBox="0 0 520 520" className="absolute inset-0 h-full w-full" aria-hidden="true" fill="none">
        <circle cx="260" cy="260" r="246" stroke="rgba(255,255,255,0.1)" strokeDasharray="2 11" />
        <circle cx="260" cy="260" r="198" stroke="rgba(255,255,255,0.11)" />
        <circle cx="260" cy="260" r="152" stroke="rgba(200,241,105,0.3)" strokeDasharray="5 10" className="origin-center animate-[spin_46s_linear_infinite]" />
        <circle cx="260" cy="260" r="104" fill="rgba(200,241,105,0.06)" stroke="rgba(200,241,105,0.5)" />
        <path d="M260 14v44M260 462v44M14 260h44M462 260h44" stroke="rgba(255,255,255,0.16)" strokeLinecap="round" />
        <path d="M86 86l30 30M434 86l-30 30M86 434l30-30M434 434l-30-30" stroke="rgba(255,255,255,0.14)" strokeLinecap="round" />
        <circle cx="394" cy="152" r="6" fill="#c8f169" />
        <circle cx="394" cy="152" r="13" stroke="rgba(200,241,105,0.35)" />
        <circle cx="122" cy="338" r="5" fill="#f6c56f" />
        <circle cx="122" cy="338" r="12" stroke="rgba(246,197,111,0.3)" />
        <circle cx="260" cy="14" r="4" fill="rgba(255,255,255,0.65)" />
        <circle cx="14" cy="260" r="4" fill="rgba(255,255,255,0.45)" />
        <circle cx="462" cy="260" r="4" fill="rgba(255,255,255,0.45)" />
      </svg>

      <div className="absolute left-1/2 top-1/2 flex h-[7.5rem] w-[7.5rem] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-[2.1rem] border border-white/15 bg-forest-900/90 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.65)] backdrop-blur sm:h-[8.75rem] sm:w-[8.75rem]">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-signal text-forest-950">
          <Icon name="wifi" className="h-6 w-6" />
        </span>
        <span className="mt-2.5 max-w-[7.5rem] px-2 text-center text-[0.7rem] font-bold uppercase tracking-[0.14em] text-forest-50/85 sm:text-[0.72rem]">
          {t('home.visual.center')}
        </span>
      </div>

      <span className="absolute left-1/2 top-[1%] hidden -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/12 bg-forest-950/70 px-3 py-1.5 text-[0.68rem] font-semibold text-forest-50/75 backdrop-blur sm:inline-flex">
        <span className="h-1.5 w-1.5 rounded-full bg-white/60" aria-hidden="true" />
        {t('home.visual.orbit.provider')}
      </span>
      <span className="absolute right-[1%] top-[46%] hidden items-center gap-1.5 rounded-full border border-white/12 bg-forest-950/70 px-3 py-1.5 text-[0.68rem] font-semibold text-forest-50/75 backdrop-blur sm:inline-flex">
        <span className="h-1.5 w-1.5 rounded-full bg-signal" aria-hidden="true" />
        {t('home.visual.orbit.device')}
      </span>
      <span className="absolute bottom-[17%] left-[1%] hidden items-center gap-1.5 rounded-full border border-white/12 bg-forest-950/70 px-3 py-1.5 text-[0.68rem] font-semibold text-forest-50/75 backdrop-blur sm:inline-flex">
        <span className="h-1.5 w-1.5 rounded-full bg-[#f6c56f]" aria-hidden="true" />
        {t('home.visual.orbit.evidence')}
      </span>

      <div className="hero-float absolute left-0 top-[8%] z-10 w-[10.5rem] rounded-2xl border border-white/15 bg-white/[0.095] p-3 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.55)] backdrop-blur-md sm:top-[10%] sm:w-[13rem] sm:p-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-signal text-forest-950 sm:h-9 sm:w-9">
            <Icon name="lock" className="h-4 w-4" />
          </span>
          <p className="text-xs font-bold leading-tight text-white sm:text-[0.82rem]">{t('home.visual.card1.title')}</p>
        </div>
        <p className="mt-2 text-[0.68rem] leading-relaxed text-forest-100/70 sm:text-xs">{t('home.visual.card1.body')}</p>
      </div>

      <div className="hero-float-delayed absolute bottom-[1%] right-0 z-10 w-[11.25rem] rounded-2xl border border-forest-900/10 bg-[#fbfaf6] p-3.5 text-forest-950 shadow-[0_24px_50px_-20px_rgba(0,0,0,0.7)] sm:w-[14rem] sm:p-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-forest-900 text-signal sm:h-9 sm:w-9">
            <Icon name="shield" className="h-4 w-4" />
          </span>
          <p className="text-xs font-bold leading-tight sm:text-[0.82rem]">{t('home.visual.card2.title')}</p>
        </div>
        <p className="mt-2 text-[0.68rem] leading-relaxed text-forest-900/65 sm:text-xs">{t('home.visual.card2.body')}</p>
      </div>
    </div>
  );
}

function HomePage() {
  const { t } = useI18n();

  const steps: { icon: IconName; title: string; body: string }[] = [
    { icon: 'search', title: t('home.steps.1.title'), body: t('home.steps.1.body') },
    { icon: 'chip', title: t('home.steps.2.title'), body: t('home.steps.2.body') },
    { icon: 'gauge', title: t('home.steps.3.title'), body: t('home.steps.3.body') },
    { icon: 'list', title: t('home.steps.4.title'), body: t('home.steps.4.body') },
  ];

  const canItems = [t('home.honesty.can1'), t('home.honesty.can2'), t('home.honesty.can3')];
  const cannotItems = [t('home.honesty.cannot1'), t('home.honesty.cannot2'), t('home.honesty.cannot3')];
  const privacyItems = [t('home.privacy.1'), t('home.privacy.2'), t('home.privacy.3'), t('home.privacy.4')];

  return (
    <>
      {/* ------------------------------------------------------------------ Hero */}
      <section className="relative isolate overflow-hidden bg-forest-950 text-white">
        <div className="hero-surface pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-5 pb-16 pt-12 sm:px-8 sm:pb-20 sm:pt-16 lg:px-10 lg:pb-24 lg:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-[1.07fr_0.93fr] lg:gap-6">
            <div className="max-w-2xl">
              <p className="inline-flex items-start gap-2.5 rounded-2xl border border-white/12 bg-white/[0.06] px-4 py-2.5 text-[0.76rem] font-semibold leading-snug text-forest-50/90 backdrop-blur sm:items-center sm:rounded-full sm:text-[0.8rem]">
                <span className="relative mt-1.5 flex h-2 w-2 shrink-0 sm:mt-0" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal opacity-60 motion-reduce:hidden" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-signal" />
                </span>
                {t('home.badge')}
              </p>

              <h1 className="mt-6 font-display text-[2.8rem] font-medium leading-[1.02] tracking-[-0.035em] text-white sm:text-[3.9rem] lg:text-[4.55rem] xl:text-[4.9rem]">
                {t('home.titleA')}{' '}
                <span className="relative inline-block italic text-signal">
                  {t('home.titleB')}
                  <svg
                    viewBox="0 0 320 14"
                    preserveAspectRatio="none"
                    className="absolute -bottom-2 left-0 h-2.5 w-full text-signal/45 sm:-bottom-3 sm:h-3"
                    aria-hidden="true"
                    fill="none"
                  >
                    <path d="M4 9.5C68 3.2 192 2.6 316 8.8" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
                  </svg>
                </span>
              </h1>

              <p className="mt-7 max-w-xl text-base leading-7 text-forest-100/80 sm:text-lg sm:leading-8">{t('home.subtitle')}</p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  to="/diagnose"
                  className="group inline-flex min-h-[52px] items-center justify-center gap-3 rounded-full bg-signal px-6 py-3.5 text-[0.95rem] font-bold text-forest-950 shadow-[0_18px_40px_-16px_rgba(200,241,105,0.65)] transition duration-300 hover:bg-[#d9f786] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal"
                >
                  {t('home.cta')}
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-forest-950 text-signal transition-transform duration-300 group-hover:translate-x-0.5">
                    <Icon name="arrow-right" className="h-4 w-4" />
                  </span>
                </Link>
                <a
                  href="#how"
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-white/18 px-6 py-3.5 text-[0.95rem] font-semibold text-white transition hover:border-white/40 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                >
                  {t('home.ctaSecondary')}
                  <Icon name="arrow-right" className="h-4 w-4 rotate-90 opacity-70" />
                </a>
              </div>

              <ul className="mt-9 flex flex-col gap-2.5 text-sm text-forest-100/80 sm:flex-row sm:flex-wrap sm:gap-x-6">
                {[t('home.trust1'), t('home.trust2'), t('home.trust3')].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-signal/15 text-signal">
                      <Icon name="check" className="h-3 w-3" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:pl-2">
              <SignalVisual />
            </div>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------------- Products */}
      <section className="bg-cream py-20 sm:py-24 lg:py-28" aria-labelledby="products-heading">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-end lg:gap-16">
            <div>
              <p className="section-eyebrow">{t('home.products.eyebrow')}</p>
              <h2 id="products-heading" className="mt-4 max-w-2xl font-display text-3xl font-medium leading-[1.1] tracking-[-0.025em] text-forest-950 sm:text-4xl lg:text-[2.9rem]">
                {t('home.products.title')}
              </h2>
            </div>
            <p className="max-w-xl text-[0.95rem] leading-7 text-forest-900/65 lg:justify-self-end">{t('home.products.note')}</p>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {PRODUCT_IDS.map((id) => {
              const product = PRODUCTS[id];
              const visual = PRODUCT_VISUALS[id];
              return (
                <Link
                  key={id}
                  to={`/diagnose?product=${id}`}
                  aria-label={`${t(product.nameKey)} — ${money(product.priceSen)}. ${t('home.cta')}`}
                  className={`group relative flex flex-col overflow-hidden rounded-[1.9rem] border border-forest-900/[0.09] bg-gradient-to-b ${visual.wash} p-6 shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_24px_50px_-38px_rgba(8,31,23,0.38)] transition duration-300 hover:-translate-y-1 hover:border-forest-900/20 hover:shadow-[0_30px_60px_-32px_rgba(8,31,23,0.4)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-900 sm:p-7`}
                >
                  <div className="flex items-start justify-between">
                    <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${visual.tile}`}>
                      <Icon name={visual.icon} className="h-6 w-6" />
                    </span>
                    <span className="font-display text-lg italic text-forest-900/30">{visual.index}</span>
                  </div>

                  <div className="mt-7">
                    <h3 className="text-[1.35rem] font-bold tracking-[-0.025em] text-forest-950">{t(product.nameKey)}</h3>
                    <p className="mt-1.5 text-sm leading-6 text-forest-900/60">{t(`product.${id}.desc`)}</p>
                  </div>

                  <div className="mt-8 flex items-end gap-2.5">
                    <strong className="font-display text-[3.25rem] font-medium leading-none tracking-[-0.04em] text-forest-950">{money(product.priceSen)}</strong>
                    <span className="pb-1.5 text-xs font-semibold leading-tight text-forest-900/50">
                      {t(`product.license.${product.licenseUnit}`)}
                    </span>
                  </div>

                  <div className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full border border-forest-900/10 bg-white/70 px-3 py-1 text-[0.7rem] font-bold uppercase tracking-[0.1em] text-forest-800">
                    <Icon name="check" className="h-3 w-3" />
                    {t('product.tax')}
                  </div>

                  <ul className="mt-6 space-y-2.5 border-t border-forest-900/[0.08] pt-5 text-sm text-forest-900/75">
                    <li className="flex items-start gap-2.5">
                      <Icon name="clock" className="mt-0.5 h-4 w-4 shrink-0 text-forest-600" />
                      {t('product.term')}
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Icon name="refresh" className="mt-0.5 h-4 w-4 shrink-0 text-forest-600" />
                      {t('product.manual')}
                    </li>
                  </ul>

                  <div className="mt-7 flex items-center justify-between pt-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-forest-950/[0.055] px-3 py-1.5 text-xs font-semibold text-forest-800">
                      {t('product.notOnSale')}
                    </span>
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-forest-950 text-signal transition-transform duration-300 group-hover:translate-x-1">
                      <Icon name="arrow-right" className="h-4 w-4" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- How it works */}
      <section id="how" className="scroll-mt-24 border-y border-forest-900/[0.07] bg-white py-20 sm:py-24 lg:py-28" aria-labelledby="how-heading">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="max-w-2xl">
            <p className="section-eyebrow">{t('home.steps.eyebrow')}</p>
            <h2 id="how-heading" className="mt-4 font-display text-3xl font-medium leading-[1.1] tracking-[-0.025em] text-forest-950 sm:text-4xl lg:text-[2.9rem]">
              {t('home.steps.title')}
            </h2>
          </div>

          <ol className="mt-12 grid gap-0 md:grid-cols-2 lg:mt-16 lg:grid-cols-4">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className={`relative border-t border-forest-900/10 py-8 first:border-t-0 first:pt-0 md:px-0 lg:border-t-0 lg:border-l lg:border-forest-900/10 lg:px-7 lg:py-0 lg:first:border-l-0 lg:first:pl-0 lg:last:pr-0 ${
                  index === 1 ? 'md:border-t-0 md:pt-0' : ''
                }`}
              >
                <div className="flex items-center justify-between lg:block">
                  <span className="font-display text-[2.6rem] font-medium italic leading-none text-forest-900/22">0{index + 1}</span>
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-forest-50 text-forest-700 lg:mb-6 lg:mt-0">
                    <Icon name={step.icon} className="h-5 w-5" />
                  </span>
                </div>
                <p className="mt-5 text-[0.7rem] font-bold uppercase tracking-[0.18em] text-forest-600 lg:-mt-2">
                  {t('home.stepLabel', { n: index + 1 })}
                </p>
                <h3 className="mt-2.5 text-lg font-bold tracking-[-0.015em] text-forest-950">{step.title}</h3>
                <p className="mt-2 text-[0.92rem] leading-7 text-forest-900/62">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Honesty */}
      <section className="bg-cream py-20 sm:py-24 lg:py-28" aria-labelledby="honesty-heading">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <p className="section-eyebrow section-eyebrow-center">{t('home.honesty.eyebrow')}</p>
            <h2 id="honesty-heading" className="mt-4 font-display text-3xl font-medium leading-[1.1] tracking-[-0.025em] text-forest-950 sm:text-4xl lg:text-[2.9rem]">
              {t('home.honesty.title')}
            </h2>
          </div>

          <div className="mt-12 grid gap-5 lg:grid-cols-2">
            <div className="rounded-[1.9rem] border border-forest-900/[0.08] bg-white p-7 shadow-[0_24px_50px_-40px_rgba(8,31,23,0.35)] sm:p-9">
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-forest-700 text-white">
                  <Icon name="check" className="h-5 w-5" />
                </span>
                <h3 className="text-lg font-bold text-forest-950">{t('home.honesty.canTitle')}</h3>
              </div>
              <ul className="mt-7 space-y-5">
                {canItems.map((item) => (
                  <li key={item} className="flex items-start gap-3.5 text-[0.95rem] leading-7 text-forest-900/78">
                    <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest-50 text-forest-700">
                      <Icon name="check" className="h-3.5 w-3.5" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-[1.9rem] border border-[#e8d7bd] bg-[#fbf5ea] p-7 sm:p-9">
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#f2c879] text-[#4d340b]">
                  <Icon name="warn" className="h-5 w-5" />
                </span>
                <h3 className="text-lg font-bold text-[#3a2a12]">{t('home.honesty.cannotTitle')}</h3>
              </div>
              <ul className="mt-7 space-y-5">
                {cannotItems.map((item) => (
                  <li key={item} className="flex items-start gap-3.5 text-[0.95rem] leading-7 text-[#4f3d22]/85">
                    <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f2c879]/40 text-[#5f4419]">
                      <Icon name="close" className="h-3.5 w-3.5" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Privacy */}
      <section className="bg-cream pb-20 sm:pb-24 lg:pb-28" aria-labelledby="privacy-heading">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="relative isolate overflow-hidden rounded-[2.3rem] bg-forest-900 px-6 py-10 text-white sm:px-10 sm:py-14 lg:px-14 lg:py-16">
            <div className="privacy-glow pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
            <svg className="pointer-events-none absolute -right-24 -top-24 -z-10 h-[28rem] w-[28rem] text-signal/20" viewBox="0 0 400 400" fill="none" aria-hidden="true">
              <circle cx="200" cy="200" r="190" stroke="currentColor" />
              <circle cx="200" cy="200" r="142" stroke="currentColor" strokeDasharray="4 9" />
              <circle cx="200" cy="200" r="94" stroke="currentColor" />
            </svg>
            <div className="max-w-2xl">
              <p className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-signal">{t('home.privacy.eyebrow')}</p>
              <h2 id="privacy-heading" className="mt-4 font-display text-3xl font-medium leading-[1.1] tracking-[-0.025em] text-white sm:text-4xl lg:text-[2.8rem]">
                {t('home.privacy.title')}
              </h2>
            </div>

            <ul className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
              {privacyItems.map((item, index) => (
                <li key={item} className="flex gap-4 border-t border-white/12 pt-5">
                  <span className="font-display text-xl italic text-signal/80">0{index + 1}</span>
                  <p className="text-[0.94rem] leading-7 text-forest-50/85">{item}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------------- Guarantee */}
      <section className="bg-cream pb-20 sm:pb-24 lg:pb-28" aria-labelledby="guarantee-heading">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col gap-6 rounded-[1.9rem] border border-forest-900/[0.09] bg-white p-7 sm:p-9 lg:flex-row lg:items-center lg:gap-10 lg:px-10">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#fbf0d8] text-[#7a4a12]">
              <Icon name="shield" className="h-7 w-7" />
            </span>
            <div className="max-w-4xl">
              <h2 id="guarantee-heading" className="text-xl font-bold tracking-[-0.02em] text-forest-950">
                {t('home.guarantee.title')}
              </h2>
              <p className="mt-2 text-[0.95rem] leading-7 text-forest-900/65">{t('home.guarantee.body')}</p>
            </div>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------------------- CTA */}
      <section className="bg-white pb-20 pt-2 sm:pb-24 lg:pb-28" aria-labelledby="cta-heading">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="relative isolate overflow-hidden rounded-[2.3rem] bg-signal px-6 py-12 text-forest-950 sm:px-10 sm:py-14 lg:flex lg:items-center lg:justify-between lg:gap-12 lg:px-14">
            <svg className="pointer-events-none absolute -bottom-24 -right-14 -z-10 h-80 w-80 text-forest-950/[0.07]" viewBox="0 0 320 320" fill="none" aria-hidden="true">
              <circle cx="160" cy="160" r="150" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="160" cy="160" r="104" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="160" cy="160" r="58" stroke="currentColor" strokeWidth="1.5" />
              <path d="M160 10v300M10 160h300" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            <div className="max-w-2xl">
              <h2 id="cta-heading" className="font-display text-3xl font-medium leading-[1.08] tracking-[-0.03em] sm:text-4xl lg:text-[2.9rem]">
                {t('home.ctaBottom.title')}
              </h2>
              <p className="mt-3 text-[0.98rem] leading-7 text-forest-950/70">{t('home.ctaBottom.body')}</p>
            </div>
            <div className="mt-7 shrink-0 lg:mt-0">
              <Link
                to="/diagnose"
                className="group inline-flex min-h-[52px] items-center justify-center gap-3 rounded-full bg-forest-950 px-6 py-3.5 text-[0.95rem] font-bold text-white transition hover:bg-forest-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-950"
              >
                {t('home.cta')}
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-signal text-forest-950 transition-transform duration-300 group-hover:translate-x-0.5">
                  <Icon name="arrow-right" className="h-4 w-4" />
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export default HomePage;
