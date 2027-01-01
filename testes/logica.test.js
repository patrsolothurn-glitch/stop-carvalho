'use strict';
const test = require('node:test');
const assert = require('node:assert');
const L = require('../logica.js');

test('normalização: maiúsculas, acentos, espaços, umlauts', () => {
  assert.strictEqual(L.normalizar('  São  Paulo '), 'saopaulo');
  assert.strictEqual(L.normalizar('Äpfel'), 'apfel');
  assert.strictEqual(L.normalizar('Österreich'), 'osterreich');
  assert.strictEqual(L.normalizar('Über'), 'uber');
});

test('letras por nível e língua', () => {
  assert.strictEqual(L.letrasDoNivel('medio', 'pt').length, 23);
  assert.ok(!L.letrasDoNivel('medio', 'pt').includes('K'));
  assert.ok(!L.letrasDoNivel('medio', 'de').includes('Q'));
  assert.ok(L.letrasDoNivel('medio', 'de').includes('K'));
  assert.strictEqual(L.letrasDoNivel('dificil', 'pt').length, 26);
  assert.deepStrictEqual([4, 6, 8], ['facil', 'medio', 'dificil'].map((n) => L.configDoNivel(n, 'pt').cats.length));
  assert.deepStrictEqual([3, 2, 1], ['facil', 'medio', 'dificil'].map((n) => L.configDoNivel(n, 'pt').minutos));
});

test('pontos: única 10, repetida 5, vazia, letra errada e recusada 0', () => {
  const s = L.novoEstado('1', 'a', 'A', 'de');
  ['b', 'c', 'd'].forEach((p) => s.jog.push({ id: p, nome: p }));
  const r = { rid: 'x', letra: 'A', cats: [{ id: 'f' }, { id: 't' }], votos: {}, resp: {
    a: { f: 'Äpfel', t: 'Affe' }, b: { f: 'apfel ', t: '' }, c: { f: 'Birne', t: 'Adler' }, d: { f: 'Ananas', t: 'Ameise' } } };
  r.votos[L.chaveVoto('d', 't')] = { res: false, votos: {} };
  const p = L.pontosRonda(s, r);
  assert.deepStrictEqual([p.a.f.pontos, p.b.f.pontos, p.c.f.pontos, p.d.f.pontos], [5, 5, 0, 10]);
  assert.deepStrictEqual([p.a.t.pontos, p.b.t.pontos, p.c.t.pontos, p.d.t.pontos], [10, 0, 10, 0]);
});

test('letra repetida: mesma resposta vale metade, resposta nova vale normal', () => {
  const s = L.novoEstado('1', 'a', 'A', 'pt');
  s.jog.push({ id: 'b', nome: 'B' });
  const cats = [{ id: 'f' }, { id: 't' }];
  const r1 = { rid: '1', letra: 'M', cats, votos: {}, resp: { a: { f: 'Maçã', t: 'Macaco' }, b: { f: 'Manga', t: 'Mosca' } } };
  const r2 = { rid: '2', letra: 'P', cats, votos: {}, resp: { a: { f: 'Pera', t: 'Pato' }, b: { f: 'Pera', t: 'Pato' } } };
  const r3 = { rid: '3', letra: 'M', cats, votos: {}, resp: { a: { f: 'maca', t: 'Morcego' }, b: { f: 'Melão', t: 'Mosca' } } };
  s.rondas = [r1, r2, r3];
  const p = L.pontosRonda(s, r3);
  assert.strictEqual(p.a.f.pontos, 5, 'Maçã repetida (sem acento): metade de 10');
  assert.strictEqual(p.a.f.repetida, true);
  assert.strictEqual(p.a.t.pontos, 10, 'Morcego é novo');
  assert.strictEqual(p.a.t.repetida, false);
  assert.strictEqual(p.b.f.pontos, 10, 'Melão é novo');
  assert.strictEqual(p.b.t.pontos, 5, 'Mosca igual à da outra vez: metade de 10');
  // Letra diferente não conta como repetição.
  assert.strictEqual(L.pontosRonda(s, r2).a.f.pontos, 5, 'Pera igual à do outro jogador (5), sem repetição da letra');
  assert.strictEqual(L.pontosRonda(s, r1).a.f.repetida, false);
});

test('letras: todas saem antes de repetir e nunca a mesma duas vezes seguidas', () => {
  const s = L.novoEstado('1', 'a', 'A', 'pt');
  s.cfg.letras = ['A', 'B', 'C'];
  s.usadas = ['A', 'B'];
  assert.deepStrictEqual(L.letrasLivres(s), ['C']);
  s.usadas = ['A', 'B', 'C'];
  assert.deepStrictEqual(L.letrasLivres(s), ['A', 'B'], 'nova volta, sem a última (C)');
  s.usadas = ['A', 'B', 'C', 'A'];
  assert.deepStrictEqual(L.letrasLivres(s), ['B', 'C']);
});
