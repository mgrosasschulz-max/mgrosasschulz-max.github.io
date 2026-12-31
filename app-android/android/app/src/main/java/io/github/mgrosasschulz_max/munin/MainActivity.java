package io.github.mgrosasschulz_max.munin;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(RumboWidgetPlugin.class);
        registerPlugin(RumboCalendarioPlugin.class);
        registerPlugin(RumboVozPlugin.class);
        registerPlugin(RumboImagenPlugin.class);
        registerPlugin(RumboDrivePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
