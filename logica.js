// Regras do jogo, sem ecrã nem rede (testadas em testes/logica.test.js).
(function (raiz) {
  'use strict';

  var ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  var DESLIGADAS = { pt: ['K', 'W', 'Y'], de: ['Q', 'X', 'Y'] };
  var FACEIS = { pt: 'ABCDEFGLMPRSTV'.split(''), de: 'ABDEFGHKLMRSTW'.split('') };
  var AUSENTE_MS = 30000;
  var STOP_MS = 10000;

  var CATS_BASE = [
    { id: 'cidade', pt: 'Cidade', de: 'Stadt' },
    { id: 'pais', pt: 'País', de: 'Land' },
    { id: 'nome', pt: 'Nome', de: 'Name' },
    { id: 'animal', pt: 'Animal', de: 'Tier' },
    { id: 'fruta', pt: 'Fruta', de: 'Frucht' },
    { id: 'objeto', pt: 'Objeto', de: 'Gegenstand' },
    { id: 'profissao', pt: 'Profissão', de: 'Beruf' },
    { id: 'cor', pt: 'Cor', de: 'Farbe' },
    { id: 'comida', pt: 'Comida', de: 'Essen' },
    { id: 'marca', pt: 'Marca', de: 'Marke' }
  ];

  var NIVEIS = {
    facil: { minutos: 3, cats: ['cidade', 'nome', 'animal', 'fruta'] },
    medio: { minutos: 2, cats: ['cidade', 'pais', 'nome', 'animal', 'fruta', 'objeto'] },
    dificil: { minutos: 1, cats: ['cidade', 'pais', 'nome', 'animal', 'fruta', 'objeto', 'profissao', 'marca'] }
  };

  function letrasDoNivel(nivel, lingua) {
    if (nivel === 'facil') return FACEIS[lingua].slice();
    if (nivel === 'dificil') return ABC.slice();
    return ABC.filter(function (l) { return DESLIGADAS[lingua].indexOf(l) === -1; });
  }

  function configDoNivel(nivel, lingua) {
    var n = NIVEIS[nivel];
    return {
      nivel: nivel,
      modo: 'min',
      minutos: n.minutos,
      letras: letrasDoNivel(nivel, lingua),
      cats: CATS_BASE.filter(function (c) { return n.cats.indexOf(c.id) !== -1; })
    };
  }

  // Ignora maiúsculas, acentos (Ä=A, Ö=O, Ü=U), espaços e pontuação.
  function normalizar(t) {
    return String(t || '').toLowerCase().replace(/ß/g, 'ss')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }

  function chaveVoto(pid, catId) { return pid + '|' + catId; }

  function ativos(s) { return s.jog.filter(function (j) { return !j.fora; }); }
  function presentes(s) {
    return ativos(s).filter(function (j) { return !j.saiu && s.ausentes.indexOf(j.id) === -1; });
  }

  // Pontos de uma ronda: { pid: { catId: {texto, pontos, motivo} } }
  function pontosRonda(s, r) {
    var jog = ativos(s);
    var res = {};
    jog.forEach(function (j) { res[j.id] = {}; });
    r.cats.forEach(function (c) {
      var contagem = Object.create(null);
      var linhas = jog.map(function (j) {
        var texto = String((r.resp[j.id] || {})[c.id] || '').trim();
        var n = normalizar(texto);
        var v = r.votos[chaveVoto(j.id, c.id)];
        var motivo = null;
        if (!n) motivo = 'vazia';
        else if (n.charAt(0) !== r.letra.toLowerCase()) motivo = 'letra';
        else if (v && v.res === false) motivo = 'recusada';
        if (!motivo) contagem[n] = (contagem[n] || 0) + 1;
        return { pid: j.id, texto: texto, n: n, motivo: motivo };
      });
      linhas.forEach(function (l) {
        var pontos = l.motivo ? 0 : (contagem[l.n] > 1 ? 5 : 10);
        // A mesma letra pela segunda vez (ou mais): a mesma resposta que esse jogador já deu
        // nessa categoria vale metade; resposta nova vale normal.
        var igual = !l.motivo && repeteResposta(s, r, l.pid, c.id, l.n);
        if (igual) pontos = pontos / 2;
        res[l.pid][c.id] = { texto: l.texto, pontos: pontos, motivo: l.motivo, repetida: igual };
      });
    });
    return res;
  }

  // O jogador já deu esta resposta (normalizada) nesta categoria numa ronda anterior com a mesma letra?
  function repeteResposta(s, r, pid, cat, n) {
    var i = s.rondas.indexOf(r);
    for (var k = 0; k < i; k++) {
      var a = s.rondas[k];
      if (a.letra !== r.letra) continue;
      if (normalizar(String((a.resp[pid] || {})[cat] || '')) === n) return true;
    }
    return false;
  }

  function totais(s) {
    var t = {};
    ativos(s).forEach(function (j) { t[j.id] = 0; });
    s.rondas.forEach(function (r) {
      // A ronda a decorrer só conta depois de acabar.
      if (s.fase === 'ronda' && s.ronda && r.rid === s.ronda.rid) return;
      var p = pontosRonda(s, r);
      Object.keys(p).forEach(function (pid) {
        Object.keys(p[pid]).forEach(function (c) { t[pid] += p[pid][c].pontos; });
      });
    });
    return t;
  }

  // Saem todas as letras antes de alguma repetir; depois começa outra volta.
  // Nunca a mesma letra duas rondas seguidas (se houver outra).
  function letrasLivres(s) {
    var n = {};
    s.usadas.forEach(function (l) { n[l] = (n[l] || 0) + 1; });
    var min = Math.min.apply(null, s.cfg.letras.map(function (l) { return n[l] || 0; }));
    var livres = s.cfg.letras.filter(function (l) { return (n[l] || 0) === min; });
    var ultima = s.usadas[s.usadas.length - 1];
    if (livres.length > 1 && livres.indexOf(ultima) !== -1) livres = livres.filter(function (l) { return l !== ultima; });
    return livres;
  }

  function proximaVez(s, atual) {
    var todos = ativos(s);
    var p = presentes(s);
    if (!p.length) return atual;
    var i = todos.findIndex(function (j) { return j.id === atual; });
    for (var k = 1; k <= todos.length; k++) {
      var c = todos[(i + k) % todos.length];
      if (p.indexOf(c) !== -1) return c.id;
    }
    return p[0].id;
  }

  function novoEstado(sala, pid, nome, lingua) {
    return {
      sala: sala, mandato: 1, rev: 1, mestre: pid, lingua: lingua,
      cfg: configDoNivel('medio', lingua),
      jog: [{ id: pid, nome: nome }],
      fase: 'lobby', vez: pid, ronda: null, rondas: [], usadas: [], ausentes: []
    };
  }

  function rondaAtual(s) { return s.rondas.length ? s.rondas[s.rondas.length - 1] : null; }

  function trocarId(s, velho, novo) {
    function chave(o) { if (o && o[velho] !== undefined) { o[novo] = o[velho]; delete o[velho]; } }
    s.jog.forEach(function (j) { if (j.id === velho) j.id = novo; });
    if (s.vez === velho) s.vez = novo;
    if (s.mestre === velho) s.mestre = novo;
    s.ausentes = s.ausentes.filter(function (x) { return x !== velho; });
    if (s.ronda) s.ronda.prontos = s.ronda.prontos.map(function (x) { return x === velho ? novo : x; });
    s.rondas.forEach(function (r) {
      chave(r.resp);
      Object.keys(r.votos).forEach(function (k) {
        var v = r.votos[k];
        chave(v.votos);
        var partes = k.split('|');
        if (partes[0] === velho) { r.votos[chaveVoto(novo, partes[1])] = v; delete r.votos[k]; }
      });
    });
  }

  function entrar(s, pid, nome) {
    var eu = s.jog.find(function (j) { return j.id === pid; });
    if (eu) {
      if (eu.fora || !eu.saiu) return false;
      delete eu.saiu;
      return true;
    }
    var igual = s.jog.find(function (j) { return !j.fora && normalizar(j.nome) === normalizar(nome); });
    if (igual) {
      // Mesmo nome de quem está ausente (ex.: abriu noutro browser): retoma o lugar e os pontos.
      if (igual.saiu || s.ausentes.indexOf(igual.id) !== -1) {
        trocarId(s, igual.id, pid);
        var j2 = s.jog.find(function (j) { return j.id === pid; });
        delete j2.saiu;
        return true;
      }
      return false;
    }
    if (ativos(s).length >= 8) return false;
    s.jog.push({ id: pid, nome: nome });
    return true;
  }

  function fecharRonda(s, ctx) {
    s.fase = 'recolha';
    ctx.fim = null;
  }

  // Quem ainda não mandou as respostas da ronda (quem carregou em Sair não conta).
  function emFalta(s) {
    var r = rondaAtual(s);
    return ativos(s).filter(function (j) { return !j.saiu && !r.resp[j.id]; });
  }

  // Aplica uma ação de um jogador (só quem manda na sala chama isto).
  // ctx: { agora, fim, acaso() }. Devolve true se o estado mudou.
  function aplicar(s, de, a, ctx) {
    var manda = de === s.mestre;
    if (a.k === 'entrar') return entrar(s, de, String(a.nome || '').trim().slice(0, 16) || '?');
    var eu = s.jog.find(function (j) { return j.id === de; });
    if (!eu || eu.fora) return false;
    var r = rondaAtual(s);

    switch (a.k) {
      case 'sair':
        eu.saiu = true;
        return true;
      case 'config':
        if (!manda || s.fase !== 'lobby') return false;
        if (a.lingua && a.lingua !== s.lingua) {
          s.lingua = a.lingua;
          s.cfg.letras = letrasDoNivel(s.cfg.nivel, a.lingua);
        }
        if (a.cfg) s.cfg = a.cfg;
        return true;
      case 'tirar':
        if (!manda || a.pid === s.mestre) return false;
        var alvo = s.jog.find(function (j) { return j.id === a.pid; });
        if (!alvo) return false;
        alvo.fora = true;
        if (s.vez === a.pid) s.vez = proximaVez(s, a.pid);
        return true;
      case 'comecar':
        if (!manda || s.fase !== 'lobby' || !s.cfg.cats.length || !s.cfg.letras.length) return false;
        s.fase = 'sorteio'; s.rondas = []; s.usadas = []; s.ronda = null;
        s.vez = presentes(s)[0] ? presentes(s)[0].id : s.mestre;
        s.aCorrer = false;
        return true;
      case 'correr':
        if (s.fase !== 'sorteio' || de !== s.vez || s.aCorrer || !letrasLivres(s).length) return false;
        s.aCorrer = true;
        return true;
      case 'parar':
        if (s.fase !== 'sorteio' || de !== s.vez || !s.aCorrer) return false;
        var livres = letrasLivres(s);
        var letra = livres[Math.floor(ctx.acaso() * livres.length)];
        var rid = 'r' + Math.floor(ctx.acaso() * 1e12).toString(36);
        var n = s.rondas.length + 1;
        s.usadas.push(letra);
        s.aCorrer = false;
        s.fase = 'ronda';
        s.ronda = { rid: rid, n: n, prontos: [], stopPor: null };
        s.rondas.push({ rid: rid, n: n, letra: letra, cats: s.cfg.cats.slice(), resp: {}, depois: {}, votos: {} });
        ctx.fim = s.cfg.modo === 'min' ? ctx.agora + s.cfg.minutos * 60000 : null;
        return true;
      case 'stop':
        if (s.fase !== 'ronda' || s.cfg.modo !== 'stop' || s.ronda.stopPor || a.rid !== s.ronda.rid) return false;
        s.ronda.stopPor = de;
        ctx.fim = ctx.agora + STOP_MS;
        return true;
      case 'pronto':
        if (s.fase !== 'ronda' || (s.cfg.modo !== 'off' && s.cfg.modo !== 'min') || a.rid !== s.ronda.rid) return false;
        var tem = s.ronda.prontos.indexOf(de) !== -1;
        if (tem === !!a.sim) return false;
        if (a.sim) s.ronda.prontos.push(de);
        else s.ronda.prontos.splice(s.ronda.prontos.indexOf(de), 1);
        return true;
      case 'respostas':
        // Só da última ronda, e até sair a letra seguinte.
        if (!r || r.rid !== a.rid || s.fase === 'ronda' || r.resp[de]) return false;
        var limpo = {};
        r.cats.forEach(function (c) { limpo[c.id] = String((a.r || {})[c.id] || '').slice(0, 40); });
        r.resp[de] = limpo;
        if (s.fase !== 'recolha') r.depois[de] = true; // chegaram depois de o jogo avançar
        return true;
      case 'avancar':
        if (!manda || s.fase !== 'recolha') return false;
        s.fase = 'revisao';
        return true;
      case 'contestar':
        if (s.fase !== 'revisao' || !r || a.rid !== r.rid) return false;
        var kc = chaveVoto(a.pid, a.cat);
        if (r.votos[kc] && r.votos[kc].res === null) return false;
        var v0 = { por: de, votos: {}, res: null };
        v0.votos[de] = false;
        r.votos[kc] = v0;
        resolverVotos(s);
        return true;
      case 'votar':
        if (s.fase !== 'revisao' || !r || a.rid !== r.rid) return false;
        var v = r.votos[chaveVoto(a.pid, a.cat)];
        if (!v || v.res !== null) return false;
        v.votos[de] = !!a.vale;
        resolverVotos(s);
        return true;
      case 'proxima':
        if (!manda || s.fase !== 'revisao' || haVotosAbertos(s)) return false;
        s.vez = proximaVez(s, s.vez);
        s.fase = 'sorteio'; s.aCorrer = false; s.ronda = null;
        return true;
      case 'terminar':
        if (!manda || (s.fase !== 'revisao' && s.fase !== 'sorteio')) return false;
        s.fase = 'fim'; s.aCorrer = false;
        return true;
      case 'novo':
        if (!manda || s.fase !== 'fim') return false;
        s.fase = 'lobby'; s.rondas = []; s.usadas = []; s.ronda = null;
        return true;
    }
    return false;
  }

  function haVotosAbertos(s) {
    var r = rondaAtual(s);
    return !!r && Object.keys(r.votos).some(function (k) { return r.votos[k].res === null; });
  }

  // Fecha uma votação só quando todos os presentes votaram igual.
  function resolverVotos(s) {
    var r = rondaAtual(s);
    var p = presentes(s);
    var mudou = false;
    if (!r || !p.length) return false;
    Object.keys(r.votos).forEach(function (k) {
      var v = r.votos[k];
      if (v.res !== null) return;
      var primeiro = v.votos[p[0].id];
      if (primeiro === undefined) return;
      if (p.every(function (j) { return v.votos[j.id] === primeiro; })) { v.res = primeiro; mudou = true; }
    });
    return mudou;
  }

  // Passagem do tempo e de quem saiu (só quem manda chama isto).
  function avancar(s, ctx) {
    var mudou = false;
    var p = presentes(s);
    if (s.fase === 'sorteio') {
      if (p.length && !p.some(function (j) { return j.id === s.vez; })) {
        s.vez = proximaVez(s, s.vez); s.aCorrer = false; mudou = true;
      }
    } else if (s.fase === 'ronda') {
      if (ctx.fim !== null && ctx.agora >= ctx.fim) { fecharRonda(s, ctx); mudou = true; }
      else if ((s.cfg.modo === 'off' || s.cfg.modo === 'min') && p.length && p.every(function (j) { return s.ronda.prontos.indexOf(j.id) !== -1; })) {
        fecharRonda(s, ctx); mudou = true;
      }
    } else if (s.fase === 'recolha') {
      if (!emFalta(s).length) { s.fase = 'revisao'; mudou = true; }
    } else if (s.fase === 'revisao') {
      if (resolverVotos(s)) mudou = true;
    }
    return mudou;
  }

  var api = {
    ABC: ABC, CATS_BASE: CATS_BASE, NIVEIS: NIVEIS, AUSENTE_MS: AUSENTE_MS,
    letrasDoNivel: letrasDoNivel, configDoNivel: configDoNivel, normalizar: normalizar,
    chaveVoto: chaveVoto, ativos: ativos, presentes: presentes, pontosRonda: pontosRonda,
    totais: totais, letrasLivres: letrasLivres, proximaVez: proximaVez, novoEstado: novoEstado,
    rondaAtual: rondaAtual, emFalta: emFalta, aplicar: aplicar, avancar: avancar, haVotosAbertos: haVotosAbertos
  };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Logica = api;
})(this);
