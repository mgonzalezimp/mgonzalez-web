import fs from 'node:fs/promises';
import path from 'node:path';
import { root, dist, readManifest, sourceFiles, listArtifact, regularFile } from './publicacion.mjs';

try {
  const files = await readManifest();
  const sources = await sourceFiles(files);
  // El único destino que puede limpiarse es dist dentro de este checkout.
  if (dist !== path.join(root, 'dist') || path.dirname(dist) !== root) throw new Error('Destino de construcción inseguro');
  let previous;
  try { previous = await fs.lstat(dist); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (previous && (previous.isSymbolicLink() || !previous.isDirectory())) throw new Error('dist no es un directorio real');
  if (previous) {
    // Conserva las carpetas, que pueden estar abiertas o sincronizadas por OneDrive.
    // Rechaza todos los enlaces y elimina únicamente archivos ajenos a la lista.
    const oldFiles = await listArtifact();
    for (const name of oldFiles) {
      if (!sources.has(name)) await fs.rm(await regularFile(dist, name), { maxRetries: 5, retryDelay: 200 });
    }
  } else await fs.mkdir(dist);
  for (const [name, bytes] of sources) {
    const target = path.join(dist, ...name.split('/'));
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, bytes);
  }
  console.log(`Construcción completada: ${files.length} archivos autorizados en dist/.`);
} catch (error) {
  console.error(`Construcción rechazada: ${error.message}`);
  process.exitCode = 1;
}
