// Supabase Realtime (só Broadcast e Presence). Sem tabelas, sem contas.
(function (raiz) {
  'use strict';
  var SURDO_MS = 15000; // ligado mas sem ouvir nada (nem a própria mensagem): refazer o canal
  var PRESO_MS = 10000; // não chega a ligar: tentar de novo

  raiz.Rede = function (config) {
    // O site partilha o endereço (github.io) com outras apps: nunca ler nem gravar sessões de login.
    var cliente = raiz.supabase.createClient(config.url, config.chave, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'stopc:auth' }
    });
    return {
      ligar: function (codigo, pid, nome, cb) {
        var canal = null, geracao = 0, ligado = false, sinal = Date.now(), fechado = false, aRefazer = false;

        function abrir() {
          var g = ++geracao;
          sinal = Date.now();
          canal = cliente.channel('stopc:' + codigo, { config: { broadcast: { self: true }, presence: { key: pid } } });
          canal.on('broadcast', { event: 'm' }, function (e) { if (g === geracao) { sinal = Date.now(); cb.mensagem(e.payload); } });
          canal.on('presence', { event: 'sync' }, function () { if (g === geracao) cb.presenca(); });
          canal.subscribe(function (estado, erro) {
            if (g !== geracao || fechado) return;
            if (estado === 'SUBSCRIBED') {
              ligado = true; sinal = Date.now();
              canal.track({ nome: nome }).then(null, function (e) { cb.erro(e); });
              cb.estado(true);
            } else {
              ligado = false;
              cb.estado(false, erro || null);
            }
          });
        }

        function refazer() {
          if (aRefazer || fechado) return;
          aRefazer = true;
          geracao++;
          ligado = false;
          cb.estado(false, null);
          function voltar() { aRefazer = false; if (!fechado) abrir(); }
          cliente.removeChannel(canal).then(voltar, function (e) { cb.erro(e); voltar(); });
        }

        var vigia = setInterval(function () {
          if (Date.now() - sinal > (ligado ? SURDO_MS : PRESO_MS)) refazer();
        }, 2000);
        abrir();

        return {
          enviar: function (m) {
            canal.send({ type: 'broadcast', event: 'm', payload: m }).then(function (r) {
              if (r !== 'ok') cb.erro(new Error('Realtime: ' + r));
            }, function (e) { cb.erro(e); });
          },
          presentes: function () { return ligado ? Object.keys(canal.presenceState()) : []; },
          fechar: function () {
            fechado = true;
            clearInterval(vigia);
            cliente.removeChannel(canal).then(null, function (e) { cb.erro(e); });
          }
        };
      }
    };
  };
})(this);
