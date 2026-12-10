import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    // PROXY_HEADER: misma fuente que backend/server.js (backend/.env.local, ignorado por git),
    // o la variable de entorno del proceso. Se inyecta en el shim en tiempo de build/dev;
    // nunca se escribe en el código ni en wrangler [vars].
    const backendEnv = loadEnv(mode, path.resolve(import.meta.dirname, '../backend'), '');
    const proxyHeader = process.env.PROXY_HEADER || backendEnv.PROXY_HEADER || env.PROXY_HEADER || '';
    return {
      define: {
        // This is just generic value for the GEMINI API key.
        // This is not used at all, and can be ignored!
        'process.env.API_KEY' : JSON.stringify('api-key-this-is-not-used-can-be-ignored!'),
        'process.env.PROXY_HEADER': JSON.stringify(proxyHeader),
      },
      server: {
        proxy: {
          //Target your Node.js backend
          '/api-proxy': 'http://localhost:5000',
          '/ws-proxy': {target: 'ws://localhost:5000', ws: true},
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
