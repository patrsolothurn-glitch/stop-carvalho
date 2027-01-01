'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const L = require('../logica.js');
const PALAVRAS = require('../palavras.js');
const { Solo, planear, palavrasDe } = require('../solo.js');

function semente(n) { return () => { n = (n * 16807) % 2147483647; return (n - 1) / 2147483646; }; }
function novo(lingua, cfg) {
  const loja = new Map();
  const m = { t: 1e12 };
  m.armazem = { get: (k) => (loja.has(k) ? JSON.parse(loja.get(k)) : null), set: (k, v) => loja.set(k, JSON.stringify(v)), del: (k) => loja.delete(k) };
  m.solo = new Solo({ pid: 'eu', nome: 'Eu', armazem: m.armazem, data: () => m.t, acaso: semente(7) });
  m.solo.criar(lingua);
  if (cfg) m.solo.acao({ k: 'config', cfg: Object.assign({}, m.solo.s.cfg, cfg) });
  m.passar = (ms) => { for (let i = 0; i < ms; i += 250) { m.t += 250; m.solo.tick(); } };
  m.ronda = () => {
    if (m.solo.s.fase === 'lobby') m.solo.acao({ k: 'comecar' });
    m.solo.acao({ k: 'correr' }); m.solo.acao({ k: 'parar' });
    return L.rondaAtual(m.solo.s);
  };
  return m;
}

test('listas: sem repetidas, sem vazias, cobrem as letras fáceis nas categorias base', () => {
  for (const lingua of ['pt', 'de']) {
    for (const c of L.CATS_BASE) {
      const lista = PALAVRAS[lingua][c.id].split(',');
      assert.strictEqual(new Set(lista.map(L.normalizar)).size, lista.length, `repetidas em ${lingua}/${c.id}`);
      assert.ok(lista.every((p) => p === p.trim() && L.normalizar(p)), `vazias em ${lingua}/${c.id}`);
    }
    for (const c of ['cidade', 'pais', 'nome', 'animal', 'objeto', 'profissao', 'marca']) {
      for (const l of 'ABCDEFGLMPRSTV') assert.ok(palavrasDe(lingua, c, l).length, `${lingua}/${c}/${l}`);
    }
  }
  assert.ok(palavrasDe('de', 'pais', 'O').includes('Österreich'), 'Ö conta como O');
});

test('computador: fácil pouco e devagar, difícil quase tudo; nunca em categorias minhas', () => {
  const conta = (nivel) => {
    const acaso = semente(3);
    const cfg = Object.assign(L.configDoNivel(nivel, 'pt'), { modo: 'off' });
    cfg.cats = L.CATS_BASE.slice(0, 6).concat({ id: 'mxyz', nome: 'Rio' });
    let n = 0, ritmo = 0;
    for (let i = 0; i < 200; i++) {
      const p = planear('pt', cfg, 'A', acaso);
      assert.ok(!p.resp.mxyz);
      n += Object.keys(p.resp).length; ritmo += p.fimEm;
    }
    return [n / 1200, ritmo / 200];
  };
  const [f, m, d] = ['facil', 'medio', 'dificil'].map(conta);
  assert.ok(f[0] < 0.5 && m[0] > 0.65 && m[0] < 0.85 && d[0] > 0.9, [f[0], m[0], d[0]].join());
  assert.ok(f[1] > m[1] && m[1] > d[1]);
  assert.deepStrictEqual(planear('pt', L.configDoNivel('dificil', 'pt'), 'X', semente(1)).resp.fruta, undefined, 'sem palavra fica em branco');
});

for (const lingua of ['pt', 'de']) {
  test(`${lingua}: ronda sozinho, decido o que não está na lista, total e recorde`, () => {
    const m = novo(lingua, { modo: 'min', minutos: 1 });
    m.solo.acao({ k: 'config', cfg: Object.assign({}, m.solo.s.cfg, { cats: m.solo.s.cfg.cats.concat({ id: 'm1', nome: 'Rio' }) }) });
    const r = m.ronda();
    const certa = palavrasDe(lingua, 'nome', r.letra)[0];
    m.solo.escrever(r.rid, 'nome', certa);
    m.solo.escrever(r.rid, 'animal', r.letra + 'qwq');
    m.solo.escrever(r.rid, 'm1', r.letra + 'rio');
    m.passar(61000);
    assert.strictEqual(m.solo.s.fase, 'revisao');
    const res = L.rondaAtual(m.solo.s);
    assert.strictEqual(res.resp.pc.m1, '');
    assert.deepStrictEqual(Object.keys(res.votos).sort(), ['eu|animal', 'eu|m1']);
    m.solo.acao({ k: 'proxima' });
    assert.strictEqual(m.solo.s.fase, 'revisao', 'falta decidir');
    m.solo.acao({ k: 'decidir', pid: 'eu', cat: 'animal', vale: false });
    m.solo.acao({ k: 'decidir', pid: 'eu', cat: 'm1', vale: true });
    const p = L.pontosRonda(m.solo.s, res).eu;
    assert.strictEqual(p.animal.pontos, 0);
    assert.strictEqual(p.m1.pontos, 10);
    assert.ok([5, 10].includes(p.nome.pontos));
    const total = L.totais(m.solo.s).eu;
    m.solo.acao({ k: 'terminar' });
    assert.strictEqual(m.solo.recorde(), total);
    m.solo.sair();
    assert.strictEqual(m.armazem.get('recorde').medio, total);
  });
}

test('STOP: o computador carrega STOP e dá 10 segundos; bloqueado, não ganha tempo', () => {
  const m = novo('pt', { modo: 'stop' });
  const r = m.ronda();
  while (!m.solo.s.ronda.stopPor) m.passar(1000);
  assert.strictEqual(m.solo.s.ronda.stopPor, 'pc');
  assert.ok(m.solo.restante() > 8000 && m.solo.restante() <= 10000);
  m.passar(11000);
  assert.strictEqual(m.solo.s.fase, 'revisao');
  const m2 = novo('pt', { modo: 'stop' });
  m2.ronda();
  m2.t += 3600000; m2.solo.tick();
  assert.strictEqual(m2.solo.s.fase, 'revisao');
});

test('com tempo: Acabei fecha a ronda antes do fim e o computador só conta o que já tinha escrito', () => {
  const m = novo('pt', { modo: 'min', minutos: 3 });
  const r = m.ronda();
  m.passar(1000);
  assert.strictEqual(m.solo.s.fase, 'ronda');
  m.solo.acao({ k: 'pronto', rid: r.rid, sim: true });
  m.passar(500);
  assert.strictEqual(m.solo.s.fase, 'revisao');
  assert.ok(m.t - 1e12 < 60000, 'não esperou pelo fim do tempo');
});

test('retoma o jogo depois de fechar a app', () => {
  const m = novo('pt', { modo: 'off' });
  const r = m.ronda();
  m.solo.escrever(r.rid, 'nome', r.letra + 'na');
  const outro = new Solo({ pid: 'eu', nome: 'Eu', armazem: m.armazem, data: () => m.t });
  assert.ok(outro.retomar());
  assert.strictEqual(outro.s.fase, 'ronda');
  outro.acao({ k: 'pronto', rid: r.rid, sim: true });
  assert.strictEqual(outro.s.fase, 'revisao');
});

test('sw.js: versão em dia e todos os ficheiros da página guardados', () => {
  const { versao, lista, texto } = require('./versao.js')();
  assert.ok(texto.includes(`const VERSAO = '${versao}';`), 'correr: node testes/versao.js');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const locais = [...html.matchAll(/(?:src|href)="([^"h][^"]*)"/g)].map((x) => x[1]);
  assert.deepStrictEqual(locais.filter((f) => !lista.includes(f)), []);
});

test('correções contra o computador: aplicam logo e o recorde acompanha', () => {
  const dados = new Map();
  const armazem = { get: (k) => (dados.has(k) ? JSON.parse(dados.get(k)) : null), set: (k, v) => dados.set(k, JSON.stringify(v)), del: (k) => dados.delete(k) };
  let t = 1000;
  const s = new Solo({ pid: 'eu', nome: 'Eu', armazem, data: () => t, acaso: () => 0.5, aoMudar: () => {} });
  s.criar('pt');
  s.acao({ k: 'comecar' }); s.acao({ k: 'correr' }); s.acao({ k: 'parar' });
  const r = s.s.rondas[0], cat = r.cats[0].id;
  s.escrever(r.rid, cat, r.letra + 'zzqx');
  t += 10 * 60000; s.tick();
  assert.strictEqual(s.s.fase, 'revisao');
  s.acao({ k: 'decidir', pid: 'eu', cat, vale: true });
  s.acao({ k: 'proxima' });
  const antes = s.recorde();
  assert.ok(antes >= 10);
  s.acao({ k: 'propor', rid: r.rid, tipo: 'pontos', cat, pids: ['eu'], pontos: 0 });
  assert.strictEqual(s.recorde(), antes - 10);
  assert.ok(!require('../logica.js').haVotosAbertos(s.s));
});
