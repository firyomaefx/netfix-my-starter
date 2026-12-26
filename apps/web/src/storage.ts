/**
 * Anonymous session recovery. The token lives only in sessionStorage for this tab, is cleared
 * when the tab closes, and is never written to localStorage or placed in URLs.
 */
export interface StoredSession {
  id: string;
  token: string;
}

const KEY = 'netfix.anon.session.v1';

export function loadStoredSession(): StoredSession | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof parsed.id !== 'string' || typeof parsed.token !== 'string') return null;
    if (!/^[0-9a-f-]{36}$/.test(parsed.id) || !parsed.token.startsWith('nfx_anon_')) return null;
    return { id: parsed.id, token: parsed.token };
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredSession): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // If storage is blocked, the in-memory session still works until the page is reloaded.
  }
}

export function clearStoredSession(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Ignore storage failures.
  }
}
