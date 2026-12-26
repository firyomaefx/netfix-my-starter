export interface DevAuthAdapter {
  kind: 'development-only';
  register(emailOrPhone: string): Promise<{ customerId: string; sessionToken: string }>;
  login(emailOrPhone: string): Promise<{ customerId: string; sessionToken: string } | null>;
  revoke(sessionToken: string): Promise<boolean>;
}

const PREFIX = 'nfx_dev_session_';

export function generateDevSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const base64 = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return PREFIX + base64;
}

export function sha256Text(text: string): Promise<string> {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then((digest) =>
    [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join(''),
  );
}

export function createDevelopmentAuthAdapter(db: D1Database): DevAuthAdapter {
  return {
    kind: 'development-only',
    async register(emailOrPhone) {
      const normalized = emailOrPhone.trim().toLowerCase();
      if (!normalized) throw new TypeError('Identity required');
      const now = new Date().toISOString();
      const customerId = crypto.randomUUID();
      const kind = normalized.includes('@') ? 'email' : 'phone';
      await db.batch([
        db.prepare(`INSERT INTO customers (id,status,locale,display_name,created_at,updated_at) VALUES (?1,'active','en','',?2,?2)`).bind(customerId, now),
        db.prepare(`INSERT INTO auth_identities (id,customer_id,kind,normalized_identifier,verified_at,provider_id,created_at) VALUES (?1,?2,?3,?4,?5,'development-fixture',?5)`).bind(crypto.randomUUID(), customerId, kind, normalized, now),
      ]);
      const sessionToken = generateDevSessionToken();
      const sessionHash = await sha256Text(sessionToken);
      await db.prepare(`INSERT INTO customer_sessions (id,customer_id,session_hash,status,created_at,expires_at,last_seen_at) VALUES (?1,?2,?3,'active',?4,?5,?4)`).bind(crypto.randomUUID(), customerId, sessionHash, now, new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()).run();
      return { customerId, sessionToken };
    },
    async login(emailOrPhone) {
      const normalized = emailOrPhone.trim().toLowerCase();
      const identity = await db.prepare('SELECT customer_id FROM auth_identities WHERE normalized_identifier = ?1 AND verified_at IS NOT NULL').bind(normalized).first<{ customer_id: string }>();
      if (!identity) return null;
      const now = new Date().toISOString();
      const sessionToken = generateDevSessionToken();
      const sessionHash = await sha256Text(sessionToken);
      await db.prepare(`INSERT INTO customer_sessions (id,customer_id,session_hash,status,created_at,expires_at,last_seen_at) VALUES (?1,?2,?3,'active',?4,?5,?4)`).bind(crypto.randomUUID(), identity.customer_id, sessionHash, now, new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()).run();
      return { customerId: identity.customer_id, sessionToken };
    },
    async revoke(sessionToken) {
      const sessionHash = await sha256Text(sessionToken);
      const result = await db.prepare(`UPDATE customer_sessions SET status='revoked', revoked_at=?2 WHERE session_hash=?1 AND status='active'`).bind(sessionHash, new Date().toISOString()).run();
      return (result.meta?.changes ?? 0) === 1;
    },
  };
}
