package com.lienzo.app;

import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/* REGLA FIJA DEL PROYECTO: el APK SIEMPRE va en pantalla completa, en celular y tablet.
   No quitar al actualizar. */
/* Pantalla completa real (modo inmersivo): oculta la barra de estado (hora, batería)
   y la barra de navegación. Se pueden ver un momento deslizando desde el borde. */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GrabadoraPlugin.class);
        registerPlugin(ActualizadorNativoPlugin.class);
        registerPlugin(LienzoAudioPlugin.class);
        super.onCreate(savedInstanceState);
        Window w = getWindow();
        // Usar también la zona de la cámara (notch) en celulares que la tengan
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
        ocultarBarras();
    }

    @Override
    public void onResume() {
        super.onResume();
        ocultarBarras();
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration cfg) {
        super.onConfigurationChanged(cfg);
        ocultarBarras(); // al girar o cambiar el tamaño (tablets)
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // Al volver a la app, al cerrar el teclado o un menú, se vuelven a ocultar
        if (hasFocus) ocultarBarras();
    }

    private void ocultarBarras() {
        Window w = getWindow();
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
        if (c == null) return;
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public boolean dispatchKeyEvent(android.view.KeyEvent e) {
        int k = e.getKeyCode();
        if (k == android.view.KeyEvent.KEYCODE_VOLUME_UP || k == android.view.KeyEvent.KEYCODE_VOLUME_DOWN) {
            LienzoAudioPlugin.teclaVolumen = android.os.SystemClock.uptimeMillis();
        }
        return super.dispatchKeyEvent(e);
    }
}
