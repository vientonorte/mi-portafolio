/**
 * Endurecimiento de llamadas salientes con credenciales (tarjeta obwP5Sqp).
 * Mocks locales: ninguna llamada real a Fintoc, GitHub ni GA4.
 * Fixtures sintéticos; no se usan secretos ni PII.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../index.js';
import { handleGithubCallback } from '../admin/github-auth.js';
import { publishImagePr } from '../admin/github-content.js';
import { createSessionCookie } from '../lib/session.js';
import { sendGa4MpEvent, MP_TIMEOUT_MS } from '../lib/ga4-mp.js';
import { idempotencyKeyFor } from '../api/fintoc.js';
import {
  FINTOC_TIMEOUT_MS,
  GITHUB_API_TIMEOUT_MS,
  GITHUB_OAUTH_TIMEOUT_MS,
  MP_MAX_RESPONSE_BYTES,
  readJsonLimited,
} from '../lib/outbound.js';

const ORIGIN = 'https://vientonorte.io';
const FINTOC_KEY = 'sk_test_fixture_only';
const GH_TOKEN = 'gh_fixture_token_only';
const GH_CLIENT_SECRET = 'oauth_fixture_secret_only';
const MP_SECRET = 'mp_fixture_secret_only';
const REF = 'ref0timeout000000001';
const LINK = 'plink_fixture1';
const REDIRECT_TO = 'https://redirect.example.test/next';
const ctx = { waitUntil() {} };
const workerDir = join(dirname(fileURLToPath(import.meta.url)), '../..');

function makeKv() {
  const store = new Map();
  return {
    store,
    get: vi.fn(async (k) => store.get(k) ?? null),
    put: vi.fn(async (k, v) => {
      store.set(k, v);
    }),
    delete: vi.fn(async (k) => {
      store.delete(k);
    }),
    list: vi.fn(async () => ({ keys: [] })),
  };
}

function jsonRes(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function redirectRes(status = 302) {
  return new Response(null, { status, headers: { Location: REDIRECT_TO } });
}

function calledUrls(fetchMock) {
  return fetchMock.mock.calls.map(([url]) => (typeof url === 'string' ? url : url.url));
}

function assertNoFollow(fetchMock) {
  expect(calledUrls(fetchMock).some((u) => u.startsWith(REDIRECT_TO))).toBe(false);
  for (const [, init] of fetchMock.mock.calls) {
    expect(init.redirect).toBe('manual');
  }
}

function assertNoSecrets(payload) {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
  expect(text).not.toContain(FINTOC_KEY);
  expect(text).not.toContain(GH_TOKEN);
  expect(text).not.toContain(GH_CLIENT_SECRET);
  expect(text).not.toContain(MP_SECRET);
}

async function adminCookie(env) {
  return (await createSessionCookie('vientonorte', env)).split(';')[0];
}

function payEnv() {
  return {
    ALLOWED_ORIGIN: ORIGIN,
    SESSION_SECRET: 'session-fixture',
    ADMIN_KV: makeKv(),
    FINTOC_SECRET_KEY: FINTOC_KEY,
  };
}

function linkRequest(body, cookie) {
  return new Request('https://contact.vientonorte.io/api/pay/link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, Cookie: cookie },
    body: JSON.stringify(body),
  });
}

function hangUntilAbort(_url, init = {}) {
  return new Promise((_, reject) => {
    init.signal?.addEventListener('abort', () => reject(init.signal.reason ?? new DOMException('timeout', 'TimeoutError')));
  });
}

/** Cabeceras a tiempo; el body no termina hasta que aborta el signal del timeout. */
function headersThenHangJson(status, init = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () =>
      new Promise((_, reject) => {
        const fail = () => reject(init.signal?.reason ?? new DOMException('timeout', 'TimeoutError'));
        if (init.signal?.aborted) fail();
        else init.signal?.addEventListener('abort', fail);
      }),
  };
}

function mockAbortSoon() {
  vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
    const c = new AbortController();
    setTimeout(() => c.abort(new DOMException('timeout', 'TimeoutError')), 20);
    return c.signal;
  });
}

function githubPublishEnv() {
  return { GITHUB_CONTENTS_TOKEN: GH_TOKEN, GH_OWNER: 'vientonorte', GH_REPO: 'mi-portafolio' };
}

const IMAGE_ENTRY = { id: 'branding.ogPortfolio', path: 'og-portfolio.png', role: 'share_home' };

function githubSuccessFetch() {
  return vi.fn(async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.includes('/git/ref/heads/main')) return jsonRes({ object: { sha: 'sha_main_fixture' } });
    if (url.includes('/git/ref/heads/')) return jsonRes({ message: 'Not Found' }, 404);
    if (url.endsWith('/git/refs') && init.method === 'POST') return jsonRes({ ref: 'refs/heads/cms' }, 201);
    if (url.includes('/contents/') && init.method === 'GET') return jsonRes({ message: 'Not Found' }, 404);
    if (url.includes('/contents/') && init.method === 'PUT') return jsonRes({ content: { path: 'public/og-portfolio.png' } });
    if (url.includes('/pulls?')) return jsonRes([]);
    if (url.endsWith('/pulls') && init.method === 'POST') {
      return jsonRes({ number: 7, html_url: 'https://github.com/vientonorte/mi-portafolio/pull/7' }, 201);
    }
    throw new Error('fetch no mockeado');
  });
}

function oauthEnv() {
  const kv = makeKv();
  kv.store.set('oauth_state:state-fixture', '/admin/fotos');
  return {
    ADMIN_KV: kv,
    GITHUB_CLIENT_ID: 'client_fixture',
    GITHUB_CLIENT_SECRET: GH_CLIENT_SECRET,
    ADMIN_GITHUB_USER: 'vientonorte',
    SESSION_SECRET: 'session-fixture',
    ALLOWED_ORIGIN: ORIGIN,
  };
}

async function oauthCallback(env) {
  const url = new URL('https://contact.vientonorte.io/api/admin/auth/github/callback?code=code_fixture&state=state-fixture');
  return handleGithubCallback(new Request(url), env, {}, url);
}

describe('CMA 6 · compatibility_date', () => {
  it('sigue en 2024-09-23', () => {
    const toml = readFileSync(join(workerDir, 'wrangler.toml'), 'utf8');
    expect(toml).toMatch(/compatibility_date\s*=\s*"2024-09-23"/);
  });
});

describe('CMA 3 · timeouts documentados', () => {
  it('Fintoc y GitHub tienen timeout explícito; GA4 MP conserva 2 s', () => {
    expect(FINTOC_TIMEOUT_MS).toBe(8000);
    expect(GITHUB_API_TIMEOUT_MS).toBe(8000);
    expect(GITHUB_OAUTH_TIMEOUT_MS).toBe(8000);
    expect(MP_TIMEOUT_MS).toBe(2000);
  });
});

describe('Fintoc · redirect manual, 3xx, timeout e idempotencia', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('CMA 1/5: la creación exitosa usa redirect manual y timeout, y responde como antes', async () => {
    const env = payEnv();
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonRes({ id: LINK, object: 'payment_link', mode: 'test', url: 'https://pay.fintoc.com/' + LINK, amount: 1234, currency: 'CLP' }, 201)
      )
    );
    const res = await worker.fetch(linkRequest({ amount: 1234, product: 'vn', reference: REF }, await adminCookie(env)), env, ctx);
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.link).toMatchObject({ linkId: LINK, reference: REF, mode: 'test' });
    const [, init] = fetch.mock.calls[0];
    expect(init.redirect).toBe('manual');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(timeoutSpy).toHaveBeenCalledWith(FINTOC_TIMEOUT_MS);
    expect(init.headers['Idempotency-Key']).toBe(idempotencyKeyFor(REF));
    assertNoSecrets(data);
  });

  it('CMA 2: un 3xx es error, no hay segunda petición y la respuesta trae la referencia', async () => {
    const env = payEnv();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).startsWith(REDIRECT_TO)) throw new Error('no debe seguir el redirect');
        return redirectRes(302);
      })
    );
    const res = await worker.fetch(linkRequest({ amount: 1234, reference: REF }, await adminCookie(env)), env, ctx);
    expect(res.status).toBe(502);
    const data = await res.json();
    expect(data).toMatchObject({ ok: false, error: 'fintoc_error', status: 302, reference: REF });
    expect(fetch).toHaveBeenCalledTimes(1);
    assertNoFollow(fetch);
    assertNoSecrets(data);
    expect([...env.ADMIN_KV.store.keys()].some((k) => k.startsWith('pay:link:'))).toBe(false);
  });

  it('CMA 3 + TL: timeout devuelve error controlado con la misma referencia, sin crear registro', async () => {
    const env = payEnv();
    mockAbortSoon();
    vi.stubGlobal('fetch', vi.fn(hangUntilAbort));
    const res = await worker.fetch(linkRequest({ amount: 1234, reference: REF }, await adminCookie(env)), env, ctx);
    expect(res.status).toBe(502);
    const data = await res.json();
    expect(data).toEqual({ ok: false, error: 'fintoc_timeout', reference: REF });
    assertNoSecrets(data);
    expect(fetch.mock.calls[0][1].headers['Idempotency-Key']).toBe(idempotencyKeyFor(REF));
    expect([...env.ADMIN_KV.store.keys()].some((k) => k.startsWith('pay:'))).toBe(false);
  });

  it('TL: tras timeout, el reintento con la misma referencia reusa la Idempotency-Key y un solo link', async () => {
    const env = payEnv();
    const cookie = await adminCookie(env);
    const byKey = new Map();
    let calls = 0;
    mockAbortSoon();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init = {}) => {
        calls += 1;
        const key = init.headers['Idempotency-Key'];
        if (!byKey.has(key)) {
          byKey.set(key, { id: LINK, object: 'payment_link', mode: 'test', url: 'https://pay.fintoc.com/' + LINK, amount: 1234, currency: 'CLP' });
        }
        if (calls === 1) return hangUntilAbort(_url, init);
        return jsonRes(byKey.get(key), 201);
      })
    );
    const first = await worker.fetch(linkRequest({ amount: 1234, reference: REF }, cookie), env, ctx);
    expect(first.status).toBe(502);
    expect((await first.json()).reference).toBe(REF);

    vi.restoreAllMocks();
    const retry = await worker.fetch(linkRequest({ amount: 1234, reference: REF }, cookie), env, ctx);
    expect(retry.status).toBe(201);
    const body = await retry.json();
    expect(body.link.linkId).toBe(LINK);
    const keys = fetch.mock.calls.map(([, init]) => init.headers['Idempotency-Key']);
    expect(keys).toEqual([idempotencyKeyFor(REF), idempotencyKeyFor(REF)]);
    expect([...env.ADMIN_KV.store.keys()].filter((k) => k.startsWith('pay:link:'))).toEqual(['pay:link:' + LINK]);
    assertNoSecrets(body);
  });

  it('TL: timeout al leer el body 201 responde fintoc_timeout con reference y no escribe KV', async () => {
    const env = payEnv();
    mockAbortSoon();
    vi.stubGlobal('fetch', vi.fn(async (_url, init = {}) => headersThenHangJson(201, init)));
    const res = await worker.fetch(linkRequest({ amount: 1234, reference: REF }, await adminCookie(env)), env, ctx);
    expect(res.status).toBe(502);
    const data = await res.json();
    expect(data).toEqual({ ok: false, error: 'fintoc_timeout', reference: REF });
    assertNoSecrets(data);
    expect(fetch.mock.calls[0][1].headers['Idempotency-Key']).toBe(idempotencyKeyFor(REF));
    expect([...env.ADMIN_KV.store.keys()].some((k) => k.startsWith('pay:'))).toBe(false);
  });

  it('TL: timeout al leer el body de error responde fintoc_timeout con reference', async () => {
    const env = payEnv();
    mockAbortSoon();
    vi.stubGlobal('fetch', vi.fn(async (_url, init = {}) => headersThenHangJson(500, init)));
    const res = await worker.fetch(linkRequest({ amount: 1234, reference: REF }, await adminCookie(env)), env, ctx);
    expect(res.status).toBe(502);
    const data = await res.json();
    expect(data).toEqual({ ok: false, error: 'fintoc_timeout', reference: REF });
    assertNoSecrets(data);
  });

  it('TL: tras timeout al leer el body, el reintento reusa la misma Idempotency-Key', async () => {
    const env = payEnv();
    const cookie = await adminCookie(env);
    mockAbortSoon();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init = {}) => {
        if (fetch.mock.calls.length === 1) return headersThenHangJson(201, init);
        return jsonRes({ id: LINK, object: 'payment_link', mode: 'test', url: 'https://pay.fintoc.com/' + LINK, amount: 1234, currency: 'CLP' }, 201);
      })
    );
    const first = await worker.fetch(linkRequest({ amount: 1234, reference: REF }, cookie), env, ctx);
    expect(first.status).toBe(502);
    expect((await first.json()).reference).toBe(REF);
    vi.restoreAllMocks();
    const retry = await worker.fetch(linkRequest({ amount: 1234, reference: REF }, cookie), env, ctx);
    expect(retry.status).toBe(201);
    const keys = fetch.mock.calls.map(([, init]) => init.headers['Idempotency-Key']);
    expect(keys).toEqual([idempotencyKeyFor(REF), idempotencyKeyFor(REF)]);
    assertNoSecrets(await retry.json());
  });
});

describe('GitHub API · redirect manual, 3xx y timeout', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('CMA 1/5: publicar un PR sigue funcionando y cada llamada usa redirect manual y timeout', async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
    vi.stubGlobal('fetch', githubSuccessFetch());
    const pr = await publishImagePr(githubPublishEnv(), IMAGE_ENTRY, new Uint8Array([1, 2, 3]), 'vientonorte');
    expect(pr).toMatchObject({ number: 7, html_url: 'https://github.com/vientonorte/mi-portafolio/pull/7' });
    expect(fetch.mock.calls.length).toBeGreaterThan(1);
    assertNoFollow(fetch);
    expect(timeoutSpy).toHaveBeenCalledWith(GITHUB_API_TIMEOUT_MS);
    for (const [, init] of fetch.mock.calls) {
      expect(init.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it('CMA 2: un 3xx es error y no hay segunda petición al Location', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).startsWith(REDIRECT_TO)) throw new Error('no debe seguir el redirect');
        return redirectRes(301);
      })
    );
    await expect(publishImagePr(githubPublishEnv(), IMAGE_ENTRY, new Uint8Array([1]), 'vientonorte')).rejects.toThrow(/redirección/);
    expect(fetch).toHaveBeenCalledTimes(1);
    assertNoFollow(fetch);
  });

  it('CMA 3: timeout devuelve error controlado sin el token', async () => {
    mockAbortSoon();
    vi.stubGlobal('fetch', vi.fn(hangUntilAbort));
    await expect(publishImagePr(githubPublishEnv(), IMAGE_ENTRY, new Uint8Array([1]), 'vientonorte')).rejects.toSatisfy((err) => {
      expect(err.message).toBe('GitHub no respondió a tiempo');
      expect(err.message).not.toContain(GH_TOKEN);
      return true;
    });
  });

  it('TL: timeout al leer res.json() en 200 OK se relanza y no se toma {} como éxito', async () => {
    mockAbortSoon();
    vi.stubGlobal('fetch', vi.fn(async (_url, init = {}) => headersThenHangJson(200, init)));
    await expect(publishImagePr(githubPublishEnv(), IMAGE_ENTRY, new Uint8Array([1]), 'vientonorte')).rejects.toSatisfy((err) => {
      expect(err.message).toBe('GitHub no respondió a tiempo');
      expect(err.message).not.toContain(GH_TOKEN);
      return true;
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('OAuth GitHub · ambas llamadas', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('CMA 1/5: login exitoso usa redirect manual y timeout en token y usuario', async () => {
    const env = oauthEnv();
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input) => {
        const url = typeof input === 'string' ? input : input.url;
        if (url === 'https://github.com/login/oauth/access_token') return jsonRes({ access_token: 'gho_fixture_access_only' });
        if (url === 'https://api.github.com/user') return jsonRes({ login: 'vientonorte', name: 'VN', avatar_url: 'https://example.test/a.png' });
        throw new Error('fetch no mockeado');
      })
    );
    const res = await oauthCallback(env);
    expect(res.status).toBe(302);
    expect(res.headers.get('Set-Cookie')).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(2);
    assertNoFollow(fetch);
    expect(timeoutSpy).toHaveBeenCalledWith(GITHUB_OAUTH_TIMEOUT_MS);
    expect(timeoutSpy.mock.calls.filter((c) => c[0] === GITHUB_OAUTH_TIMEOUT_MS)).toHaveLength(2);
  });

  it('CMA 2: 3xx en el intercambio de token es error y no pide el Location', async () => {
    const env = oauthEnv();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).startsWith(REDIRECT_TO)) throw new Error('no debe seguir el redirect');
        return redirectRes(302);
      })
    );
    const res = await oauthCallback(env);
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.ok).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
    assertNoFollow(fetch);
    assertNoSecrets(data);
  });

  it('CMA 2: 3xx en /user es error y no pide el Location', async () => {
    const env = oauthEnv();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input) => {
        const url = typeof input === 'string' ? input : input.url;
        if (url.startsWith(REDIRECT_TO)) throw new Error('no debe seguir el redirect');
        if (url === 'https://github.com/login/oauth/access_token') return jsonRes({ access_token: 'gho_fixture_access_only' });
        return redirectRes(307);
      })
    );
    const res = await oauthCallback(env);
    expect(res.status).toBe(401);
    expect(fetch).toHaveBeenCalledTimes(2);
    assertNoFollow(fetch);
    assertNoSecrets(await res.json());
  });

  it('CMA 3: timeout en token o en /user responde 502 sin secretos', async () => {
    mockAbortSoon();
    vi.stubGlobal('fetch', vi.fn(hangUntilAbort));
    const tokenTimeout = await oauthCallback(oauthEnv());
    expect(tokenTimeout.status).toBe(502);
    const tokenBody = await tokenTimeout.json();
    expect(tokenBody.error).toBe('GitHub OAuth no respondió a tiempo');
    assertNoSecrets(tokenBody);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input, init) => {
        const url = typeof input === 'string' ? input : input.url;
        if (url === 'https://github.com/login/oauth/access_token') return jsonRes({ access_token: 'gho_fixture_access_only' });
        return hangUntilAbort(url, init);
      })
    );
    const userTimeout = await oauthCallback(oauthEnv());
    expect(userTimeout.status).toBe(502);
    const userBody = await userTimeout.json();
    expect(userBody.error).toBe('GitHub OAuth no respondió a tiempo');
    assertNoSecrets(userBody);
  });

  it('TL: timeout al leer el body del token o de /user responde 502, no 401', async () => {
    mockAbortSoon();
    vi.stubGlobal('fetch', vi.fn(async (_url, init = {}) => headersThenHangJson(200, init)));
    const tokenTimeout = await oauthCallback(oauthEnv());
    expect(tokenTimeout.status).toBe(502);
    const tokenBody = await tokenTimeout.json();
    expect(tokenBody.error).toBe('GitHub OAuth no respondió a tiempo');
    assertNoSecrets(tokenBody);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input, init = {}) => {
        const url = typeof input === 'string' ? input : input.url;
        if (url === 'https://github.com/login/oauth/access_token') return jsonRes({ access_token: 'gho_fixture_access_only' });
        return headersThenHangJson(200, init);
      })
    );
    const userTimeout = await oauthCallback(oauthEnv());
    expect(userTimeout.status).toBe(502);
    const userBody = await userTimeout.json();
    expect(userBody.error).toBe('GitHub OAuth no respondió a tiempo');
    assertNoSecrets(userBody);
  });
});

describe('GA4 MP · redirect manual, 3xx y timeout de 2 s', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const env = { GA4_MP_API_SECRET: MP_SECRET, GA4_MEASUREMENT_ID: 'G-TESTONLY' };

  it('CMA 1/4/5: el envío exitoso usa redirect manual y AbortSignal.timeout(2000)', async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })));
    const r = await sendGa4MpEvent(env, { eventName: 'lead_server', params: {} });
    expect(r).toEqual({ ok: true, status: 204 });
    const [, init] = fetch.mock.calls[0];
    expect(init.redirect).toBe('manual');
    expect(timeoutSpy).toHaveBeenCalledWith(2000);
    expect(MP_TIMEOUT_MS).toBe(2000);
  });

  it('readJsonLimited lee por stream y corta al superar 64 KiB', async () => {
    let pulled = 0;
    const chunk = new Uint8Array(16 * 1024);
    const stream = new ReadableStream({
      pull(controller) {
        pulled += 1;
        controller.enqueue(chunk);
        if (pulled >= 20) controller.close();
      },
    });
    const res = new Response(stream);
    await expect(readJsonLimited(res)).rejects.toMatchObject({ code: 'response_too_large' });
    expect(pulled).toBeLessThan(20);
    expect(pulled * chunk.byteLength).toBeGreaterThan(MP_MAX_RESPONSE_BYTES);
  });

  it('readJsonLimited parsea un JSON bajo el tope', async () => {
    const res = new Response(JSON.stringify({ id: 1, live_mode: false }));
    await expect(readJsonLimited(res)).resolves.toEqual({ id: 1, live_mode: false });
  });

  it('CMA 2: un 3xx es error y no hay segunda petición', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).startsWith(REDIRECT_TO)) throw new Error('no debe seguir el redirect');
        return redirectRes(302);
      })
    );
    const r = await sendGa4MpEvent(env, { eventName: 'lead_server', params: {} });
    expect(r).toEqual({ ok: false, status: 302 });
    expect(fetch).toHaveBeenCalledTimes(1);
    assertNoFollow(fetch);
    assertNoSecrets(r);
  });
});
