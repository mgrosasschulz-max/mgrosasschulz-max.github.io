package io.github.mgrosasschulz_max.munin;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/**
 * Dictado dentro de Rumbo con el reconocedor de voz del teléfono, sin la ventana de Google.
 * Todo llega a la app por el evento "voz": { id, tipo: listo | habla | parcial | final | error, texto, codigo }.
 * El id lo pone la app en cada escucha, así los avisos de una escucha vieja se pueden ignorar.
 */
@CapacitorPlugin(name = "RumboVoz", permissions = { @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }) })
public class RumboVozPlugin extends Plugin {

    /** Código propio: se cortó porque Rumbo pasó a segundo plano. Los demás son los de SpeechRecognizer. */
    private static final int PAUSA = 99;

    private SpeechRecognizer rec;
    private int actual = -1; // id de la escucha en curso; -1 si no hay ninguna

    @PluginMethod
    public void estado(PluginCall call) {
        JSObject r = new JSObject();
        r.put("disponible", SpeechRecognizer.isRecognitionAvailable(getContext()));
        r.put("permiso", getPermissionState("mic") == PermissionState.GRANTED);
        call.resolve(r);
    }

    @PluginMethod
    public void pedir(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) { estado(call); return; }
        requestPermissionForAlias("mic", call, "permCb");
    }

    @PermissionCallback
    private void permCb(PluginCall call) { estado(call); }

    @PluginMethod
    public void escuchar(PluginCall call) {
        final int id = call.getInt("id", 0);
        final String idioma = call.getString("idioma", "");
        getActivity().runOnUiThread(() -> {
            try {
                soltar();
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                if (idioma != null && !idioma.isEmpty()) i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, idioma);
                i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
                i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                // Pausa que tolera antes de cortar. Algunos teléfonos lo ignoran; por eso la app además sigue escuchando.
                i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L);
                i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L);
                rec = SpeechRecognizer.createSpeechRecognizer(getContext());
                rec.setRecognitionListener(new Oyente(id));
                actual = id;
                rec.startListening(i);
                call.resolve();
            } catch (Exception e) {
                soltar();
                call.reject(e.getMessage() == null ? "voz" : e.getMessage());
            }
        });
    }

    /** Termina de escuchar y espera el resultado de lo ya dicho. */
    @PluginMethod
    public void parar(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try { if (rec != null) rec.stopListening(); } catch (Exception ignored) {}
            call.resolve();
        });
    }

    /** Corta y descarta. */
    @PluginMethod
    public void cancelar(PluginCall call) {
        getActivity().runOnUiThread(() -> { soltar(); call.resolve(); });
    }

    @Override
    protected void handleOnPause() {
        if (actual < 0) return;
        int id = actual;
        soltar();
        emitir(id, "error", "", PAUSA);
    }

    @Override
    protected void handleOnDestroy() { soltar(); }

    private void soltar() {
        actual = -1;
        if (rec == null) return;
        try { rec.cancel(); } catch (Exception ignored) {}
        try { rec.destroy(); } catch (Exception ignored) {}
        rec = null;
    }

    private void emitir(int id, String tipo, String texto, int codigo) {
        JSObject o = new JSObject();
        o.put("id", id);
        o.put("tipo", tipo);
        o.put("texto", texto);
        o.put("codigo", codigo);
        notifyListeners("voz", o);
    }

    private static String primero(Bundle b) {
        ArrayList<String> l = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return l == null || l.isEmpty() || l.get(0) == null ? "" : l.get(0);
    }

    private class Oyente implements RecognitionListener {
        private final int id;
        Oyente(int id) { this.id = id; }
        private void aviso(String tipo, String texto, int codigo) { if (id == actual) emitir(id, tipo, texto, codigo); }
        @Override public void onReadyForSpeech(Bundle p) { aviso("listo", "", 0); }
        @Override public void onBeginningOfSpeech() { aviso("habla", "", 0); }
        @Override public void onRmsChanged(float v) {}
        @Override public void onBufferReceived(byte[] b) {}
        @Override public void onEndOfSpeech() {}
        @Override public void onPartialResults(Bundle b) { String t = primero(b); if (!t.isEmpty()) aviso("parcial", t, 0); }
        @Override public void onResults(Bundle b) { aviso("final", primero(b), 0); }
        @Override public void onError(int e) { aviso("error", "", e); }
        @Override public void onEvent(int t, Bundle p) {}
    }
}
