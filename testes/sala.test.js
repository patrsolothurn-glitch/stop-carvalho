// 4 jogadores simulados, rede e relógio falsos.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const L = require('../logica.js');
const { Sala } = require('../sala.js');

function mundo(desvios) {
  const m = { t: 0, fila: [], nos: {} };
  m.rede = (pid) => ({
    ligar(codigo, id, nome, cb) {
      const no = { cb, online: true, ligado: true };
      m.nos[pid] = no;
      m.fila.push(() => cb.estado(true));
      return {
        enviar(msg) {
          if (!no.online) return;
          const copia = JSON.stringify(msg);
          Object.values(m.nos).forEach((o) => { if (o.online) m.fila.push(() => { if (o.online) o.cb.mensagem(JSON.parse(copia)); }); });
        },
        presentes: () => Object.keys(m.nos).filter((k) => m.nos[k].online),
        fechar() { delete m.nos[pid]; }
      };
    }
  });
  m.salas = {};
  m.lojas = {};
  m.congelados = new Set();
  m.novo = (pid, nome) => {
    const loja = m.lojas[pid] || (m.lojas[pid] = new Map());
    const desvio = (desvios || {})[pid] || 0; // relógio do telemóvel errado
    const s = new Sala({
      pid, nome, codigo: '12345', rede: m.rede(pid),
      relogio: { perf: () => m.t, data: () => 1e12 + desvio + m.t },
      armazem: { get: (k) => (loja.has(k) ? JSON.parse(loja.get(k)) : null), set: (k, v) => loja.set(k, JSON.stringify(v)), del: (k) => loja.delete(k) },
      acaso: Math.random
    });
    m.salas[pid] = s;
    return s;
  };
  m.entregar = () => { let n = 0; while (m.fila.length) { m.fila.shift()(); if (++n > 20000) throw new Error('ciclo de mensagens'); } };
  m.passar = (ms) => {
    for (let i = 0; i < ms; i += 250) {
      m.t += 250;
      Object.entries(m.salas).forEach(([p, s]) => { if (!m.congelados.has(p)) s.tick(); });
      m.entregar();
    }
  };
  // Bloquear o telemóvel: sem rede e sem código a correr.
  m.bloquear = (p) => { m.congelados.add(p); m.nos[p].online = false; };
  m.desbloquear = (p) => { m.congelados.delete(p); m.nos[p].online = true; m.salas[p].acordar(false); m.entregar(); };
  m.mestres = () => Object.entries(m.salas).filter(([p, s]) => !m.congelados.has(p) && !s.fechada && s.mando()).map(([p]) => p);
  return m;
}

function quatro(lingua, desvios) {
  const m = mundo(desvios);
  m.novo('a', 'Ana').criar(lingua || 'pt');
  m.passar(500);
  ['b', 'c', 'd'].forEach((p, i) => { m.novo(p, ['Rui', 'Eva', 'Tom'][i]).juntar(null); m.passar(1000); });
  m.passar(3000);
  return m;
}
const S = (m, p) => m.salas[p].s;
function comecarRonda(m, cfg) {
  if (cfg) { m.salas.a.acao({ k: 'config', cfg: Object.assign({}, S(m, 'a').cfg, cfg) }); m.entregar(); }
  if (S(m, 'a').fase === 'lobby') { m.salas.a.acao({ k: 'comecar' }); m.entregar(); }
  const vez = m.mestres()[0] && S(m, m.mestres()[0]).vez;
  m.salas[vez].acao({ k: 'correr' }); m.entregar();
  m.salas[vez].acao({ k: 'parar' }); m.entregar();
  m.passar(500);
  return L.rondaAtual(S(m, vez));
}
const escrever = (m, p, r, textos) => r.cats.forEach((c, i) => m.salas[p].escrever(r.rid, c.id, textos[i] || ''));

for (const lingua of ['pt', 'de']) {
  test(`${lingua}: 4 jogadores, tempo em minutos, empates e votação`, () => {
    const m = quatro(lingua);
    assert.strictEqual(S(m, 'd').jog.length, 4);
    assert.strictEqual(S(m, 'd').lingua, lingua);
    const r = comecarRonda(m, { minutos: 1 });
    assert.ok(!L.letrasDoNivel('medio', lingua).every((l) => l !== r.letra));
    const x = r.letra;
    escrever(m, 'a', r, [x + 'ab', x + 'um']);
    escrever(m, 'b', r, [x.toLowerCase() + ' AB', '']);
    escrever(m, 'c', r, [x + 'zz', x + 'xx']);
    // Durante a ronda ninguém tem as respostas dos outros.
    ['a', 'b', 'c', 'd'].forEach((p) => assert.deepStrictEqual(L.rondaAtual(S(m, p)).resp, {}));
    m.passar(61000);
    assert.strictEqual(S(m, 'd').fase, 'revisao');
    assert.strictEqual(Object.keys(L.rondaAtual(S(m, 'd')).resp).length, 4);
    const c0 = r.cats[0].id;
    let t = L.totais(S(m, 'b'));
    assert.deepStrictEqual([t.a, t.b, t.c, t.d], [15, 5, 20, 0]);

    // Votação: só fecha quando todos concordam.
    m.salas.b.acao({ k: 'contestar', rid: r.rid, pid: 'c', cat: c0 }); m.entregar();
    ['a', 'c', 'd'].forEach((p) => m.salas[p].acao({ k: 'votar', rid: r.rid, pid: 'c', cat: c0, vale: p === 'c' }));
    m.passar(1000);
    const chave = L.chaveVoto('c', c0);
    assert.strictEqual(L.rondaAtual(S(m, 'a')).votos[chave].res, null);
    m.salas.a.acao({ k: 'proxima' }); m.entregar();
    assert.strictEqual(S(m, 'a').fase, 'revisao', 'não avança com votos abertos');
    m.salas.c.acao({ k: 'votar', rid: r.rid, pid: 'c', cat: c0, vale: false }); m.passar(500);
    assert.strictEqual(L.rondaAtual(S(m, 'd')).votos[chave].res, false);
    assert.strictEqual(L.totais(S(m, 'd')).c, 10);

    // A vez roda e a letra não se repete.
    m.salas.a.acao({ k: 'proxima' }); m.passar(500);
    assert.strictEqual(S(m, 'c').vez, 'b');
    const r2 = comecarRonda(m);
    assert.notStrictEqual(r2.letra, r.letra);
  });
}

test('STOP: 10 segundos para os outros', () => {
  const m = quatro();
  const r = comecarRonda(m, { modo: 'stop' });
  m.passar(200000);
  assert.strictEqual(S(m, 'b').fase, 'ronda', 'sem STOP não acaba');
  m.salas.c.acao({ k: 'stop', rid: r.rid }); m.passar(500);
  assert.ok(Math.abs(m.salas.d.restante() - 9500) <= 500);
  m.passar(8500);
  assert.strictEqual(S(m, 'd').fase, 'ronda');
  m.passar(2000);
  assert.strictEqual(S(m, 'd').fase, 'revisao');
});

test('com tempo: acaba antes se todos os presentes carregarem Acabei', () => {
  const m = quatro('pt');
  const r = comecarRonda(m, { modo: 'min', minutos: 3 });
  ['a', 'b', 'c'].forEach((p) => m.salas[p].acao({ k: 'pronto', rid: r.rid, sim: true }));
  m.passar(5000);
  assert.strictEqual(S(m, 'a').fase, 'ronda');
  m.salas.d.acao({ k: 'pronto', rid: r.rid, sim: true });
  m.passar(3000);
  assert.notStrictEqual(S(m, 'a').fase, 'ronda'); // fechou logo, sem esperar os 3 minutos
});

test('desligado: acaba quando todos os presentes carregam Acabei; quem sai não prende', () => {
  const m = quatro('de');
  const r = comecarRonda(m, { modo: 'off' });
  ['a', 'b', 'c'].forEach((p) => m.salas[p].acao({ k: 'pronto', rid: r.rid, sim: true }));
  m.passar(5000);
  assert.strictEqual(S(m, 'a').fase, 'ronda');
  m.bloquear('d');
  m.passar(35000);
  assert.strictEqual(S(m, 'a').fase, 'recolha');
  m.salas.a.acao({ k: 'avancar' }); m.passar(500);
  assert.strictEqual(S(m, 'a').fase, 'revisao');
});

// Fica sem rede, mas a app continua aberta.
const semRede = (m, p) => { m.nos[p].online = false; };
const comRede = (m, p) => { m.nos[p].online = true; m.salas[p].acordar(false); m.entregar(); };

test('sem rede a meio: avisa, o tempo dele continua e pára no fim, respostas guardadas', () => {
  const m = quatro();
  const r = comecarRonda(m, { minutos: 1 });
  semRede(m, 'c');
  m.passar(12000);
  assert.strictEqual(m.salas.c.semRede(), true);
  assert.strictEqual(m.salas.b.semRede(), false);
  const resta = m.salas.c.restante();
  assert.ok(resta > 40000 && resta < 50000, String(resta));
  m.salas.c.escrever(r.rid, r.cats[0].id, r.letra + 'cc');
  m.passar(60000);
  assert.strictEqual(m.salas.c.restante(), 0);
  assert.strictEqual(m.salas.c.minhas(r.rid)[r.cats[0].id], r.letra + 'cc');
});

test('no fim espera por quem falta; quem manda avança sem ele', () => {
  const m = quatro();
  comecarRonda(m, { minutos: 1 });
  semRede(m, 'c');
  m.passar(70000);
  assert.strictEqual(S(m, 'a').fase, 'recolha');
  assert.deepStrictEqual(L.emFalta(S(m, 'b')).map((j) => j.nome), ['Eva']);
  m.salas.b.acao({ k: 'avancar' }); m.passar(500);
  assert.strictEqual(S(m, 'a').fase, 'recolha', 'só quem manda avança');
  m.salas.a.acao({ k: 'avancar' }); m.passar(500);
  assert.strictEqual(S(m, 'b').fase, 'revisao');
});

test('volta antes da próxima letra: respostas entram, pontos recalculados, marcadas', () => {
  const m = quatro();
  const r = comecarRonda(m, { minutos: 1 });
  const c0 = r.cats[0].id;
  escrever(m, 'a', r, [r.letra + 'ab']);
  semRede(m, 'c');
  m.salas.c.escrever(r.rid, c0, r.letra + 'AB');
  m.passar(70000);
  m.salas.a.acao({ k: 'avancar' }); m.passar(500);
  assert.strictEqual(L.totais(S(m, 'a')).a, 10);
  m.salas.a.acao({ k: 'proxima' }); m.passar(500); // já no sorteio, mas sem letra
  comRede(m, 'c'); m.passar(4000);
  assert.deepStrictEqual([L.totais(S(m, 'b')).a, L.totais(S(m, 'b')).c], [5, 5]);
  assert.strictEqual(L.rondaAtual(S(m, 'b')).depois.c, true);
  assert.ok(!L.rondaAtual(S(m, 'b')).depois.a);
});

test('STOP que não chegou: a ronda dele fecha quando volta a ligar', () => {
  const m = quatro();
  const r = comecarRonda(m, { modo: 'stop' });
  semRede(m, 'd');
  m.salas.b.acao({ k: 'stop', rid: r.rid }); m.passar(15000);
  assert.strictEqual(S(m, 'd').fase, 'ronda');
  assert.strictEqual(m.salas.d.restante(), null);
  m.salas.d.escrever(r.rid, r.cats[0].id, r.letra + 'dd');
  comRede(m, 'd'); m.passar(4000);
  assert.notStrictEqual(S(m, 'd').fase, 'ronda');
  assert.strictEqual(L.totais(S(m, 'a')).d, 10);
});

test('volta mais tarde: entra na ronda seguinte com os pontos que tinha', () => {
  const m = quatro();
  const r1 = comecarRonda(m, { minutos: 1 });
  escrever(m, 'd', r1, [r1.letra + 'um']);
  m.passar(70000);
  assert.strictEqual(L.totais(S(m, 'a')).d, 10);
  m.salas.a.acao({ k: 'proxima' }); m.passar(500);
  const r2 = comecarRonda(m);
  m.salas.d.tick(); m.entregar();
  escrever(m, 'd', r2, [r2.letra + 'dois']);
  m.bloquear('d');
  m.passar(70000);
  m.salas.a.acao({ k: 'avancar' }); m.passar(500);
  m.salas.a.acao({ k: 'proxima' }); m.passar(500);
  const r3 = comecarRonda(m); // saiu a letra seguinte sem ele
  m.desbloquear('d'); m.passar(4000);
  assert.strictEqual(S(m, 'd').fase, 'ronda');
  assert.strictEqual(L.rondaAtual(S(m, 'd')).rid, r3.rid);
  assert.strictEqual(L.totais(S(m, 'a')).d, 10, 'a ronda 2 já não entra');
  assert.ok(!S(m, 'a').rondas[1].resp.d);
});

test('temporizador acerta ao voltar, com relógios de telemóvel errados', () => {
  const m = quatro('pt', { b: 3600000, c: -7200000 });
  comecarRonda(m, { minutos: 3 });
  m.passar(5000);
  m.bloquear('b');
  m.passar(40000);
  m.desbloquear('b');
  m.passar(500);
  const dif = Math.abs(m.salas.b.restante() - m.salas.a.restante());
  assert.ok(dif <= 250, 'diferença ' + dif);
  assert.ok(Math.abs(m.salas.c.restante() - m.salas.a.restante()) <= 250);
});

test('quem criou bloqueia: outro manda; ao voltar não ficam dois', () => {
  const m = quatro();
  comecarRonda(m, { minutos: 3 });
  m.bloquear('a');
  m.passar(25000);
  assert.deepStrictEqual(m.mestres(), ['b']);
  const restoB = m.salas.b.restante();
  m.desbloquear('a');
  for (let i = 0; i < 40; i++) { m.passar(250); assert.strictEqual(m.mestres().length, 1); }
  assert.deepStrictEqual(m.mestres(), ['b']);
  assert.strictEqual(S(m, 'a').mestre, 'b');
  assert.ok(Math.abs(m.salas.a.restante() - (restoB - 10000)) <= 500);
});

test('quem criou fecha a app e reabre: retoma a sala sem mandar', () => {
  const m = quatro();
  comecarRonda(m, { minutos: 3 });
  const guardado = m.salas.a.armazem.get('sala:12345');
  m.salas.a.fechar(); delete m.salas.a;
  m.passar(25000);
  m.novo('a', 'Ana').juntar(guardado);
  for (let i = 0; i < 60; i++) { m.passar(250); assert.strictEqual(m.mestres().length, 1); }
  assert.deepStrictEqual(m.mestres(), ['b']);
  assert.strictEqual(S(m, 'a').jog.length, 4);
});

test('telemóvel sozinho sem ligação não toma o comando', () => {
  const m = quatro();
  m.nos.c.online = false; // rede morta, app aberta
  m.passar(60000);
  assert.strictEqual(m.salas.c.mando(), false);
  assert.strictEqual(S(m, 'c').mandato, 1);
  m.nos.c.online = true;
  m.passar(5000);
  assert.deepStrictEqual(m.mestres(), ['a']);
});

test('todos fora menos quem volta: retoma a mandar', () => {
  const m = quatro();
  const guardado = m.salas.a.armazem.get('sala:12345');
  ['a', 'b', 'c', 'd'].forEach((p) => { m.salas[p].fechar(); delete m.salas[p]; });
  m.novo('a', 'Ana').juntar(guardado);
  m.passar(10000);
  assert.deepStrictEqual(m.mestres(), ['a']);
});

test('sair a mandar passa logo o comando; tirar alguém; mesmo nome retoma os pontos', () => {
  const m = quatro();
  m.salas.a.sair(); m.passar(1000);
  assert.deepStrictEqual(m.mestres(), ['b']);
  m.salas.b.acao({ k: 'tirar', pid: 'd' }); m.passar(3000);
  assert.ok(S(m, 'd').jog.find((j) => j.id === 'd').fora);
  m.bloquear('c'); m.passar(35000);
  m.novo('c2', 'eva').juntar(null); m.passar(5000);
  assert.ok(S(m, 'b').jog.some((j) => j.id === 'c2'));
  assert.ok(!S(m, 'b').jog.some((j) => j.id === 'c'));
});

test('ida curta a outra app não tira o comando a quem criou', () => {
  const m = quatro();
  m.bloquear('a'); m.passar(15000); m.desbloquear('a'); m.passar(5000);
  assert.deepStrictEqual(m.mestres(), ['a']);
});

test('ecrã: pede, volta a pedir no primeiro plano, liberta ao sair, avisa se recusado', async () => {
  const { criarEcra } = require('../ecra.js');
  const ouvintes = {};
  const doc = { visibilityState: 'visible', addEventListener: (n, f) => { ouvintes[n] = f; } };
  let pedidos = 0, libertados = 0, recusar = false, ultimo, aviso;
  const nav = { userAgent: 'Android', wakeLock: { request: async () => {
    pedidos++;
    if (recusar) throw new Error('NotAllowedError');
    return (ultimo = { released: false, release: async function () { this.released = true; libertados++; } });
  } } };
  const vez = () => new Promise((r) => setImmediate(r));
  const e = criarEcra(nav, doc, (a) => { aviso = a; });
  e.pedir(); await vez();
  assert.deepStrictEqual([pedidos, aviso], [1, false]);
  ultimo.released = true; // o sistema liberta ao ir para segundo plano
  doc.visibilityState = 'hidden'; ouvintes.visibilitychange(); await vez();
  doc.visibilityState = 'visible'; ouvintes.visibilitychange(); await vez();
  assert.strictEqual(pedidos, 2);
  e.largar(); await vez();
  ouvintes.visibilitychange(); await vez();
  assert.deepStrictEqual([pedidos, libertados], [2, 1]);
  recusar = true; e.pedir(); await vez();
  assert.strictEqual(aviso, true);
  const velho = criarEcra({ userAgent: 'iPhone; CPU iPhone OS 17_5 like Mac OS X', standalone: true, wakeLock: { request: async () => ({ released: false }) } }, doc, (a) => { aviso = a; });
  aviso = false; velho.pedir(); await vez();
  assert.strictEqual(aviso, true, 'iPhone antigo no ecrã principal avisa');
  const sem = criarEcra({ userAgent: 'x' }, doc, (a) => { aviso = a; });
  aviso = false; sem.pedir();
  assert.strictEqual(aviso, true);
});

test('textos iguais nas duas línguas', () => {
  const T = require('../textos.js');
  assert.deepStrictEqual(Object.keys(T.pt).sort(), Object.keys(T.de).sort());
});
