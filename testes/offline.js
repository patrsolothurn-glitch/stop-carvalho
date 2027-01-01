// Service worker a sério: primeira visita com rede, depois sem servidor nenhum.
// Contra o computador e "só sortear letras" nas duas línguas, e chegada de uma atualização.
// Uso: node testes/offline.js [pasta-para-capturas]
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const raiz = path.join(__dirname, '..');
const capturas = process.argv[2];
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
let mudados = {}; // ficheiros "publicados de novo"
const servidor = http.createServer((req, res) => {
  let f = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html';
  const alvo = path.join(raiz, path.normalize(f));
  if (!mudados[f] && (!alvo.startsWith(raiz) || !fs.existsSync(alvo))) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'text/plain', 'Cache-Control': 'max-age=600' }); // como o GitHub Pages
  res.end(mudados[f] || fs.readFileSync(alvo));
});
const ligar = (porta) => new Promise((r) => servidor.listen(porta, r));
const desligar = () => new Promise((r) => { servidor.close(r); servidor.closeAllConnections(); });

async function nadaCortado(p, onde) {
  const mal = await p.evaluate(() => {
    const larg = document.documentElement.clientWidth;
    return [...document.querySelectorAll('body *')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width && (r.right > larg + 1 || r.left < -1 || (e.matches('button,h1,h2,h3,.resposta') && e.scrollWidth > e.clientWidth + 1));
    }).map((e) => e.tagName + '.' + e.className + ' ' + e.textContent.slice(0, 30));
  });
  assert.deepStrictEqual(mal, [], 'cortado em ' + onde);
}
const foto = async (p, n) => { if (capturas) await p.screenshot({ path: path.join(capturas, n + '.png') }); };

async function contraComputador(p, lingua) {
  await p.click(`text=${lingua === 'de' ? 'Deutsch' : 'Português'}`);
  await p.click('#solo');
  await p.click('#modo-off');
  await p.fill('#nova-cat', 'Rio');
  await p.click('#juntar-cat');
  await nadaCortado(p, 'opções contra o computador');
  await p.click('#comecar');
  await p.click('#quadrado');
  await p.click('#quadrado');
  await p.locator('#letra').waitFor();
  const letra = await p.locator('#letra').innerText();
  const certa = await p.evaluate(([l, le]) => window.SoloJogo.palavrasDe(l, 'animal', le)[0] || '', [lingua, letra]);
  await p.fill('input[data-cat="animal"]', certa);
  await p.fill('input[data-cat="nome"]', letra + 'qwq');
  const minha = await p.locator('input[data-cat^="m"]').last().getAttribute('data-cat');
  await p.fill(`input[data-cat="${minha}"]`, letra + 'rio');
  // Fechar e voltar a abrir sem rede, a meio da ronda.
  await p.reload();
  await p.locator('#letra').waitFor();
  assert.strictEqual(await p.inputValue('input[data-cat="nome"]'), letra + 'qwq');
  await p.click('#acabei');
  await p.locator('#proxima[disabled]').waitFor();
  await nadaCortado(p, 'decidir');
  await foto(p, lingua + '-pc-decidir');
  const naoVale = p.locator('[data-voto$="|nome"] [data-vale="nao"]');
  await naoVale.click();
  await p.locator(`[data-voto$="|${minha}"] [data-vale="sim"]`).click();
  await p.locator('#proxima:not([disabled])').waitFor();
  assert.strictEqual(await p.locator('[data-voto$="|nome"]:not([data-voto^="pc|"]).p0').count(), 1, 'a minha recusada vale 0');
  await p.click('#terminar');
  await p.locator('#total').waitFor();
  assert.ok(/\d+/.test(await p.locator('#total').innerText()));
  await foto(p, lingua + '-pc-fim');
  const texto = await p.locator('body').innerText();
  if (lingua === 'de') assert.ok(!/Recorde|Computador|Novo jogo|Pontos/.test(texto), texto);
  else assert.ok(!/Rekord|Computer\b|Punkte|Neues Spiel/.test(texto), texto);
  assert.ok((await p.evaluate(() => JSON.parse(localStorage.getItem('stopc:recorde')).medio)) > 0);
  await p.click('#sair');
}

async function soLetras(p, lingua) {
  await p.click(`text=${lingua === 'de' ? 'Deutsch' : 'Português'}`);
  await p.click('#papel');
  await p.locator('#topo', { hasText: lingua === 'de' ? 'Nur Buchstaben ziehen' : 'Só sortear letras' }).waitFor();
  assert.strictEqual(await p.evaluate(() => window.__wl > 0), true, 'ecrã ligado');
  if (await p.locator('#recomecar:not([disabled])').count()) await p.click('#recomecar');
  await p.click('#mais');
  for (let i = 0; i < 3; i++) {
    await p.click('#quadrado');
    await p.locator('#quadrado.a-correr').waitFor();
    await p.click('#quadrado');
  }
  await p.locator('#relogio-papel').waitFor();
  const saidas = await p.locator('#saidas b').allInnerTexts();
  assert.strictEqual(new Set(saidas).size, 3);
  await p.click('#anular');
  assert.strictEqual(await p.locator('#saidas b').count(), 2);
  await p.reload();
  await p.locator('#saidas').waitFor();
  assert.deepStrictEqual(await p.locator('#saidas b').allInnerTexts(), saidas.slice(0, 2));
  await nadaCortado(p, 'só letras');
  await p.evaluate(() => window.scrollTo(0, 0));
  await foto(p, lingua + '-letras');
  await p.click('#recomecar');
  await p.locator('#saidas').waitFor({ state: 'detached' });
  await p.click('#sair');
}

(async () => {
  await ligar(0);
  const porta = servidor.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true });
  await ctx.addInitScript(() => {
    window.__wl = 0;
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => { window.__wl++; return Promise.resolve({ released: false, release: () => Promise.resolve() }); } } });
  });
  const p = await ctx.newPage();
  const erros = [], pedidosSupabase = [];
  p.on('pageerror', (e) => erros.push(e.message));
  p.on('dialog', (d) => d.accept());
  ctx.on('request', (r) => { if (r.url().includes('supabase.co')) pedidosSupabase.push(r.url()); });
  try {
    await p.goto(`http://localhost:${porta}/`);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.waitForFunction(() => !!navigator.serviceWorker.controller);

    await desligar();
    await ctx.setOffline(true);
    await p.reload();
    await p.locator('#solo').waitFor();
    await nadaCortado(p, 'início');
    await foto(p, 'inicio');
    for (const lingua of ['pt', 'de']) {
      await contraComputador(p, lingua);
      console.log('✓ sem rede, contra o computador: ' + lingua);
      await soLetras(p, lingua);
      console.log('✓ sem rede, só sortear letras: ' + lingua);
    }
    assert.deepStrictEqual(pedidosSupabase, []);

    // Publica-se uma versão nova; com rede, o telemóvel recebe-a.
    const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
    mudados = {
      'textos.js': ler('textos.js').replace(/titulo: 'Stop Carvalho'/g, "titulo: 'Stop Carvalho 2'"),
      'sw.js': ler('sw.js').replace(/const VERSAO = '[^']*';/, "const VERSAO = 'stopc-nova';")
    };
    await ligar(porta);
    await ctx.setOffline(false);
    await p.reload();
    await p.locator('button.aviso', { hasText: /toca para atualizar|Aktualisieren/ }).click().catch(async (e) => {
      console.error(await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return JSON.stringify({ esperar: !!r.waiting, instalar: !!r.installing, caches: await caches.keys(), avisos: document.querySelector('#avisos').innerText }); }));
      throw e;
    });
    await p.locator('h1', { hasText: 'Stop Carvalho 2' }).waitFor();
    assert.deepStrictEqual(await p.evaluate(() => caches.keys()), ['stopc-nova']);
    console.log('✓ atualização chega com rede');
    assert.deepStrictEqual(erros, []);
  } finally {
    await browser.close();
    if (servidor.listening) await desligar();
  }
})().catch((e) => { console.error(e); process.exit(1); });
