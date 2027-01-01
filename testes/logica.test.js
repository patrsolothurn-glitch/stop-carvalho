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
