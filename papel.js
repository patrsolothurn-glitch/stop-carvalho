// "Só sortear letras", para jogar no papel. Sem sala e sem rede; tudo fica no telemóvel.
(function (raiz) {
  'use strict';
  var L = typeof module !== 'undefined' ? require('./logica.js') : raiz.Logica;

  function Papel(op) {
    this.armazem = op.armazem;
    this.data = op.data;
    this.acaso = op.acaso || Math.random;
    var g = this.armazem.get('papel') || {};
    this.lingua = g.lingua || op.lingua;
    this.letras = g.letras || { pt: L.letrasDoNivel('medio', 'pt'), de: L.letrasDoNivel('medio', 'de') };
    this.usadas = g.usadas || [];
    this.minutos = g.minutos || 0; // 0 = sem cronómetro
    this.fim = g.fim || null;
    this.aCorrer = false;
  }
  var P = Papel.prototype;

  P.guardar = function () {
    this.armazem.set('papel', { lingua: this.lingua, letras: this.letras, usadas: this.usadas, minutos: this.minutos, fim: this.fim });
  };
  P.livres = function () {
    var usadas = this.usadas;
    return this.letras[this.lingua].filter(function (l) { return usadas.indexOf(l) === -1; });
  };
  // Primeiro toque: as letras correm. Segundo: param e sai uma.
  P.tocar = function () {
    var livres = this.livres();
    if (!livres.length) { this.aCorrer = false; return; }
    if (!this.aCorrer) { this.aCorrer = true; this.fim = null; }
    else {
      this.aCorrer = false;
      this.usadas.push(livres[Math.floor(this.acaso() * livres.length)]);
      this.fim = this.minutos ? this.data() + this.minutos * 60000 : null;
    }
    this.guardar();
  };
  P.anular = function () { this.usadas.pop(); this.aCorrer = false; this.fim = null; this.guardar(); };
  P.recomecar = function () { this.usadas = []; this.aCorrer = false; this.fim = null; this.guardar(); };
  P.ligar = function (letra) {
    var atual = this.letras[this.lingua], on = atual.indexOf(letra) !== -1;
    this.letras[this.lingua] = L.ABC.filter(function (x) { return x === letra ? !on : atual.indexOf(x) !== -1; });
    this.guardar();
  };
  P.definirMinutos = function (m) { this.minutos = Math.max(0, Math.min(15, m)); this.fim = null; this.guardar(); };
  P.definirLingua = function (l) { this.lingua = l; this.aCorrer = false; this.guardar(); };
  P.restante = function () { return this.fim === null ? null : Math.max(0, this.fim - this.data()); };

  var api = { Papel: Papel };
  if (typeof module !== 'undefined') module.exports = api; else raiz.PapelJogo = api;
})(this);
