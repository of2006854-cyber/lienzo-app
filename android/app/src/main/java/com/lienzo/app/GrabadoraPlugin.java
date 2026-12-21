package com.lienzo.app;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/* Abre la grabadora del teléfono y devuelve la grabación a la app */
@CapacitorPlugin(name = "Grabadora")
public class GrabadoraPlugin extends Plugin {

    @PluginMethod
    public void grabar(PluginCall call) {
        try {
            startActivityForResult(call, new Intent(MediaStore.Audio.Media.RECORD_SOUND_ACTION), "listo");
        } catch (Exception e) {
            call.reject("No hay grabadora");
        }
    }

    @ActivityCallback
    private void listo(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject out = new JSObject();
        Intent data = result.getData();
        Uri uri = data == null ? null : data.getData();
        if (uri != null) {
            try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) bytes.write(buf, 0, n);
                out.put("data", Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP));
                out.put("tipo", getContext().getContentResolver().getType(uri));
                try (Cursor c = getContext().getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                    if (c != null && c.moveToFirst()) out.put("nombre", c.getString(0));
                }
            } catch (Exception e) {
                out.remove("data");
            }
        }
        call.resolve(out);
    }
}
