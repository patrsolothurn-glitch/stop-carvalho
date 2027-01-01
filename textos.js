(function (raiz) {
  'use strict';
  var T = {
    pt: {
      titulo: 'Stop Carvalho', nome: 'O teu nome', criar: 'Criar sala', entrar: 'Entrar', numero: 'Número da sala',
      faltaNome: 'Escreve o teu nome.', faltaNumero: 'O número da sala tem 5 algarismos.',
      sala: 'Sala', sair: 'Sair', confirmarSair: 'Sair da sala?', partilhar: 'Partilhar link', copiado: 'Link copiado!',
      aEntrar: 'A entrar na sala…', naoEncontrada: 'Sala não encontrada. Confirma o número.',
      naoEntrou: 'Não entraste: o nome já está a ser usado ou a sala está cheia.', voltar: 'Voltar', tirado: 'Foste tirado da sala.',
      semRede: 'Sem rede', guardado: 'Podes continuar a escrever: fica guardado no telemóvel.', esperaDe: 'À espera de', avancarSem: 'Avançar sem', enviadasDepois: 'enviadas depois', contraPc: 'Jogar contra o computador', computador: 'Computador', eu: 'Eu', recorde: 'Recorde', novoRecorde: 'Novo recorde!', decide: 'Não está na lista. Decides tu:', porDecidir: 'Decide primeiro se as tuas respostas valem.', total: 'Total', confirmarSairSolo: 'Sair do jogo contra o computador?', pcJa: 'Computador já preencheu', novaVersao: 'Nova versão: toca para atualizar', semPc: 'O computador não joga nas categorias criadas por ti.', soLetras: 'Só sortear letras', anular: 'Anular a última', recomecar: 'Recomeçar', confirmarRecomecar: 'Apagar as letras já saídas?', saidas: 'Já saíram', nenhuma: 'Ainda nenhuma', cronometro: 'Cronómetro', semCronometro: 'Desligado', semMestre: 'À espera de quem manda na sala…', tuMandas: 'Tu mandas',
      avisoEcra: 'O ecrã pode apagar-se. Aumenta o tempo de bloqueio do ecrã nas definições.',
      erro: 'Erro', erroBiblioteca: 'Não foi possível carregar a ligação. Verifica a internet e recarrega a página.',
      erroGuardar: 'Este telemóvel não deixa guardar dados (modo privado?). Se recarregares, perdes o que escreveste.',
      jogadores: 'Jogadores', ausente: 'ausente', saiu: 'saiu', tirar: 'Tirar', confirmarTirar: 'Tirar da sala:',
      lingua: 'Língua', nivel: 'Nível', facil: 'Fácil', medio: 'Médio', dificil: 'Difícil',
      categorias: 'Categorias', novaCat: 'Nova categoria', juntar: 'Juntar', guardar: 'Guardar', cancelar: 'Cancelar',
      editar: 'Editar', apagar: 'Apagar', confirmarApagar: 'Apagar a categoria',
      tempo: 'Tempo', modoMin: 'Minutos', modoStop: 'STOP', modoOff: 'Desligado', sugerido: 'sugerido',
      explicaStop: 'Quem acabar primeiro carrega STOP. Os outros têm 10 segundos.',
      explicaOff: 'A ronda acaba quando todos carregarem “Acabei”.',
      letras: 'Letras', comecar: 'Começar', esperaComecar: 'À espera que o jogo comece…', escolhe: 'Escolhe pelo menos uma categoria e uma letra.',
      vezDe: 'É a vez de', tuaVez: 'É a tua vez!', sortear: 'Toca para sortear', parar: 'Toca para parar', semLetras: 'Já saíram todas as letras.',
      ronda: 'Ronda', letra: 'Letra', stop: 'STOP!', carregouStop: 'carregou STOP!', acabei: 'Acabei', continuar: 'Continuar a escrever',
      prontos: 'Já acabaram', recolher: 'A juntar as respostas…',
      respostas: 'Respostas', contestar: 'Contestar', saoIguais: 'São iguais', parecem: 'Parecem iguais?', ver: 'Escolher', tocaIguais: 'Toca nas respostas que são a mesma.', confirmar: 'Confirmar', corrigir: 'Corrigir pontos', desfazer: 'Desfazer', propostaDe: 'Proposta de', sim: 'Sim', nao: 'Não', retirar: 'Retirar proposta', cada: 'cada', junta: 'juntas', corrigida: 'corrigido', escolhida: 'Escolhida', escolherEsta: 'Escolher esta', verAnterior: 'Corrigir a ronda anterior', fecharAnterior: 'Fechar correções', vale: 'Vale', naoVale: 'Não vale', recusada: 'recusada', repetida: 'igual à outra vez (metade)', letraErrada: 'letra errada',
      semResposta: '—', aVotar: 'A votar: decide a maioria', resultado: 'Resultado', aprovada: 'Aprovada', rejeitada: 'Rejeitada', ficaIgual: 'fica como estava',
      proxima: 'Próxima ronda', terminar: 'Terminar jogo', confirmarTerminar: 'Terminar o jogo?', votosAbertos: 'Há votações por fechar.',
      pontos: 'Pontos', fim: 'Fim do jogo', vencedor: 'Ganhou', empate: 'Empate', novoJogo: 'Novo jogo'
    },
    de: {
      titulo: 'Stop Carvalho', nome: 'Dein Name', criar: 'Raum erstellen', entrar: 'Beitreten', numero: 'Raumnummer',
      faltaNome: 'Schreib deinen Namen.', faltaNumero: 'Die Raumnummer hat 5 Ziffern.',
      sala: 'Raum', sair: 'Verlassen', confirmarSair: 'Raum verlassen?', partilhar: 'Link teilen', copiado: 'Link kopiert!',
      aEntrar: 'Raum wird betreten…', naoEncontrada: 'Raum nicht gefunden. Prüfe die Nummer.',
      naoEntrou: 'Beitritt nicht möglich: Der Name ist schon vergeben oder der Raum ist voll.', voltar: 'Zurück', tirado: 'Du wurdest aus dem Raum entfernt.',
      semRede: 'Kein Netz', guardado: 'Du kannst weiterschreiben: Es wird auf dem Handy gespeichert.', esperaDe: 'Warten auf', avancarSem: 'Weiter ohne', enviadasDepois: 'nachgereicht', contraPc: 'Gegen den Computer', computador: 'Computer', eu: 'Ich', recorde: 'Rekord', novoRecorde: 'Neuer Rekord!', decide: 'Steht nicht in der Liste. Du entscheidest:', porDecidir: 'Entscheide zuerst, ob deine Antworten gelten.', total: 'Total', confirmarSairSolo: 'Spiel gegen den Computer verlassen?', pcJa: 'Computer hat schon ausgefüllt', novaVersao: 'Neue Version: zum Aktualisieren tippen', semPc: 'In deinen eigenen Kategorien spielt der Computer nicht mit.', soLetras: 'Nur Buchstaben ziehen', anular: 'Letzten zurücknehmen', recomecar: 'Neu anfangen', confirmarRecomecar: 'Gezogene Buchstaben löschen?', saidas: 'Schon gezogen', nenhuma: 'Noch keine', cronometro: 'Stoppuhr', semCronometro: 'Aus', semMestre: 'Warte auf die Spielleitung…', tuMandas: 'Du leitest',
      avisoEcra: 'Der Bildschirm kann ausgehen. Stelle die Bildschirmsperre länger ein.',
      erro: 'Fehler', erroBiblioteca: 'Die Verbindung konnte nicht geladen werden. Prüfe das Internet und lade die Seite neu.',
      erroGuardar: 'Dieses Handy kann nichts speichern (privater Modus?). Beim Neuladen geht dein Text verloren.',
      jogadores: 'Mitspieler', ausente: 'abwesend', saiu: 'gegangen', tirar: 'Entfernen', confirmarTirar: 'Aus dem Raum entfernen:',
      lingua: 'Sprache', nivel: 'Stufe', facil: 'Leicht', medio: 'Mittel', dificil: 'Schwer',
      categorias: 'Kategorien', novaCat: 'Neue Kategorie', juntar: 'Hinzufügen', guardar: 'Speichern', cancelar: 'Abbrechen',
      editar: 'Ändern', apagar: 'Löschen', confirmarApagar: 'Kategorie löschen:',
      tempo: 'Zeit', modoMin: 'Minuten', modoStop: 'STOP', modoOff: 'Aus', sugerido: 'empfohlen',
      explicaStop: 'Wer zuerst fertig ist, drückt STOP. Die anderen haben 10 Sekunden.',
      explicaOff: 'Die Runde endet, wenn alle auf „Fertig“ drücken.',
      letras: 'Buchstaben', comecar: 'Starten', esperaComecar: 'Warte auf den Start…', escolhe: 'Wähle mindestens eine Kategorie und einen Buchstaben.',
      vezDe: 'An der Reihe:', tuaVez: 'Du bist dran!', sortear: 'Tippe zum Losen', parar: 'Tippe zum Stoppen', semLetras: 'Alle Buchstaben sind gespielt.',
      ronda: 'Runde', letra: 'Buchstabe', stop: 'STOP!', carregouStop: 'hat STOP gedrückt!', acabei: 'Fertig', continuar: 'Weiterschreiben',
      prontos: 'Schon fertig', recolher: 'Antworten werden gesammelt…',
      respostas: 'Antworten', contestar: 'Anzweifeln', saoIguais: 'Gleich', parecem: 'Sehen gleich aus?', ver: 'Auswählen', tocaIguais: 'Tippe auf die Antworten, die gleich sind.', confirmar: 'Bestätigen', corrigir: 'Punkte korrigieren', desfazer: 'Rückgängig', propostaDe: 'Vorschlag von', sim: 'Ja', nao: 'Nein', retirar: 'Vorschlag zurückziehen', cada: 'je', junta: 'zusammengelegt', corrigida: 'korrigiert', escolhida: 'Ausgewählt', escolherEsta: 'Diese wählen', verAnterior: 'Letzte Runde korrigieren', fecharAnterior: 'Korrektur schließen', vale: 'Gilt', naoVale: 'Gilt nicht', recusada: 'abgelehnt', repetida: 'wie beim letzten Mal (halb)', letraErrada: 'falscher Buchstabe',
      semResposta: '—', aVotar: 'Abstimmung: die Mehrheit entscheidet', resultado: 'Ergebnis', aprovada: 'Angenommen', rejeitada: 'Abgelehnt', ficaIgual: 'bleibt wie vorher',
      proxima: 'Nächste Runde', terminar: 'Spiel beenden', confirmarTerminar: 'Spiel beenden?', votosAbertos: 'Es gibt noch offene Abstimmungen.',
      pontos: 'Punkte', fim: 'Spielende', vencedor: 'Gewonnen hat', empate: 'Unentschieden', novoJogo: 'Neues Spiel'
    }
  };
  if (typeof module !== 'undefined') module.exports = T; else raiz.TEXTOS = T;
})(this);
