/**
 * Configuración de workers.dev y preview URLs (tarjeta 4Gl9gqSP).
 * Producción queda solo en el dominio propio. QA conserva workers.dev y no toma rutas de prod.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const toml = readFileSync(resolve(here, '../../wrangler.toml'), 'utf8');

function section(source, header) {
  const marker = `\n${header}\n`;
  const start = source.indexOf(marker);
  if (start < 0) return '';
  const rest = source.slice(start + marker.length);
  const next = rest.search(/\n\[/);
  return next < 0 ? rest : rest.slice(0, next);
}

const prodHead = toml.split(/\n\[env\.qa\]\n/)[0] ?? '';
const qaHead = section(toml, '[env.qa]');

describe('workers.dev y preview URLs en wrangler.toml', () => {
  it('producción declara workers_dev = false y preview_urls = false', () => {
    expect(prodHead).toMatch(/^workers_dev\s*=\s*false\s*$/m);
    expect(prodHead).toMatch(/^preview_urls\s*=\s*false\s*$/m);
    expect(prodHead).not.toMatch(/^workers_dev\s*=\s*true\s*$/m);
    expect(prodHead).toMatch(/pattern\s*=\s*"contact\.vientonorte\.io"/);
  });

  it('[env.qa] conserva workers_dev = true y no recibe rutas de producción', () => {
    expect(qaHead).toMatch(/^workers_dev\s*=\s*true\s*$/m);
    expect(qaHead).toMatch(/^preview_urls\s*=\s*false\s*$/m);
    expect(qaHead).toMatch(/^routes\s*=\s*\[\s*\]\s*$/m);
    expect(qaHead).not.toMatch(/contact\.vientonorte\.io/);
    expect(qaHead).not.toMatch(/custom_domain/);
  });
});
