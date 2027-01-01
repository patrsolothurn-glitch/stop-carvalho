# Stop Carvalho

O jogo do Stop em PT e DE. Sem contas e sem tabelas.

- **Em grupo:** sala com número, só Supabase Realtime (Broadcast e Presence) com a publishable key.
- **Contra o computador:** uma pessoa, totalmente sem rede.
- **Só sortear letras:** para jogar no papel, sem rede.

Depois da primeira visita com rede, a app abre sem rede (service worker).

## Alterar

Depois de mudar qualquer ficheiro da app, correr `node testes/versao.js` (um teste falha se ficar esquecido):
é isto que faz os telemóveis receberem a versão nova.

## Testes

```
node --test testes/*.test.js   # regras, sala, correções (3 e 4 jogadores), computador, sorteio
node testes/navegador.js       # 4 telemóveis em Chromium, Realtime simulado
node testes/offline.js         # service worker a sério, sem servidor
```

Os dois últimos precisam do Playwright com Chromium. Nenhum teste liga ao Supabase.

Fontes Lilita One e Nunito: SIL OFL (`fontes/`). Biblioteca `vendor/supabase.js`
(@supabase/supabase-js 2.116.0): MIT.
