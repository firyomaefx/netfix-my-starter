import type { ReactNode, SVGProps } from 'react';

export type IconName =
  | 'arrow-right'
  | 'arrow-left'
  | 'check'
  | 'close'
  | 'shield'
  | 'lock'
  | 'wifi'
  | 'smartphone'
  | 'router'
  | 'signal'
  | 'clock'
  | 'refresh'
  | 'print'
  | 'info'
  | 'warn'
  | 'search'
  | 'list'
  | 'gauge'
  | 'chip'
  | 'eye-off'
  | 'download'
  | 'upload'
  | 'home'
  | 'globe'
  | 'play'
  | 'stop'
  | 'sparkle';

const paths: Record<IconName, ReactNode> = {
  'arrow-right': <path d="M5 12h14m-6-6 6 6-6 6" />,
  'arrow-left': <path d="M19 12H5m6 6-6-6 6-6" />,
  check: <path d="m5 12.5 4.2 4.2L19 7" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  shield: <path d="M12 3.2 5 6v5.3c0 4.2 2.8 7.8 7 9.5 4.2-1.7 7-5.3 7-9.5V6l-7-2.8Zm-2.6 8.6 1.9 1.9 3.4-3.6" />,
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.6v2.2" />
    </>
  ),
  wifi: (
    <>
      <path d="M3.5 9.2a13.2 13.2 0 0 1 17 0M6.6 12.7a8.7 8.7 0 0 1 10.8 0M9.7 16.1a4.1 4.1 0 0 1 4.6 0" />
      <circle cx="12" cy="19.3" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  smartphone: (
    <>
      <rect x="6.5" y="2.8" width="11" height="18.4" rx="2.6" />
      <path d="M10.4 18.2h3.2" />
    </>
  ),
  router: (
    <>
      <rect x="3.5" y="13" width="17" height="6.5" rx="2" />
      <path d="M7 16.2h.01M10.5 16.2h.01M8.5 13V9.5M15.5 13V9.5M6.8 7.2a4 4 0 0 1 1.5-1.4M17.2 7.2a4 4 0 0 0-1.5-1.4" />
    </>
  ),
  signal: <path d="M4 19v-3m5 3V11m5 8V7m5 12V4" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.4V12l3 2" />
    </>
  ),
  refresh: <path d="M20 7v5h-5M4 17v-5h5M6.1 8.3A7.2 7.2 0 0 1 19.5 12M17.9 15.7A7.2 7.2 0 0 1 4.5 12" />,
  print: (
    <>
      <path d="M7 8V3.8h10V8M7 16.5H4.5A1.5 1.5 0 0 1 3 15V9.5A1.5 1.5 0 0 1 4.5 8h15A1.5 1.5 0 0 1 21 9.5V15a1.5 1.5 0 0 1-1.5 1.5H17" />
      <rect x="7" y="13.5" width="10" height="6.7" rx="1" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.8" />
      <path d="M12 11v5M12 7.8h.01" />
    </>
  ),
  warn: (
    <>
      <path d="M10.3 4.2 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4.5M12 16.8h.01" />
    </>
  ),
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  list: <path d="M8.5 6.5h11.5M8.5 12h11.5M8.5 17.5h11.5M4.2 6.5h.01M4.2 12h.01M4.2 17.5h.01" />,
  gauge: (
    <>
      <path d="M4.2 17.5a8.8 8.8 0 1 1 15.6 0" />
      <path d="m12 14 3.8-4.4M12 17.5h.01" />
    </>
  ),
  chip: (
    <>
      <rect x="6.5" y="6.5" width="11" height="11" rx="2" />
      <path d="M9.5 3v3.5M14.5 3v3.5M9.5 17.5V21M14.5 17.5V21M3 9.5h3.5M3 14.5h3.5M17.5 9.5H21M17.5 14.5H21" />
    </>
  ),
  'eye-off': <path d="M3.5 3.5l17 17M10 5.1c.6-.1 1.3-.1 2-.1 5.5 0 9.3 5.1 9.3 7 0 .9-.7 2.1-1.9 3.4M6.4 6.9C4.3 8.3 3 10.3 3 12c0 2 3.8 7 9 7 1.6 0 3-.5 4.3-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2" />,
  download: <path d="M12 3.5v12m-4.5-4.6L12 15.5l4.5-4.6M4.5 20h15" />,
  upload: <path d="M12 20V8m-4.5 4.6L12 8l4.5 4.6M4.5 4h15" />,
  home: <path d="m3.5 11 8.5-7 8.5 7M5.5 9.5V20h13V9.5M10 20v-5.5h4V20" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="8.8" />
      <path d="M3.3 12h17.4M12 3.2c2.4 2.4 3.7 5.5 3.7 8.8S14.4 18.4 12 20.8c-2.4-2.4-3.7-5.5-3.7-8.8S9.6 5.6 12 3.2Z" />
    </>
  ),
  play: <path d="M8 5.2v13.6L19 12 8 5.2Z" />,
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="1.6" />,
  sparkle: <path d="M12 3.5 13.8 9l5.5 1.8-5.5 1.8L12 18l-1.8-5.4L4.7 10.8 10.2 9 12 3.5ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" />,
};

export function Icon({ name, className = 'h-5 w-5', ...rest }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}

/** Compact brand mark: a rounded square holding a stylised four-bar signal. */
export function BrandMark({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 44" className={className} aria-hidden="true" focusable="false">
      <rect width="44" height="44" rx="14" fill="#0b3326" />
      <rect x="10" y="25" width="5" height="9" rx="2.5" fill="#c8f169" />
      <rect x="18" y="19.5" width="5" height="14.5" rx="2.5" fill="#c8f169" />
      <rect x="26" y="14" width="5" height="20" rx="2.5" fill="#e6f9bd" />
      <circle cx="31.5" cy="11.5" r="2.2" fill="#c8f169" />
    </svg>
  );
}
