package io.github.mgrosasschulz_max.munin;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Recibe desde la app lo que muestra el widget y lo actualiza. */
@CapacitorPlugin(name = "RumboWidget")
public class RumboWidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        String data = call.getString("data", "{}");
        Context ctx = getContext();
        ctx.getSharedPreferences(RumboWidget.PREFS, Context.MODE_PRIVATE).edit().putString(RumboWidget.KEY, data).apply();
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, RumboWidget.class));
        for (int id : ids) RumboWidget.draw(ctx, mgr, id);
        JSObject r = new JSObject();
        r.put("widgets", ids.length);
        call.resolve(r);
    }
}
