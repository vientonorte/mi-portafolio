import { corsHeaders, isAllowedOrigin, json, strictAllowedOrigin } from './lib/cors.js';
import { isSharePath } from './lib/public-paths.js';
import { readSession, clearSessionCookie } from './lib/session.js';
import { handleContact } from './contact.js';
import { handleGithubAuth, handleGithubCallback } from './admin/github-auth.js';
import { handleBootstrap, handleBootstrapForm, handleBootstrapPage } from './admin/bootstrap.js';
import {
  handlePasskeyRegisterBegin,
  handlePasskeyRegisterFinish,
  handlePasskeyLoginBegin,
  handlePasskeyLoginFinish,
  hasPasskey,
} from './admin/passkey.js';
import {
  handlePublicManifest,
  handleListImages,
  handleCreateImage,
  handleUploadImage,
  handlePatchImage,
  handleDeleteImage,
  handlePublishImage,
} from './admin/images.js';
import {
  handleCreateBooking,
  handleCreateDiagnostico,
  handleCreateLead,
  hasTrustedBookingWebhookKey,
  handleGetCases,
  handleGetCompany,
  handleGetServices,
  handleGetSkill,
  handleGetSkills,
  handleHealth,
} from './api/public.js';
import {
  handleAdminCatalog,
  handleListCollection,
  handleOverview,
  handlePatchCollection,
} from './api/admin-data.js';
import { handleMcp } from './mcp/server.js';
import { handleShare } from './api/share.js';
import { handleDemoHeatIngest, handleDemoHeatRead } from './api/demo-heat.js';
import {
  handleCreatePaymentLink,
  handleFintocWebhook,
  handlePaymentStatus,
  handleListPaymentRecords,
} from './api/fintoc.js';
import { handlePayCheckout, handlePayConfig, paymentsDisabledResponse } from './api/mercadopago.js';
import { handlePayReturn } from './lib/pay-catalog.js';
import { handlePayReconcile, handlePayReconcileScheduled } from './api/pay-reconcile.js';
import { paymentsEnabled } from './lib/payments-mode.js';

export { RateLimitCounter } from './durable/rate-limit-counter.js';
export { PayLedger } from './durable/pay-ledger.js';

// QR FRUTA retirado. No cuenta, no lee ni escribe KV, no reenvía la query (claves).
const QR_REDIRECT = 'https://vientonorte.io/contacto/';
const ROOT_REDIRECT = 'https://vientonorte.io/';

function isQrPath(path) {
  return path === '/q' || path.startsWith('/q/');
}

function isStatsGone(path) {
  return path === '/stats' || path === '/stats/';
}

function redirectExact(location) {
  return new Response(null, {
    status: 301,
    headers: {
      Location: location,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

function isAdminWrite(path, method) {
  if (!path.startsWith('/api/admin/')) return false;
  return method === 'POST' || method === 'PATCH' || method === 'PUT' || method === 'DELETE';
}

function rejectDisallowedWriteOrigin(request, env) {
  if (strictAllowedOrigin(request, env)) return null;
  return json({ ok: false, error: 'Origen no permitido' }, 403);
}

function qrGone() {
  return new Response('Gone', {
    status: 410,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'text/plain; charset=utf-8',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex',
    },
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // HOTFIX C1: passkey login/registro desactivado hasta tener verificación WebAuthn real.
    // Cortocircuito antes de cualquier handler (y antes de CORS) → 404 para todo método.
    if (path === '/api/admin/auth/passkey' || path.startsWith('/api/admin/auth/passkey/')) {
      return json({ ok: false, error: 'Not found' }, 404);
    }

    // QR FRUTA retirado, antes de CORS y sin tocar env ni KV.
    if (path === '/' && request.method === 'GET') {
      return redirectExact(ROOT_REDIRECT);
    }
    if (isQrPath(path)) {
      return redirectExact(QR_REDIRECT);
    }
    if (isStatsGone(path)) {
      return qrGone();
    }

    // Fintoc webhook (modo prueba): servidor a servidor, sin CORS; autenticado por firma.
    if (path === '/api/pay/webhook' && request.method === 'POST') {
      return handleFintocWebhook(request, env);
    }

    // Mercado Pago: con PAYMENTS_MODE off, /api/pay/mp/* responde 503.
    // El webhook de PR B entra aquí, antes del filtro de Origin.
    if (path.startsWith('/api/pay/mp/')) {
      if (!paymentsEnabled(env, request)) return paymentsDisabledResponse();
    }

    // Retorno de Checkout Pro. No marca pagado. Sin Origin: es una navegación.
    if (path === '/api/pay/return' && request.method === 'GET') {
      return handlePayReturn(url);
    }

    if (path === '/admin-gate' && request.method === 'GET') {
      return handleBootstrapPage();
    }
    if (path === '/api/admin/auth/bootstrap-form' && request.method === 'POST') {
      const denied = rejectDisallowedWriteOrigin(request, env);
      if (denied) return denied;
      return handleBootstrapForm(request, env);
    }
    if (isSharePath(path)) {
      return handleShare(url);
    }

    const origin = isAllowedOrigin(request, env);
    if (!origin) return new Response('Forbidden', { status: 403 });

    const cors = corsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    // Escrituras del navegador: Origin obligatorio y de la lista. El puente de
    // Calendar autenticado queda exento solo con clave válida en cabecera.
    // Sin cabecera no se consulta isTrustedBookingWebhook: un booking público
    // no genera el aviso de clave ausente. Sin clave válida no hay exención.
    const bookingBridge =
      path === '/api/booking' &&
      request.method === 'POST' &&
      hasTrustedBookingWebhookKey(request, env);
    const browserWrite =
      (path === '/api/contact' && request.method === 'POST') ||
      (path === '/api/leads' && request.method === 'POST') ||
      (path === '/api/booking' && request.method === 'POST' && !bookingBridge) ||
      (path === '/api/diagnostico' && request.method === 'POST') ||
      (path === '/api/demo/heat' && request.method === 'POST') ||
      (path === '/api/pay/link' && request.method === 'POST') ||
      (path === '/api/pay/checkout' && request.method === 'POST') ||
      isAdminWrite(path, request.method);
    if (browserWrite) {
      const denied = rejectDisallowedWriteOrigin(request, env);
      if (denied) return denied;
    }

    // ── Health + catálogo público ──
    if (path === '/api/health' && request.method === 'GET') {
      return handleHealth(env, cors);
    }
    if (path === '/api/services' && request.method === 'GET') {
      return handleGetServices(cors);
    }
    if (path === '/api/cases' && request.method === 'GET') {
      return handleGetCases(cors);
    }
    if (path === '/api/company' && request.method === 'GET') {
      return handleGetCompany(cors);
    }
    if (path === '/api/skills' && request.method === 'GET') {
      return handleGetSkills(env, cors, url.searchParams.get('kind'));
    }
    if (path.startsWith('/api/skills/') && request.method === 'GET') {
      return handleGetSkill(path.slice('/api/skills/'.length), cors);
    }

    // ── Escritura pública ──
    if (path === '/api/contact' && request.method === 'POST') {
      return handleContact(request, env, cors, ctx);
    }
    if (path === '/api/leads' && request.method === 'POST') {
      return handleCreateLead(request, env, cors, { ctx });
    }
    if (path === '/api/booking' && request.method === 'POST') {
      return handleCreateBooking(request, env, cors, ctx);
    }
    if (path === '/api/diagnostico' && request.method === 'POST') {
      return handleCreateDiagnostico(request, env, cors);
    }
    if (path === '/api/demo/heat' && request.method === 'POST') {
      return handleDemoHeatIngest(request, env, cors, ctx);
    }

    // ── Cobro Fintoc (modo prueba) ──
    if (path === '/api/pay/link' && request.method === 'POST') {
      return handleCreatePaymentLink(request, env, cors);
    }
    if (path === '/api/pay/status' && request.method === 'GET') {
      return handlePaymentStatus(request, env, cors, url);
    }
    if (path === '/api/pay/config' && request.method === 'GET') {
      return handlePayConfig(env, cors, request);
    }
    if (path === '/api/pay/checkout' && request.method === 'POST') {
      return handlePayCheckout(request, env, cors);
    }
    if (path === '/api/admin/pay/records' && request.method === 'GET') {
      return handleListPaymentRecords(request, env, cors);
    }
    if (path === '/api/admin/pay/mp/reconcile' && request.method === 'POST') {
      return handlePayReconcile(request, env, cors);
    }

    // ── MCP (JSON-RPC) ──
    if (path === '/mcp' || path === '/api/mcp') {
      return handleMcp(request, env, cors);
    }

    // ── Manifest público ──
    if (path === '/api/images/manifest' && request.method === 'GET') {
      return handlePublicManifest(env, cors);
    }

    // ── GitHub OAuth (@vientonorte) ──
    if (path === '/api/admin/auth/github' && request.method === 'GET') {
      return handleGithubAuth(request, env, cors, url);
    }
    if (path === '/api/admin/auth/github/callback' && request.method === 'GET') {
      return handleGithubCallback(request, env, cors, url);
    }
    if (path === '/api/admin/auth/bootstrap' && request.method === 'POST') {
      return handleBootstrap(request, env, cors);
    }

    // ── Passkey ──
    if (path === '/api/admin/auth/passkey/register/begin' && request.method === 'POST') {
      return handlePasskeyRegisterBegin(request, env, cors);
    }
    if (path === '/api/admin/auth/passkey/register/finish' && request.method === 'POST') {
      return handlePasskeyRegisterFinish(request, env, cors);
    }
    if (path === '/api/admin/auth/passkey/login/begin' && request.method === 'POST') {
      return handlePasskeyLoginBegin(request, env, cors);
    }
    if (path === '/api/admin/auth/passkey/login/finish' && request.method === 'POST') {
      return handlePasskeyLoginFinish(request, env, cors);
    }

    // ── Sesión ──
    if (path === '/api/admin/auth/session' && request.method === 'GET') {
      const user = await readSession(request, env);
      const passkey = await hasPasskey(env);
      if (!user) return json({ ok: false }, 200, cors);
      return json({ ok: true, user: user.login, passkeyRegistered: passkey }, 200, cors);
    }
    if (path === '/api/admin/auth/logout' && request.method === 'POST') {
      return json({ ok: true }, 200, { ...cors, 'Set-Cookie': clearSessionCookie() });
    }

    // ── Admin data browser ──
    if (path === '/api/admin/overview' && request.method === 'GET') {
      return handleOverview(request, env, cors);
    }
    if (path === '/api/admin/demo/heat' && request.method === 'GET') {
      return handleDemoHeatRead(request, env, cors);
    }
    if (path === '/api/admin/services' && request.method === 'GET') {
      return handleAdminCatalog(request, env, cors, 'services');
    }
    if (path === '/api/admin/cases' && request.method === 'GET') {
      return handleAdminCatalog(request, env, cors, 'cases');
    }

    const collectionMatch = path.match(/^\/api\/admin\/(leads|bookings|diagnosticos)$/);
    if (collectionMatch && request.method === 'GET') {
      return handleListCollection(request, env, cors, collectionMatch[1]);
    }

    const collectionItemMatch = path.match(
      /^\/api\/admin\/(leads|bookings|diagnosticos)\/([^/]+)$/
    );
    if (collectionItemMatch && request.method === 'PATCH') {
      return handlePatchCollection(
        request,
        env,
        cors,
        collectionItemMatch[1],
        decodeURIComponent(collectionItemMatch[2])
      );
    }

    // ── Imágenes admin ──
    if (path === '/api/admin/images' && request.method === 'GET') {
      return handleListImages(request, env, cors);
    }
    if (path === '/api/admin/images' && request.method === 'POST') {
      return handleCreateImage(request, env, cors);
    }

    const publishMatch = path.match(/^\/api\/admin\/images\/([^/]+)\/publish$/);
    if (publishMatch && request.method === 'POST') {
      return handlePublishImage(request, env, cors, decodeURIComponent(publishMatch[1]));
    }

    const imageMatch = path.match(/^\/api\/admin\/images\/([^/]+)$/);
    if (imageMatch) {
      const imageId = decodeURIComponent(imageMatch[1]);
      if (request.method === 'POST') return handleUploadImage(request, env, cors, imageId);
      if (request.method === 'PATCH') return handlePatchImage(request, env, cors, imageId);
      if (request.method === 'DELETE') return handleDeleteImage(request, env, cors, imageId);
    }

    return json({ ok: false, error: 'Not found' }, 404, cors);
  },

  // Cron diario de conciliación. wrangler.toml no declara [triggers]: no corre solo.
  // Si más adelante se agrega un cron, PAYMENTS_MODE=off lo deja inerte.
  async scheduled(event, env, ctx) {
    await handlePayReconcileScheduled(env);
  },
};
