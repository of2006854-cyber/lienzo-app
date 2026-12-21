package com.lienzo.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/* Actualización de la parte nativa: descarga el APK nuevo (publicado en GitHub) y abre el
   instalador de Android. Android obliga a que el usuario confirme la instalación.
   El APK nuevo va firmado con la MISMA llave, así que se instala encima y conserva los datos. */
@CapacitorPlugin(name = "ActualizadorNativo")
public class ActualizadorNativoPlugin extends Plugin {

    private volatile boolean ocupado = false;

    @Override
    public void load() {
        // Borra el APK que quedó de una instalación anterior
        try {
            File f = new File(new File(getContext().getCacheDir(), "updates"), "Lienzo.apk");
            if (f.exists()) f.delete();
        } catch (Exception ignored) { }
    }

    /* ¿Tiene Lienzo permiso para instalar aplicaciones? */
    @PluginMethod
    public void estado(PluginCall call) {
        JSObject o = new JSObject();
        boolean ok = Build.VERSION.SDK_INT < 26
                || getContext().getPackageManager().canRequestPackageInstalls();
        o.put("puedeInstalar", ok);
        call.resolve(o);
    }

    /* Abre los ajustes de Android donde se activa "Permitir desde esta fuente" */
    @PluginMethod
    public void abrirPermiso(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudieron abrir los ajustes");
        }
    }

    @PluginMethod
    public void descargarEInstalar(final PluginCall call) {
        final String url = call.getString("url");
        final String sha = call.getString("sha256");
        if (url == null || !url.startsWith("https://")) {
            call.reject("Dirección de descarga no válida");
            return;
        }
        if (ocupado) {
            call.reject("Ya se está descargando");
            return;
        }
        ocupado = true;
        new Thread(new Runnable() {
            @Override
            public void run() {
                HttpURLConnection c = null;
                try {
                    File dir = new File(getContext().getCacheDir(), "updates");
                    if (!dir.exists()) dir.mkdirs();
                    File out = new File(dir, "Lienzo.apk");
                    if (out.exists()) out.delete();

                    c = (HttpURLConnection) new URL(url).openConnection();
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(30000);
                    c.setInstanceFollowRedirects(true);
                    int code = c.getResponseCode();
                    if (code != 200) throw new Exception("Error HTTP " + code);

                    long total = c.getContentLengthLong();
                    MessageDigest md = MessageDigest.getInstance("SHA-256");
                    long hecho = 0;
                    int ultimo = -1;
                    byte[] buf = new byte[65536];
                    try (InputStream in = c.getInputStream();
                         FileOutputStream fos = new FileOutputStream(out)) {
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            fos.write(buf, 0, n);
                            md.update(buf, 0, n);
                            hecho += n;
                            if (total > 0) {
                                int pct = (int) (hecho * 100 / total);
                                if (pct != ultimo) {
                                    ultimo = pct;
                                    JSObject p = new JSObject();
                                    p.put("pct", pct);
                                    notifyListeners("progreso", p);
                                }
                            }
                        }
                    }

                    if (sha != null && sha.length() > 0) {
                        StringBuilder sb = new StringBuilder();
                        for (byte b : md.digest()) sb.append(String.format("%02x", b));
                        if (!sb.toString().equalsIgnoreCase(sha.trim())) {
                            out.delete();
                            throw new Exception("El archivo descargado no coincide (SHA-256)");
                        }
                    }

                    Uri uri = FileProvider.getUriForFile(getContext(),
                            getContext().getPackageName() + ".fileprovider", out);
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uri, "application/vnd.android.package-archive");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(i);

                    JSObject r = new JSObject();
                    r.put("instalando", true);
                    call.resolve(r);
                } catch (Exception e) {
                    call.reject(e.getMessage() == null ? "No se pudo descargar" : e.getMessage());
                } finally {
                    ocupado = false;
                    if (c != null) c.disconnect();
                }
            }
        }).start();
    }
}
