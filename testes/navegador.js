// 4 telemóveis em Chromium com um Realtime simulado (não liga ao Supabase).
// Uso: node testes/navegador.js [pasta-para-capturas]
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const raiz = path.join(__dirname, '..');
const LARGURA = 320, ALTURA = 568; // o telemóvel mais pequeno que testamos
// Nada fora do ecrã para os lados, nem texto cortado dentro de botões.
async function nadaCortado(p, onde) {
  const mal = await p.evaluate(() => {
    const larg = document.documentElement.clientWidth;
    return [...document.querySelectorAll('body *')].filter((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width) return false;
      return r.right > larg + 1 || r.left < -1 || (e.matches('button,h1,h2,h3,.resposta') && e.scrollWidth > e.clientWidth + 1);
    }).map((e) => e.tagName + '.' + e.className + ' ' + e.textContent.slice(0, 30));
  });
  assert.deepStrictEqual(mal, [], 'cortado em ' + onde);
}
const capturas = process.argv[2];

const FALSO = `window.supabase = { createClient: function () { return {
  channel: function (topico, op) {
    var ouvintes = {}, estado = {}, aoEstado = null;
    var canal = {
      on: function (tipo, filtro, f) { ouvintes[tipo] = f; return canal; },
      subscribe: function (f) { aoEstado = f; window.__canal = canal;
        window.__hub({ op: 'entrar', topico: topico, chave: op.config.presence.key }).then(function () { f('SUBSCRIBED'); }); return canal; },
      send: function (m) { window.__hub({ op: 'enviar', topico: topico, m: m.payload }); return Promise.resolve('ok'); },
      track: function () { return Promise.resolve('ok'); },
      presenceState: function () { return estado; },
      receber: function (m) { ouvintes.broadcast({ payload: m }); },
      presenca: function (e) { estado = e; ouvintes.presence(); }
    };
    return canal;
  },
  removeChannel: function () { window.__hub({ op: 'sair' }); return Promise.resolve('ok'); }
}; } };`;

const topicos = new Map(); // page -> {topico, chave}
const semRede = new Set();
function presencas() {
  for (const [p, i] of topicos) {
    const e = {};
    for (const [q, j] of topicos) if (j.topico === i.topico && !semRede.has(q)) e[j.chave] = [{}];
    p.evaluate((x) => window.__canal && window.__canal.presenca(x), e).catch((err) => { if (!p.isClosed() && !/context|navigat/i.test(err.message)) throw err; });
  }
}
function hub(page, o) {
  if (o.op === 'entrar') { topicos.set(page, { topico: o.topico, chave: o.chave }); setTimeout(presencas, 20); return; }
  if (o.op === 'sair') { topicos.delete(page); setTimeout(presencas, 20); return; }
  if (semRede.has(page)) return;
  for (const [p, i] of topicos) {
    if (i.topico !== o.topico || semRede.has(p)) continue;
    p.evaluate((m) => window.__canal && window.__canal.receber(m), o.m).catch((err) => { if (!p.isClosed() && !/context|navigat/i.test(err.message)) throw err; });
  }
}

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const servidor = http.createServer((req, res) => {
  const f = path.join(raiz, path.normalize(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(raiz) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(res);
});

const errosPagina = [];
async function telemovel(browser, { semWakeLock } = {}) {
  const ctx = await browser.newContext({ viewport: { width: LARGURA, height: ALTURA }, hasTouch: true, locale: 'pt-PT', serviceWorkers: 'block' });
  await ctx.route('**/vendor/supabase.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FALSO }));
  await ctx.addInitScript((sem) => {
    window.__wl = { pedidos: 0, libertados: 0 };
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: sem ? undefined : { request: () => {
      window.__wl.pedidos++;
      const t = { released: false, release: () => { t.released = true; window.__wl.libertados++; return Promise.resolve(); } };
      window.__wl.ultimo = t;
      return Promise.resolve(t);
    } } });
  }, !!semWakeLock);
  const page = await ctx.newPage();
  await ctx.exposeBinding('__hub', (src, o) => hub(src.page, o));
  page.on('pageerror', (e) => errosPagina.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errosPagina.push(m.text()); });
  page.on('dialog', (d) => d.accept());
  return page;
}
const foto = async (p, nome) => { if (capturas) await p.screenshot({ path: path.join(capturas, nome + '.png') }); };
const texto = (p) => p.locator('body').innerText();

async function jogo(browser, lingua, url) {
  const nomes = ['Ana', 'Rui', 'Eva', 'Tom'];
  const ps = [];
  for (let i = 0; i < 4; i++) ps.push(await telemovel(browser, { semWakeLock: i === 3 }));
  const [a, b, c, d] = ps;
  await a.goto(url);
  await a.click(`text=${lingua === 'de' ? 'Deutsch' : 'Português'}`);
  await a.fill('#nome', nomes[0]);
  await a.click('#criar');
  const codigo = await a.locator('#numero-sala').innerText();
  for (let i = 1; i < 4; i++) {
    await ps[i].goto(url + '?sala=' + codigo);
    await ps[i].fill('#nome', nomes[i]);
    await ps[i].click('#entrar');
  }
  for (const p of ps) await p.locator('#numero-sala').waitFor();
  await a.locator('.jogador').nth(3).waitFor();
  assert.strictEqual(await a.evaluate(() => window.__wl.pedidos), 1);
  const aviso = lingua === 'de' ? 'Bildschirmsperre' : 'tempo de bloqueio';
  assert.ok((await texto(d)).includes(aviso), 'aviso sem wake lock');
  assert.ok(!(await texto(a)).includes(aviso));

  // Categoria própria: criar, editar, apagar, criar.
  await a.fill('#nova-cat', 'Rio');
  await a.click('#juntar-cat');
  await a.click('[aria-label$=" Rio"] >> nth=0');
  await a.fill('#nova-cat', 'Fluss');
  await a.click('#juntar-cat');
  await a.locator('.botao.vermelho[aria-label$=" Fluss"]').click();
  assert.ok(!(await texto(a)).includes('Fluss'));
  await a.click('#nivel-facil');
  await a.click('#modo-off');
  await foto(a, lingua + '-1-sala');
  await nadaCortado(a, 'sala');
  await nadaCortado(d, 'sala de quem não manda');
  assert.ok(await a.evaluate(async () => (await document.fonts.load('400 20px "Lilita One"')).length && (await document.fonts.load('700 20px Nunito')).length), 'fontes');
  await a.click('#comecar');

  await a.click('#quadrado');
  await a.locator('#quadrado.a-correr').waitFor();
  await foto(a, lingua + '-2-sorteio');
  await nadaCortado(a, 'sorteio');
  await a.click('#quadrado');
  for (const p of ps) await p.locator('#letra').waitFor();
  const letra = await a.locator('#letra').innerText();
  for (const p of ps) assert.strictEqual(await p.locator('#letra').innerText(), letra);

  const cats = await a.locator('input[data-cat]').evaluateAll((els) => els.map((e) => e.dataset.cat));
  assert.strictEqual(cats.length, 4);
  for (let i = 0; i < 4; i++) {
    assert.strictEqual(await ps[i].locator('input[data-cat]').first().getAttribute('autocomplete'), 'off');
    // Ana e Rui repetem; Eva é única; Tom deixa vazio.
    if (i < 3) await ps[i].locator(`input[data-cat="${cats[0]}"]`).pressSequentially(i < 2 ? letra + 'ab' : letra + 'zz');
  }
  // Guardado enquanto escreve; recarregar a meio não perde nada.
  await b.locator(`input[data-cat="${cats[1]}"]`).pressSequentially(letra + 'um');
  assert.ok(await b.evaluate((v) => Object.keys(localStorage).some((k) => k.startsWith('stopc:resp:') && localStorage.getItem(k).includes(v)), letra + 'um'));
  await b.reload();
  await b.locator('#letra').waitFor();
  assert.strictEqual(await b.locator(`input[data-cat="${cats[1]}"]`).inputValue(), letra + 'um');
  // Escrever não é interrompido pelas atualizações dos outros.
  await c.locator(`input[data-cat="${cats[2]}"]`).click();
  await a.click('#acabei');
  await c.keyboard.type(letra + 'lento', { delay: 120 });
  assert.strictEqual(await c.locator(`input[data-cat="${cats[2]}"]`).inputValue(), letra + 'lento');
  // Ninguém vê as respostas dos outros durante a ronda.
  assert.ok(!(await texto(a)).includes(letra + 'zz'));
  await foto(c, lingua + '-3-ronda');
  await nadaCortado(c, 'ronda');
  for (const p of [b, c, d]) await p.click('#acabei');

  for (const p of ps) await p.locator('[data-voto]').first().waitFor();
  const celula = (p, i) => p.locator('.resposta').nth(i);
  await a.waitForFunction(() => document.querySelectorAll('.resposta.p10').length >= 1);
  assert.ok((await celula(a, 0).innerText()).includes('5'));
  assert.ok((await celula(a, 2).innerText()).includes('10'));
  // Contestar a resposta da Eva: fecha quando um lado tem mais de metade.
  await celula(b, 2).locator('.contestar').click();
  for (const p of [c, a]) await celula(p, 2).locator(`[data-vale="${p === c ? 'sim' : 'nao'}"]`).click();
  await a.locator('#proxima[disabled]').waitFor(); // 2 contra 1, de 4
  await foto(a, lingua + '-4-votos');
  await nadaCortado(a, 'votos');
  await celula(d, 2).locator('[data-vale="nao"]').click();
  await a.locator('#proxima:not([disabled])').waitFor();
  await d.waitForFunction(() => document.querySelectorAll('.resposta')[2].classList.contains('p0'));
  const tudo = await texto(d);
  assert.ok(tudo.includes(lingua === 'de' ? 'Ergebnis: Gilt nicht (👍 1 · 👎 3)' : 'Resultado: Não vale (👍 1 · 👎 3)'), 'resultado');
  assert.ok(tudo.includes(lingua === 'de' ? 'Eva: 👍 Gilt' : 'Eva: 👍 Vale'), 'quem votou o quê');
  if (lingua === 'de') assert.ok(!/Pontos|Respostas|Contestar|Vale\b/.test(tudo), 'sem português no jogo em alemão');
  else assert.ok(!/Punkte|Antworten|Anzweifeln|Gilt/.test(tudo), 'sem alemão no jogo em português');

  // O wake lock volta a ser pedido quando a app regressa ao primeiro plano.
  await b.evaluate(() => { window.__wl.ultimo.released = true; document.dispatchEvent(new Event('visibilitychange')); });
  await b.waitForFunction(() => window.__wl.pedidos >= 2);

  await a.click('#proxima');
  for (const p of ps) await p.locator('#quadrado').waitFor();
  assert.ok((await texto(a)).includes('Rui'), 'vez do Rui');
  await a.click('#terminar');
  await c.locator('.placar').waitFor();
  await foto(c, lingua + '-5-fim');
  await nadaCortado(c, 'fim');

  // Sair liberta o ecrã.
  await b.click('#sair');
  await b.locator('#criar').waitFor();
  assert.strictEqual(await b.evaluate(() => window.__wl.libertados), 1);
  return ps;
}

// Eva fica sem rede a meio da ronda; os outros avançam; ela volta antes da letra seguinte.
async function semRedeNaRonda(browser, url) {
  const ps = [];
  for (let i = 0; i < 3; i++) ps.push(await telemovel(browser));
  const [a, b, c] = ps;
  await a.goto(url);
  await a.fill('#nome', 'Ana');
  await a.click('#criar');
  const codigo = await a.locator('#numero-sala').innerText();
  for (const [p, n] of [[b, 'Rui'], [c, 'Eva']]) {
    await p.goto(url + '?sala=' + codigo);
    await p.fill('#nome', n);
    await p.click('#entrar');
    await p.locator('#numero-sala').waitFor();
  }
  await a.locator('.jogador').nth(2).waitFor();
  await a.click('#modo-stop');
  await a.click('#comecar');
  await a.click('#quadrado');
  await a.locator('#quadrado.a-correr').waitFor();
  await a.click('#quadrado');
  for (const p of ps) await p.locator('#letra').waitFor();
  const letra = await a.locator('#letra').innerText();
  const cat = await a.locator('input[data-cat]').first().getAttribute('data-cat');
  const campoDe = (p) => p.locator(`input[data-cat="${cat}"]`);
  await campoDe(a).fill(letra + 'ab');

  semRede.add(c); presencas();
  await c.context().setOffline(true);
  await c.locator('.aviso.mau', { hasText: 'Sem rede' }).waitFor();
  await campoDe(c).pressSequentially(letra + 'ab');
  await b.click('#stop');
  await a.locator('#espera').waitFor({ timeout: 30000 });
  assert.ok((await a.locator('#espera').innerText()).includes('À espera de Eva'));
  assert.strictEqual(await b.locator('#avancar').count(), 0);
  assert.strictEqual(await campoDe(c).isEditable(), true, 'sem o STOP continua a escrever');
  await foto(c, 'semrede-1');
  await foto(a, 'semrede-2-espera');
  await nadaCortado(a, 'espera');
  await nadaCortado(c, 'sem rede');
  await a.click('#avancar');
  await a.locator('[data-voto]').first().waitFor();

  await c.context().setOffline(false);
  semRede.delete(c); presencas();
  await a.locator('.resposta .depois').first().waitFor({ timeout: 20000 });
  assert.ok((await a.locator('.resposta').nth(2).innerText()).includes('enviadas depois'));
  assert.ok((await a.locator('.resposta').nth(0).innerText()).includes('5'), 'pontos recalculados');
  await c.locator('[data-voto]').first().waitFor();
  await foto(a, 'semrede-3-depois');
  await nadaCortado(a, 'enviadas depois');
  return ps;
}

// Quem criou fica sem rede: outro manda; ao voltar, só há um a mandar.
async function criadorCai(ps) {
  const [a, , c, d] = ps;
  semRede.add(a); presencas();
  await c.locator('#mando').waitFor({ timeout: 40000 });
  semRede.delete(a); presencas();
  await a.locator('#mando').waitFor({ state: 'detached', timeout: 15000 });
  await a.waitForTimeout(4000);
  assert.deepStrictEqual(await Promise.all([a, c, d].map((p) => p.locator('#mando').count())), [0, 1, 0]);
}

// Correções nos ecrãs: 3 ou 4 telemóveis, PT ou DE.
async function correcoes(browser, url, n, lingua) {
  const ps = [];
  for (let i = 0; i < n; i++) ps.push(await telemovel(browser));
  const [a, b] = ps;
  await a.goto(url);
  await a.click(`text=${lingua === 'de' ? 'Deutsch' : 'Português'}`);
  await a.fill('#nome', 'Ana');
  await a.click('#criar');
  const codigo = await a.locator('#numero-sala').innerText();
  for (let i = 1; i < n; i++) {
    await ps[i].goto(url + '?sala=' + codigo);
    await ps[i].fill('#nome', ['Ana', 'Rui', 'Eva', 'Tom'][i]);
    await ps[i].click('#entrar');
    await ps[i].locator('#numero-sala').waitFor();
  }
  await a.locator('.jogador').nth(n - 1).waitFor();
  await a.click('#modo-off');
  await a.click('#comecar');
  await a.click('#quadrado');
  await a.locator('#quadrado.a-correr').waitFor();
  await a.click('#quadrado');
  for (const p of ps) await p.locator('#letra').waitFor();
  const letra = await a.locator('#letra').innerText();
  const cat = await a.locator('input[data-cat]').first().getAttribute('data-cat');
  const escritos = ['urkia', 'urcis', 'urquia', 'zzzzz'].map((x) => letra + x);
  for (let i = 0; i < n; i++) {
    await ps[i].locator(`input[data-cat="${cat}"]`).fill(escritos[i]);
    await ps[i].click('#acabei');
  }
  const sec = (p) => p.locator(`[data-categoria="${cat}"]`);
  const pontos = (p) => sec(p).locator('.resposta .pts').evaluateAll((els) => els.map((e) => parseFloat(e.textContent)));
  const espera = async (esperado) => {
    for (const p of ps) {
      await p.waitForFunction(([c, e]) => [...document.querySelectorAll(`[data-categoria="${c}"] .resposta .pts`)].map((x) => parseFloat(x.textContent)).join() === e,
        [cat, esperado.slice(0, n).join()]);
    }
  };
  const totalDaAna = (p) => p.locator('.placar li', { hasText: 'Ana' }).locator('b').innerText();
  // Quem propôs já conta; só são precisos os votos até passar de metade.
  const maioriaSim = async () => { for (const p of ps.filter((x) => x !== b).slice(0, Math.floor(n / 2))) await sec(p).locator('[data-sim="sim"]').click(); };
  await espera([10, 10, 10, 10]);

  // A app sugere, mas não junta.
  await sec(b).locator('.sugestao').waitFor();
  await a.waitForTimeout(600);
  assert.deepStrictEqual(await pontos(a), [10, 10, 10, 10].slice(0, n));
  await nadaCortado(a, 'sugestão');
  await sec(b).locator('.iguais').click();
  assert.strictEqual(await sec(b).locator('.confirmar').isDisabled(), true);
  for (let i = 0; i < 3; i++) await sec(b).locator('.escolher').nth(i).click();
  await nadaCortado(b, 'a escolher');
  await foto(b, `corr-${lingua}-${n}-1-escolher`);
  await sec(b).locator('.confirmar').click();
  for (const p of ps) await sec(p).locator('.proposta').waitFor();
  assert.deepStrictEqual(await pontos(a), [10, 10, 10, 10].slice(0, n));
  await a.locator('#proxima[disabled]').waitFor();
  await nadaCortado(a, 'proposta');
  await foto(a, `corr-${lingua}-${n}-2-proposta`);
  await maioriaSim();
  await espera([5, 5, 5, 10]);
  for (const p of ps) assert.strictEqual(await totalDaAna(p), '5');
  await foto(a, `corr-${lingua}-${n}-3-juntas`);

  await sec(b).locator('.desfazer').first().click();
  await maioriaSim();
  await espera([10, 10, 10, 10]);

  // Rejeitada por maioria (3) ou empatada (4): fica como estava e vê-se quem votou.
  await sec(b).locator('.corrigir').first().click();
  await sec(b).locator('[data-pontos="0"]').click();
  for (const p of ps) await sec(p).locator('.proposta').waitFor();
  const votos = n === 4 ? [[2, 'sim'], [0, 'nao'], [3, 'nao']] : [[0, 'nao'], [2, 'nao']];
  for (const [i, v] of votos) await sec(ps[i]).locator(`[data-sim="${v}"]`).click();
  const esperado = lingua === 'de'
    ? (n === 4 ? 'Ergebnis: Unentschieden — bleibt wie vorher (👍 2 · 👎 2)' : 'Ergebnis: Abgelehnt (👍 1 · 👎 2)')
    : (n === 4 ? 'Resultado: Empate — fica como estava (👍 2 · 👎 2)' : 'Resultado: Rejeitada (👍 1 · 👎 2)');
  for (const p of ps) await sec(p).locator('.resultado', { hasText: esperado }).waitFor();
  assert.ok((await sec(a).locator('.resultado').innerText()).includes('Rui: 👍'));
  assert.deepStrictEqual(await pontos(a), [10, 10, 10, 10].slice(0, n));
  await nadaCortado(a, 'resultado');
  await sec(a).locator('.resultado').scrollIntoViewIfNeeded();
  await foto(a, `corr-${lingua}-${n}-5-resultado`);

  // Corrigir pontos, já depois de "Próxima ronda".
  await a.click('#proxima');
  for (const p of ps) await p.locator('#quadrado').waitFor();
  await b.click('#anterior');
  await sec(b).locator('.corrigir').first().click();
  await nadaCortado(b, 'a corrigir');
  await sec(b).locator('[data-pontos="0"]').click();
  for (const p of ps) await sec(p).locator('.proposta').waitFor(); // abre sozinho em todos
  await b.locator('#quadrado[disabled]').waitFor(); // é a vez do Rui, mas há votação aberta
  await nadaCortado(a, 'proposta no sorteio');
  for (const p of ps) {
    assert.ok(await sec(p).locator('[data-sim="sim"]').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; }), 'votação à vista');
  }
  await foto(a, `corr-${lingua}-${n}-4-sorteio`);
  await maioriaSim();
  for (const p of ps) await p.waitForFunction(() => [...document.querySelectorAll('.placar li')].some((l) => /Ana/.test(l.textContent) && l.querySelector('b').textContent === '0'));
  // Sai a letra: acabaram as correções.
  await b.locator('#quadrado:not([disabled])').click();
  await b.locator('#quadrado.a-correr').waitFor();
  await b.click('#quadrado');
  for (const p of ps) await p.locator('#letra').waitFor();
  assert.strictEqual(await a.locator('.corrigir').count(), 0);

  const tudo = await texto(a);
  assert.ok(!(lingua === 'de' ? /São iguais|Corrigir/ : /Gleich|korrigieren/).test(tudo));
  return ps;
}

(async () => {
  await new Promise((r) => servidor.listen(0, r));
  const url = `http://localhost:${servidor.address().port}/`;
  const browser = await chromium.launch();
  try {
    for (const lingua of ['pt', 'de']) {
      const ps = await jogo(browser, lingua, url);
      if (lingua === 'de') await criadorCai(ps);
      console.log('✓ jogo completo com 4 jogadores: ' + lingua);
      for (const p of ps) { topicos.delete(p); semRede.delete(p); await p.context().close(); }
    }
    const ps = await semRedeNaRonda(browser, url);
    console.log('✓ sem rede a meio da ronda');
    for (const p of ps) { topicos.delete(p); semRede.delete(p); await p.context().close(); }
    for (const n of [3, 4]) {
      for (const lingua of ['pt', 'de']) {
        const p = await correcoes(browser, url, n, lingua);
        console.log(`✓ correções de pontos: ${n} jogadores, ${lingua}`);
        for (const x of p) { topicos.delete(x); semRede.delete(x); await x.context().close(); }
      }
    }
    assert.deepStrictEqual(errosPagina, []);
    console.log('✓ criador sem rede: um só a mandar; nenhum erro nas páginas');
  } finally {
    await browser.close();
    servidor.close();
  }
})().catch((e) => { console.error(e); console.error(errosPagina); process.exit(1); });
