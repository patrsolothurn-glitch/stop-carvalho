// Guarda a app no telemóvel para abrir e jogar sem rede.
// VERSAO vem dos ficheiros (node testes/versao.js): muda um ficheiro, muda a versão,
// e o telemóvel descarrega tudo de novo quando tiver rede.
const VERSAO = 'stopc-bfac247dd2';
const FICHEIROS = [
  './', 'index.html', 'estilo.css', 'manifest.json', 'icon-192.png', 'icon-512.png',
  'config.js', 'textos.js', 'palavras.js', 'logica.js', 'solo.js', 'papel.js', 'sala.js', 'rede.js', 'ecra.js', 'ui.js',
  'vendor/supabase.js', 'fontes/lilita.woff2', 'fontes/nunito-700.woff2', 'fontes/nunito-900.woff2'
];

async function guardar(soEmFalta) {
  const cache = await caches.open(VERSAO);
  const falta = async (u) => !soEmFalta || !(await cache.match(u));
  await Promise.all(FICHEIROS.map(async (u) => {
    if (!(await falta(u))) return;
    const r = await fetch(u, { cache: 'reload' }); // nunca a cópia antiga do browser
    if (!r.ok) throw new Error(u + ': ' + r.status);
    await cache.put(u, r);
  }));
}

self.addEventListener('install', (e) => { e.waitUntil(guardar(false).then(() => self.skipWaiting())); });

self.addEventListener('activate', (e) => {
  // O endereço github.io é partilhado com outras apps: apagar só as cópias desta.
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('stopc-') && k !== VERSAO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Outra app no mesmo endereço pode apagar a nossa cópia: repor ao abrir com rede.
self.addEventListener('message', (e) => {
  // Às vezes a versão nova fica à espera mesmo com skipWaiting: a página volta a pedir.
  if (e.data === 'ativar') self.skipWaiting();
  if (e.data === 'garantir') e.waitUntil(guardar(true).catch((err) => console.warn('cópia incompleta', err)));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(caches.open(VERSAO).then(async (cache) => {
    const alvo = e.request.mode === 'navigate' ? 'index.html' : e.request;
    return (await cache.match(alvo, { ignoreSearch: true })) || fetch(e.request);
  }));
});
