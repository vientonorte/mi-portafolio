import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    // PROXY_HEADER: misma fuente que backend/server.js (backend/.env.local, ignorado por git),
    // o la variable de entorno del proceso. Solo lo usa el dev server de Vite, que agrega
    // X-App-Proxy desde Node al reenviar a /api-proxy y /ws-proxy. No va al bundle del
    // navegador (sin define) ni a wrangler [vars].
    const backendEnv = loadEnv(mode, path.resolve(import.meta.dirname, '../backend'), '');
    const proxyHeader = process.env.PROXY_HEADER || backendEnv.PROXY_HEADER || env.PROXY_HEADER || '';
    if (!proxyHeader) {
      console.warn('[vite] PROXY_HEADER vacío: el backend responderá 403 en /api-proxy. Defínelo en backend/.env.local (ignorado por git).');
    }
    return {
      define: {
        // This is just generic value for the GEMINI API key.
        // This is not used at all, and can be ignored!
        'process.env.API_KEY' : JSON.stringify('api-key-this-is-not-used-can-be-ignored!'),
      },
      server: {
        proxy: {
          //Target your Node.js backend. El dev server agrega X-App-Proxy desde Node.
          '/api-proxy': { target: 'http://localhost:5000', headers: { 'X-App-Proxy': proxyHeader } },
          '/ws-proxy': { target: 'ws://localhost:5000', ws: true, configure: (p) => p.on('proxyReqWs', (req) => req.setHeader('X-App-Proxy', proxyHeader)) },
        },
      },
      plugins: react(),
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
