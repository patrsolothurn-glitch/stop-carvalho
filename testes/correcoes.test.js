// Correções de pontos ("São iguais", 0/5/10, desfazer) com 3 e 4 jogadores simulados.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const L = require('../logica.js');
const { mundo, S, comecarRonda, escrever } = require('./mundo.js');

const NOMES = ['Ana', 'Rui', 'Eva', 'Tom'];
function sala(n, lingua) {
  const m = mundo();
  m.ids = ['a', 'b', 'c', 'd'].slice(0, n);
  m.novo('a', 'Ana').criar(lingua);
  m.passar(500);
  m.ids.slice(1).forEach((p, i) => { m.novo(p, NOMES[i + 1]).juntar(null); m.passar(1000); });
  m.passar(3000);
  return m;
}
const acao = (m, p, a) => { m.salas[p].acao(a); m.passar(500); };
const ronda = (m, p) => L.rondaAtual(S(m, p));
// Pontos de cada jogador numa categoria, vistos por um telemóvel.
const pontos = (m, p, cat) => m.ids.map((x) => L.pontosRonda(S(m, p), ronda(m, p))[x][cat].pontos);
// Todos os telemóveis têm de ver o mesmo.
function emTodos(m, cat, esperado, nota) {
  m.ids.forEach((p) => assert.deepStrictEqual(pontos(m, p, cat), esperado, (nota || '') + ' telemóvel ' + p));
}
function propor(m, de, prop) {
  acao(m, de, Object.assign({ k: 'propor', rid: ronda(m, de).rid }, prop));
  return (ronda(m, 'a').corr || []).slice(-1)[0];
}
function votar(m, quem, k, vale) { quem.forEach((p) => acao(m, p, { k: 'votarCorrecao', rid: ronda(m, p).rid, id: k.id, vale })); }

// Ana, Rui e Eva escrevem a mesma coisa de três maneiras; o 4.º escreve outra.
function jogarRonda(m) {
  const r = comecarRonda(m, { minutos: 1 });
  const x = r.letra;
  const escritos = [x + 'urkia', x + 'urcis', x + 'urquia', x + 'zzzzz'];
  const toyota = [x + 'oiota', x + 'oyota', '', ''];
  m.ids.forEach((p, i) => escrever(m, p, r, [escritos[i], toyota[i]]));
  m.passar(61000);
  assert.strictEqual(S(m, 'a').fase, 'revisao');
  return { r, x, c0: r.cats[0].id, c1: r.cats[1].id };
}

for (const n of [3, 4]) {
  for (const lingua of ['pt', 'de']) {
    const nome = `${n} jogadores (${lingua})`;
    const outros = ['b', 'c', 'd'].slice(0, n - 1);
    const quatro = (v) => v.slice(0, n);

    test(`${nome}: sugere mas nunca junta; "São iguais" só com maioria; desfazer`, () => {
      const m = sala(n, lingua);
      const { c0, c1 } = jogarRonda(m);
      emTodos(m, c0, quatro([10, 10, 10, 10]));
      assert.deepStrictEqual(L.sugestoes(S(m, 'b'), ronda(m, 'b'), c0), [['a', 'b', 'c']]);
      assert.deepStrictEqual(L.sugestoes(S(m, 'b'), ronda(m, 'b'), c1), [['a', 'b']], 'Toiota/Toyota');
      m.passar(5000);
      emTodos(m, c0, quatro([10, 10, 10, 10]), 'a sugestão não mexe em pontos');

      const k = propor(m, 'b', { tipo: 'iguais', cat: c0, pids: ['a', 'b', 'c'] });
      assert.strictEqual(k.res, null);
      // Falta um voto para a maioria: nada muda e não se avança.
      votar(m, ['a', 'c'].slice(0, Math.floor(n / 2) - 1), k, true);
      emTodos(m, c0, quatro([10, 10, 10, 10]), 'sem maioria');
      acao(m, 'a', { k: 'proxima' });
      assert.strictEqual(S(m, 'a').fase, 'revisao');
      votar(m, m.ids, k, true);
      emTodos(m, c0, quatro([5, 5, 5, 10]));
      m.ids.forEach((p) => assert.strictEqual(L.totais(S(m, p)).a, 5 + 10, 'total atualizado'));
      assert.deepStrictEqual(L.sugestoes(S(m, 'a'), ronda(m, 'a'), c0), []);

      const id = L.pontosRonda(S(m, 'c'), ronda(m, 'c')).a[c0].corrigida;
      const d = propor(m, 'c', { tipo: 'desfazer', cat: c0, alvo: id });
      emTodos(m, c0, quatro([5, 5, 5, 10]), 'desfazer também precisa de maioria');
      votar(m, m.ids, d, true);
      emTodos(m, c0, quatro([10, 10, 10, 10]), 'desfeito');
    });

    test(`${nome}: corrigir para 0, 5 ou 10; recusada por todos não muda; retirar`, () => {
      const m = sala(n, lingua);
      const { c0 } = jogarRonda(m);
      let k = propor(m, 'c', { tipo: 'pontos', cat: c0, pids: ['a'], pontos: 0 });
      // Enquanto não houver maioria, não muda.
      votar(m, ['a'], k, false);
      emTodos(m, c0, quatro([10, 10, 10, 10]));
      assert.ok(L.haVotosAbertos(S(m, 'b')));
      votar(m, ['a'], k, true);
      votar(m, outros, k, true);
      emTodos(m, c0, quatro([0, 10, 10, 10]));

      k = propor(m, 'a', { tipo: 'pontos', cat: c0, pids: ['a'], pontos: 5 });
      votar(m, m.ids, k, true);
      emTodos(m, c0, quatro([5, 10, 10, 10]));
      // Desfazer volta à correção anterior.
      const d = propor(m, 'b', { tipo: 'desfazer', cat: c0, alvo: k.id });
      votar(m, m.ids, d, true);
      emTodos(m, c0, quatro([0, 10, 10, 10]));

      k = propor(m, 'b', { tipo: 'pontos', cat: c0, pids: ['b'], pontos: 0 });
      votar(m, m.ids, k, false);
      assert.strictEqual(ronda(m, 'a').corr.slice(-1)[0].res, false);
      emTodos(m, c0, quatro([0, 10, 10, 10]), 'recusada por todos');

      k = propor(m, 'b', { tipo: 'pontos', cat: c0, pids: ['c'], pontos: 0 });
      acao(m, 'c', { k: 'cancelarCorrecao', rid: ronda(m, 'c').rid, id: k.id });
      assert.ok(L.haVotosAbertos(S(m, 'a')), 'outro jogador não retira');
      acao(m, 'b', { k: 'cancelarCorrecao', rid: ronda(m, 'b').rid, id: k.id });
      assert.ok(!L.haVotosAbertos(S(m, 'a')));
      // Valores e alvos impossíveis são ignorados.
      const antes = ronda(m, 'a').corr.length;
      propor(m, 'b', { tipo: 'pontos', cat: c0, pids: ['c'], pontos: 7 });
      propor(m, 'b', { tipo: 'iguais', cat: c0, pids: ['c'] });
      propor(m, 'b', { tipo: 'desfazer', cat: c0, alvo: 'c999' });
      assert.strictEqual(ronda(m, 'a').corr.length, antes);
      // A decisão mais recente manda: juntar depois de corrigir para 0 passa a 5.
      k = propor(m, 'b', { tipo: 'iguais', cat: c0, pids: ['a', 'b'] });
      votar(m, m.ids, k, true);
      emTodos(m, c0, quatro([5, 5, 10, 10]));
    });

    test(`${nome}: pode-se corrigir até sair a letra seguinte, e no fim do jogo`, () => {
      const m = sala(n, lingua);
      const { c0, x } = jogarRonda(m);
      acao(m, 'a', { k: 'proxima' });
      assert.strictEqual(S(m, 'b').fase, 'sorteio');
      const vez = S(m, 'a').vez;
      acao(m, vez, { k: 'correr' });
      let k = propor(m, 'c', { tipo: 'iguais', cat: c0, pids: ['a', 'b', 'c'] });
      // Com uma proposta aberta a letra não sai.
      assert.strictEqual(S(m, 'a').aCorrer, false);
      acao(m, vez, { k: 'correr' });
      acao(m, vez, { k: 'parar' });
      assert.strictEqual(S(m, 'a').fase, 'sorteio');
      votar(m, m.ids, k, true);
      emTodos(m, c0, quatro([5, 5, 5, 10]));
      assert.strictEqual(L.totais(S(m, 'b')).b, 5 + 10, 'Toyota não foi juntada');
      // Sai a letra: a ronda anterior fica fechada.
      acao(m, vez, { k: 'correr' });
      acao(m, vez, { k: 'parar' });
      assert.strictEqual(S(m, 'a').fase, 'ronda');
      assert.notStrictEqual(ronda(m, 'a').letra, x);
      const velha = S(m, 'a').rondas[0];
      acao(m, 'b', { k: 'propor', rid: velha.rid, tipo: 'pontos', cat: c0, pids: ['a'], pontos: 0 });
      assert.strictEqual(S(m, 'a').rondas[0].corr.length, 1);
      // A ronda nova é a última: corrige-se também no ecrã de fim.
      const r2 = ronda(m, 'a');
      escrever(m, 'a', r2, [r2.letra + 'abc']);
      m.passar(61000);
      acao(m, 'a', { k: 'terminar' });
      assert.strictEqual(S(m, 'b').fase, 'fim');
      const total = L.totais(S(m, 'b')).a;
      k = propor(m, 'b', { tipo: 'pontos', cat: c0, pids: ['a'], pontos: 0 });
      votar(m, m.ids, k, true);
      m.ids.forEach((p) => assert.strictEqual(L.totais(S(m, p)).a, total - 10));
    });

    test(`${nome}: fecha logo que um lado tem mais de metade; mostra quem votou`, () => {
      const m = sala(n, lingua);
      const { c0 } = jogarRonda(m);
      const k = propor(m, 'b', { tipo: 'iguais', cat: c0, pids: ['a', 'b'] });
      const a = () => ronda(m, 'a').corr[0];
      votar(m, ['c'], k, false); // 1 contra 1
      assert.strictEqual(a().res, null);
      votar(m, ['a'], k, true); // 3 jogadores: 2 contra 1 fecha; 4: 2 contra 1 ainda não
      if (n === 4) { assert.strictEqual(a().res, null); votar(m, ['d'], k, true); }
      m.ids.forEach((p) => {
        const v = ronda(m, p).corr[0];
        assert.strictEqual(v.res, true);
        assert.deepStrictEqual(v.final, { votos: n === 3 ? { a: true, b: true, c: false } : { a: true, b: true, c: false, d: true }, sim: n - 1, nao: 1 });
      });
      emTodos(m, c0, quatro([5, 5, 10, 10]));
      // Fechada cedo: quem não votou já não muda nada.
      const k2 = propor(m, 'a', { tipo: 'pontos', cat: c0, pids: ['c'], pontos: 0 });
      votar(m, ['b', 'c', 'd'].slice(0, Math.floor(n / 2)), k2, true);
      votar(m, m.ids, k2, false);
      assert.strictEqual(ronda(m, 'b').corr[1].final.nao, 0);
      emTodos(m, c0, quatro([5, 5, 0, 10]));
    });

    test(`${nome}: alguém sai a meio e o voto dele deixa de contar`, () => {
      for (const como of ['sair', 'sem rede']) {
        const m = sala(n, lingua);
        const { c0 } = jogarRonda(m);
        const ultimo = m.ids[n - 1];
        const k = propor(m, 'b', { tipo: 'iguais', cat: c0, pids: ['a', 'b'] });
        // 3: só o b votou (1 de 3). 4: b e c (2 de 4).
        if (n === 4) votar(m, ['c'], k, true);
        assert.strictEqual(ronda(m, 'a').corr[0].res, null);
        if (como === 'sair') { m.salas[ultimo].sair(); delete m.salas[ultimo]; m.passar(1000); }
        else { m.bloquear(ultimo); m.passar(40000); }
        // 3: ficam 2, 1 voto não chega. 4: ficam 3 e já há 2.
        assert.strictEqual(ronda(m, 'a').corr[0].res, n === 4 ? true : null, como);
        if (n === 3) votar(m, ['a'], k, true);
        assert.deepStrictEqual(pontos(m, 'a', c0).slice(0, 2), [5, 5], como);
      }
    });

    test(`${nome}: empate deixa tudo como estava (Contestar, correções e desfazer)`, () => {
      const m = sala(n, lingua);
      const { c0 } = jogarRonda(m);
      // Empate: 2-2 com quatro; com três é preciso um sair (1-1).
      if (n === 3) { m.salas.c.sair(); delete m.salas.c; m.passar(1000); }
      const empatar = (fazer) => {
        const metade = n === 4 ? [['c'], ['a', 'd']] : [[], ['a']];
        metade[0].forEach((p) => fazer(p, true));
        metade[1].forEach((p) => fazer(p, false));
      };
      const voto = () => ronda(m, 'b').votos[L.chaveVoto('a', c0)];
      const contestar = () => acao(m, 'b', { k: 'contestar', rid: ronda(m, 'b').rid, pid: 'a', cat: c0 });
      const votarC = (p, vale) => acao(m, p, { k: 'votar', rid: ronda(m, p).rid, pid: 'a', cat: c0, vale });
      const ptsA = () => L.pontosRonda(S(m, 'b'), ronda(m, 'b')).a[c0].pontos;

      // Contestar: b vota "Não vale", empata, continua a valer.
      contestar();
      if (n === 4) { votarC('c', false); votarC('a', true); votarC('d', true); } else votarC('a', true);
      assert.strictEqual(voto().res, true);
      assert.strictEqual(voto().final.sim, voto().final.nao);
      assert.strictEqual(ptsA(), 10);
      // Recusada por maioria; voltar a contestar e empatar: continua recusada, mesmo durante a votação.
      contestar();
      ['a', 'c', 'd'].slice(0, n - 2).forEach((p) => votarC(p, false));
      assert.strictEqual(voto().res, false);
      contestar();
      assert.strictEqual(voto().votos.b, true, 'quem contesta uma recusada vota Vale');
      assert.strictEqual(ptsA(), 0, 'enquanto se vota fica como estava');
      if (n === 4) { votarC('c', true); votarC('a', false); votarC('d', false); } else votarC('a', false);
      assert.strictEqual(voto().res, false);
      assert.strictEqual(ptsA(), 0);

      // Proposta empatada não muda nada; desfazer empatado mantém a correção.
      let k = propor(m, 'b', { tipo: 'pontos', cat: c0, pids: ['b'], pontos: 0 });
      empatar((p, vale) => votar(m, [p], k, vale));
      assert.strictEqual(ronda(m, 'b').corr[0].res, false);
      assert.strictEqual(L.pontosRonda(S(m, 'b'), ronda(m, 'b')).b[c0].pontos, 10);
      k = propor(m, 'b', { tipo: 'pontos', cat: c0, pids: ['b'], pontos: 5 });
      votar(m, ['a', 'c', 'd'].slice(0, n - 2), k, true);
      const d = propor(m, 'b', { tipo: 'desfazer', cat: c0, alvo: k.id });
      empatar((p, vale) => votar(m, [p], d, vale));
      assert.strictEqual(ronda(m, 'b').corr[2].res, false);
      assert.strictEqual(L.pontosRonda(S(m, 'b'), ronda(m, 'b')).b[c0].pontos, 5);
      assert.ok(!L.haVotosAbertos(S(m, 'b')));
    });
  }
}
