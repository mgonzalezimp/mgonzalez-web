import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';

export const root = await fs.realpath(fileURLToPath(new URL('../', import.meta.url)));
export const dist = path.resolve(root, 'dist');
const rootFiles = new Set(['index.html', 'privacidad-laboratorio.html', 'styles.css', 'script.js', '404.html', '_headers', '_redirects']);
const publicDirectories = new Set(['assets', 'images', 'hacs', 'validar', 'validar_ncf']);
const publicExtension = /\.(?:html|css|js|png|jpe?g|svg|ico|webp|gif|woff2?)$/i;
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const cspHash = text => `'sha256-${createHash('sha256').update(text.replace(/\r\n?/g, '\n')).digest('base64')}'`;

export async function regularFile(base, relative) {
  const target = path.resolve(base, ...relative.split('/'));
  if (!target.startsWith(base + path.sep)) throw new Error(`Ruta fuera de la publicación: ${relative}`);
  let current = base;
  const baseStat = await fs.lstat(base);
  if (baseStat.isSymbolicLink() || !baseStat.isDirectory()) throw new Error('La raíz debe ser un directorio real');
  const parts = relative.split('/');
  for (let i = 0; i < parts.length; i++) {
    current = path.join(current, parts[i]);
    const stat = await fs.lstat(current);
    if (stat.isSymbolicLink() || (i < parts.length - 1 ? !stat.isDirectory() : !stat.isFile())) {
      throw new Error(`Archivo o enlace no permitido: ${relative}`);
    }
  }
  return target;
}

export async function readManifest() {
  const manifest = await regularFile(root, 'publicacion/lista_publica.txt');
  const files = (await fs.readFile(manifest, 'utf8')).split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'));
  if (!files.length) throw new Error('Lista pública vacía');
  const unique = new Set();
  for (const name of files) {
    const parts = name.split('/');
    if (/[\\:\x00-\x1f]/.test(name) || parts.some(part => !part || part.startsWith('.') || part.endsWith('.') || part.endsWith(' '))) {
      throw new Error(`Ruta insegura en lista pública: ${name}`);
    }
    if (!(parts.length === 1 ? rootFiles.has(name) : publicDirectories.has(parts[0]) && publicExtension.test(name))) {
      throw new Error(`Tipo o ubicación no publicable: ${name}`);
    }
    if (unique.has(name.toLowerCase())) throw new Error(`Entrada duplicada: ${name}`);
    unique.add(name.toLowerCase());
  }
  for (const required of ['index.html', '404.html', '_headers', '_redirects']) {
    if (!files.includes(required)) throw new Error(`Falta archivo obligatorio: ${required}`);
  }
  return files;
}

export function checkContent(name, bytes) {
  // También busca patrones ASCII en recursos binarios para evitar que una clave
  // quede oculta por haber recibido una extensión de imagen o fuente.
  const text = bytes.toString('utf8');
  const secrets = [
    /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/,
    /\bsb_secret_[A-Za-z0-9_-]+/,
    /\b(?:ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{20,}/,
    /\bAKIA[A-Z0-9]{16}\b/,
    /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}/,
    /(?:postgres(?:ql)?):\/\/[^\s"'<>]+:[^\s"'<>]+@/i
  ];
  if (secrets.some(pattern => pattern.test(text))) throw new Error(`Posible credencial privada en ${name}`);
  for (const match of text.matchAll(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)) {
    let payload;
    try { payload = JSON.parse(Buffer.from(match[0].split('.')[1], 'base64url').toString()); } catch { continue; }
    if (payload.role === 'service_role') throw new Error(`JWT privilegiado en ${name}`);
  }
  // Compila, pero no ejecuta, el JS de la aplicación ni hace llamadas de red.
  if (name.endsWith('.js')) new Script(text, { filename: name });
  if (name.endsWith('.html')) {
    for (const match of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
      if (!/\bsrc\s*=/i.test(match[1]) && !/\btype\s*=\s*["'](?:application\/ld\+json|application\/json)["']/i.test(match[1])) {
        new Script(match[2], { filename: `${name}:inline` });
      }
    }
  }
}

export async function sourceFiles(files) {
  const result = new Map();
  for (const name of files) {
    const bytes = await fs.readFile(await regularFile(root, name));
    checkContent(name, bytes);
    result.set(name, bytes);
  }
  return result;
}

export async function listArtifact(base = dist, prefix = '') {
  const stat = await fs.lstat(base);
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error(`Directorio no permitido: ${prefix || 'dist'}`);
  const result = [];
  for (const entry of await fs.readdir(base, { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.isSymbolicLink()) throw new Error(`Enlace no permitido en dist: ${name}`);
    if (entry.isDirectory()) result.push(...await listArtifact(path.join(base, entry.name), name + '/'));
    else if (entry.isFile()) result.push(name);
    else throw new Error(`Objeto no publicable en dist: ${name}`);
  }
  return result.sort();
}
