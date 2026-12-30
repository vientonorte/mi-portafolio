/**
 * Publicación CMS a GitHub: solo un 404 real cuenta como rama o archivo inexistente.
 * Cualquier otro fallo (timeout, redirección, red u otro estado) se propaga sin escribir.
 * Mocks locales; fixtures sintéticos; sin secretos ni PII.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { publishImagePr } from '../admin/github-content.js';

const GH_TOKEN = 'gh_fixture_token_only';
const REDIRECT_TO = 'https://redirect.example.test/next';
const IMAGE_ENTRY = { id: 'branding.ogPortfolio', path: 'og-portfolio.png', role: 'share_home' };
const FILE_SHA = 'sha_file_fixture';
const MAIN_SHA = 'sha_main_fixture';
const BRANCH_SHA = 'sha_branch_fixture';

function githubPublishEnv() {
  return { GITHUB_CONTENTS_TOKEN: GH_TOKEN, GH_OWNER: 'vientonorte', GH_REPO: 'mi-portafolio' };
}

function jsonRes(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function redirectRes(status = 302) {
  return new Response(null, { status, headers: { Location: REDIRECT_TO } });
}

function requestUrl(input) {
  return typeof input === 'string' ? input : input.url;
}

function requestMethod(init = {}) {
  return (init.method || 'GET').toUpperCase();
}

function isMainRef(url) {
  return url.includes('/git/ref/heads/main');
}

function isBranchRef(url) {
  return url.includes('/git/ref/heads/') && !isMainRef(url);
}

function isCreateRef(url, method) {
  return url.endsWith('/git/refs') && method === 'POST';
}

function isContentsGet(url, method) {
  return url.includes('/contents/') && method === 'GET';
}

function isContentsPut(url, method) {
  return url.includes('/contents/') && method === 'PUT';
}

function isListPulls(url, method) {
  return url.includes('/pulls?') && method === 'GET';
}

function isCreatePull(url, method) {
  return url.endsWith('/pulls') && method === 'POST';
}

function hangUntilAbort(_url, init = {}) {
  return new Promise((_, reject) => {
    init.signal?.addEventListener('abort', () => reject(init.signal.reason ?? new DOMException('timeout', 'TimeoutError')));
  });
}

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

function githubCalls(fetchMock) {
  return fetchMock.mock.calls.map(([input, init = {}]) => ({
    url: requestUrl(input),
    method: requestMethod(init),
    body: init.body ? JSON.parse(init.body) : undefined,
  }));
}

function wroteBranch(fetchMock) {
  return githubCalls(fetchMock).some((c) => isCreateRef(c.url, c.method));
}

function wroteFile(fetchMock) {
  return githubCalls(fetchMock).some((c) => isContentsPut(c.url, c.method));
}

function filePutBody(fetchMock) {
  return githubCalls(fetchMock).find((c) => isContentsPut(c.url, c.method))?.body;
}

/**
 * Fetch de GitHub con respuestas por etapa.
 * Por defecto: main existe, rama 404, archivo 404, PR nuevo.
 */
function githubFetch(overrides = {}) {
  return vi.fn(async (input, init = {}) => {
    const url = requestUrl(input);
    const method = requestMethod(init);
    if (url.startsWith(REDIRECT_TO)) throw new Error('no debe seguir el redirect');

    if (isMainRef(url) && method === 'GET') {
      return overrides.main ? overrides.main(url, init) : jsonRes({ object: { sha: MAIN_SHA } });
    }
    if (isBranchRef(url) && method === 'GET') {
      return overrides.branch ? overrides.branch(url, init) : jsonRes({ message: 'Not Found' }, 404);
    }
    if (isCreateRef(url, method)) {
      return overrides.createBranch ? overrides.createBranch(url, init) : jsonRes({ ref: 'refs/heads/cms' }, 201);
    }
    if (isContentsGet(url, method)) {
      return overrides.file ? overrides.file(url, init) : jsonRes({ message: 'Not Found' }, 404);
    }
    if (isContentsPut(url, method)) {
      return overrides.putFile ? overrides.putFile(url, init) : jsonRes({ content: { path: 'public/og-portfolio.png' } });
    }
    if (isListPulls(url, method)) {
      return overrides.listPulls ? overrides.listPulls(url, init) : jsonRes([]);
    }
    if (isCreatePull(url, method)) {
      return overrides.createPull
        ? overrides.createPull(url, init)
        : jsonRes({ number: 7, html_url: 'https://github.com/vientonorte/mi-portafolio/pull/7' }, 201);
    }
    throw new Error(`fetch no mockeado: ${method} ${url}`);
  });
}

async function publish() {
  return publishImagePr(githubPublishEnv(), IMAGE_ENTRY, new Uint8Array([1, 2, 3]), 'vientonorte');
}

describe('github-content · 404 real vs otros fallos', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('404 de rama y de archivo: crea la rama y escribe el archivo sin sha', async () => {
    vi.stubGlobal('fetch', githubFetch());
    const pr = await publish();
    expect(pr).toMatchObject({ number: 7, html_url: 'https://github.com/vientonorte/mi-portafolio/pull/7' });
    expect(wroteBranch(fetch)).toBe(true);
    expect(wroteFile(fetch)).toBe(true);
    expect(filePutBody(fetch).sha).toBeUndefined();
  });

  it('rama y archivo existentes: no crea la rama y escribe con el sha actual', async () => {
    vi.stubGlobal(
      'fetch',
      githubFetch({
        branch: async () => jsonRes({ object: { sha: BRANCH_SHA } }),
        file: async () => jsonRes({ sha: FILE_SHA }),
      })
    );
    const pr = await publish();
    expect(pr.number).toBe(7);
    expect(wroteBranch(fetch)).toBe(false);
    expect(filePutBody(fetch).sha).toBe(FILE_SHA);
  });

  it('timeout al consultar la rama: propaga el error y no crea rama ni escribe', async () => {
    mockAbortSoon();
    vi.stubGlobal(
      'fetch',
      githubFetch({
        branch: (url, init) => hangUntilAbort(url, init),
      })
    );
    await expect(publish()).rejects.toThrow('GitHub no respondió a tiempo');
    expect(wroteBranch(fetch)).toBe(false);
    expect(wroteFile(fetch)).toBe(false);
  });

  it('timeout al leer el body de la rama: propaga el error y no escribe', async () => {
    mockAbortSoon();
    vi.stubGlobal(
      'fetch',
      githubFetch({
        branch: (_url, init) => headersThenHangJson(200, init),
      })
    );
    await expect(publish()).rejects.toThrow('GitHub no respondió a tiempo');
    expect(wroteBranch(fetch)).toBe(false);
    expect(wroteFile(fetch)).toBe(false);
  });

  it('redirección al consultar la rama: propaga el error y no escribe', async () => {
    vi.stubGlobal(
      'fetch',
      githubFetch({
        branch: async () => redirectRes(302),
      })
    );
    await expect(publish()).rejects.toThrow(/redirección/);
    expect(wroteBranch(fetch)).toBe(false);
    expect(wroteFile(fetch)).toBe(false);
    expect(githubCalls(fetch).some((c) => c.url.startsWith(REDIRECT_TO))).toBe(false);
  });

  it('JSON ilegible al consultar la rama: propaga el error y no escribe', async () => {
    vi.stubGlobal(
      'fetch',
      githubFetch({
        branch: async () => new Response('no-json', { status: 200, headers: { 'Content-Type': 'application/json' } }),
      })
    );
    await expect(publish()).rejects.toThrow();
    expect(wroteBranch(fetch)).toBe(false);
    expect(wroteFile(fetch)).toBe(false);
  });

  it('error de red al consultar la rama: propaga el error y no escribe', async () => {
    vi.stubGlobal(
      'fetch',
      githubFetch({
        branch: async () => {
          throw new TypeError('fetch failed');
        },
      })
    );
    await expect(publish()).rejects.toThrow('GitHub no disponible');
    expect(wroteBranch(fetch)).toBe(false);
    expect(wroteFile(fetch)).toBe(false);
  });

  it.each([401, 403, 409, 422, 500, 502])(
    'estado %s al consultar la rama: propaga el error y no escribe',
    async (status) => {
      vi.stubGlobal(
        'fetch',
        githubFetch({
          branch: async () => jsonRes({ message: `GitHub ${status}` }, status),
        })
      );
      await expect(publish()).rejects.toThrow();
      expect(wroteBranch(fetch)).toBe(false);
      expect(wroteFile(fetch)).toBe(false);
    }
  );

  it('timeout al consultar el archivo: propaga el error y no escribe el archivo', async () => {
    mockAbortSoon();
    vi.stubGlobal(
      'fetch',
      githubFetch({
        file: (url, init) => hangUntilAbort(url, init),
      })
    );
    await expect(publish()).rejects.toThrow('GitHub no respondió a tiempo');
    expect(wroteFile(fetch)).toBe(false);
  });

  it('timeout al leer el body del archivo: propaga el error y no escribe', async () => {
    mockAbortSoon();
    vi.stubGlobal(
      'fetch',
      githubFetch({
        file: (_url, init) => headersThenHangJson(200, init),
      })
    );
    await expect(publish()).rejects.toThrow('GitHub no respondió a tiempo');
    expect(wroteFile(fetch)).toBe(false);
  });

  it('redirección al consultar el archivo: propaga el error y no escribe', async () => {
    vi.stubGlobal(
      'fetch',
      githubFetch({
        file: async () => redirectRes(301),
      })
    );
    await expect(publish()).rejects.toThrow(/redirección/);
    expect(wroteFile(fetch)).toBe(false);
    expect(githubCalls(fetch).some((c) => c.url.startsWith(REDIRECT_TO))).toBe(false);
  });

  it('JSON ilegible al consultar el archivo: propaga el error y no escribe sin sha', async () => {
    vi.stubGlobal(
      'fetch',
      githubFetch({
        file: async () => new Response('no-json', { status: 200, headers: { 'Content-Type': 'application/json' } }),
      })
    );
    await expect(publish()).rejects.toThrow();
    expect(wroteFile(fetch)).toBe(false);
  });

  it('error de red al consultar el archivo: propaga el error y no escribe', async () => {
    vi.stubGlobal(
      'fetch',
      githubFetch({
        file: async () => {
          throw new TypeError('fetch failed');
        },
      })
    );
    await expect(publish()).rejects.toThrow('GitHub no disponible');
    expect(wroteFile(fetch)).toBe(false);
  });

  it.each([401, 403, 409, 422, 500, 502])(
    'estado %s al consultar el archivo: propaga el error y no escribe sin sha',
    async (status) => {
      vi.stubGlobal(
        'fetch',
        githubFetch({
          file: async () => jsonRes({ message: `GitHub ${status}` }, status),
        })
      );
      await expect(publish()).rejects.toThrow();
      expect(wroteFile(fetch)).toBe(false);
    }
  );
});
