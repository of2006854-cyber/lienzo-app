# Lienzo · actualizaciones automáticas (OTA)

Instalas Lienzo **una vez**. Desde ahí, cada cambio que subas a GitHub llega solo a tu tablet y a tu celular.

| | Parte web | Parte nativa |
|---|---|---|
| Qué es | `www/` (HTML, CSS, JS): interfaz, lápiz y dibujo, tarjetas, repaso, sincronización | `android/`, `package.json`, `capacitor.config.json`: plugins, permisos, lápiz nativo |
| Cómo llega | Se descarga y se aplica sola al abrir/volver a la app | La app avisa, descarga el APK y abre el instalador |
| Tu parte | Nada | Tocar **Instalar** y confirmar en Android |
| Tus datos | Intactos | Intactos (misma firma, se instala encima) |
| Si falla | Vuelve sola al paquete anterior | Android no instala un APK roto o mal firmado |

---

## Configuración (una sola vez, ~15 min)

### 1. Crear el repositorio
1. Entra a github.com (crea cuenta si no tienes) → **New repository**.
2. Nombre: `lienzo`. Visibilidad: **Public** (necesario para que la app descargue sin claves; aquí no hay nada secreto: tus notas están en tu Drive, no en el repo).
3. En el repo: **Add file → Upload files**. Arrastra **todo el contenido** de esta carpeta (incluida la carpeta `.github`). NO subas `LIENZO_KEYSTORE_B64.txt`.
   - Si GitHub dice que son demasiados archivos, sube en dos tandas (primero `android/`, luego el resto).
4. **Commit changes** (a la rama `main`).

### 2. Guardar tu llave de firma como secreto
Es la llave que ya firma tu app actual. Con ella, el APK nuevo se instala **encima** y no pierdes nada, y Drive sigue funcionando (su SHA-1 no cambia).
1. En el repo: **Settings → Secrets and variables → Actions → New repository secret**.
2. Nombre: `LIENZO_KEYSTORE_B64`.
3. Valor: abre `LIENZO_KEYSTORE_B64.txt`, copia todo el texto y pégalo.
4. Guarda. Luego borra ese .txt de tu computadora o guárdalo a salvo (es tu llave).

> Si algún día lo necesitas de nuevo, en Windows: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("lienzo.keystore"))`

### 3. Primera publicación
1. Pestaña **Actions → Publicar Lienzo**. Si no arrancó sola, **Run workflow**.
2. Espera ~8–12 min (la primera vez compila el APK). Debe quedar en verde.
3. Pestaña **Releases → "Lienzo · actualizaciones automáticas"** → descarga **Lienzo.apk** en tu tablet y celular.
4. Instálalo **encima** (no desinstales). Android pedirá permiso para instalar desde el navegador/archivos: acéptalo.

Listo. Abre Lienzo → ☰ → **Actualizaciones** para ver versiones y estado.

---

## Uso diario

**Cambio web** (casi todo): pides la función → recibes el `index.html` nuevo → en GitHub entra a `www/`, **Add file → Upload files**, sube `index.html` (reemplaza) → Commit. En ~2 min queda publicado. Al abrir (o volver a) Lienzo, se descarga y se aplica.

**Cambio nativo**: el asistente te dirá qué archivos de `android/`, `package.json` o `capacitor.config.json` cambiaron. Súbelos igual. GitHub compila un APK nuevo (~10 min). Lienzo te avisa → **Instalar** → confirmas. La primera vez Android te pide activar "Permitir desde esta fuente" para Lienzo.

Si el cambio nativo trae también mejoras web, la web espera a que instales el APK (así nunca queda una web que use algo que tu app aún no tiene).

## Cómo te cuida
- **Antes de publicar**, GitHub revisa que el HTML no tenga errores de sintaxis. Si los tiene, **no se publica nada** y verás una ❌ en Actions: tus apps siguen con la versión buena.
- **Sin internet**: se usa lo instalado, sin errores.
- **Paquete web que no arranca**: si en 20 s no confirma que cargó bien, la app vuelve sola al anterior y no lo vuelve a intentar.
- **Botones de rescate** en ☰ → Actualizaciones: *Volver a la versión web anterior* y *Restaurar versión web de fábrica* (la del APK).
- **Datos**: notas, tarjetas, imágenes y ajustes se quedan en el almacenamiento de la app, que no se toca al cambiar el paquete web ni al instalar el APK encima. Antes de aplicar, Lienzo guarda y empuja a Drive si está conectado. Mantén Drive conectado: es tu respaldo real.

## Reglas para quien programe (tú o Claude/ChatGPT)
1. **Compatibilidad de datos hacia atrás.** Una versión nueva puede leer datos viejos, y si se revierte, la vieja debe poder leer lo que dejó la nueva (agregar campos sí, renombrar/borrar no).
2. Mantener `www/lienzo-ota.js` y `www/lienzo-build.json` (los pone el flujo). El flujo agrega solo la línea `<script src="lienzo-ota.js">` si el HTML nuevo no la trae.
3. El HTML debe seguir trayendo adentro la configuración de Drive (`LIENZO_CONFIG`).
4. No cambiar `appId` (`com.lienzo.app`) ni la llave de firma, o el APK ya no se instalará encima.
5. No subir `lienzo.keystore` al repo (está en `.gitignore`).

## Si algo falla
- ❌ en Actions: abre el paso en rojo y mándale la captura/texto a Claude.
- "Falta el secreto LIENZO_KEYSTORE_B64": repite el paso 2.
- "App no instalada": suele ser firma distinta. No desinstales; mándame el error.
- Al instalar, Play Protect puede decir "App no reconocida": **Instalar de todos modos** (es tu propia app).
