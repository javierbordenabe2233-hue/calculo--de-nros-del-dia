// Service worker: permite instalar la app y abrirla sin conexión.
const CACHE = 'numeros-ss-v14';
const SHARE = 'compartidos';
const LOCAL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];
const CDN = [
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
  'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(LOCAL).then(() => Promise.all(CDN.map(u => c.add(u).catch(() => {}))))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('numeros-ss-v') && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const req = e.request;
  // La app de /pdf/ tiene su propio service worker
  if (new URL(req.url).pathname.includes('/pdf/')) return;
  // PDF compartidos desde otra app (menú Compartir de Android): se guardan y se abre la app para leerlos.
  if (req.method === 'POST' && new URL(req.url).pathname.endsWith('/compartir')) {
    e.respondWith((async () => {
      try {
        const fd = await req.formData();
        const fs = fd.getAll('archivos').filter(f => f && f.size);
        await caches.delete(SHARE);
        const c = await caches.open(SHARE);
        await Promise.all(fs.map((f, i) => c.put('./compartido/' + i, new Response(f, {
          headers: {'Content-Type': f.type || 'application/pdf', 'X-Nombre': encodeURIComponent(f.name || ('hoja' + (i + 1) + '.pdf'))}
        }))));
      } catch (_) {}
      return Response.redirect('./?compartido=1', 303);
    })());
    return;
  }
  if (req.method !== 'GET' || req.url.includes('api.anthropic.com')) return;
  // La página: primero la red (para tener siempre la última versión), si no hay conexión, la copia guardada.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put('./index.html', cp)); return r; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
    return r;
  })));
});
