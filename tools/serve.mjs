// Petit serveur statique sans dépendance, pour tester l'app sur PC.
// Usage : node tools/serve.mjs [port]   (par défaut 8080) puis http://localhost:8080
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.argv[2] || process.env.PORT || 8080);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// Fichiers jamais servis : brief de travail, dossiers internes, fichiers cachés
const BLOCKED = /(^|[\\/])(\.|PROMPT-opus\.md$|tests[\\/]|tools[\\/]|node_modules[\\/])/;

const server = createServer(async (req, res) => {
  if (process.env.SERVE_LOG) console.log(req.method, req.url, req.headers['service-worker'] || '');
  try {
    const url = new URL(req.url, 'http://localhost');
    let path = decodeURIComponent(url.pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    const rel = file.slice(ROOT.length);
    if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep) || BLOCKED.test(rel)) {
      res.writeHead(403).end('Interdit');
      return;
    }
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
      // Pas de cache HTTP : c'est le service worker qui gère le hors-ligne
      'Cache-Control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Introuvable');
  }
});

server.listen(PORT, () => {
  console.log(`App Repas servie sur http://localhost:${PORT}`);
});
