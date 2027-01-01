// Telemóveis simulados (rede e relógio falsos), usados pelos testes da sala.
'use strict';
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

module.exports = { mundo, S, comecarRonda, escrever };
