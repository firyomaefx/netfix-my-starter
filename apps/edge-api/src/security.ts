/** Anonymous session credential helpers. Only token hashes are persisted. */

export function generateSessionToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  const base64url = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return `nfx_anon_${base64url}`;
}

export function generateId(): string {
  return crypto.randomUUID();
}

/** One-use measurement ticket capability token. Only its SHA-256 hash is stored. */
export function generateTicketToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  const base64url = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return `nfx_tkt_${base64url}`;
}

export function extractTicketToken(headerValue: string | undefined | null): string | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!/^nfx_tkt_[A-Za-z0-9_-]{43}$/.test(trimmed)) return null;
  return trimmed;
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Length-independent comparison for hex digests. */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < length; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export function extractBearerToken(authorization: string | undefined | null): string | null {
  if (!authorization) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(authorization.trim());
  if (!match) return null;
  const token = match[1] as string;
  if (!token.startsWith('nfx_anon_') || token.length > 200) return null;
  return token;
}

export function extractAnyBearerToken(authorization: string | undefined | null): string | null {
  if (!authorization) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(authorization.trim());
  if (!match) return null;
  const token = match[1] as string;
  if (!/^nfx_(?:anon|dev_session)_/.test(token) || token.length > 256) return null;
  return token;
}

/** Coarse client key for rate limiting only; never persisted with diagnostic content. */
export function clientKey(request: Request): string {
  const cf = request.headers.get('cf-connecting-ip');
  if (cf && cf.length <= 64) return cf;
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first && first.length <= 64) return first;
  }
  return 'local';
}
