'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Papel } = require('../papel.js');

test('sortear: sem repetir, anular, recomeçar, cronómetro e guardado', () => {
  const loja = new Map();
  const armazem = { get: (k) => (loja.has(k) ? JSON.parse(loja.get(k)) : null), set: (k, v) => loja.set(k, JSON.stringify(v)) };
  let t = 1000;
  const novo = () => new Papel({ armazem, data: () => t, lingua: 'pt' });
  const p = novo();
  p.definirMinutos(2);
  while (p.livres().length) { p.tocar(); assert.ok(p.aCorrer); p.tocar(); }
  assert.strictEqual(p.usadas.length, 23);
  assert.strictEqual(new Set(p.usadas).size, 23);
  assert.ok(!p.usadas.includes('K'));
  p.tocar();
  assert.strictEqual(p.aCorrer, false, 'sem letras não corre');
  const ultima = p.usadas[22];
  p.anular();
  assert.deepStrictEqual(p.livres(), [ultima]);
  p.tocar(); p.tocar();
  assert.strictEqual(p.restante(), 120000);
  t += 130000;
  assert.strictEqual(p.restante(), 0);
  assert.strictEqual(novo().usadas.length, 23, 'fica guardado');
  p.recomecar();
  assert.deepStrictEqual(novo().usadas, []);
  p.definirLingua('de'); p.ligar('Q');
  assert.ok(novo().livres().includes('Q') && !novo().livres().includes('X'));
  p.definirMinutos(0); p.tocar(); p.tocar();
  assert.strictEqual(p.restante(), null);
});
