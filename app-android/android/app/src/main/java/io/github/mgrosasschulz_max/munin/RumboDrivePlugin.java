package io.github.mgrosasschulz_max.munin;

import android.app.Activity;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;

/**
 * Pide a Google el permiso para la carpeta privada de Rumbo en Drive y devuelve la credencial temporal.
 * Rumbo no ve otros archivos ni la contraseña de la cuenta. La lectura y escritura se hacen en sync.js.
 */
@CapacitorPlugin(name = "RumboDrive")
public class RumboDrivePlugin extends Plugin {

    private static final String PERMISO = "https://www.googleapis.com/auth/drive.appdata";
    private ActivityResultLauncher<IntentSenderRequest> pantalla;
    private PluginCall espera;

    @Override
    public void load() {
        pantalla = bridge.registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), res -> {
            PluginCall call = espera;
            espera = null;
            if (call == null) return;
            if (res.getResultCode() != Activity.RESULT_OK || res.getData() == null) { responder(call, null); return; }
            try {
                responder(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(res.getData()).getAccessToken());
            } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }

    private void responder(PluginCall call, String token) {
        JSObject r = new JSObject();
        if (token != null) r.put("token", token);
        call.resolve(r);
    }

    @PluginMethod
    public void token(PluginCall call) {
        boolean pedir = Boolean.TRUE.equals(call.getBoolean("pedir", false));
        AuthorizationRequest req = AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope(PERMISO))).build();
        Identity.getAuthorizationClient(getActivity()).authorize(req)
            .addOnSuccessListener((AuthorizationResult r) -> {
                if (!r.hasResolution()) { responder(call, r.getAccessToken()); return; }
                if (!pedir || r.getPendingIntent() == null) { responder(call, null); return; }
                if (espera != null) responder(espera, null);
                espera = call;
                try {
                    pantalla.launch(new IntentSenderRequest.Builder(r.getPendingIntent().getIntentSender()).build());
                } catch (Exception e) { espera = null; call.reject(String.valueOf(e.getMessage())); }
            })
            .addOnFailureListener(e -> call.reject(String.valueOf(e.getMessage())));
    }

    // Google rechazó la credencial: se descarta para que la próxima vez entregue una nueva.
    @PluginMethod
    public void olvidar(PluginCall call) {
        String t = call.getString("token", "");
        if (t == null || t.isEmpty()) { call.resolve(); return; }
        Identity.getAuthorizationClient(getActivity()).clearToken(ClearTokenRequest.builder().setToken(t).build())
            .addOnCompleteListener(x -> call.resolve());
    }
}
