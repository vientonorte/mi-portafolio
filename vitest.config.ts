import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react-swc';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

const isVitest = process.argv.some((arg) => /vitest/i.test(arg));

export default defineConfig({
  plugins: isVitest ? [react()] : [react(), tailwindcss()],
  resolve: {
    alias: {
      // El proyecto app importa handleContact del worker; no debe romper si
      // esa cadena llega a cloudflare:workers.
      'cloudflare:workers': path.resolve(__dirname, 'worker/src/__tests__/stubs/cloudflare-workers.js'),
      '@': path.resolve(__dirname, './src'),
      // Versioned imports from Figma-exported code
      'sonner@2.0.3': 'sonner',
      'vaul@1.1.2': 'vaul',
      'recharts@2.15.2': 'recharts',
      'react-resizable-panels@2.1.7': 'react-resizable-panels',
      'react-hook-form@7.55.0': 'react-hook-form',
      'react-day-picker@8.10.1': 'react-day-picker',
      'next-themes@0.4.6': 'next-themes',
      'lucide-react@0.487.0': 'lucide-react',
      'input-otp@1.4.2': 'input-otp',
      'embla-carousel-react@8.6.0': 'embla-carousel-react',
      'cmdk@1.1.1': 'cmdk',
      'class-variance-authority@0.7.1': 'class-variance-authority',
      '@radix-ui/react-slot@1.1.2': '@radix-ui/react-slot',
      '@radix-ui/react-tooltip@1.1.8': '@radix-ui/react-tooltip',
      '@radix-ui/react-toggle@1.1.2': '@radix-ui/react-toggle',
      '@radix-ui/react-toggle-group@1.1.2': '@radix-ui/react-toggle-group',
      '@radix-ui/react-tabs@1.1.3': '@radix-ui/react-tabs',
      '@radix-ui/react-switch@1.1.3': '@radix-ui/react-switch',
      '@radix-ui/react-slider@1.2.3': '@radix-ui/react-slider',
      '@radix-ui/react-separator@1.1.2': '@radix-ui/react-separator',
      '@radix-ui/react-select@2.1.6': '@radix-ui/react-select',
      '@radix-ui/react-scroll-area@1.2.3': '@radix-ui/react-scroll-area',
      '@radix-ui/react-radio-group@1.2.3': '@radix-ui/react-radio-group',
      '@radix-ui/react-progress@1.1.2': '@radix-ui/react-progress',
      '@radix-ui/react-popover@1.1.6': '@radix-ui/react-popover',
      '@radix-ui/react-navigation-menu@1.2.5': '@radix-ui/react-navigation-menu',
      '@radix-ui/react-menubar@1.1.6': '@radix-ui/react-menubar',
      '@radix-ui/react-label@2.1.2': '@radix-ui/react-label',
      '@radix-ui/react-hover-card@1.1.6': '@radix-ui/react-hover-card',
      '@radix-ui/react-dropdown-menu@2.1.6': '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-dialog@1.1.6': '@radix-ui/react-dialog',
      '@radix-ui/react-context-menu@2.2.6': '@radix-ui/react-context-menu',
      '@radix-ui/react-collapsible@1.1.3': '@radix-ui/react-collapsible',
      '@radix-ui/react-checkbox@1.1.4': '@radix-ui/react-checkbox',
      '@radix-ui/react-avatar@1.1.3': '@radix-ui/react-avatar',
      '@radix-ui/react-aspect-ratio@1.1.2': '@radix-ui/react-aspect-ratio',
      '@radix-ui/react-alert-dialog@1.1.6': '@radix-ui/react-alert-dialog',
      '@radix-ui/react-accordion@1.2.3': '@radix-ui/react-accordion',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    exclude: ['V2/**', 'node_modules/**', 'dist/**'],
    // Dos proyectos en el mismo `npm test` (y en el job Tests de CI):
    // - app: componentes y libs del front (jsdom + setup de Testing Library).
    // - worker: tests del Cloudflare Worker (worker/src/__tests__), en node como el runtime real (sin DOM).
    projects: [
      {
        extends: true,
        test: {
          name: 'app',
          include: ['src/__tests__/**/*.test.{ts,tsx}'],
        },
      },
      {
        // Sin `extends`: el worker no usa los plugins/alias del front ni src/test/setup.ts (necesita window).
        resolve: {
          alias: {
            'cloudflare:workers': path.resolve(__dirname, 'worker/src/__tests__/stubs/cloudflare-workers.js'),
          },
        },
        test: {
          name: 'worker',
          root: __dirname,
          include: ['worker/src/__tests__/**/*.test.js'],
          environment: 'node',
          setupFiles: ['./worker/src/__tests__/setup-rate-limit.js'],
          testTimeout: 30_000,
        },
      },
    ],
    pool: 'forks',
    maxWorkers: 1,
    fileParallelism: false,
    isolate: true,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: [
        'src/components/atoms/**/*.{ts,tsx}',
        'src/lib/utils.ts',
        'src/lib/i18n.ts',
      ],
      thresholds: {
        statements: 50,
        functions: 50,
        branches: 40,
        lines: 50,
      },
    },
  },
});
