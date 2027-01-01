// Calcula a versão a partir dos ficheiros guardados e escreve-a no sw.js.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const raiz = path.join(__dirname, '..');
const sw = path.join(raiz, 'sw.js');

function calcular() {
  const texto = fs.readFileSync(sw, 'utf8');
  const lista = /const FICHEIROS = \[([\s\S]*?)\];/.exec(texto)[1].match(/'[^']+'/g)
    .map((s) => s.slice(1, -1)).filter((f) => f !== './');
  const h = crypto.createHash('sha256').update(texto.replace(/const VERSAO = '[^']*';/, ''));
  lista.forEach((f) => h.update(f).update(fs.readFileSync(path.join(raiz, f))));
  return { versao: 'stopc-' + h.digest('hex').slice(0, 10), lista, texto };
}

module.exports = calcular;
if (require.main === module) {
  const { versao, texto } = calcular();
  fs.writeFileSync(sw, texto.replace(/const VERSAO = '[^']*';/, `const VERSAO = '${versao}';`));
  console.log(versao);
}
