// Réseau d'abord : à chaque ouverture avec connexion, la dernière version est récupérée
// (et mise en cache). Sans connexion (ou réseau trop lent), la copie en cache est utilisée.
const CACHE_NAME = 'tests-phys-eps';
const SHELL = [
  './',
  'index.html',
  'testsphysiques.html',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-512-maskable.png',
  'icons/apple-touch-icon.png'
];
// Fichier lourd : téléchargé par la page après l'installation (jamais pendant), puis servi depuis le cache.
const AUDIO = 'assets/25QP61_bande_son_test_endurance.mp3';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(SHELL.map((u) => cache.add(new Request(u, { cache: 'reload' }))));
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((n) => n.startsWith('tests-phys-eps') && n !== CACHE_NAME).map((n) => caches.delete(n)))
    ).then(() => self.clients.claim())
  );
});

function audioFromCache(req) {
  return caches.match(AUDIO).then(async (hit) => {
    if (!hit) return fetch(req);
    const buf = await hit.arrayBuffer();
    const range = req.headers.get('range');
    const m = range && /bytes=(\d*)-(\d*)/.exec(range);
    if (!m) return new Response(buf, { headers: { 'Content-Type': 'audio/mpeg' } });
    const start = m[1] ? parseInt(m[1], 10) : 0;
    const end = m[2] ? Math.min(parseInt(m[2], 10), buf.byteLength - 1) : buf.byteLength - 1;
    return new Response(buf.slice(start, end + 1), {
      status: 206,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`
      }
    });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Google etc. : non intercepté
  if (url.pathname.endsWith('.mp3')) { event.respondWith(audioFromCache(req)); return; }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3000);
      const res = await fetch(req, { cache: 'no-cache', signal: ctrl.signal });
      clearTimeout(timer);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (e) {
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) return cached;
      if (req.mode === 'navigate') return (await cache.match('testsphysiques.html')) || Response.error();
      return Response.error();
    }
  })());
});
