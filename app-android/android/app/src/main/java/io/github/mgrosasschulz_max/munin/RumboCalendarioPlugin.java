package io.github.mgrosasschulz_max.munin;

import android.Manifest;
import android.content.ContentUris;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Lee (solo lectura) los eventos de los calendarios del teléfono, incluido Google Calendar. */
@CapacitorPlugin(name = "RumboCalendario", permissions = { @Permission(alias = "cal", strings = { Manifest.permission.READ_CALENDAR }) })
public class RumboCalendarioPlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("on", getPermissionState("cal") == PermissionState.GRANTED);
        call.resolve(r);
    }

    @PluginMethod
    public void request(PluginCall call) {
        if (getPermissionState("cal") == PermissionState.GRANTED) { status(call); return; }
        requestPermissionForAlias("cal", call, "permCb");
    }

    @PermissionCallback
    private void permCb(PluginCall call) { status(call); }

    @PluginMethod
    public void events(PluginCall call) {
        if (getPermissionState("cal") != PermissionState.GRANTED) { call.reject("sin permiso"); return; }
        long from = call.getLong("from", System.currentTimeMillis());
        long to = call.getLong("to", from + 45L * 86400000L);
        Uri.Builder b = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(b, from);
        ContentUris.appendId(b, to);
        String[] cols = { CalendarContract.Instances.EVENT_ID, CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN,
            CalendarContract.Instances.END, CalendarContract.Instances.ALL_DAY, CalendarContract.Instances.EVENT_LOCATION,
            CalendarContract.Instances.CALENDAR_DISPLAY_NAME, CalendarContract.Instances.STATUS };
        JSArray out = new JSArray();
        try (Cursor c = getContext().getContentResolver().query(b.build(), cols, null, null, CalendarContract.Instances.BEGIN + " ASC")) {
            while (c != null && c.moveToNext() && out.length() < 400) {
                if (c.getInt(7) == CalendarContract.Instances.STATUS_CANCELED) continue;
                JSObject o = new JSObject();
                o.put("id", c.getLong(0) + "_" + c.getLong(2));
                o.put("t", c.getString(1) == null ? "(sin título)" : c.getString(1));
                o.put("s", c.getLong(2));
                o.put("e", c.getLong(3));
                o.put("ad", c.getInt(4) == 1);
                o.put("lu", c.getString(5) == null ? "" : c.getString(5));
                o.put("cal", c.getString(6) == null ? "" : c.getString(6));
                out.put(o);
            }
        } catch (Exception e) { call.reject(e.getMessage()); return; }
        JSObject r = new JSObject();
        r.put("items", out);
        call.resolve(r);
    }
}
