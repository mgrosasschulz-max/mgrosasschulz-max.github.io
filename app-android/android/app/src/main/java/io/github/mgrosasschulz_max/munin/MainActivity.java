package io.github.mgrosasschulz_max.munin;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(RumboWidgetPlugin.class);
        registerPlugin(RumboBancoPlugin.class);
        registerPlugin(RumboCalendarioPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
