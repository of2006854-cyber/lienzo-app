/* Antes de publicar: revisa que el HTML no esté roto (errores de sintaxis en sus scripts).
   Si falla, GitHub Actions se detiene y NADA se publica, así tus apps nunca reciben una versión rota. */
const fs = require('fs'), vm = require('vm');
const f = process.argv[2] || 'www/index.html';
const fail = m => { console.error('::error::' + m); process.exit(1); };
if (!fs.existsSync(f)) fail('No existe ' + f);
const h = fs.readFileSync(f, 'utf8');
if (h.length < 200000) fail('index.html es demasiado pequeño (' + h.length + ' bytes): ¿se subió completo?');
if (!/<\/body>\s*(<\/html>)?\s*$/i.test(h)) fail('index.html no termina con </body></html>: parece cortado.');
if (!/drive-sync-js/.test(h)) console.log('::warning::index.html no trae el bloque de sincronización con Drive (drive-sync-js).');
if (!/659020734023-k4ha3ncsmlav99kn1sao945olrq7fal6/.test(h)) console.log('::warning::index.html no trae el ID de cliente de Google Drive.');

const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let m, n = 0, bad = 0;
while ((m = re.exec(h))) {
  const attrs = m[1], t = /type\s*=\s*["']?([^"'\s>]+)/i.exec(attrs);
  if (t && !/^(text\/javascript|application\/javascript|module)$/i.test(t[1])) continue; // datos, no código
  if (/\bsrc\s*=/.test(attrs) && !m[2].trim()) continue;
  const line = h.slice(0, m.index).split('\n').length;
  try { new vm.Script(m[2], { filename: 'index.html' }); n++; }
  catch (e) { bad++; console.error('::error file=www/index.html,line=' + (line + parseInt((e.stack.match(/index\.html:(\d+)/) || [0, 1])[1], 10) - 1) + '::' + e.message); }
}
if (bad) fail(bad + ' script(s) con errores de sintaxis. No se publica.');
console.log('OK: ' + n + ' scripts revisados, sin errores de sintaxis.');
