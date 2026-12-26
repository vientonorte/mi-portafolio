/**
 * A6 · stripControl en name, intent y source de POST /api/contact (diferido por Hackdr a H3).
 * Sin CRLF en el asunto ni líneas falsas en el cuerpo del correo (texto y HTML), ni en KV.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleContact } from '../contact.js';

const CORS = { 'Access-Control-Allow-Origin': 'https://vientonorte.io' };

function makeEnv() {
  const store = new Map();
  return {
    store,
    ADMIN_KV: {
      get: vi.fn(async (k) => store.get(k) ?? null),
      put: vi.fn(async (k, v) => {
        store.set(k, v);
      }),
    },
    CONTACT_INBOX: 'inbox@vientonorte.test',
    EMAIL: { send: vi.fn(async () => {}) },
  };
}

const req = (payload) =>
  new Request('https://contact.vientonorte.io/api/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://vientonorte.io', 'CF-Connecting-IP': '203.0.113.50' },
    body: JSON.stringify(payload),
  });

const VALID = {
  name: 'Ana Prueba',
  email: 'ana@empresa.test',
  message: 'Quiero una auditoría de accesibilidad para mi sitio.',
  consent: true,
  formStartedAt: () => Date.now() - 10_000,
};
const body = (extra = {}) => ({ ...VALID, formStartedAt: VALID.formStartedAt(), ...extra });

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })));
});
afterEach(() => vi.unstubAllGlobals());

describe('A6 · /api/contact sin inyección de líneas', () => {
  it('name/intent/source con CRLF: asunto de una línea y sin líneas falsas en el cuerpo', async () => {
    const env = makeEnv();
    const res = await handleContact(
      req(
        body({
          name: 'Ana\r\nBcc: victima@evil.example',
          intent: 'consulting\r\nBcc: x@evil.example',
          source: 'form\nEmail: falso@evil.example',
        })
      ),
      env,
      CORS,
      { waitUntil() {} }
    );
    expect(res.status).toBe(200);

    const admin = env.EMAIL.send.mock.calls[0][0];
    expect(admin.subject).not.toMatch(/[\r\n]/);
    expect(admin.subject).toBe('VN · consulting Bcc: x@evil.example · Ana Bcc: victima@evil.example');
    expect(admin.replyTo.name).not.toMatch(/[\r\n]/);
    expect(admin.from.name).toBe('Viento Norte');

    // Cuerpo: cada campo en su línea; ninguna línea nueva arranca con un encabezado falso.
    const lines = admin.text.split('\n');
    for (const fake of ['Bcc:', 'Email: falso']) {
      expect(lines.some((l) => l.startsWith(fake))).toBe(false);
    }
    expect(lines.filter((l) => l.startsWith('Nombre: '))).toHaveLength(1);
    expect(lines.filter((l) => l.startsWith('Motivo: '))).toHaveLength(1);
    expect(lines.filter((l) => l.startsWith('Canal: '))).toHaveLength(1);
    expect(lines.filter((l) => l.startsWith('Email: '))).toHaveLength(1);
    expect(admin.html).not.toMatch(/Nombre:[^<]*[\r\n]/);

    const [lead] = JSON.parse(env.store.get('vn:leads'));
    for (const f of ['name', 'intent', 'source']) expect(lead[f]).not.toMatch(/[\r\n]/);
    expect(lead.name).toBe('Ana Bcc: victima@evil.example');
  });

  it('name solo con caracteres de control → "Nombre inválido" (se valida ya limpio)', async () => {
    const env = makeEnv();
    const res = await handleContact(req(body({ name: '\u0001\u0002\u0003' })), env, CORS, { waitUntil() {} });
    expect(res.status).toBe(400);
    expect(env.EMAIL.send).not.toHaveBeenCalled();
    expect(env.store.has('vn:leads')).toBe(false);
  });

  it('valores normales no cambian (nombre con tildes, intent con espacios, source por defecto)', async () => {
    const env = makeEnv();
    const res = await handleContact(req(body({ name: '  José Ñandú ', intent: 'Web nueva' })), env, CORS, { waitUntil() {} });
    expect(res.status).toBe(200);
    const admin = env.EMAIL.send.mock.calls[0][0];
    expect(admin.subject).toBe('VN · Web nueva · José Ñandú');
    const [lead] = JSON.parse(env.store.get('vn:leads'));
    expect(lead).toMatchObject({ name: 'José Ñandú', intent: 'Web nueva', source: 'form' });
  });
});
