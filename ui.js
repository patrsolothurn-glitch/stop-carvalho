(function () {
  'use strict';
  var L = window.Logica, TEXTOS = window.TEXTOS;
  var PREFIXO = 'stopc:';
  var app = document.getElementById('app');
  var topo = document.getElementById('topo');
  var avisos = document.getElementById('avisos');

  var sala = null, rede = null, ecra = null, recolhaDesde = 0;
  var novaVersao = false, papel = null;
  var erros = [], avisoEcra = false, ecraAtual = '', desde = 0, mensagemInicio = null;
  var memoria = {}, semArmazem = false;

  // ── Armazém (localStorage, com cópia em memória se falhar) ──
  function falhaArmazem(e) { console.warn(e); semArmazem = true; }
  var armazem = {
    get: function (k) {
      try { var v = localStorage.getItem(PREFIXO + k); if (v !== null) return JSON.parse(v); } catch (e) { falhaArmazem(e); }
      return memoria[k] === undefined ? null : memoria[k];
    },
    set: function (k, v) {
      memoria[k] = v;
      try { localStorage.setItem(PREFIXO + k, JSON.stringify(v)); } catch (e) { falhaArmazem(e); }
    },
    del: function (k) {
      delete memoria[k];
      try { localStorage.removeItem(PREFIXO + k); } catch (e) { falhaArmazem(e); }
    }
  };
  function limparSalasAntigas() {
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf(PREFIXO + 'resp:') === 0 || k.indexOf(PREFIXO + 'sala:') === 0) localStorage.removeItem(k);
      });
    } catch (e) { falhaArmazem(e); }
    memoria = {};
  }

  function aleatorio() { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; }
  var pid = armazem.get('pid');
  if (!pid) { pid = 'p' + Math.floor(aleatorio() * 1e12).toString(36); armazem.set('pid', pid); }
  var linguaLocal = armazem.get('lingua') || (/^de/i.test(navigator.language || '') ? 'de' : 'pt');

  function lingua() { return papel ? papel.lingua : sala && sala.s ? sala.s.lingua : linguaLocal; }
  function t(k) { return TEXTOS[lingua()][k]; }
  function nomeCat(c) { return c.nome || c[lingua()]; }

  function h(tag, attrs) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) juntarA(el, arguments[i]);
    return el;
  }
  function juntarA(el, f) {
    if (f === null || f === undefined || f === false) return;
    if (Array.isArray(f)) f.forEach(function (x) { juntarA(el, x); });
    else el.appendChild(typeof f === 'object' ? f : document.createTextNode(String(f)));
  }
  function botao(texto, classe, aoClicar, extra) {
    return h('button', Object.assign({ type: 'button', class: 'botao ' + classe, onclick: aoClicar }, extra || {}), texto);
  }
  // Redesenha uma zona só quando o que ela mostra muda (os campos de escrita não são tocados).
  function secao(el, assinatura, construir) {
    var a = JSON.stringify([lingua(), assinatura]);
    if (el.dataset.a === a) return;
    el.dataset.a = a;
    el.textContent = '';
    juntarA(el, construir());
  }
  function zonas(nomes) {
    var z = {};
    nomes.forEach(function (n) { z[n] = h('div', { class: 'zona z-' + n }); app.appendChild(z[n]); });
    return z;
  }

  function mostrarErro(e) {
    var texto = (e && e.message) || String(e);
    if (erros.indexOf(texto) === -1) erros.push(texto);
    if (erros.length > 3) erros.shift();
    desenharAvisos();
  }
  window.addEventListener('error', function (ev) { mostrarErro(ev.error || ev.message); });
  window.addEventListener('unhandledrejection', function (ev) { mostrarErro(ev.reason); });

  function semRede() { return !!sala && !sala.solo && (navigator.onLine === false || sala.semRede()); }

  function desenharAvisos() {
    var lista = [];
    if (sala) {
      if (semRede()) {
        var aEscrever = sala.s && sala.s.fase === 'ronda';
        lista.push(['mau', '📴 ' + t('semRede') + (aEscrever ? '. ' + t('guardado') : '')]);
      } else if (sala.s && !sala.souMestre() && sala.agora() - sala.mestreEm > 7000) lista.push(['meio', t('semMestre')]);
    }
    if (avisoEcra) lista.push(['meio', t('avisoEcra')]);
    if (semArmazem) lista.push(['mau', t('erroGuardar')]);
    secao(avisos, [lista, erros, novaVersao], function () {
      return [
        novaVersao && h('button', { type: 'button', class: 'aviso meio', onclick: function () { location.reload(); } }, t('novaVersao')),
        lista.map(function (a) { return h('div', { class: 'aviso ' + a[0], role: 'status' }, a[1]); }),
        erros.map(function (e, i) {
          return h('button', { type: 'button', class: 'aviso mau', onclick: function () { erros.splice(i, 1); desenharAvisos(); } }, t('erro') + ': ' + e + '  ✕');
        })
      ];
    });
  }

  // ── Entrar e sair da sala ──
  function novaSala(codigo, nome) {
    if (!window.supabase) { mostrarErro(t('erroBiblioteca')); return null; }
    if (!rede) rede = window.Rede(window.CONFIG);
    desde = 0;
    var s = new window.SalaJogo.Sala({
      pid: pid, nome: nome, codigo: codigo, rede: rede, armazem: armazem, acaso: aleatorio,
      relogio: { perf: function () { return performance.now(); }, data: function () { return Date.now(); } },
      aoMudar: function () { desenhar(); }, aoErro: mostrarErro
    });
    desde = s.agora();
    return s;
  }
  function guardarSessao() { if (sala) armazem.set('sessao', { solo: !!sala.solo, codigo: sala.codigo, nome: sala.nome, em: Date.now() }); }

  function abrirSolo(retomar) {
    var s = new window.SoloJogo.Solo({
      pid: pid, nome: armazem.get('nome') || '', armazem: armazem, acaso: aleatorio,
      data: function () { return Date.now(); }, aoMudar: function () { if (sala) desenhar(); }
    });
    if (!retomar || !s.retomar()) s.criar(linguaLocal);
    sala = s;
    desde = s.agora();
    guardarSessao();
    mensagemInicio = null;
    history.replaceState(null, '', location.pathname);
    ecra.pedir();
    desenhar();
  }

  function abrirSala(codigo, nome, criar, retomar) {
    var nova = novaSala(codigo, nome);
    if (!nova) return;
    if (!retomar) limparSalasAntigas();
    sala = nova;
    armazem.set('nome', nome);
    guardarSessao();
    mensagemInicio = null;
    history.replaceState(null, '', '?sala=' + codigo);
    ecra.pedir();
    if (criar) sala.criar(linguaLocal);
    else sala.juntar(retomar ? armazem.get('sala:' + codigo) : null);
    desenhar();
  }

  function sairDaSala(mensagem) {
    if (sala) sala.sair();
    sala = null;
    armazem.del('sessao');
    history.replaceState(null, '', location.pathname);
    ecra.largar();
    mensagemInicio = mensagem || null;
    desenhar();
  }

  // ── Só sortear letras (para jogar no papel) ──
  function abrirPapel(retomar) {
    papel = new window.PapelJogo.Papel({ armazem: armazem, data: function () { return Date.now(); }, acaso: aleatorio, lingua: linguaLocal });
    if (retomar !== true) papel.definirLingua(linguaLocal); // vale a língua escolhida no ecrã inicial
    armazem.set('sessao', { papel: true, em: Date.now() });
    mensagemInicio = null;
    history.replaceState(null, '', location.pathname);
    ecra.pedir();
    desenhar();
  }
  function sairDoPapel() {
    papel = null;
    armazem.del('sessao');
    ecra.largar();
    desenhar();
  }
  var tocouZero = false;

  function ecraPapel(z) {
    var p = papel, livres = p.livres(), ultima = p.usadas[p.usadas.length - 1];
    function agir(f) { f(); desenhar(); }
    secao(z.quadrado, [p.aCorrer, ultima, livres.length], function () {
      return [
        h('button', { type: 'button', id: 'quadrado', class: 'quadrado cheio' + (p.aCorrer ? ' a-correr' : ''), disabled: !livres.length, onclick: function () { agir(function () { p.tocar(); }); } },
          h('span', { id: 'roleta-papel' }, p.aCorrer ? '?' : ultima || '?'),
          h('small', {}, !livres.length ? t('semLetras') : t(p.aCorrer ? 'parar' : 'sortear')))
      ];
    });
    var resta = p.restante();
    secao(z.relogio, [resta === null ? null : Math.ceil(resta / 1000)], function () {
      if (resta === null) return null;
      var seg = Math.ceil(resta / 1000);
      return h('div', { id: 'relogio-papel', class: 'relogio centro' + (seg <= 10 ? ' pressa' : '') }, Math.floor(seg / 60) + ':' + String(seg % 60).padStart(2, '0'));
    });
    if (resta === 0 && !tocouZero && navigator.vibrate) navigator.vibrate([300, 150, 300]);
    tocouZero = resta === 0;
    secao(z.saidas, [p.usadas], function () {
      return h('section', { class: 'cartao' }, h('h2', {}, t('saidas') + ' (' + p.usadas.length + ')'),
        p.usadas.length ? h('div', { id: 'saidas', class: 'saidas' }, p.usadas.map(function (l) { return h('b', {}, l); })) : h('p', {}, t('nenhuma')),
        h('div', { class: 'fila' },
          botao(t('anular'), '', function () { agir(function () { p.anular(); }); }, { id: 'anular', disabled: !p.usadas.length }),
          botao(t('recomecar'), 'vermelho', function () { if (window.confirm(t('confirmarRecomecar'))) agir(function () { p.recomecar(); }); }, { id: 'recomecar', disabled: !p.usadas.length })));
    });
    secao(z.opcoes, [p.letras[p.lingua], p.minutos], function () {
      return [
        h('section', { class: 'cartao' }, h('h2', {}, t('lingua')),
          h('div', { class: 'fila' }, [['pt', 'Português'], ['de', 'Deutsch']].map(function (l) {
            return botao(l[1], p.lingua === l[0] ? 'escolhido' : '', function () {
              linguaLocal = l[0]; armazem.set('lingua', l[0]); agir(function () { p.definirLingua(l[0]); });
            }, { id: 'lingua-' + l[0] });
          }))),
        h('section', { class: 'cartao' }, h('h2', {}, t('cronometro')),
          h('div', { class: 'passo' },
            botao('−', '', function () { agir(function () { p.definirMinutos(p.minutos - 1); }); }, { id: 'menos' }),
            h('b', { id: 'minutos' }, p.minutos ? p.minutos + ' min' : t('semCronometro')),
            botao('+', '', function () { agir(function () { p.definirMinutos(p.minutos + 1); }); }, { id: 'mais' }))),
        h('section', { class: 'cartao' }, h('h2', {}, t('letras') + ' (' + p.letras[p.lingua].length + ')'),
          h('div', { class: 'grelha-letras' }, L.ABC.map(function (l) {
            var on = p.letras[p.lingua].indexOf(l) !== -1;
            return botao(l, on ? 'escolhido' : 'desligada', function () { agir(function () { p.ligar(l); }); }, { 'aria-pressed': String(on), 'data-letra': l });
          })))
      ];
    });
  }
  setInterval(function () {
    var roleta = document.getElementById('roleta-papel');
    if (!roleta || !papel || !papel.aCorrer) return;
    var livres = papel.livres();
    roleta.textContent = livres[Math.floor(Math.random() * livres.length)] || '?';
  }, 80);

  // ── Ecrãs ──
  var rascunho = { nome: armazem.get('nome') || '', codigo: new URLSearchParams(location.search).get('sala') || '' };

  function campo(attrs) {
    return h('input', Object.assign({ autocomplete: 'off', autocorrect: 'off', spellcheck: 'false' }, attrs));
  }

  function ecraInicio() {
    secao(app, ['inicio', mensagemInicio], function () {
      var nome = campo({ id: 'nome', maxlength: 16, value: rascunho.nome, placeholder: t('nome'), 'aria-label': t('nome'), oninput: function (e) { rascunho.nome = e.target.value; } });
      var codigo = campo({ id: 'codigo', maxlength: 5, inputmode: 'numeric', value: rascunho.codigo, placeholder: t('numero'), 'aria-label': t('numero'), oninput: function (e) { rascunho.codigo = e.target.value; } });
      function validar() {
        var n = rascunho.nome.trim();
        if (!n) { mensagemInicio = 'faltaNome'; desenhar(); return null; }
        return n;
      }
      return h('div', { class: 'cartao' },
        h('h1', {}, t('titulo')),
        h('div', { class: 'fila' }, [['pt', 'Português'], ['de', 'Deutsch']].map(function (l) {
          return botao(l[1], linguaLocal === l[0] ? 'escolhido' : '', function () { linguaLocal = l[0]; armazem.set('lingua', l[0]); desenhar(); });
        })),
        mensagemInicio && h('p', { class: 'aviso meio' }, t(mensagemInicio)),
        nome,
        botao(t('contraPc'), 'verde', function () { abrirSolo(false); }, { id: 'solo' }),
        botao(t('soLetras'), '', abrirPapel, { id: 'papel' }),
        h('hr'),
        botao(t('criar'), 'principal', function () {
          var n = validar();
          if (n) abrirSala(String(10000 + Math.floor(aleatorio() * 90000)), n, true);
        }, { id: 'criar' }),
        h('hr'),
        codigo,
        botao(t('entrar'), '', function () {
          var n = validar();
          if (!n) return;
          var c = rascunho.codigo.trim();
          if (!/^\d{5}$/.test(c)) { mensagemInicio = 'faltaNumero'; desenhar(); return; }
          abrirSala(c, n, false);
        }, { id: 'entrar' }));
    });
  }

  function partilhar(ev) {
    var url = location.origin + location.pathname + '?sala=' + sala.codigo;
    var alvo = ev.target;
    function copiar() {
      if (!navigator.clipboard) { window.prompt(t('partilhar'), url); return; }
      navigator.clipboard.writeText(url).then(function () { alvo.textContent = t('copiado'); }, function () { window.prompt(t('partilhar'), url); });
    }
    if (navigator.share) navigator.share({ title: t('titulo'), url: url }).then(null, function (e) { if (e.name !== 'AbortError') copiar(); });
    else copiar();
  }

  function desenharTopo() {
    if (papel) {
      secao(topo, ['papel'], function () {
        return [h('span', { class: 'sala' }, t('soLetras')), botao(t('voltar'), 'pequeno', sairDoPapel, { id: 'sair' })];
      });
      return;
    }
    secao(topo, sala ? [sala.codigo, sala.souMestre()] : null, function () {
      if (!sala) return null;
      return [
        sala.solo ? h('span', { class: 'sala' }, t('contraPc'))
          : h('span', { class: 'sala' }, t('sala') + ' ', h('b', { id: 'numero-sala' }, sala.codigo)),
        !sala.solo && sala.souMestre() && h('span', { class: 'mestre', id: 'mando' }, '★ ' + t('tuMandas')),
        botao(t('sair'), 'pequeno', function () { if (window.confirm(t(sala.solo ? 'confirmarSairSolo' : 'confirmarSair'))) sairDaSala(); }, { id: 'sair' })
      ];
    });
  }

  function jogador(s, id) { return s.jog.find(function (j) { return j.id === id; }); }
  function nomeJ(j) { return sala.solo ? t(j.id === 'pc' ? 'computador' : 'eu') : j.nome; }
  function nomeDe(s, id) { var j = jogador(s, id); return j ? nomeJ(j) : '?'; }
  function estadoJogador(s, j) { return j.saiu ? t('saiu') : s.ausentes.indexOf(j.id) !== -1 ? t('ausente') : ''; }

  function placar(s) {
    var tot = L.totais(s);
    var ult = L.rondaAtual(s);
    return h('ol', { class: 'placar' }, L.ativos(s).slice().sort(function (a, b) { return tot[b.id] - tot[a.id]; }).map(function (j) {
      return h('li', {}, h('span', {}, nomeJ(j), estadoJogador(s, j) ? h('small', {}, ' · ' + estadoJogador(s, j)) : null,
        ult && ult.depois[j.id] ? h('small', { class: 'depois' }, ' · ' + t('enviadasDepois')) : null), h('b', {}, tot[j.id]));
    }));
  }

  // Sala de espera
  var edicao = null;
  function minhasCats() { return armazem.get('cats') || []; }

  function mudarCfg(mudanca) {
    var cfg = Object.assign({}, sala.s.cfg, mudanca);
    sala.acao({ k: 'config', cfg: cfg });
    desenhar();
  }
  function ordenarCats(ids) {
    var todas = L.CATS_BASE.concat(minhasCats());
    return todas.filter(function (c) { return ids.indexOf(c.id) !== -1; });
  }
  function alternarCat(id) {
    var ids = sala.s.cfg.cats.map(function (c) { return c.id; });
    var i = ids.indexOf(id);
    if (i === -1) ids.push(id); else ids.splice(i, 1);
    mudarCfg({ cats: ordenarCats(ids) });
  }

  function ecraLobby(z) {
    var s = sala.s, manda = sala.souMestre(), cfg = s.cfg;
    secao(z.jogadores, [s.jog, s.ausentes, manda, sala.solo && sala.recorde()], function () {
      if (sala.solo) {
        return h('section', { class: 'cartao' },
          h('h2', { id: 'recorde' }, '🏆 ' + t('recorde') + ' (' + t(cfg.nivel) + '): ' + sala.recorde()),
          h('p', {}, t('semPc')));
      }
      return h('section', { class: 'cartao' },
        h('h2', {}, t('jogadores') + ' (' + L.ativos(s).length + ')'),
        L.ativos(s).map(function (j) {
          return h('div', { class: 'linha jogador' },
            h('span', { class: 'ponto ' + (estadoJogador(s, j) ? 'fora' : '') }),
            h('b', {}, j.nome), h('small', {}, estadoJogador(s, j)),
            manda && j.id !== pid && botao(t('tirar'), 'pequeno vermelho', function () {
              if (window.confirm(t('confirmarTirar') + ' ' + j.nome + '?')) sala.acao({ k: 'tirar', pid: j.id });
            }));
        }),
        botao(t('partilhar'), '', partilhar));
    });
    secao(z.config, [cfg, manda, s.lingua, minhasCats()], function () {
      if (!manda) {
        return h('section', { class: 'cartao' },
          h('h2', {}, t(cfg.nivel)),
          h('p', {}, cfg.cats.map(nomeCat).join(' · ')),
          h('p', {}, cfg.modo === 'min' ? cfg.minutos + ' min' : cfg.modo === 'stop' ? t('explicaStop') : t('explicaOff')),
          h('p', { class: 'letras-texto' }, cfg.letras.join(' ')),
          h('p', { class: 'espera' }, t('esperaComecar')));
      }
      var selecionadas = cfg.cats.map(function (c) { return c.id; });
      function marca(c) {
        var on = selecionadas.indexOf(c.id) !== -1;
        return botao((on ? '✓ ' : '') + nomeCat(c), 'opcao ' + (on ? 'escolhido' : ''), function () { alternarCat(c.id); }, { 'aria-pressed': String(on) });
      }
      return [
        h('section', { class: 'cartao' }, h('h2', {}, t('lingua')),
          h('div', { class: 'fila' }, [['pt', 'Português'], ['de', 'Deutsch']].map(function (l) {
            return botao(l[1], s.lingua === l[0] ? 'escolhido' : '', function () {
              linguaLocal = l[0]; armazem.set('lingua', l[0]); sala.acao({ k: 'config', lingua: l[0] }); desenhar();
            }, { id: 'lingua-' + l[0] });
          }))),
        h('section', { class: 'cartao' }, h('h2', {}, t('nivel')),
          h('div', { class: 'fila' }, ['facil', 'medio', 'dificil'].map(function (n) {
            return botao(t(n), cfg.nivel === n ? 'escolhido' : '', function () { mudarCfg(L.configDoNivel(n, s.lingua)); }, { id: 'nivel-' + n });
          }))),
        h('section', { class: 'cartao' }, h('h2', {}, t('categorias') + ' (' + cfg.cats.length + ')'),
          h('div', { class: 'grelha2' }, L.CATS_BASE.map(marca)),
          minhasCats().map(function (c) {
            return h('div', { class: 'linha' }, marca(c),
              botao('✎', 'pequeno', function () { edicao = c.id; document.getElementById('nova-cat').value = c.nome; document.getElementById('nova-cat').focus(); desenhar(); }, { 'aria-label': t('editar') + ' ' + c.nome }),
              botao('🗑', 'pequeno vermelho', function () {
                if (!window.confirm(t('confirmarApagar') + ' “' + c.nome + '”?')) return;
                armazem.set('cats', minhasCats().filter(function (x) { return x.id !== c.id; }));
                mudarCfg({ cats: sala.s.cfg.cats.filter(function (x) { return x.id !== c.id; }) });
              }, { 'aria-label': t('apagar') + ' ' + c.nome }));
          }))
      ];
    });
    secao(z.nova, [manda, !!edicao], function () {
      if (!manda) return null;
      var input = campo({ id: 'nova-cat', maxlength: 24, placeholder: t('novaCat'), 'aria-label': t('novaCat') });
      function fechar() { edicao = null; document.getElementById('nova-cat').value = ''; desenhar(); }
      return h('form', { class: 'cartao linha', onsubmit: function (e) {
        e.preventDefault();
        var campoNome = document.getElementById('nova-cat');
        var nome = campoNome.value.trim();
        if (!nome) return;
        var lista = minhasCats();
        var id = edicao || 'm' + Math.floor(aleatorio() * 1e9).toString(36);
        var novaLista = edicao ? lista.map(function (c) { return c.id === id ? { id: id, nome: nome } : c; }) : lista.concat({ id: id, nome: nome });
        armazem.set('cats', novaLista);
        var ids = sala.s.cfg.cats.map(function (c) { return c.id; });
        if (!edicao) ids.push(id);
        campoNome.value = '';
        edicao = null;
        mudarCfg({ cats: ordenarCats(ids) });
      } }, input, h('button', { type: 'submit', class: 'botao verde', id: 'juntar-cat' }, edicao ? t('guardar') : t('juntar')),
        edicao && botao(t('cancelar'), 'pequeno', fechar));
    });
    secao(z.tempo, [cfg, manda], function () {
      if (!manda) return null;
      var sugerido = L.NIVEIS[cfg.nivel].minutos;
      return [
        h('section', { class: 'cartao' }, h('h2', {}, t('tempo')),
          h('div', { class: 'fila' }, [['min', 'modoMin'], ['stop', 'modoStop'], ['off', 'modoOff']].map(function (m) {
            return botao(t(m[1]), cfg.modo === m[0] ? 'escolhido' : '', function () { mudarCfg({ modo: m[0] }); }, { id: 'modo-' + m[0] });
          })),
          cfg.modo === 'min' ? h('div', { class: 'passo' },
            botao('−', '', function () { mudarCfg({ minutos: Math.max(1, cfg.minutos - 1) }); }),
            h('b', { id: 'minutos' }, cfg.minutos + ' min'),
            botao('+', '', function () { mudarCfg({ minutos: Math.min(15, cfg.minutos + 1) }); }),
            h('small', {}, t('sugerido') + ': ' + sugerido + ' min'))
            : h('p', {}, t(cfg.modo === 'stop' ? 'explicaStop' : 'explicaOff'))),
        h('section', { class: 'cartao' }, h('h2', {}, t('letras') + ' (' + cfg.letras.length + ')'),
          h('div', { class: 'grelha-letras' }, L.ABC.map(function (l) {
            var on = cfg.letras.indexOf(l) !== -1;
            return botao(l, on ? 'escolhido' : 'desligada', function () {
              mudarCfg({ letras: L.ABC.filter(function (x) { return x === l ? !on : cfg.letras.indexOf(x) !== -1; }) });
            }, { 'aria-pressed': String(on) });
          })))
      ];
    });
    secao(z.comecar, [manda, !!cfg.cats.length && !!cfg.letras.length], function () {
      if (!manda) return null;
      var pode = cfg.cats.length && cfg.letras.length;
      return [!pode && h('p', { class: 'aviso meio' }, t('escolhe')),
        botao(t('comecar'), 'vermelho enorme', function () { sala.acao({ k: 'comecar' }); }, { id: 'comecar', disabled: !pode })];
    });
  }

  // Sorteio da letra
  function ecraSorteio(z) {
    var s = sala.s, minha = s.vez === pid, livres = L.letrasLivres(s);
    var travado = L.haVotosAbertos(s);
    secao(z.vez, [s.vez, s.aCorrer, livres.length, s.rondas.length, travado], function () {
      if (!livres.length) return h('p', { class: 'espera' }, t('semLetras'));
      return [
        h('h2', { class: 'centro' }, minha ? t('tuaVez') : t('vezDe') + ' ' + nomeDe(s, s.vez)),
        h('button', { type: 'button', id: 'quadrado', class: 'quadrado' + (s.aCorrer ? ' a-correr' : ''), disabled: !minha || travado, onclick: function () {
          sala.acao({ k: sala.s.aCorrer ? 'parar' : 'correr' });
        } }, h('span', { id: 'roleta' }, '?'), minha && h('small', {}, t(s.aCorrer ? 'parar' : 'sortear')))
      ];
    });
    secao(z.placar, [L.totais(s), s.ausentes, s.jog, L.rondaAtual(s) && L.rondaAtual(s).depois], function () { return h('section', { class: 'cartao' }, h('h2', {}, t('pontos')), placar(s)); });
    ecraAnterior(z, s);
    secao(z.fim, [sala.souMestre()], function () { return sala.souMestre() && botaoTerminar(); });
  }
  function botaoTerminar() {
    return botao(t('terminar'), 'vermelho', function () { if (window.confirm(t('confirmarTerminar'))) sala.acao({ k: 'terminar' }); }, { id: 'terminar' });
  }
  setInterval(function () {
    var roleta = document.getElementById('roleta');
    if (!roleta || !sala || !sala.s || !sala.s.aCorrer) return;
    var livres = L.letrasLivres(sala.s);
    roleta.textContent = livres[Math.floor(Math.random() * livres.length)] || '?';
  }, 80);

  // Ronda
  function ecraRonda(z) {
    var s = sala.s, r = L.rondaAtual(s), rid = r.rid;
    var pronto = s.ronda.prontos.indexOf(pid) !== -1;
    var resta = sala.restante();
    secao(z.cabeca, [rid], function () {
      return h('div', { class: 'cabeca' },
        h('div', {}, h('small', {}, t('ronda') + ' ' + r.n), h('div', { id: 'letra', class: 'letra' }, r.letra)),
        h('div', { id: 'relogio', class: 'relogio' }));
    });
    var relogio = document.getElementById('relogio');
    var seg = resta === null ? null : Math.ceil(resta / 1000);
    relogio.textContent = seg === null ? '∞' : Math.floor(seg / 60) + ':' + String(seg % 60).padStart(2, '0');
    relogio.classList.toggle('pressa', seg !== null && seg <= 10);

    secao(z.campos, [rid], function () {
      var guardadas = sala.minhas(rid);
      return r.cats.map(function (c, i) {
        return h('label', { class: 'campo' }, h('span', {}, nomeCat(c)),
          campo({ 'data-cat': c.id, maxlength: 40, value: guardadas[c.id] || '', autocapitalize: 'sentences', enterkeyhint: i === r.cats.length - 1 ? 'done' : 'next',
            oninput: function (e) { sala.escrever(rid, c.id, e.target.value); },
            onkeydown: function (e) {
              if (e.key !== 'Enter') return;
              var todos = z.campos.querySelectorAll('input');
              if (todos[i + 1]) todos[i + 1].focus(); else e.target.blur();
            } }));
      });
    });
    // Parado: tempo esgotado, já carregou Acabei, ou acabou de voltar e ainda está a acertar.
    // Sem rede continua a escrever até acabar o tempo dele.
    var desligado = semRede();
    var parado = resta === 0 || pronto || (!desligado && !sala.sincronizado);
    z.campos.querySelectorAll('input').forEach(function (i) { i.readOnly = parado; });

    if (sala.solo) {
      var feitas = sala.progressoPc();
      secao(z.pc, [feitas, r.cats.length], function () { return h('p', { class: 'centro' }, '🤖 ' + t('pcJa') + ': ' + feitas + ' / ' + r.cats.length); });
    }
    secao(z.acoes, [rid, s.cfg.modo, s.ronda.stopPor, s.ronda.prontos, desligado], function () {
      if (s.cfg.modo === 'stop') {
        return [s.ronda.stopPor && h('p', { class: 'aviso mau grande' }, nomeDe(s, s.ronda.stopPor) + ' ' + t('carregouStop')),
          botao(t('stop'), 'vermelho enorme', function () { sala.acao({ k: 'stop', rid: rid }); }, { id: 'stop', disabled: !!s.ronda.stopPor || desligado })];
      }
      if (s.cfg.modo === 'off' || s.cfg.modo === 'min') {
        return [botao(pronto ? t('continuar') : t('acabei'), 'principal enorme', function () { sala.acao({ k: 'pronto', rid: rid, sim: !pronto }); }, { id: 'acabei', disabled: desligado }),
          !sala.solo && s.ronda.prontos.length ? h('p', { class: 'centro' }, t('prontos') + ': ' + s.ronda.prontos.map(function (x) { return nomeDe(s, x); }).join(', ')) : null];
      }
      return null;
    });
  }

  // Fim da ronda: esperar por quem falta
  function ecraRecolha() {
    var s = sala.s;
    // Uns segundos para as respostas chegarem antes de dizer quem falta.
    var tarde = sala.agora() - recolhaDesde > 2500;
    var falta = tarde ? L.emFalta(s).map(function (j) { return j.nome; }) : [];
    secao(app, ['recolha', falta, sala.souMestre()], function () {
      if (!falta.length) return h('p', { class: 'espera' }, t('recolher'));
      return h('div', { class: 'cartao' },
        h('p', { class: 'espera', id: 'espera' }, t('esperaDe') + ' ' + falta.join(', ') + '…'),
        sala.souMestre() && botao(t('avancarSem') + ' ' + falta.join(', '), 'principal enorme', function () { sala.acao({ k: 'avancar' }); }, { id: 'avancar' }));
    });
  }

  // Respostas lado a lado, votação e correções de pontos
  var escolha = null, aCorrigir = null, verAnterior = null, propostaVista = null; // só deste telemóvel
  function propor(r, prop) {
    escolha = null; aCorrigir = null;
    sala.acao(Object.assign({ k: 'propor', rid: r.rid }, prop));
    desenhar();
  }
  function marcarEscolha(cat, pids) { escolha = { cat: cat, pids: pids.slice() }; aCorrigir = null; desenhar(); }

  function cartaoResposta(s, r, c, j, p, aberta) {
    var chave = L.chaveVoto(j.id, c.id), v = r.votos[chave];
    var revisao = s.fase === 'revisao';
    var aEscolher = escolha && escolha.cat === c.id && !aberta;
    var escolhida = aEscolher && escolha.pids.indexOf(j.id) !== -1;
    function votar(vale) { sala.acao({ k: 'votar', rid: r.rid, pid: j.id, cat: c.id, vale: vale }); }
    return h('div', { class: 'resposta p' + p.pontos, 'data-voto': chave },
      h('small', {}, nomeJ(j), r.depois[j.id] ? h('em', { class: 'depois' }, ' · ' + t('enviadasDepois')) : null),
      h('b', {}, p.texto || t('semResposta')),
      h('span', { class: 'pts' }, p.pontos, p.motivo === 'letra' ? ' · ' + t('letraErrada') : p.motivo === 'recusada' ? ' · ' + t('recusada') : p.repetida ? ' · ' + t('repetida') : '',
        p.manual ? ' · ' + t('corrigida') : p.junta ? ' · ' + t('junta') : ''),
      sala.solo && revisao && v && h('div', { class: 'votos' },
        h('em', {}, t('decide')),
        h('div', { class: 'fila' }, [true, false].map(function (vale) {
          return botao((vale ? '👍 ' + t('vale') : '👎 ' + t('naoVale')), 'pequeno ' + (vale ? 'verde' : 'vermelho') + (v.res === vale ? ' meu' : ''), function () {
            sala.acao({ k: 'decidir', pid: j.id, cat: c.id, vale: vale });
          }, { 'data-vale': vale ? 'sim' : 'nao', 'aria-pressed': String(v.res === vale) });
        }))),
      !sala.solo && v && h('div', { class: 'votos' },
        v.res === null && h('em', {}, t('aVotar')),
        listaVotos(s, v, '👍 ' + t('vale'), '👎 ' + t('naoVale')),
        v.res !== null && linhaResultado(v, t(v.res ? 'vale' : 'naoVale')),
        v.res === null && h('div', { class: 'fila' },
          botao('👍 ' + t('vale'), 'pequeno verde' + (v.votos[pid] === true ? ' meu' : ''), function () { votar(true); }, { 'data-vale': 'sim' }),
          botao('👎 ' + t('naoVale'), 'pequeno vermelho' + (v.votos[pid] === false ? ' meu' : ''), function () { votar(false); }, { 'data-vale': 'nao' }))),
      aEscolher && !p.motivo && botao(escolhida ? '✓ ' + t('escolhida') : t('escolherEsta'), 'pequeno claro escolher' + (escolhida ? ' meu' : ''), function () {
        escolha.pids = escolhida ? escolha.pids.filter(function (x) { return x !== j.id; }) : escolha.pids.concat(j.id);
        desenhar();
      }, { 'aria-pressed': String(!!escolhida) }),
      !aEscolher && !sala.solo && revisao && p.texto && p.motivo !== 'letra' && (!v || v.res !== null) && botao(t('contestar'), 'pequeno contestar', function () {
        sala.acao({ k: 'contestar', rid: r.rid, pid: j.id, cat: c.id });
      }),
      !aEscolher && !aberta && p.texto && (aCorrigir === chave
        ? h('div', { class: 'fila pontos' }, [0, 5, 10].map(function (n) {
          return botao(String(n), 'pequeno claro', function () { propor(r, { tipo: 'pontos', cat: c.id, pids: [j.id], pontos: n }); }, { 'data-pontos': n, disabled: p.pontos === n });
        }), botao(t('cancelar'), 'pequeno claro', function () { aCorrigir = null; desenhar(); }))
        : botao(t('corrigir'), 'pequeno claro corrigir', function () { aCorrigir = chave; escolha = null; desenhar(); })),
      !aEscolher && !aberta && p.corrigida && botao('↺ ' + t('desfazer'), 'pequeno claro desfazer', function () { propor(r, { tipo: 'desfazer', cat: c.id, alvo: p.corrigida }); }));
  }

  // Aberta: os presentes. Fechada: os votos com que fechou ("—" não chegou a votar).
  function listaVotos(s, v, sim, nao) {
    var votos = v.res !== null && v.final ? v.final.votos : v.votos;
    return (v.res === null ? L.presentes(s) : L.ativos(s)).map(function (q) {
      var voto = votos[q.id];
      return h('div', {}, q.nome + ': ' + (voto === undefined ? (v.res === null ? '…' : '—') : voto ? sim : nao));
    });
  }
  function linhaResultado(v, decidido) {
    if (!v.final) return null;
    var empate = v.final.sim === v.final.nao;
    return h('b', { class: 'veredito' }, t('resultado') + ': ' + (empate ? t('empate') + ' — ' + t('ficaIgual') : decidido) +
      ' (👍 ' + v.final.sim + ' · 👎 ' + v.final.nao + ')');
  }

  // A última proposta fechada de uma categoria, com os votos.
  function caixaResultado(s, r, cat) {
    var fechadas = (r.corr || []).filter(function (k) { return k.cat === cat && k.final; }).sort(function (a, b) { return b.ord - a.ord; });
    var k = fechadas[0];
    if (!k || sala.solo) return null;
    return h('div', { class: 'resultado', 'data-resultado': k.id },
      h('small', {}, t('propostaDe') + ' ' + nomeDe(s, k.por)),
      h('b', {}, textoProposta(s, r, k)),
      listaVotos(s, k, '👍 ' + t('sim'), '👎 ' + t('nao')),
      linhaResultado(k, t(k.res ? 'aprovada' : 'rejeitada')));
  }

  // "Turkia · Turquia" (ou "Eva: Turkia → 0")
  function textoProposta(s, r, k) {
    var textos = k.pids.map(function (x) { return String((r.resp[x] || {})[k.cat] || '').trim(); });
    var quem = k.pids.map(function (x) { return nomeDe(s, x); });
    var base = k.tipo === 'desfazer' ? (r.corr.filter(function (o) { return o.id === k.alvo; })[0] || k) : k;
    var corpo = base.tipo === 'pontos'
      ? t('corrigir') + ' — ' + quem[0] + ': “' + textos[0] + '” → ' + base.pontos
      : t('saoIguais') + ' — ' + textos.map(function (x, i) { return '“' + x + '” (' + quem[i] + ')'; }).join(' · ') + ' → 5 ' + t('cada');
    return (k.tipo === 'desfazer' ? t('desfazer') + ': ' : '') + corpo;
  }

  function caixaProposta(s, r, k) {
    function votar(vale) { sala.acao({ k: 'votarCorrecao', rid: r.rid, id: k.id, vale: vale }); }
    return h('div', { class: 'proposta', 'data-proposta': k.id },
      h('small', {}, t('propostaDe') + ' ' + nomeDe(s, k.por)),
      h('b', {}, textoProposta(s, r, k)),
      h('em', {}, t('aVotar')),
      listaVotos(s, k, '👍 ' + t('sim'), '👎 ' + t('nao')),
      h('div', { class: 'fila' },
        botao('👍 ' + t('sim'), 'pequeno verde' + (k.votos[pid] === true ? ' meu' : ''), function () { votar(true); }, { 'data-sim': 'sim' }),
        botao('👎 ' + t('nao'), 'pequeno vermelho' + (k.votos[pid] === false ? ' meu' : ''), function () { votar(false); }, { 'data-sim': 'nao' })),
      (k.por === pid || sala.souMestre()) && botao(t('retirar'), 'pequeno', function () { sala.acao({ k: 'cancelarCorrecao', rid: r.rid, id: k.id }); }, { class: 'botao pequeno retirar' }));
  }

  function cartaoCategoria(s, r, c, pontos) {
    var aberta = (r.corr || []).filter(function (k) { return k.cat === c.id && k.res === null; })[0];
    var validas = L.ativos(s).filter(function (j) { return !pontos[j.id][c.id].motivo; });
    var distintas = validas.some(function (j) { return pontos[j.id][c.id].grupo !== pontos[validas[0].id][c.id].grupo; });
    var aEscolher = escolha && escolha.cat === c.id && !aberta;
    return h('section', { class: 'cartao', 'data-categoria': c.id }, h('h3', {}, nomeCat(c)),
      aberta ? caixaProposta(s, r, aberta) : caixaResultado(s, r, c.id),
      !aberta && !aEscolher && L.sugestoes(s, r, c.id).map(function (pids) {
        return h('div', { class: 'sugestao' },
          h('span', {}, t('parecem') + ' ' + pids.map(function (x) { return pontos[x][c.id].texto; }).join(' · ')),
          botao(t('ver'), 'pequeno', function () { marcarEscolha(c.id, pids); }));
      }),
      aEscolher && h('p', {}, t('tocaIguais')),
      h('div', { class: 'grelha2' }, L.ativos(s).map(function (j) { return cartaoResposta(s, r, c, j, pontos[j.id][c.id], aberta); })),
      aEscolher ? h('div', { class: 'fila' },
        botao(t('confirmar'), 'principal confirmar', function () { propor(r, { tipo: 'iguais', cat: c.id, pids: escolha.pids }); }, { disabled: escolha.pids.length < 2 }),
        botao(t('cancelar'), '', function () { escolha = null; desenhar(); }))
        : !aberta && distintas && botao(t('saoIguais'), 'verde iguais', function () { marcarEscolha(c.id, []); }));
  }

  function tabelaRonda(zona, s, r) {
    var pontos = L.pontosRonda(s, r);
    secao(zona, [r, s.jog, s.ausentes, s.fase, escolha, aCorrigir, sala.souMestre()], function () {
      return r.cats.map(function (c) { return cartaoCategoria(s, r, c, pontos); });
    });
  }

  // Depois dos resultados (sorteio e fim): corrigir a última ronda até sair a letra seguinte.
  function ecraAnterior(z, s) {
    var r = L.rondaAtual(s);
    var abertos = !!r && L.haVotosAbertos(s);
    var ver = !!r && (abertos || verAnterior === r.rid);
    secao(z.abrir, [!!r, ver, abertos], function () {
      if (!r) return null;
      if (abertos) return h('p', { class: 'aviso meio' }, t('votosAbertos'));
      return botao(ver ? t('fecharAnterior') : t('verAnterior') + ' (' + r.letra + ')', '', function () { verAnterior = ver ? null : r.rid; escolha = aCorrigir = null; desenhar(); }, { id: 'anterior' });
    });
    if (ver) tabelaRonda(z.tabela, s, r);
    else { z.tabela.textContent = ''; delete z.tabela.dataset.a; }
    // Uma votação aberta não pode ficar escondida por baixo do quadrado: sobe e mostra-se.
    var antes = z.vez && (abertos ? z.vez : z.fim);
    if (antes && z.tabela.nextSibling !== antes) { app.insertBefore(z.abrir, antes); app.insertBefore(z.tabela, antes); }
    var proposta = abertos && z.tabela.querySelector('.proposta');
    if (proposta && propostaVista !== proposta.getAttribute('data-proposta')) {
      propostaVista = proposta.getAttribute('data-proposta');
      proposta.scrollIntoView({ block: 'center' });
    }
  }

  function ecraRevisao(z) {
    var s = sala.s, r = L.rondaAtual(s);
    secao(z.cabeca, [r.rid], function () { return h('h2', { class: 'centro' }, t('respostas') + ' · ' + t('letra') + ' ' + r.letra); });
    tabelaRonda(z.tabela, s, r);
    secao(z.placar, [L.totais(s), s.ausentes, s.jog], function () { return h('section', { class: 'cartao' }, h('h2', {}, t('pontos')), placar(s)); });
    var abertos = L.haVotosAbertos(s);
    secao(z.fim, [sala.souMestre(), abertos], function () {
      if (!sala.souMestre()) return null;
      return [abertos && h('p', { class: 'aviso meio' }, t(sala.solo && !(r.corr || []).some(function (k) { return k.res === null; }) ? 'porDecidir' : 'votosAbertos')),
        botao(t('proxima'), 'principal enorme', function () { sala.acao({ k: 'proxima' }); }, { id: 'proxima', disabled: abertos }),
        botaoTerminar()];
    });
  }

  function ecraFim(z) {
    var s = sala.s, tot = L.totais(s);
    if (sala.solo) sala.registarRecorde();
    secao(z.placar, [tot, s.jog, sala.souMestre()], function () {
      var max = Math.max.apply(null, Object.keys(tot).map(function (k) { return tot[k]; }));
      var top = L.ativos(s).filter(function (j) { return tot[j.id] === max; }).map(nomeJ);
      return h('section', { class: 'cartao' }, h('h1', {}, t('fim')),
        h('h2', { class: 'centro' }, '🏆 ' + (top.length > 1 ? t('empate') : t('vencedor')) + ' ' + top.join(' & ')),
        placar(s),
        sala.solo && h('p', { class: 'espera', id: 'total' }, t('total') + ': ' + tot[pid] + ' · ' + t('recorde') + ': ' + sala.recorde()),
        sala.solo && tot[pid] > (sala.melhorAntes || 0) && tot[pid] >= sala.recorde() && h('h2', { class: 'centro' }, '⭐ ' + t('novoRecorde')),
        sala.souMestre() && botao(t('novoJogo'), 'principal enorme', function () { sala.acao({ k: 'novo' }); }, { id: 'novo' }));
    });
    ecraAnterior(z, s);
  }

  var ECRAS = {
    lobby: [ecraLobby, ['jogadores', 'config', 'nova', 'tempo', 'comecar']],
    sorteio: [ecraSorteio, ['vez', 'placar', 'abrir', 'tabela', 'fim']],
    ronda: [ecraRonda, ['cabeca', 'campos', 'pc', 'acoes']],
    revisao: [ecraRevisao, ['cabeca', 'tabela', 'placar', 'fim']],
    fim: [ecraFim, ['placar', 'abrir', 'tabela']]
  };
  var z = {};

  function mudarEcra(nome) {
    if (nome === ecraAtual) return false;
    ecraAtual = nome;
    app.textContent = '';
    delete app.dataset.a;
    window.scrollTo(0, 0);
    return true;
  }

  function desenhar() {
    document.documentElement.lang = lingua();
    desenharTopo();
    desenharAvisos();
    if (papel) {
      if (mudarEcra('papel')) z = zonas(['quadrado', 'relogio', 'saidas', 'opcoes']);
      ecraPapel(z);
      return;
    }
    if (!sala) { mudarEcra('inicio'); ecraInicio(); return; }

    var s = sala.s;
    var eu = s && jogador(s, pid);
    if (eu && eu.fora) { sairDaSala('tirado'); return; }
    if (!eu) {
      var espera = sala.agora() - desde;
      var falhou = sala.ligada && espera > 8000;
      mudarEcra('entrar');
      secao(app, ['entrar', falhou, !!s], function () {
        return h('div', { class: 'cartao' }, h('p', { class: 'espera' }, t(falhou ? (s ? 'naoEntrou' : 'naoEncontrada') : 'aEntrar')),
          botao(t('voltar'), '', function () { sairDaSala(); }));
      });
      return;
    }
    if (s.fase === 'recolha') {
      if (mudarEcra('recolha')) recolhaDesde = sala.agora();
      ecraRecolha();
      return;
    }
    var def = ECRAS[s.fase];
    if (mudarEcra(s.fase)) z = zonas(def[1]);
    def[0](z);
  }

  // ── Arranque ──
  ecra = window.Ecra.criarEcra(navigator, document, function (mostrar) { avisoEcra = mostrar; desenharAvisos(); });
  document.addEventListener('visibilitychange', function () {
    if (sala && document.visibilityState === 'visible') { sala.acordar(false); desenhar(); }
    else if (sala) sala.guardar();
  });
  window.addEventListener('pagehide', function () { if (sala) sala.guardar(); });
  window.addEventListener('online', function () { if (sala) sala.acordar(false); });
  window.addEventListener('offline', function () { if (sala) desenhar(); });
  setInterval(function () { if (sala) sala.tick(); if (sala || papel) desenhar(); }, 250);
  setInterval(guardarSessao, 60000);

  var sessao = armazem.get('sessao');
  var pedida = new URLSearchParams(location.search).get('sala');
  if (sessao && sessao.papel && !pedida) abrirPapel(true);
  else if (sessao && sessao.solo && !pedida && armazem.get('solo')) abrirSolo(true);
  else if (sessao && !sessao.solo && Date.now() - sessao.em < 12 * 3600000 && (!pedida || pedida === sessao.codigo)) abrirSala(sessao.codigo, sessao.nome, false, true);
  desenhar();

  // Guardar a app para abrir sem rede; uma versão nova avisa, sem interromper o jogo.
  if ('serviceWorker' in navigator) {
    var jaTinha = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (jaTinha) { novaVersao = true; desenharAvisos(); }
      jaTinha = true;
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
      if (!reg) return; // service workers bloqueados neste browser
      function procurar() {
        if (navigator.onLine === false || document.visibilityState !== 'visible') return;
        reg.update().then(null, function (e) { console.warn('sem atualização agora', e); });
        if (reg.active) reg.active.postMessage('garantir');
      }
      setInterval(function () { if (reg.waiting) reg.waiting.postMessage('ativar'); }, 2000);
      window.addEventListener('online', procurar);
      document.addEventListener('visibilitychange', procurar);
      navigator.serviceWorker.ready.then(procurar);
    }, mostrarErro);
  }
})();
