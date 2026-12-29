import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from 'cloudflare:test';
import { createSessionCookie } from '../../src/lib/session.js';
import { call, clearKv, ORIGIN, readCollection } from './helpers.js';

const SECRET = { SESSION_SECRET: 'session-fixture' };

describe('CSRF · Origin estricto en escrituras (Miniflare)', () => {
  beforeEach(clearKv);
  afterEach(() => vi.restoreAllMocks());

  it('PATCH admin desde otro origen no cambia el lead; el PATCH legítimo sí', async () => {
    await env.ADMIN_KV.put(
      'vn:leads',
      JSON.stringify([{ id: 'lead_fixture', status: 'nuevo', name: 'Lead', email: 'lead@empresa.test' }])
    );
    const cookie = (await createSessionCookie({ login: 'vientonorte' }, { SESSION_SECRET: SECRET.SESSION_SECRET })).split(
      ';'
    )[0];

    const csrf = await call('/api/admin/leads/lead_fixture', {
      method: 'PATCH',
      origin: 'https://otro-sitio.example',
      headers: { Cookie: cookie },
      body: { status: 'contactado' },
      envOverrides: SECRET,
    });
    expect(csrf.status).toBe(403);
    expect((await readCollection('vn:leads'))[0].status).toBe('nuevo');

    const missing = await call('/api/admin/leads/lead_fixture', {
      method: 'PATCH',
      origin: null,
      headers: { Cookie: cookie },
      body: { status: 'contactado' },
      envOverrides: SECRET,
    });
    expect(missing.status).toBe(403);
    expect((await readCollection('vn:leads'))[0].status).toBe('nuevo');

    const ok = await call('/api/admin/leads/lead_fixture', {
      method: 'PATCH',
      origin: ORIGIN,
      headers: { Cookie: cookie },
      body: { status: 'contactado' },
      envOverrides: SECRET,
    });
    expect(ok.status).toBe(200);
    expect((await readCollection('vn:leads'))[0].status).toBe('contactado');
  });

  it('POST /api/contact sin Origin → 403 sin lead; con origen permitido → 200', async () => {
    const body = {
      name: 'Ana Prueba',
      email: 'ana@empresa.test',
      message: 'Quiero una auditoría de accesibilidad para mi sitio.',
      consent: true,
      formStartedAt: Date.now() - 10_000,
    };
    const denied = await call('/api/contact', { method: 'POST', origin: null, body });
    expect(denied.status).toBe(403);
    expect(await readCollection('vn:leads')).toHaveLength(0);

    const ok = await call('/api/contact', { method: 'POST', body });
    expect(ok.status).toBe(200);
    expect(await readCollection('vn:leads')).toHaveLength(1);
  });
});
