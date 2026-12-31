/**
 * Build dedicado de la ficha /sobre-mi/ para ro.vientonorte.io (`npm run build:ro` → dist-ro/).
 * Una sola entrada (sobre-mi/index.html → src/sobre-mi/entry-client.tsx); no importa App ni el HashRouter.
 * CanonicalSobreMi importa PortfolioFrame desde `../App`: aquí ese import (y solo ese) se resuelve a
 * src/ro/app-shim.ts. Si algo más llega a src/App.tsx, el build falla.
 * No toca el build del apex: vite.config.ts y el código del apex siguen igual; aquí se quita el prerender de servicios.
 * El prerender de la ficha y la copia de assets públicos referenciados los hace scripts/build-ro.mjs.
 */
import path from 'path';
import { defineConfig, type Plugin, type PluginOption, type UserConfig } from 'vite';
import apex from './vite.config';

const base = apex as UserConfig;
const isSsrChild = Boolean(process.env.VN_SSR_CHILD);
const plugins = (base.plugins ?? []).flat().filter(
  (p) => !(p && typeof p === 'object' && 'name' in p && p.name === 'vn-prerender-servicios'),
) as PluginOption[];

const appModule = path.resolve(__dirname, 'src/App.tsx');
const canonicalSobreMi = path.resolve(__dirname, 'src/sobre-mi/CanonicalSobreMi.tsx');
const appShim = path.resolve(__dirname, 'src/ro/app-shim.ts');

const navigablePrototypes = path.resolve(__dirname, 'src/data/navigable-prototypes.ts');
const roNavigablePrototypes = path.resolve(__dirname, 'src/ro/navigable-prototypes.ro.ts');

/** Normaliza rutas de Windows (\\) a Unix (/) para comparaciones con IDs de Vite. */
const normalizePath = (id: string): string => id.replace(/\\/g, '/').split('?')[0];

/** Lista vacía del apex → fichas de ro. Ningún build del apex importa el módulo de ro. */
function vnRoPrototypes(): Plugin {
  return {
    name: 'vn-ro-prototypes',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || !source.includes('navigable-prototypes')) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (resolved && normalizePath(resolved.id) === normalizePath(navigablePrototypes)) return roNavigablePrototypes;
      return resolved;
    },
  };
}

/** `../App` desde CanonicalSobreMi → src/ro/app-shim.ts. Cualquier otra llegada a src/App.tsx = error. */
function vnRoNoApp(): Plugin {
  return {
    name: 'vn-ro-no-app',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer) return null;
      const from = normalizePath(importer);
      if (from === normalizePath(canonicalSobreMi) && source === '../App') return appShim;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (resolved && normalizePath(resolved.id) === normalizePath(appModule)) {
        throw new Error(`build:ro · ${path.relative(__dirname, from)} importa src/App.tsx; la ficha de ro no puede arrastrar el router de App`);
      }
      return resolved;
    },
  };
}

export default defineConfig({
  ...base,
  // El apex no define este flag: el pill de copywriting no entra en dist/sobre-mi/.
  define: {
    ...(typeof base.define === 'object' && base.define ? base.define : {}),
    'import.meta.env.VITE_RO_PORTFOLIO': JSON.stringify('1'),
    'import.meta.env.VITE_RO_CANONICAL': JSON.stringify('https://ro.vientonorte.io/'),
  },
  plugins: [vnRoNoApp(), vnRoPrototypes(), ...plugins],
  // Los assets de public/ se copian por referencia en scripts/build-ro.mjs (sin CV, sin sw.js, sin el sitio entero).
  publicDir: false,
  build: {
    ...base.build,
    outDir: 'dist-ro',
    emptyOutDir: true,
    rollupOptions: {
      ...base.build?.rollupOptions,
      input: isSsrChild ? undefined : { sobreMi: path.resolve(__dirname, 'sobre-mi/index.html') },
    },
  },
});
