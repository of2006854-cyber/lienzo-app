/* Uso:  npm run configurar -- 1234567890-abc.apps.googleusercontent.com
   Escribe el ID de cliente en www/lienzo-config.js, prepara AndroidManifest.xml y sincroniza el proyecto. */
const fs = require('fs'), cp = require('child_process');
const id = (process.argv[2] || '').trim();
if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) {
  console.log('\nFalta el ID de cliente de Google (termina en .apps.googleusercontent.com).\nEjemplo:\n  npm run configurar -- 1234567890-abcdefg.apps.googleusercontent.com\n\nSi aún no lo tienes, sigue GUIA-DRIVE.md (paso 1).');
  process.exit(1);
}
const cfg = 'www/lienzo-config.js';
let t = fs.readFileSync(cfg, 'utf8');
t = t.replace(/clientId:"[^"]*"/, 'clientId:"' + id + '"');
fs.writeFileSync(cfg, t);

const man = 'android/app/src/main/AndroidManifest.xml';
if (!fs.existsSync(man)) { console.log('Primero ejecuta:  npx cap add android'); process.exit(1); }
let x = fs.readFileSync(man, 'utf8');
x = x.replace(/\s*<!-- LIENZO-OAUTH-START -->[\s\S]*?<!-- LIENZO-OAUTH-END -->/, '');
const rev = 'com.googleusercontent.apps.' + id.replace('.apps.googleusercontent.com', '');
const block = `
            <!-- LIENZO-OAUTH-START -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="${rev}" />
            </intent-filter>
            <!-- LIENZO-OAUTH-END -->
`;
x = x.replace('</activity>', block + '        </activity>');
fs.writeFileSync(man, x);
console.log('✔ ID de cliente guardado y AndroidManifest.xml preparado');
cp.execSync('npx cap sync android', { stdio: 'inherit' });
console.log('\n✔ Listo. Ahora abre Android Studio:  npm run abrir');
