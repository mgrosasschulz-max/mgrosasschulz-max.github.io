package io.github.mgrosasschulz_max.munin;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

/** Da a la app los avisos de bancos guardados por RumboAvisosBanco. */
@CapacitorPlugin(name = "RumboBanco")
public class RumboBancoPlugin extends Plugin {

    private boolean activo() {
        Context ctx = getContext();
        String s = Settings.Secure.getString(ctx.getContentResolver(), "enabled_notification_listeners");
        return s != null && s.contains(new ComponentName(ctx, RumboAvisosBanco.class).flattenToString());
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("on", activo());
        call.resolve(r);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void pending(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(RumboAvisosBanco.PREFS, Context.MODE_PRIVATE);
        JSObject r = new JSObject();
        try { r.put("items", new JSArray(p.getString(RumboAvisosBanco.KEY, "[]"))); } catch (Exception e) { r.put("items", new JSArray()); }
        r.put("on", activo());
        call.resolve(r);
    }

    @PluginMethod
    public void clear(PluginCall call) {
        synchronized (RumboAvisosBanco.class) {
            SharedPreferences p = getContext().getSharedPreferences(RumboAvisosBanco.PREFS, Context.MODE_PRIVATE);
            try {
                JSONArray ids = call.getArray("ids");
                JSONArray a = new JSONArray(p.getString(RumboAvisosBanco.KEY, "[]")), b = new JSONArray();
                java.util.HashSet<String> del = new java.util.HashSet<>();
                for (int i = 0; ids != null && i < ids.length(); i++) del.add(ids.getString(i));
                for (int i = 0; i < a.length(); i++) { JSONObject o = a.getJSONObject(i); if (!del.contains(o.optString("id"))) b.put(o); }
                p.edit().putString(RumboAvisosBanco.KEY, b.toString()).apply();
            } catch (Exception ignored) {}
        }
        call.resolve();
    }
}
