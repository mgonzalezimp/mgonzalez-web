import fs from 'node:fs/promises';
import { dist, readManifest, sourceFiles, listArtifact, regularFile, checkContent, sha256, cspHash } from './publicacion.mjs';

try {
  const files = await readManifest();
  const sources = await sourceFiles(files);
  const actual = await listArtifact();
  if (JSON.stringify(actual) !== JSON.stringify([...files].sort())) {
    const extra = actual.filter(name => !sources.has(name));
    const missing = files.filter(name => !actual.includes(name));
    throw new Error(`dist difiere de la lista pública; extras=${extra.join(',') || '-'}; faltan=${missing.join(',') || '-'}`);
  }
  const artifact = new Map();
  for (const name of files) {
    const bytes = await fs.readFile(await regularFile(dist, name));
    checkContent(name, bytes);
    if (sha256(bytes) !== sha256(sources.get(name))) throw new Error(`Contenido alterado en dist: ${name}`);
    artifact.set(name, bytes.toString('utf8'));
  }

  const headerRules = new Map();
  let rule;
  for (const line of artifact.get('_headers').split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      rule = line.trim();
      if (headerRules.has(rule)) throw new Error(`Regla de encabezados duplicada: ${rule}`);
      headerRules.set(rule, new Map());
    } else {
      const colon = line.indexOf(':');
      if (!rule || colon < 1) throw new Error('Formato inválido en _headers');
      headerRules.get(rule).set(line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim());
    }
  }
  const headers = headerRules.get('/*');
  if (!headers) throw new Error('Faltan encabezados globales');
  const required = new Map([
    ['strict-transport-security', 'max-age=31536000'],
    ['x-content-type-options', 'nosniff'],
    ['x-frame-options', 'SAMEORIGIN'],
    ['referrer-policy', 'no-referrer']
  ]);
  for (const [name, value] of required) {
    if (headers.get(name) !== value) throw new Error(`Encabezado ausente o distinto: ${name}`);
  }
  for (const route of ['/hacs', '/hacs/*', '/validar', '/validar/*', '/validar_ncf', '/validar_ncf/*']) {
    if (headerRules.get(route)?.get('cache-control') !== 'no-store') throw new Error(`Falta no-store para ${route}`);
  }
  const enforced = headers.get('content-security-policy') || '';
  for (const directive of ["base-uri 'self'", "frame-ancestors 'self'", "object-src 'none'", 'upgrade-insecure-requests']) {
    if (!enforced.split(';').map(part => part.trim()).includes(directive)) throw new Error(`Falta CSP compatible: ${directive}`);
  }
  // La política completa se observa sin bloquear los flujos de negocio durante la migración.
  const csp = headers.get('content-security-policy-report-only') || '';
  const directives = new Map(csp.split(';').map(part => part.trim().split(/\s+/)).filter(parts => parts[0]).map(([key, ...values]) => [key, values]));
  const scripts = directives.get('script-src') || [];
  const attributes = directives.get('script-src-attr') || [];
  if (scripts.includes("'unsafe-inline'") || scripts.includes("'unsafe-eval'") || scripts.includes('*')) throw new Error('CSP de scripts demasiado amplia');
  for (const [key, value] of [['default-src', "'self'"], ['object-src', "'none'"], ['base-uri', "'self'"], ['frame-ancestors', "'self'"]]) {
    if (!directives.get(key)?.includes(value)) throw new Error(`Falta protección CSP: ${key}`);
  }

  const redirects = new Map();
  for (const line of artifact.get('_redirects').split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'))) {
    const [from, to, status, ...extra] = line.split(/\s+/);
    if (extra.length || !['301', '302', '303', '307', '308'].includes(status) || /[*:]/.test(from) || !to.startsWith('/')) {
      throw new Error('Solo se permiten redirecciones locales explícitas; no rewrites generales');
    }
    if (redirects.has(from)) throw new Error(`Redirección duplicada: ${from}`);
    redirects.set(from, to);
  }
  const pathToFile = pathname => {
    const decoded = decodeURIComponent(pathname).replace(/^\//, '');
    for (const candidate of [decoded, decoded.replace(/\/$/, '') + '/index.html', decoded + '.html']) {
      if (artifact.has(candidate)) return candidate;
    }
    if (!decoded) return 'index.html';
    return null;
  };
  for (const target of redirects.values()) if (!pathToFile(target)) throw new Error(`Destino de redirección inexistente: ${target}`);

  let linkCount = 0, syntaxCount = 0, inlineCount = 0;
  const warnings = new Set();
  // Incidencia ya presente en main@2c5b58a. No se inventa una ruta de cotización.
  const knownMissing = new Set(['hacs/index.html|/hacs/cotizacion/']);
  for (const [name, text] of artifact) {
    if (name.endsWith('.js')) syntaxCount++;
    if (!name.endsWith('.html')) continue;
    for (const match of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
      const src = match[1].match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
      if (src) {
        if (/^https?:\/\//i.test(src) && !scripts.includes(new URL(src).origin)) throw new Error(`Script externo bloqueado por CSP: ${name}`);
      } else if (!/\btype\s*=\s*["'](?:application\/ld\+json|application\/json)["']/i.test(match[1])) {
        if (!scripts.includes(cspHash(match[2]))) throw new Error(`Falta hash CSP de script inline: ${name}`);
        inlineCount++;
      }
    }
    const markup = text.replace(/(<script\b[^>]*>)[\s\S]*?<\/script\s*>/gi, '$1</script>').replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '');
    for (const match of markup.matchAll(/\bon[a-z]+\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      const hash = cspHash(match[1] ?? match[2]);
      if (!scripts.includes("'unsafe-hashes'") || !scripts.includes(hash) || !attributes.includes("'unsafe-hashes'") || !attributes.includes(hash)) {
        throw new Error(`Falta hash CSP de manejador HTML: ${name}`);
      }
      inlineCount++;
    }
    for (const match of markup.matchAll(/\b(?:src|href|action)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      const reference = (match[1] ?? match[2]).replace(/&amp;/g, '&');
      if (!reference || /^(?:https?:|mailto:|tel:|data:|blob:|\/\/)/i.test(reference)) continue;
      if (/^[a-z][a-z0-9+.-]*:/i.test(reference)) throw new Error(`Protocolo no permitido: ${name}`);
      const resolved = new URL(reference, 'https://publicacion.invalid/' + name);
      let pathname = resolved.pathname;
      if (redirects.has(pathname)) pathname = redirects.get(pathname);
      const target = pathToFile(pathname);
      if (!target) {
        if (knownMissing.has(`${name}|${pathname}`)) { warnings.add(`PREEXISTENTE: ${name} -> ${pathname} (solicitud de cotización sin implementación en main)`); continue; }
        throw new Error(`Enlace o recurso local inexistente: ${name} -> ${pathname}`);
      }
      if (resolved.hash && target.endsWith('.html')) {
        const id = decodeURIComponent(resolved.hash.slice(1));
        const ids = [...artifact.get(target).matchAll(/\bid\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map(match => match[1] ?? match[2]);
        if (!ids.includes(id)) throw new Error(`Ancla inexistente: ${name} -> ${reference}`);
      }
      linkCount++;
    }
  }
  const requiredImages = [...artifact.get('index.html').matchAll(/\bsrc\s*=\s*"(images\/[^\"]+)"/g)].map(match => match[1]);
  if (requiredImages.some(name => !artifact.has(name))) throw new Error('Faltan imágenes del inicio');
  for (const warning of warnings) console.warn(warning);
  console.log(`Verificación correcta: ${files.length} archivos exactos; ${syntaxCount} JS y ${inlineCount} scripts/manejadores inline; ${linkCount} referencias locales; ${new Set(requiredImages).size} imágenes del inicio. Sin ejecutar la aplicación ni acceder a Supabase.`);
} catch (error) {
  console.error(`Publicación rechazada: ${error.message}`);
  process.exitCode = 1;
}
