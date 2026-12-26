package com.lienzo.app;

import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.view.KeyEvent;
import android.view.WindowManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/* Repaso con audífonos: lee la tarjeta en voz alta y recibe los toques como botones multimedia. */
@CapacitorPlugin(name = "LienzoAudio")
public class LienzoAudioPlugin extends Plugin {

    private final Handler h = new Handler(Looper.getMainLooper());
    private TextToSpeech tts;
    private boolean ttsListo = false;
    private String pendiente;
    private String voz = "";
    private MediaSession sesion;
    private AudioTrack silencio;
    private int volBase;
    /* momento del último botón de volumen del CELULAR (lo anota MainActivity) */
    static volatile long teclaVolumen = 0;

    /* "Subir volumen" del auricular: se detecta el cambio y se devuelve el volumen a como estaba */
    private final Runnable vigilarVolumen = new Runnable() {
        @Override
        public void run() {
            if (sesion == null) return;
            AudioManager am = audio();
            int v = am.getStreamVolume(AudioManager.STREAM_MUSIC);
            if (v > volBase && android.os.SystemClock.uptimeMillis() - teclaVolumen > 1200) {
                am.setStreamVolume(AudioManager.STREAM_MUSIC, volBase, 0);
                avisar("volup");
            } else {
                /* cambio hecho con el celular: se respeta (dejando un paso libre para el auricular) */
                int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                if (v >= max && android.os.SystemClock.uptimeMillis() - teclaVolumen > 1200) {
                    v = max - 1;
                    am.setStreamVolume(AudioManager.STREAM_MUSIC, v, 0);
                }
                volBase = v;
            }
            h.postDelayed(this, 200);
        }
    };

    private AudioManager audio() {
        return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    private void avisar(String boton) {
        JSObject o = new JSObject();
        o.put("b", boton);
        notifyListeners("boton", o);
    }

    @PluginMethod
    public void start(PluginCall call) {
        h.post(() -> {
            try {
                iniciar();
                call.resolve();
            } catch (Exception e) {
                detener();
                call.reject("No se pudo iniciar el audio: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        h.post(() -> {
            detener();
            call.resolve();
        });
    }

    @PluginMethod
    public void speak(PluginCall call) {
        final String texto = call.getString("text", "");
        final String elegida = call.getString("voz", "");
        h.post(() -> {
            android.content.SharedPreferences pref = getContext().getSharedPreferences("lienzo_audio", Context.MODE_PRIVATE);
            if (!elegida.isEmpty()) pref.edit().putString("voz", elegida).apply();
            voz = pref.getString("voz", "");
            if (ttsListo) hablar(texto);
            else pendiente = texto;
            call.resolve();
        });
    }

    /* Voces en español instaladas; las que usan internet se marcan con "red" */
    @PluginMethod
    public void voices(PluginCall call) {
        h.post(() -> {
            List<String> nombres = new ArrayList<>();
            try {
                if (ttsListo) {
                    for (android.speech.tts.Voice v : tts.getVoices()) {
                        if (!"es".equals(v.getLocale().getLanguage())) continue;
                        if (v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                        nombres.add(v.getName());
                    }
                }
            } catch (Exception e) {
                /* lista vacía */
            }
            Collections.sort(nombres);
            JSArray a = new JSArray();
            for (String n : nombres) a.put(n);
            JSObject o = new JSObject();
            o.put("voces", a);
            call.resolve(o);
        });
    }

    private void hablar(String texto) {
        if (tts == null || texto == null) return;
                try {
            if (voz != null && !voz.isEmpty()) {
                for (android.speech.tts.Voice v : tts.getVoices()) {
                    if (v.getName().equals(voz)) { tts.setVoice(v); break; }
                }
            }
        } catch (Exception e) {
            /* se queda con la voz actual */
        }
        /* Lee frase por frase, con pausas y un tono distinto para títulos, preguntas y exclamaciones */
        tts.stop();
        int i = 0;
        for (String linea : texto.split("\n")) {
            boolean titulo = linea.startsWith("\u0001");
            String[] frases = linea.replace("\u0001", "").trim().split("(?<=[.!?…;:])\\s+");
            for (int k = 0; k < frases.length; k++) {
                String f = frases[k];
                if (f.isEmpty()) continue;
                if (f.length() > 3900) f = f.substring(0, 3900);
                float tono = 1.0f, ritmo = 0.96f;
                if (titulo) { tono = 0.95f; ritmo = 0.88f; }
                else if (f.endsWith("?")) tono = 1.08f;
                else if (f.endsWith("!")) { tono = 1.12f; ritmo = 1.03f; }
                tts.setPitch(tono);
                tts.setSpeechRate(ritmo);
                tts.speak(f, TextToSpeech.QUEUE_ADD, null, "lienzo" + (i++));
                long pausa = k < frases.length - 1 ? 220 : (titulo ? 650 : 420);
                tts.playSilentUtterance(pausa, TextToSpeech.QUEUE_ADD, "pausa" + (i++));
            }
        }
    }

    private void iniciar() {
        if (sesion != null) return;

        tts = new TextToSpeech(getContext(), estado -> {
            if (estado != TextToSpeech.SUCCESS || tts == null) return;
            tts.setLanguage(new Locale("es", "US"));
            ttsListo = true;
            if (pendiente != null) hablar(pendiente);
            pendiente = null;
        });

        sesion = new MediaSession(getContext(), "LienzoRepaso");
        sesion.setCallback(new MediaSession.Callback() {
            @Override
            public boolean onMediaButtonEvent(Intent intent) {
                KeyEvent k = intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                if (k == null) return false;
                if (k.getAction() != KeyEvent.ACTION_DOWN || k.getRepeatCount() > 0) return true;
                switch (k.getKeyCode()) {
                    case KeyEvent.KEYCODE_MEDIA_PLAY:
                    case KeyEvent.KEYCODE_MEDIA_PAUSE:
                    case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                    case KeyEvent.KEYCODE_HEADSETHOOK:
                        avisar("play");
                        return true;
                    case KeyEvent.KEYCODE_MEDIA_NEXT:
                        avisar("next");
                        return true;
                    case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
                        avisar("prev");
                        return true;
                    default:
                        return false;
                }
            }

            @Override public void onPlay() { avisar("play"); }
            @Override public void onPause() { avisar("play"); }
            @Override public void onSkipToNext() { avisar("next"); }
            @Override public void onSkipToPrevious() { avisar("prev"); }
        });
        sesion.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_SKIP_TO_NEXT
                | PlaybackState.ACTION_SKIP_TO_PREVIOUS)
            .setState(PlaybackState.STATE_PLAYING, 0, 1f)
            .build());
        sesion.setActive(true);

        /* Android envía los botones a la app que está reproduciendo: se reproduce silencio */
        short[] muestras = new short[8000];
        silencio = new AudioTrack(
            new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build(),
            new AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(8000)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build(),
            muestras.length * 2, AudioTrack.MODE_STATIC, AudioManager.AUDIO_SESSION_ID_GENERATE);
        silencio.write(muestras, 0, muestras.length);
        silencio.setLoopPoints(0, muestras.length, -1);
        silencio.play();

        AudioManager am = audio();
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        volBase = am.getStreamVolume(AudioManager.STREAM_MUSIC);
        if (volBase >= max) {
            volBase = max - 1;
            am.setStreamVolume(AudioManager.STREAM_MUSIC, volBase, 0);
        }
        h.postDelayed(vigilarVolumen, 200);
        getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private void detener() {
        h.removeCallbacks(vigilarVolumen);
        if (silencio != null) { silencio.release(); silencio = null; }
        if (sesion != null) { sesion.setActive(false); sesion.release(); sesion = null; }
        if (tts != null) { tts.stop(); tts.shutdown(); tts = null; }
        ttsListo = false;
        pendiente = null;
        if (getActivity() != null) {
            getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    }

    @Override
    protected void handleOnDestroy() {
        detener();
    }
}
