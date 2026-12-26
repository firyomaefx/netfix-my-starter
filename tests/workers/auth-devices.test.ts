import { describe, expect, it } from 'vitest';
import { env, SELF } from 'cloudflare:test';

const LOCAL = 'http://127.0.0.1:5173';
const DB = (env as unknown as { DB: D1Database }).DB;

async function localRequest(path: string, init: RequestInit = {}) {
  return fetch(LOCAL + path, init);
}

describe('development authentication and owned devices', () => {
  it('keeps development auth off outside loopback', async () => {
    const res = await SELF.fetch('http://example.com/api/v1/auth/development/register', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identity: 'owner@example.test' }),
    });
    expect(res.status).toBe(403);
  });

  it('registers, logs in, lists and archives a development-only device', async () => {
    const reg = await localRequest('/api/v1/auth/development/register', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identity: 'owner-' + crypto.randomUUID() + '@example.test' }),
    });
    expect(reg.status).toBe(201);
    const auth = await reg.json() as { customerId: string; sessionToken: string };

    const create = await localRequest('/api/v1/devices', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${auth.sessionToken}` },
      body: JSON.stringify({ productId: 'mobile', displayName: 'My phone', manufacturer: 'Apple', model: 'iPhone', firmwareOrOs: 'iOS 18', confirmedByUser: true }),
    });
    expect(create.status).toBe(201);
    const created = await create.json() as { device: { id: string; customer_id: string } };
    expect(created.device.customer_id).toBe(auth.customerId);

    const list = await localRequest('/api/v1/devices', { headers: { authorization: `Bearer ${auth.sessionToken}` } });
    expect(list.status).toBe(200);
    const body = await list.json() as { devices: Array<{ id: string }> };
    expect(body.devices.some((d) => d.id === created.device.id)).toBe(true);

    const archive = await localRequest('/api/v1/devices/' + created.device.id, {
      method: 'PATCH', headers: { 'content-type': 'application/json', authorization: `Bearer ${auth.sessionToken}` },
      body: JSON.stringify({ status: 'archived' }),
    });
    expect(archive.status).toBe(200);
    const archived = await archive.json() as { device: { status: string } };
    expect(archived.device.status).toBe('archived');

    const logout = await localRequest('/api/v1/auth/development/logout', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionToken: auth.sessionToken }),
    });
    expect(logout.status).toBe(200);
  });

  it('prevents device access and replacement across customer sessions', async () => {
    const regA = await localRequest('/api/v1/auth/development/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identity: 'a-' + crypto.randomUUID() + '@example.test' }) });
    const regB = await localRequest('/api/v1/auth/development/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identity: 'b-' + crypto.randomUUID() + '@example.test' }) });
    const a = await regA.json() as { sessionToken: string };
    const b = await regB.json() as { sessionToken: string };

    const create = await localRequest('/api/v1/devices', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${a.sessionToken}` }, body: JSON.stringify({ productId: 'home_wifi', displayName: 'Router', confirmedByUser: true }) });
    const device = (await create.json()) as { device: { id: string } };

    const denied = await localRequest('/api/v1/devices/' + device.device.id, { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: `Bearer ${b.sessionToken}` }, body: JSON.stringify({ displayName: 'Stolen' }) });
    expect(denied.status).toBe(404);
  });
});
