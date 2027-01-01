// Não deixar o ecrã apagar enquanto se está numa sala (Screen Wake Lock).
(function (raiz) {
  'use strict';

  // No iPhone, a app no ecrã principal só respeita o pedido a partir do iOS 18.4.
  function iosAntigo(nav) {
    var v = /(?:iPhone|iPad|iPod).*? OS (\d+)_(\d+)/.exec(nav.userAgent || '');
    return nav.standalone === true && !!v && (+v[1] < 18 || (+v[1] === 18 && +v[2] < 4));
  }

  function criarEcra(nav, doc, aoAviso) {
    var querido = false, trinco = null, aPedir = false;

    function tentar() {
      if (!querido || aPedir || doc.visibilityState !== 'visible') return;
      if (trinco && !trinco.released) return;
      if (!nav.wakeLock) { aoAviso(true); return; }
      aPedir = true;
      nav.wakeLock.request('screen').then(function (t) {
        aPedir = false;
        trinco = t;
        if (!querido) { largar(); return; }
        aoAviso(iosAntigo(nav));
      }, function () {
        aPedir = false;
        if (querido) aoAviso(true); // recusado (poupança de bateria, etc.): o aviso explica o que fazer
      });
    }

    function largar() {
      querido = false;
      aoAviso(false);
      if (!trinco) return;
      var t = trinco;
      trinco = null;
      t.release().then(null, function (e) { console.warn('wake lock', e); });
    }

    doc.addEventListener('visibilitychange', tentar);
    doc.addEventListener('pointerdown', tentar); // alguns telemóveis só aceitam depois de um toque

    return { pedir: function () { querido = true; tentar(); }, largar: largar };
  }

  var api = { criarEcra: criarEcra };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Ecra = api;
})(this);
