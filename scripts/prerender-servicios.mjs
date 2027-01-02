/* global process, console */
/**
 * Prerender de las páginas Vite bajo /servicios/ — react-dom/server sobre entradas SSR.
 * Llamado desde vite.config.ts (plugin vn-prerender-servicios, closeBundle).
 *
 * 1. vite build --ssr con dos entradas (mismo config/base/aliases):
 *    - src/servicios/entry-server.tsx → /servicios/ (índice, #277) y /en/servicios/ (locale "en")
 *    - src/rubros/entry-server.tsx    → /servicios/<slug>/ por cada entrada de src/data/rubros.json (P4)
 *    - src/noticias/entry-server.tsx  → /noticias/ (S42 v3, ediciones de src/data/news-editions.json)
 *    - src/campo/entry-server.tsx     → /campo/ (landing de Campo, SEO/SEM)
 *    - src/noticia/entry-server.tsx   → /noticias/<slug>/ por edición de news-editions.json
 *      (plantilla dist/noticia/index.html, <!--noticia-head-->; luego se borra dist/noticia/)
 * 2. /servicios/: inyecta render() en dist/servicios/index.html (<!--ssr-outlet-->).
 * 3. Rubros: toma la plantilla dist/rubros/index.html (entrada Vite "rubros"), inyecta el
 *    <head> del rubro (<!--rubro-head-->), el HTML (<!--ssr-outlet-->) y data-slug, y escribe
 *    dist/servicios/<slug>/index.html. Luego borra dist/rubros/ (la plantilla no se publica).
 * El cliente hidrata (hydrateRoot).
 *
 * Guardas: una ruta de rubro nunca puede venir de public/ (generate-service-landings.py /
 * build-static-share.py) ni estar en src/data/legacy-redirects.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { publishEnglishHome } from './en-home.mjs';

export const OUTLET = '<!--ssr-outlet-->';
export const HEAD_OUTLET = '<!--rubro-head-->';
export const SLUG_ATTR = 'data-slug=""';
export const NOTICIA_HEAD_OUTLET = '<!--noticia-head-->';
export const CASO_HEAD_OUTLET = '<!--caso-head-->';
export const CASO_ATTR = 'data-caso=""';
export const PIECE_ATTR = 'data-piece=""';

const canonicalLinkRe = () => /<link\b[^>]*\brel\s*=\s*["']canonical["'][^>]*>/gi;

/**
 * El shell ya trae <title> y canonical. renderToString (React 19 / Helmet) los
 * repite dentro del fragmento; el parser del browser los sube al head y quedan dos.
 * Se quitan del fragmento. Un <title> dentro de <svg> es el nombre accesible del gráfico.
 */
export function stripDocumentHeadFromFragment(html) {
  let svg = 0;
  let out = '';
  const re = /<\/?svg\b[^>]*>|<title\b[^>]*>[\s\S]*?<\/title>/gi;
  let last = 0;
  for (const match of html.matchAll(re)) {
    out += html.slice(last, match.index);
    const tag = match[0];
    if (/^<svg\b/i.test(tag)) {
      svg += 1;
      out += tag;
    } else if (/^<\/svg\b/i.test(tag)) {
      svg = Math.max(0, svg - 1);
      out += tag;
    } else if (svg > 0) {
      out += tag;
    }
    last = match.index + tag.length;
  }
  out += html.slice(last);
  return out.replace(canonicalLinkRe(), '');
}

/** Sustituye <!--ssr-outlet--> por el HTML de renderToString, sin segundo title/canonical. */
export function injectOutlet(template, app) {
  if (!template.includes(OUTLET)) {
    throw new Error(`[prerender-servicios] plantilla sin ${OUTLET}`);
  }
  return template.replace(OUTLET, stripDocumentHeadFromFragment(app));
}

function countTitlesOutsideSvg(html) {
  let svg = 0;
  let count = 0;
  const re = /<\/?svg\b[^>]*>|<title\b/gi;
  for (const match of html.matchAll(re)) {
    const tag = match[0];
    if (/^<svg\b/i.test(tag)) svg += 1;
    else if (/^<\/svg\b/i.test(tag)) svg = Math.max(0, svg - 1);
    else if (svg === 0) count += 1;
  }
  return count;
}

/** El HTML publicado de una ficha tiene un title de documento y un canonical. */
export function assertSingleDocumentHead(html, label) {
  const titles = countTitlesOutsideSvg(html);
  const canonicals = [...html.matchAll(canonicalLinkRe())].length;
  if (titles !== 1 || canonicals !== 1) {
    throw new Error(
      `[prerender-servicios] ${label}: ${titles} title y ${canonicals} canonical (se espera 1 y 1)`,
    );
  }
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Slugs de src/data/rubros.json (validados). */
export function readRubroSlugs(root) {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'src/data/rubros.json'), 'utf8'));
  const slugs = Object.keys(data.rubros || {});
  for (const slug of slugs) {
    if (!SLUG_RE.test(slug)) throw new Error(`[prerender-servicios] slug inválido en rubros.json: ${slug}`);
  }
  return slugs;
}

/** Falla si alguna ruta de rubro también la reclama el sistema de redirecciones o public/. */
export function assertRubroPathsFree(root, slugs) {
  const redirects = JSON.parse(fs.readFileSync(path.join(root, 'src/data/legacy-redirects.json'), 'utf8'));
  const froms = new Set(redirects.redirects.map((r) => r.from));
  for (const slug of slugs) {
    const p = `/servicios/${slug}/`;
    if (froms.has(p)) {
      throw new Error(`[prerender-servicios] ${p} está en legacy-redirects.json y en rubros.json`);
    }
    const pub = path.join(root, 'public', 'servicios', slug, 'index.html');
    if (fs.existsSync(pub)) {
      throw new Error(`[prerender-servicios] ${path.relative(root, pub)} existe: pisaría la página Vite del rubro`);
    }
  }
}

/** Referencias a /servicios/web-<slug>/ (con o sin base de Vite, p. ej. /qa/servicios/web-dental/). */
const RUBRO_REF_RE = /servicios\/(web-[a-z0-9]+(?:-[a-z0-9]+)*)\//g;

export function findRubroRefs(text) {
  return [...new Set([...text.matchAll(RUBRO_REF_RE)].map((m) => m[1]))].sort();
}

function walkFiles(dir, exts, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const abs = path.join(dir, name);
    if (fs.statSync(abs).isDirectory()) walkFiles(abs, exts, out);
    else if (exts.some((e) => name.endsWith(e))) out.push(abs);
  }
  return out;
}

/**
 * Falla si alguna página o el sitemap del build enlaza un rubro que no tiene página
 * generada (dist/servicios/<slug>/index.html) o que no está en rubros.json.
 * Así un rubro no publicado no puede aparecer en cards, nav ni sitemap.
 */
export function assertRubroLinksResolve(outDir, slugs) {
  const known = new Set(slugs);
  const problems = [];
  for (const file of walkFiles(outDir, ['.html', '.xml'])) {
    for (const slug of findRubroRefs(fs.readFileSync(file, 'utf8'))) {
      const page = path.join(outDir, 'servicios', slug, 'index.html');
      if (!known.has(slug) || !fs.existsSync(page)) {
        problems.push(`${path.relative(outDir, file)} → /servicios/${slug}/`);
      }
    }
  }
  if (problems.length) {
    throw new Error(`[prerender-servicios] enlaces a rubros sin página generada:\n  ${problems.join('\n  ')}`);
  }
}

/** Slugs de src/data/news-editions.json (validados). */
export function readNoticiaSlugs(root) {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'src/data/news-editions.json'), 'utf8'));
  const slugs = (data.editions || []).map((e) => e.slug);
  for (const slug of slugs) {
    if (!SLUG_RE.test(slug)) throw new Error(`[prerender-servicios] slug inválido en news-editions.json: ${slug}`);
  }
  return slugs;
}

/** HTML final de una edición a partir de la plantilla dist/noticia/index.html. */
export function injectNoticia(template, { slug, head, app }) {
  for (const marker of [NOTICIA_HEAD_OUTLET, OUTLET, SLUG_ATTR]) {
    if (!template.includes(marker)) throw new Error(`[prerender-servicios] plantilla de noticia sin ${marker}`);
  }
  return template
    .replace(NOTICIA_HEAD_OUTLET, head)
    .replace(SLUG_ATTR, `data-slug="${slug}"`)
    .replace(OUTLET, app);
}

/** HTML final de /casos/<slug>/ o /casos/<slug>/<pieza>/. */
export function injectCaso(template, { caso, piece, head, app }) {
  for (const marker of [CASO_HEAD_OUTLET, OUTLET, CASO_ATTR, PIECE_ATTR]) {
    if (!template.includes(marker)) throw new Error(`[prerender-servicios] plantilla de casos sin ${marker}`);
  }
  return template
    .replace(CASO_HEAD_OUTLET, head)
    .replace(CASO_ATTR, `data-caso="${caso}"`)
    .replace(PIECE_ATTR, `data-piece="${piece}"`)
    .replace(OUTLET, stripDocumentHeadFromFragment(app));
}

/** HTML final de un rubro a partir de la plantilla construida por Vite. */
export function injectRubro(template, { slug, head, app }) {
  for (const marker of [HEAD_OUTLET, OUTLET, SLUG_ATTR]) {
    if (!template.includes(marker)) throw new Error(`[prerender-servicios] plantilla de rubros sin ${marker}`);
  }
  return template
    .replace(HEAD_OUTLET, head)
    .replace(SLUG_ATTR, `data-slug="${slug}"`)
    .replace(OUTLET, app);
}

export async function prerenderServicios({ root, outDir, base }) {
  const { build } = await import('vite');
  const ssrOutDir = path.join(root, '.vn-ssr-servicios');
  const target = path.join(outDir, 'servicios', 'index.html');
  const rubroTemplatePath = path.join(outDir, 'rubros', 'index.html');
  if (!fs.existsSync(target)) {
    throw new Error(`[prerender-servicios] falta ${target}`);
  }
  if (!fs.existsSync(rubroTemplatePath)) {
    throw new Error(`[prerender-servicios] falta ${rubroTemplatePath}`);
  }
  const slugs = readRubroSlugs(root);
  assertRubroPathsFree(root, slugs);
  const noticiaTemplatePath = path.join(outDir, 'noticia', 'index.html');
  if (!fs.existsSync(noticiaTemplatePath)) {
    throw new Error(`[prerender-servicios] falta ${noticiaTemplatePath}`);
  }
  const noticiaSlugs = readNoticiaSlugs(root);

  const prev = process.env.VN_SSR_CHILD;
  process.env.VN_SSR_CHILD = '1';
  try {
    await build({
      root,
      base,
      configFile: path.join(root, 'vite.config.ts'),
      logLevel: 'warn',
      publicDir: false,
      build: {
        ssr: true,
        outDir: ssrOutDir,
        emptyOutDir: true,
        copyPublicDir: false,
        rollupOptions: {
          input: {
            servicios: path.join(root, 'src/servicios/entry-server.tsx'),
            rubros: path.join(root, 'src/rubros/entry-server.tsx'),
            noticias: path.join(root, 'src/noticias/entry-server.tsx'),
            noticia: path.join(root, 'src/noticia/entry-server.tsx'),
            nosotros: path.join(root, 'src/nosotros/entry-server.tsx'),
            sobreMi: path.join(root, 'src/sobre-mi/entry-server.tsx'),
            contacto: path.join(root, 'src/contacto/entry-server.tsx'),
            privacidad: path.join(root, 'src/privacidad/entry-server.tsx'),
            campo: path.join(root, 'src/campo/entry-server.tsx'),
            casos: path.join(root, 'src/casos/entry-server.tsx'),
          },
          output: { entryFileNames: '[name].mjs' },
        },
      },
    });
  } finally {
    if (prev === undefined) delete process.env.VN_SSR_CHILD;
    else process.env.VN_SSR_CHILD = prev;
  }

  try {
    const load = async (name) =>
      import(`${pathToFileURL(path.join(ssrOutDir, `${name}.mjs`)).href}?t=${Date.now()}`);

    const publish = (targetPath, shell, app) => {
      const out = injectOutlet(shell, app);
      assertSingleDocumentHead(out, `/${path.relative(outDir, targetPath)}`);
      fs.writeFileSync(targetPath, out, 'utf8');
      console.log(`[prerender-servicios] ${path.relative(root, targetPath)} (${app.length} bytes, base ${base})`);
    };

    // /servicios/ (índice) y /en/servicios/: mismo shell y mismo entry, con locale
    // (src/lib/static-locale.ts: <html lang>, canonical propio y hreflang es/en/x-default).
    const servicios = await load('servicios');
    const html = fs.readFileSync(target, 'utf8');
    if (!html.includes(OUTLET)) {
      throw new Error('[prerender-servicios] dist/servicios/index.html sin <!--ssr-outlet-->');
    }
    const enTarget = path.join(outDir, 'en', 'servicios', 'index.html');
    fs.mkdirSync(path.dirname(enTarget), { recursive: true });
    publish(enTarget, servicios.localizeServiciosShell(html, 'en'), servicios.render({ locale: 'en' }));
    publish(target, servicios.localizeServiciosShell(html, 'es'), servicios.render({ locale: 'es' }));

    // /noticias/ (índice estático de ediciones existentes)
    const noticiasTarget = path.join(outDir, 'noticias', 'index.html');
    if (!fs.existsSync(noticiasTarget)) throw new Error(`[prerender-servicios] falta ${noticiasTarget}`);
    const noticiasHtml = fs.readFileSync(noticiasTarget, 'utf8');
    if (!noticiasHtml.includes(OUTLET)) {
      throw new Error('[prerender-servicios] dist/noticias/index.html sin <!--ssr-outlet-->');
    }
    const noticias = await load('noticias');
    const noticiasApp = noticias.render();
    publish(noticiasTarget, noticiasHtml, noticiasApp);

    // /nosotros/ (página de empresa)
    const nosotrosTarget = path.join(outDir, 'nosotros', 'index.html');
    if (!fs.existsSync(nosotrosTarget)) throw new Error(`[prerender-servicios] falta ${nosotrosTarget}`);
    const nosotrosHtml = fs.readFileSync(nosotrosTarget, 'utf8');
    if (!nosotrosHtml.includes(OUTLET)) {
      throw new Error('[prerender-servicios] dist/nosotros/index.html sin <!--ssr-outlet-->');
    }
    const nosotrosApp = (await load('nosotros')).render();
    publish(nosotrosTarget, nosotrosHtml, nosotrosApp);

    // /privacidad/ (política)
    const privTarget = path.join(outDir, 'privacidad', 'index.html');
    if (!fs.existsSync(privTarget)) throw new Error(`[prerender-servicios] falta ${privTarget}`);
    const privHtml = fs.readFileSync(privTarget, 'utf8');
    if (!privHtml.includes(OUTLET)) {
      throw new Error('[prerender-servicios] dist/privacidad/index.html sin <!--ssr-outlet-->');
    }
    const privApp = (await load('privacidad')).render();
    publish(privTarget, privHtml, privApp);

    // /campo/ y /en/campo/: mismo shell y mismo entry, con locale
    // (src/lib/static-locale.ts: <html lang>, canonical propio y hreflang es/en/x-default).
    const campo = await load('campo');
    const campoTarget = path.join(outDir, 'campo', 'index.html');
    if (!fs.existsSync(campoTarget)) throw new Error(`[prerender-servicios] falta ${campoTarget}`);
    const campoHtml = fs.readFileSync(campoTarget, 'utf8');
    if (!campoHtml.includes(OUTLET)) {
      throw new Error('[prerender-servicios] dist/campo/index.html sin <!--ssr-outlet-->');
    }
    const campoEnTarget = path.join(outDir, 'en', 'campo', 'index.html');
    fs.mkdirSync(path.dirname(campoEnTarget), { recursive: true });
    publish(campoEnTarget, campo.localizeCampoShell(campoHtml, 'en'), campo.render({ locale: 'en' }));
    publish(campoTarget, campo.localizeCampoShell(campoHtml, 'es'), campo.render({ locale: 'es' }));

    // /sobre-mi/ = la misma ficha que /#/sobre-mi (sin página paralela).
    const sobreMiTarget = path.join(outDir, 'sobre-mi', 'index.html');
    if (!fs.existsSync(sobreMiTarget)) throw new Error(`[prerender-servicios] falta ${sobreMiTarget}`);
    const sobreMiHtml = fs.readFileSync(sobreMiTarget, 'utf8');
    if (!sobreMiHtml.includes(OUTLET)) {
      throw new Error('[prerender-servicios] dist/sobre-mi/index.html sin <!--ssr-outlet-->');
    }
    const sobreMi = await load('sobreMi');
    const sobreMiApp = await sobreMi.render();
    if (!sobreMiApp.includes('id="habilidades"') || !sobreMiApp.includes('UX Manager')) {
      throw new Error('[prerender-servicios] /sobre-mi/ no renderizó la ficha canónica');
    }
    if (sobreMiApp.includes('Prototipos en Figma')) {
      throw new Error('[prerender-servicios] /sobre-mi/ sigue con la ficha inventada');
    }
    publish(sobreMiTarget, sobreMiHtml, sobreMiApp);

    // /contacto/ — ficha HTTP. Sin esto, Pages sirve 404.html (copia de la home).
    const contactoTarget = path.join(outDir, 'contacto', 'index.html');
    if (!fs.existsSync(contactoTarget)) throw new Error(`[prerender-servicios] falta ${contactoTarget}`);
    const contactoHtml = fs.readFileSync(contactoTarget, 'utf8');
    if (!contactoHtml.includes(OUTLET)) {
      throw new Error('[prerender-servicios] dist/contacto/index.html sin <!--ssr-outlet-->');
    }
    const contactoApp = await (await load('contacto')).render();
    if (!contactoApp.includes('id="contacto"') || !contactoApp.includes('Conversemos')) {
      throw new Error('[prerender-servicios] /contacto/ no renderizó el formulario');
    }
    publish(contactoTarget, contactoHtml, contactoApp);

    // /noticias/<slug>/ (una página por edición existente)
    const noticia = await load('noticia');
    const noticiaTemplate = fs.readFileSync(noticiaTemplatePath, 'utf8');
    for (const slug of noticiaSlugs) {
      const dest = path.join(outDir, 'noticias', slug, 'index.html');
      if (fs.existsSync(dest)) {
        throw new Error(`[prerender-servicios] ${path.relative(root, dest)} ya existe (¿copiado desde public/?)`);
      }
      const app = noticia.render(slug);
      const out = injectNoticia(noticiaTemplate, { slug, head: noticia.renderHead(slug), app });
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, out, 'utf8');
      console.log(`[prerender-servicios] ${path.relative(root, dest)} (${app.length} bytes, base ${base})`);
    }
    fs.rmSync(path.join(outDir, 'noticia'), { recursive: true, force: true });

    // /servicios/<slug>/ (rubros)
    const rubros = await load('rubros');
    const template = fs.readFileSync(rubroTemplatePath, 'utf8');
    for (const slug of slugs) {
      const dest = path.join(outDir, 'servicios', slug, 'index.html');
      if (fs.existsSync(dest)) {
        throw new Error(`[prerender-servicios] ${path.relative(root, dest)} ya existe (¿copiado desde public/?)`);
      }
      const app = rubros.render(slug);
      const out = injectRubro(template, { slug, head: rubros.renderHead(slug), app });
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, out, 'utf8');
      console.log(`[prerender-servicios] ${path.relative(root, dest)} (${app.length} bytes, base ${base})`);
    }
    fs.rmSync(path.join(outDir, 'rubros'), { recursive: true, force: true });
    assertRubroLinksResolve(outDir, slugs);

    // /casos/<slug>/ y /casos/<slug>/<pieza>/ (plantilla dist/casos/index.html, no se publica).
    const casoTemplatePath = path.join(outDir, 'casos', 'index.html');
    if (!fs.existsSync(casoTemplatePath)) throw new Error(`[prerender-servicios] falta ${casoTemplatePath}`);
    const casos = await load('casos');
    const casoTemplate = fs.readFileSync(casoTemplatePath, 'utf8');
    const casoPlan = casos.listRoutes();
    for (const route of casoPlan) {
      const dest = path.join(outDir, route.path.replace(/^\//, ''), 'index.html');
      if (fs.existsSync(dest)) {
        throw new Error(`[prerender-servicios] ${path.relative(root, dest)} ya existe (¿copiado desde public/?)`);
      }
      const app = await casos.render(route.caso, route.piece);
      const out = injectCaso(casoTemplate, {
        caso: route.caso,
        piece: route.piece,
        head: casos.renderHead(route.caso, route.piece),
        app,
      });
      assertSingleDocumentHead(out, route.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, out, 'utf8');
      console.log(`[prerender-servicios] ${path.relative(root, dest)} (${app.length} bytes, base ${base})`);
    }
    fs.rmSync(casoTemplatePath, { force: true });

    // /en/ debe responder 200 en el hosting estático, en vez de servir 404.html.
    publishEnglishHome(outDir);
  } finally {
    fs.rmSync(ssrOutDir, { recursive: true, force: true });
  }
}
