/* Prepara www/ para publicar: pone el script de actualizaciones en index.html (si falta)
   y escribe lienzo-build.json con la versión de este paquete.
   Uso: node tools/preparar-web.js --web 2026.1221.7 --native 29600000 --repo usuario/lienzo --commit abc123 */
const fs = require('fs'), path = require('path');
const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const www = 'www', f = path.join(www, 'index.html');
if (!fs.existsSync(path.join(www, 'lienzo-ota.js'))) { console.error('::error::Falta www/lienzo-ota.js'); process.exit(1); }
let h = fs.readFileSync(f, 'utf8');
if (!/lienzo-ota\.js/.test(h)) {
  const i = h.lastIndexOf('</body>');
  if (i < 0) { console.error('::error::index.html no tiene </body>'); process.exit(1); }
  h = h.slice(0, i) + '<script src="lienzo-ota.js"></script>\n' + h.slice(i);
  fs.writeFileSync(f, h);
  console.log('Script de actualizaciones agregado a index.html');
}
fs.writeFileSync(path.join(www, 'lienzo-build.json'), JSON.stringify({
  web: a.web, native: Number(a.native || 0), repo: a.repo, commit: (a.commit || '').slice(0, 7), built: new Date().toISOString()
}));
console.log('lienzo-build.json escrito (web ' + a.web + ')');
