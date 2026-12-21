# Lienzo infinito · APK con sincronización en Google Drive

La app sincroniza **notas, tarjetas didácticas (con su progreso), exámenes (con dónde te quedaste) y diapositivas** con tu Google Drive, en todos tus dispositivos. Los datos viven en una carpeta oculta de tu Drive que solo esta app ve (no toca el resto de tu Drive).

Lo único que Google exige y que nadie puede hacer por ti es **crear una credencial gratuita (ID de cliente)** para tu app. Se hace **una sola vez** (≈5 minutos). Después, en la app solo escribes tu correo.

---

## Paso 1 · Crear el ID de cliente de Google (una sola vez)

1. Entra a https://console.cloud.google.com con tu cuenta de Google y crea un proyecto (nombre: `Lienzo`).
2. Menú **APIs y servicios → Biblioteca** → busca **Google Drive API** → **Habilitar**.
3. **APIs y servicios → Pantalla de consentimiento de OAuth** (o "Google Auth platform"):
   - Tipo de usuario: **Externo**. Nombre de la app: `Lienzo infinito`. Tu correo como contacto.
   - En **Acceso a los datos / Scopes** agrega solo: `.../auth/drive.appdata`
   - **Importante:** pulsa **Publicar aplicación** (estado "En producción"). Si la dejas en "Prueba", Google cierra tu sesión cada 7 días. Con este permiso no necesita verificación.
4. **Credenciales → Crear credenciales → ID de cliente de OAuth**:
   - Tipo de aplicación: **Android**
   - Nombre del paquete: `com.lienzo.app`
   - Huella SHA-1: en la carpeta del proyecto ejecuta (después del paso 2):
     - Windows: `cd android` y luego `gradlew signingReport`
     - Mac/Linux: `cd android && ./gradlew signingReport`
     
     Copia la línea **SHA1** de la variante `debug`.
   - Despliega **Configuración avanzada** y activa **"Habilitar esquema de URI personalizado"** (Enable custom URI scheme). **Sin esto Google rechaza el inicio de sesión.**
   - Crear. Copia el **ID de cliente** (termina en `.apps.googleusercontent.com`).

## Paso 2 · Preparar el proyecto (necesitas Node 20 o más nuevo)

```bash
npm install
npm run configurar -- 1234567890-abcdefg.apps.googleusercontent.com
```
(pon tu ID de cliente real). Esto lo guarda en la app, prepara `AndroidManifest.xml` y sincroniza Android.

## Paso 3 · Generar el APK

```bash
npm run abrir
```
Se abre Android Studio. Espera a que termine "Gradle sync" y elige **Build → Build App Bundle(s) / APK(s) → Build APK(s)**. El APK queda en `android/app/build/outputs/apk/debug/`.

> Si en el paso 1 aún no tenías la huella SHA-1, haz primero el paso 2, saca la SHA-1 y vuelve al paso 1.4. Si compilas el APK en **otra computadora**, la SHA-1 cambia: agrega esa otra SHA-1 en una segunda credencial Android.

## Paso 4 · Usarla

En la app: menú de notas (☰) → botón **Conectar Drive** → escribe **tu correo de Google** → Google te pide permiso una vez → listo. En tu otro dispositivo haz lo mismo con el mismo correo.

- Sube ~4 s después de un cambio (15 s mientras estudias) y revisa Drive cada 15 s; al abrir la app sincroniza al instante.
- Si editas lo mismo en dos aparatos se **fusiona**: se conservan tarjetas nuevas de ambos, el repaso más reciente de cada tarjeta, el historial de los dos y todos los exámenes. Una nota editada en ambos lados guarda la otra versión como «(otro dispositivo)».
- Con el panel de Tarjetas/Examen abierto no se te cambia nada de golpe: lo que llegó de otro aparato se aplica al cerrarlo.
- Borrar un mazo en un aparato lo borra en los demás. Si Drive se vaciara por otro motivo, **no** se borra nada local: se vuelve a subir.

## Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| Google dice "custom URI scheme is not enabled" | Activa "Habilitar esquema de URI personalizado" en la credencial Android (paso 1.4). |
| `invalid_request` / `redirect_uri` | Abre `www/lienzo-config.js` y agrega `redirect:"client"` dentro de `LIENZO_CONFIG`; luego `npm run sync`. |
| "Error 400: invalid_request … SHA-1" o app no autorizada | La SHA-1 no coincide: usa la del equipo que compila el APK. |
| Pide reconectar cada semana | La pantalla de consentimiento sigue en "Prueba": publícala (paso 1.3). |
| "Drive: sin permiso o sin espacio" | Tu Google Drive está lleno. |
| Cambiaste el ID de cliente | Vuelve a ejecutar `npm run configurar -- NUEVO_ID`. |

Nota de privacidad: los datos viajan por HTTPS a tu propio Drive y no pasan por ningún servidor mío ni de terceros. Quien tenga acceso a tu cuenta de Google tendría acceso a esa carpeta oculta.
