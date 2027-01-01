// Jogar contra o computador: mesma lógica de pontos, sem rede nenhuma.
// Apresenta a mesma interface que Sala, para os ecrãs serem os mesmos.
(function (raiz) {
  'use strict';
  var node = typeof module !== 'undefined';
  var L = node ? require('./logica.js') : raiz.Logica;
  var PALAVRAS = node ? require('./palavras.js') : raiz.PALAVRAS;

  var PC = 'pc';
  // responde: probabilidade por categoria; segundos: tempo para acabar 6 categorias;
  // folga: em rondas com tempo, quanto o seu ritmo passa do fim.
  var NIVEL = {
    facil: { responde: 0.4, segundos: 170, folga: 1.4 },
    medio: { responde: 0.75, segundos: 100, folga: 1.05 },
    dificil: { responde: 0.96, segundos: 55, folga: 0.92 }
  };

  function palavrasDe(lingua, cat, letra) {
    var lista = PALAVRAS[lingua][cat];
    if (!lista) return [];
    return lista.split(',').filter(function (p) { return L.normalizar(p).charAt(0) === letra.toLowerCase(); });
  }
  function naLista(lingua, cat, letra, texto) {
    var n = L.normalizar(texto);
    return palavrasDe(lingua, cat, letra).some(function (p) { return L.normalizar(p) === n; });
  }

  // O que o computador vai responder nesta ronda e quando (em ms desde o início).
  function planear(lingua, cfg, letra, acaso) {
    var n = NIVEL[cfg.nivel];
    var total = n.segundos * 1000 * Math.max(1, cfg.cats.length) / 6 * (0.85 + acaso() * 0.3);
    if (cfg.modo === 'min') total = Math.min(total, cfg.minutos * 60000 * n.folga);
    var plano = { fimEm: Math.round(total), resp: {} };
    cfg.cats.forEach(function (c) {
      var lista = palavrasDe(lingua, c.id, letra);
      if (!lista.length || acaso() >= n.responde) return;
      var ini = 0, fim = lista.length;
      if (cfg.nivel === 'facil') fim = Math.ceil(lista.length / 2);
      if (cfg.nivel === 'dificil') ini = Math.floor(lista.length / 2);
      plano.resp[c.id] = { p: lista[ini + Math.floor(acaso() * (fim - ini))], em: Math.round(total * (0.1 + acaso() * 0.9)) };
    });
    return plano;
  }

  function Solo(op) {
    this.solo = true;
    this.pid = op.pid;
    this.nome = op.nome;
    this.armazem = op.armazem;
    this.data = op.data;
    this.acaso = op.acaso || Math.random;
    this.aoMudar = op.aoMudar || function () {};
    this.ligada = true;
    this.sincronizado = true;
    this.s = null;
    this.fim = null;     // hora do próprio telemóvel: aqui não há mais ninguém para acertar
    this.inicio = 0;
    this.plano = null;
  }
  var P = Solo.prototype;

  P.criar = function (lingua) {
    this.s = L.novoEstado('solo', this.pid, this.nome, lingua);
    this.s.jog.push({ id: PC, nome: 'PC' });
    this.mudou();
  };
  P.retomar = function () {
    var g = this.armazem.get('solo');
    if (!g) return false;
    this.s = g.s; this.fim = g.fim; this.inicio = g.inicio; this.plano = g.plano;
    this.melhorAntes = g.s.antes;
    this.tick();
    return true;
  };
  P.guardar = function () {
    if (this.s) this.armazem.set('solo', { s: this.s, fim: this.fim, inicio: this.inicio, plano: this.plano });
  };
  P.mudou = function () { this.guardar(); this.aoMudar(); };

  P.agora = function () { return this.data(); };
  P.souMestre = function () { return true; };
  P.semRede = function () { return false; };
  P.acordar = function () { this.tick(); };
  P.restante = function () { return this.fim === null ? null : Math.max(0, this.fim - this.data()); };
  P.escrever = function (rid, cat, texto) {
    var r = this.armazem.get('resp:' + rid) || {};
    r[cat] = texto;
    this.armazem.set('resp:' + rid, r);
  };
  P.minhas = function (rid) { return this.armazem.get('resp:' + rid) || {}; };
  P.sair = function () { this.registarRecorde(); this.armazem.del('solo'); this.s = null; };

  P.aplicar = function (de, a) {
    var ctx = { agora: this.data(), fim: this.fim, acaso: this.acaso };
    var ok = L.aplicar(this.s, de, a, ctx);
    this.fim = ctx.fim;
    return ok;
  };

  P.acao = function (a) {
    var s = this.s;
    if (!s) return;
    if (a.k === 'decidir') { // só eu decido as minhas respostas que não estão na lista
      var r = L.rondaAtual(s);
      var v = r && r.votos[L.chaveVoto(a.pid, a.cat)];
      if (s.fase !== 'revisao' || !v) return;
      v.res = !!a.vale;
      s.ord = (s.ord || 0) + 1;
      v.ord = s.ord;
      this.mudou();
      return;
    }
    // Correções: contra o computador decido sozinho, o PC concorda sempre.
    if (a.k === 'propor') {
      if (!this.aplicar(this.pid, a)) return;
      var nova = L.rondaAtual(s).corr.slice(-1)[0];
      if (nova.res === null) this.aplicar(PC, { k: 'votarCorrecao', rid: a.rid, id: nova.id, vale: true });
      this.registarRecorde();
      this.mudou();
      return;
    }
    if (a.k === 'proxima' || a.k === 'terminar') {
      if (s.fase === 'revisao' && L.haVotosAbertos(s)) return;
      this.registarRecorde();
    }
    if (!this.aplicar(this.pid, a)) return;
    if (a.k === 'proxima') s.vez = this.pid;
    if (a.k === 'comecar') { s.vez = this.pid; s.antes = this.melhorAntes = this.recorde(); }
    if (a.k === 'parar') {
      this.inicio = this.data();
      this.plano = planear(s.lingua, s.cfg, L.rondaAtual(s).letra, this.acaso);
    }
    if (a.k === 'pronto') this.aplicar(PC, { k: 'pronto', rid: a.rid, sim: a.sim });
    this.tick();
    this.mudou();
  };

  // Quantas categorias o computador já preencheu.
  P.progressoPc = function () {
    if (!this.plano || this.s.fase !== 'ronda') return 0;
    var passou = this.data() - this.inicio, resp = this.plano.resp;
    return Object.keys(resp).filter(function (c) { return resp[c].em <= passou; }).length;
  };

  P.tick = function () {
    var s = this.s;
    if (!s || s.fase !== 'ronda') return;
    var agora = this.data(), passou = agora - this.inicio;
    var mudou = false;
    if (s.cfg.modo === 'stop' && !s.ronda.stopPor && passou >= this.plano.fimEm) {
      // Se o telemóvel esteve bloqueado, o STOP conta desde quando o computador acabou.
      var ctx = { agora: this.inicio + this.plano.fimEm, fim: this.fim, acaso: this.acaso };
      mudou = L.aplicar(s, PC, { k: 'stop', rid: s.ronda.rid }, ctx);
      this.fim = ctx.fim;
    }
    var acabou = (this.fim !== null && agora >= this.fim) ||
      ((s.cfg.modo === 'off' || s.cfg.modo === 'min') && s.ronda.prontos.indexOf(this.pid) !== -1);
    if (acabou) { this.fecharRonda(); mudou = true; }
    if (mudou) this.mudou();
  };

  P.fecharRonda = function () {
    var s = this.s, r = L.rondaAtual(s);
    var ate = s.cfg.modo === 'off' ? Infinity : Math.min(this.fim - this.inicio, this.data() - this.inicio); // Acabei antes do tempo: o computador só conta o que já tinha escrito
    var pc = {}, minhas = {}, guardadas = this.minhas(r.rid), plano = this.plano.resp;
    r.cats.forEach(function (c) {
      pc[c.id] = plano[c.id] && plano[c.id].em <= ate ? plano[c.id].p : '';
      minhas[c.id] = String(guardadas[c.id] || '').slice(0, 40);
      var n = L.normalizar(minhas[c.id]);
      if (n && n.charAt(0) === r.letra.toLowerCase() && !naLista(s.lingua, c.id, r.letra, minhas[c.id])) {
        r.votos[L.chaveVoto(this.pid, c.id)] = { res: null, votos: {} };
      }
    }, this);
    r.resp[this.pid] = minhas;
    r.resp[PC] = pc;
    s.fase = 'revisao';
    this.fim = null;
  };

  // Recorde por nível: o melhor total de um jogo.
  P.recorde = function (nivel) { return (this.armazem.get('recorde') || {})[nivel || this.s.cfg.nivel] || 0; };
  P.registarRecorde = function () {
    var s = this.s;
    if (!s || !s.rondas.length || s.fase === 'ronda' || L.haVotosAbertos(s)) return;
    var total = L.totais(s)[this.pid], todos = this.armazem.get('recorde') || {};
    // Uma correção pode baixar o total: o recorde é o de antes deste jogo ou o total já corrigido.
    var novo = Math.max(s.antes === undefined ? todos[s.cfg.nivel] || 0 : s.antes, total);
    if (novo !== (todos[s.cfg.nivel] || 0)) { todos[s.cfg.nivel] = novo; this.armazem.set('recorde', todos); }
  };

  var api = { Solo: Solo, planear: planear, palavrasDe: palavrasDe, naLista: naLista, PC: PC };
  if (node) module.exports = api; else raiz.SoloJogo = api;
})(this);
