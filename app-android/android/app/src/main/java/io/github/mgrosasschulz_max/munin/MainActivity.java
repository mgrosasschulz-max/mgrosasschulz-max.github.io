package io.github.mgrosasschulz_max.munin;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(RumboWidgetPlugin.class);
        registerPlugin(RumboCalendarioPlugin.class);
        registerPlugin(RumboVozPlugin.class);
        registerPlugin(RumboImagenPlugin.class);
        registerPlugin(RumboDrivePlugin.class);
        registerPlugin(RumboCofrePlugin.class);
        super.onCreate(savedInstanceState);
        RumboCofrePlugin.aplicaPantalla(this);
        EdgeToEdge.enable(this);
        // Atrás: primero cierra lo que esté abierto en Rumbo (rumboAtras, en index.html). Si no hay nada, la app pasa a segundo plano.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView w = getBridge() == null ? null : getBridge().getWebView();
                if (w == null) { moveTaskToBack(true); return; }
                w.evaluateJavascript("!!(window.rumboAtras&&rumboAtras())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
            }
        });
    }
}
