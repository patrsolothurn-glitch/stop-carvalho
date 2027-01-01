// Uma sala vista por um telemóvel: quem manda, mensagens, tempo e cópia guardada.
// Recebe a rede, o relógio e o armazém por parâmetro (testes/sala.test.js).
(function (raiz) {
  'use strict';
  var L = typeof module !== 'undefined' ? require('./logica.js') : raiz.Logica;

  var BAT_MS = 3000;        // quem manda dá sinal
  var VIVO_MS = 5000;       // os outros dão sinal
  var ECO_MS = 8000;        // sem ouvir o próprio sinal há tanto tempo = sem ligação
  var SILENCIO_MS = 20000;  // quem manda calado há tanto tempo = outro assume
  var CONFIRMAR_MS = 2500;  // ao voltar, ouvir antes de mandar

  function Sala(op) {
    this.pid = op.pid;
    this.nome = op.nome;
    this.codigo = op.codigo;
    this.rede = op.rede;
    this.relogio = op.relogio;
    this.armazem = op.armazem;
    this.acaso = op.acaso || Math.random;
    this.aoMudar = op.aoMudar || function () {};
    this.aoErro = op.aoErro || function () {};
    this.s = null;
    this.ligada = false;
    this.fechada = false;
    this.ctx = { fim: null };
    this.vistos = {};
    this.canal = null;
    var t = this.agora();
    this.entradaEm = t;
    this.resetLigacao(t);
    this.ultimoTick = t;
  }

  var P = Sala.prototype;

  // Relógio só para medir durações; nunca se comparam horas entre telemóveis.
  P.agora = function () {
    var perf = this.relogio.perf();
    var data = this.relogio.data();
    if (this.base === undefined) { this.base = 0; this.pAnt = perf; this.dAnt = data; }
    // Alguns telemóveis param o relógio interno com o ecrã bloqueado: usa o maior avanço.
    this.base += Math.max(perf - this.pAnt, data - this.dAnt, 0);
    this.pAnt = perf; this.dAnt = data;
    return this.base;
  };

  P.resetLigacao = function (t) {
    this.ecoEm = -Infinity;
    this.mestreEm = t;
    this.confirmarAte = t + CONFIRMAR_MS;
    this.batEm = -Infinity;
    this.vivoEm = -Infinity;
    this.sincronizado = false;
    this.acordadoEm = t;
  };

  P.criar = function (lingua) {
    this.s = L.novoEstado(this.codigo, this.pid, this.nome, lingua);
    this.confirmarAte = 0;
    this.sincronizado = true;
    this.criada = true;
    this.ligar();
  };

  P.juntar = function (guardado) {
    if (guardado && guardado.s && guardado.s.sala === this.codigo) {
      this.s = guardado.s;
      var passou = Math.max(0, this.relogio.data() - guardado.em);
      this.ctx.fim = guardado.restante === null ? null : this.agora() + Math.max(0, guardado.restante - passou);
    }
    this.ligar();
  };

  P.ligar = function () {
    var eu = this;
    this.canal = this.rede.ligar(this.codigo, this.pid, this.nome, {
      mensagem: function (m) { eu.receber(m); },
      estado: function (ok, erro) {
        if (eu.fechada) return;
        var antes = eu.ligada;
        eu.ligada = ok;
        if (ok && !antes) eu.acordar(true);
        if (!ok && erro) eu.aoErro(erro);
        eu.aoMudar();
      },
      presenca: function () { eu.aoMudar(); },
      erro: function (e) { eu.aoErro(e); }
    });
  };

  // Voltou a ligação ou a app voltou ao primeiro plano: perguntar antes de agir.
  P.acordar = function (religou) {
    var t = this.agora();
    var criadaAgora = this.criada && religou;
    this.criada = false;
    this.resetLigacao(t);
    if (criadaAgora) { this.confirmarAte = 0; this.sincronizado = true; this.ecoEm = t; }
    this.vistos = {};
    this.enviar({ t: 'ola' });
    this.tick();
  };

  P.enviar = function (m) {
    if (!this.canal || !this.ligada) return;
    m.de = this.pid;
    this.canal.enviar(m);
  };

  P.souMestre = function () { return !!this.s && this.s.mestre === this.pid; };
  P.mando = function () {
    var t = this.agora();
    return this.souMestre() && t >= this.confirmarAte && t - this.ecoEm < ECO_MS;
  };
  P.restante = function () {
    return this.ctx.fim === null ? null : Math.max(0, this.ctx.fim - this.agora());
  };

  P.fotografia = function () {
    return { t: 'estado', s: this.s, restante: this.restante() };
  };

  P.difundir = function () {
    this.s.rev++;
    this.enviar(this.fotografia());
    this.guardar();
    this.aoMudar();
  };

  P.guardar = function () {
    if (!this.s) return;
    this.armazem.set('sala:' + this.codigo, { s: this.s, restante: this.restante(), em: this.relogio.data() });
  };

  // Ação deste jogador: aplica aqui se mando, senão pede a quem manda.
  P.acao = function (a) {
    if (!this.s) return;
    if (this.souMestre()) { this.aplicarAcao(this.pid, a); return; }
    this.enviar({ t: 'acao', a: a });
  };

  P.aplicarAcao = function (de, a) {
    if (!this.mando()) return;
    this.ctx.agora = this.agora();
    this.ctx.acaso = this.acaso;
    if (L.aplicar(this.s, de, a, this.ctx)) {
      L.avancar(this.s, this.ctx);
      this.difundir();
    }
  };

  // Um mandato é mais novo se tiver número maior; em empate ganha o id menor.
  function maisNovo(a, b) {
    return a.mandato > b.mandato || (a.mandato === b.mandato && a.mestre < b.mestre);
  }

  P.receber = function (m) {
    if (this.fechada || !m || !m.t) return;
    var t = this.agora();
    if (m.de === this.pid) { // o meu próprio sinal: há ligação
      if (this.ecoEm > -Infinity && t - this.ecoEm >= ECO_MS) {
        // A rede caiu sem aviso: ouvir primeiro quem manda.
        this.mestreEm = t;
        this.confirmarAte = t + CONFIRMAR_MS;
        this.sincronizado = false;
        this.enviar({ t: 'ola' });
      }
      this.ecoEm = t;
      return;
    }
    this.vistos[m.de] = t;

    if (m.t === 'estado') {
      var novo = m.s;
      if (!this.s || maisNovo(novo, this.s) ||
          (novo.mestre === this.s.mestre && novo.mandato === this.s.mandato && novo.rev >= this.s.rev)) {
        if (m.de !== novo.mestre) return;
        this.s = novo;
        this.ctx.fim = m.restante === null ? null : t + m.restante;
        this.mestreEm = t;
        this.sincronizado = true;
        this.guardar();
        this.aoMudar();
      } else if (this.mando() && maisNovo(this.s, novo)) {
        this.enviar(this.fotografia());
      }
    } else if (m.t === 'bat') {
      if (!this.s) { this.enviar({ t: 'ola' }); return; }
      if (m.mestre === this.s.mestre && m.mandato === this.s.mandato) {
        this.mestreEm = t;
        if (m.rev !== this.s.rev) this.enviar({ t: 'ola' });
        else {
          this.ctx.fim = m.restante === null ? null : t + m.restante;
          this.sincronizado = true;
        }
      } else if (maisNovo(m, this.s)) {
        this.enviar({ t: 'ola' });
      } else if (this.mando()) {
        this.enviar(this.fotografia()); // um antigo mestre voltou: fica a saber que já não manda
      }
    } else if (m.t === 'ola') {
      if (this.mando()) this.enviar(this.fotografia());
    } else if (m.t === 'acao') {
      if (this.souMestre()) this.aplicarAcao(m.de, m.a);
    } else if (m.t === 'passagem') {
      if (this.s && m.s.mandato < this.s.mandato) return;
      this.s = m.s;
      this.ctx.fim = m.restante === null ? null : t + m.restante;
      this.mestreEm = t;
      this.sincronizado = true;
      delete this.vistos[m.de];
      if (this.souMestre()) { this.confirmarAte = 0; this.vistos = {}; this.batEm = -Infinity; }
      this.guardar();
      this.aoMudar();
    }
  };

  P.presentesNaRede = function () { return this.canal ? this.canal.presentes() : []; };

  P.tick = function () {
    if (this.fechada) return;
    var t = this.agora();
    var congelado = t - this.ultimoTick > 6000;
    this.ultimoTick = t;
    if (congelado) { this.acordar(false); return; }
    if (!this.ligada) return;

    var mestre = this.souMestre();
    if (mestre ? t - this.batEm >= BAT_MS : t - this.vivoEm >= VIVO_MS) {
      if (mestre && t >= this.confirmarAte) {
        this.batEm = t;
        this.enviar({ t: 'bat', mestre: this.s.mestre, mandato: this.s.mandato, rev: this.s.rev, restante: this.restante() });
      } else if (!mestre) {
        this.vivoEm = t;
        this.enviar({ t: 'vivo' });
        if (!this.s) this.enviar({ t: 'ola' });
      }
    }
    if (!this.s) return;

    var eu = this.s.jog.find(function (j) { return j.id === this.pid; }, this);
    if (!eu || eu.saiu) {
      if (!this.pedidoEm || t - this.pedidoEm >= 2000) {
        this.pedidoEm = t;
        this.acao({ k: 'entrar', nome: this.nome });
      }
    }

    if (mestre) {
      if (!this.mando()) return;
      this.sincronizado = true;
      var s = this.s;
      var aus = s.jog.filter(function (j) {
        if (j.id === this.pid) return false;
        if (this.vistos[j.id] === undefined) this.vistos[j.id] = t;
        return t - this.vistos[j.id] > L.AUSENTE_MS;
      }, this).map(function (j) { return j.id; });
      var mudou = aus.join() !== s.ausentes.join();
      s.ausentes = aus;
      this.ctx.agora = t;
      if (L.avancar(s, this.ctx)) mudou = true;
      if (mudou) this.difundir();
    } else if (eu && !eu.fora && !eu.saiu && t - this.ecoEm < ECO_MS) {
      this.talvezAssumir(t);
    }
    this.reenviarRespostas(t);
  };

  P.talvezAssumir = function (t) {
    var s = this.s;
    var online = this.presentesNaRede();
    var fila = L.ativos(s).filter(function (j) {
      return !j.saiu && j.id !== s.mestre && (j.id === this.pid || online.indexOf(j.id) !== -1);
    }, this);
    var lugar = fila.findIndex(function (j) { return j.id === this.pid; }, this);
    if (lugar < 0 || t - this.mestreEm <= SILENCIO_MS + 4000 * lugar) return;
    this.assumir(t);
  };

  P.assumir = function (t) {
    this.s.mestre = this.pid;
    this.s.mandato++;
    this.confirmarAte = 0;
    this.sincronizado = true;
    this.vistos = {};
    this.batEm = t;
    this.difundir();
  };

  // Respostas escritas: guardadas a cada tecla, enviadas quando a ronda acaba.
  P.escrever = function (rid, cat, texto) {
    var r = this.armazem.get('resp:' + rid) || {};
    r[cat] = texto;
    this.armazem.set('resp:' + rid, r);
  };
  P.minhas = function (rid) { return this.armazem.get('resp:' + rid) || {}; };

  P.reenviarRespostas = function (t) {
    var s = this.s;
    var r = L.rondaAtual(s);
    if (!r || r.resp[this.pid] || s.fase === 'ronda' || s.fase === 'lobby') return;
    if (!this.sincronizado || (this.respEm && t - this.respEm < 1500)) return;
    var guardadas = this.armazem.get('resp:' + r.rid);
    if (!guardadas && s.fase !== 'recolha') return;
    this.respEm = t;
    this.acao({ k: 'respostas', rid: r.rid, r: guardadas || {} });
  };

  // Sem rede: o canal caiu, ou deixei de ouvir o meu próprio sinal.
  P.semRede = function () {
    var t = this.agora();
    if (t - this.entradaEm < 8000 && this.ecoEm === -Infinity) return false;
    if (!this.ligada) return true;
    return t - this.ecoEm > ECO_MS && t - this.acordadoEm > 3000;
  };

  P.sair = function () {
    if (this.s) {
      if (this.souMestre()) {
        var s = this.s;
        var online = this.presentesNaRede();
        var outro = L.presentes(s).find(function (j) { return j.id !== this.pid && online.indexOf(j.id) !== -1; }, this);
        var eu = s.jog.find(function (j) { return j.id === this.pid; }, this);
        if (eu) eu.saiu = true;
        if (outro) { s.mestre = outro.id; s.mandato++; }
        s.rev++;
        // Quem sai a mandar passa o lugar: a mensagem diz quem é o novo.
        this.enviar({ t: 'passagem', s: s, restante: this.restante() });
      } else {
        this.enviar({ t: 'acao', a: { k: 'sair' } });
      }
    }
    this.fechar();
    this.armazem.del('sala:' + this.codigo);
  };

  P.fechar = function () {
    this.fechada = true;
    if (this.canal) this.canal.fechar();
    this.canal = null;
  };

  var api = { Sala: Sala };
  if (typeof module !== 'undefined') module.exports = api; else raiz.SalaJogo = api;
})(this);
