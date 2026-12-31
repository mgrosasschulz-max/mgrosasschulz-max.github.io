package io.github.mgrosasschulz_max.munin;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Instances;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONObject;

/**
 * Lee y escribe eventos en los calendarios del teléfono. Google Calendar los sube y los baja con su propia
 * sincronización: Rumbo no se conecta a Google. Solo escribe si el usuario dio el permiso de escritura.
 */
@CapacitorPlugin(name = "RumboCalendario", permissions = {
    @Permission(alias = "cal", strings = { Manifest.permission.READ_CALENDAR }),
    @Permission(alias = "calw", strings = { Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR })
})
public class RumboCalendarioPlugin extends Plugin {

    private static final String[] EV_COLS = { Events._ID, Events._SYNC_ID, Events.CALENDAR_ID, Events.TITLE, Events.DTSTART, Events.DTEND,
        Events.DURATION, Events.ALL_DAY, Events.EVENT_LOCATION, Events.RRULE, Events.RDATE, Events.EXDATE, Events.EXRULE,
        Events.ORIGINAL_ID, Events.STATUS, Events.IS_ORGANIZER, Calendars.CALENDAR_ACCESS_LEVEL };
    private static final Pattern DUR = Pattern.compile("^P(?:(\\d+)W)?(?:(\\d+)D)?(?:T?(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+)S)?)?$");

    private boolean can(String alias) { return getPermissionState(alias) == PermissionState.GRANTED; }
    // Los números se leen con getData().optLong: PluginCall.getLong devuelve el valor por defecto si el número es chico (llega como Integer).
    private ContentResolver cr() { return getContext().getContentResolver(); }
    private static String s(Cursor c, int i) { return c.isNull(i) ? "" : c.getString(i); }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("on", can("cal"));
        r.put("w", can("calw"));
        // Los números de evento solo valen en este teléfono: esto permite no confundirlos al restaurar una copia en otro.
        String id = Settings.Secure.getString(cr(), Settings.Secure.ANDROID_ID);
        r.put("dv", id == null ? "" : Integer.toHexString(id.hashCode()));
        call.resolve(r);
    }

    @PluginMethod
    public void request(PluginCall call) {
        String alias = Boolean.TRUE.equals(call.getBoolean("w", false)) ? "calw" : "cal";
        if (can(alias)) { status(call); return; }
        requestPermissionForAlias(alias, call, "permCb");
    }

    @PermissionCallback
    private void permCb(PluginCall call) { status(call); }

    @PluginMethod
    public void calendars(PluginCall call) {
        if (!can("cal")) { call.reject("sin permiso"); return; }
        JSArray out = new JSArray();
        String[] cols = { Calendars._ID, Calendars.CALENDAR_DISPLAY_NAME, Calendars.ACCOUNT_NAME, Calendars.ACCOUNT_TYPE,
            Calendars.CALENDAR_ACCESS_LEVEL, Calendars.IS_PRIMARY, Calendars.SYNC_EVENTS };
        try (Cursor c = cr().query(Calendars.CONTENT_URI, cols, null, null, null)) {
            while (c != null && c.moveToNext()) {
                JSObject o = new JSObject();
                o.put("id", c.getLong(0));
                o.put("n", s(c, 1));
                o.put("ac", s(c, 2));
                o.put("g", "com.google".equals(s(c, 3)));
                o.put("w", c.getInt(4) >= Calendars.CAL_ACCESS_CONTRIBUTOR);
                o.put("pr", c.getInt(5) == 1);
                o.put("sy", c.getInt(6) == 1);
                out.put(o);
            }
        } catch (Exception e) { call.reject(e.getMessage()); return; }
        JSObject r = new JSObject();
        r.put("items", out);
        call.resolve(r);
    }

    @PluginMethod
    public void events(PluginCall call) {
        if (!can("cal")) { call.reject("sin permiso"); return; }
        long from = call.getData().optLong("from", System.currentTimeMillis());
        long to = call.getData().optLong("to", from + 45L * 86400000L);
        Uri.Builder b = Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(b, from);
        ContentUris.appendId(b, to);
        String[] cols = { Instances.EVENT_ID, Instances.TITLE, Instances.BEGIN, Instances.END, Instances.ALL_DAY, Instances.EVENT_LOCATION,
            Instances.CALENDAR_DISPLAY_NAME, Instances.STATUS, Instances.CALENDAR_ID, Instances.RRULE, Instances.RDATE,
            Instances.ORIGINAL_ID, Instances.CALENDAR_ACCESS_LEVEL };
        JSArray out = new JSArray();
        try (Cursor c = cr().query(b.build(), cols, null, null, Instances.BEGIN + " ASC")) {
            while (c != null && c.moveToNext() && out.length() < 1000) {
                if (c.getInt(7) == Instances.STATUS_CANCELED) continue;
                JSObject o = new JSObject();
                o.put("id", c.getLong(0) + "_" + c.getLong(2));
                o.put("ev", c.getLong(0));
                o.put("t", s(c, 1));
                o.put("s", c.getLong(2));
                o.put("e", c.getLong(3));
                o.put("ad", c.getInt(4) == 1);
                o.put("lu", s(c, 5));
                o.put("cal", s(c, 6));
                o.put("ci", c.getLong(8));
                o.put("r", !s(c, 9).isEmpty() || !s(c, 10).isEmpty() || !c.isNull(11));
                o.put("w", c.getInt(12) >= Calendars.CAL_ACCESS_CONTRIBUTOR);
                out.put(o);
            }
        } catch (Exception e) { call.reject(e.getMessage()); return; }
        JSObject r = new JSObject();
        r.put("items", out);
        call.resolve(r);
    }

    private static long durMs(String d) {
        Matcher m = DUR.matcher(d);
        if (!m.matches()) return -1;
        long[] k = { 604800000L, 86400000L, 3600000L, 60000L, 1000L };
        long v = 0;
        for (int i = 0; i < 5; i++) if (m.group(i + 1) != null) v += Long.parseLong(m.group(i + 1)) * k[i];
        return v;
    }

    private int count(Uri u, String where, String arg) {
        try (Cursor c = cr().query(u, new String[] { "_id" }, where, new String[] { arg }, null)) { return c == null ? 0 : c.getCount(); }
    }

    private JSObject one(String where, String arg) {
        try (Cursor c = cr().query(Events.CONTENT_URI, EV_COLS, "(" + where + ") AND " + Events.DELETED + "=0", new String[] { arg }, null)) {
            if (c == null) throw new IllegalStateException("sin respuesta del calendario");
            if (!c.moveToFirst()) return null;
            JSObject o = new JSObject();
            long id = c.getLong(0), st = c.getLong(4);
            String dur = s(c, 6);
            o.put("id", id);
            o.put("sy", s(c, 1));
            o.put("cal", c.getLong(2));
            o.put("t", s(c, 3));
            o.put("s", st);
            o.put("e", !c.isNull(5) ? c.getLong(5) : dur.isEmpty() ? st : st + durMs(dur));
            o.put("ad", c.getInt(7) == 1);
            o.put("lu", s(c, 8));
            o.put("rr", s(c, 9));
            // Fechas sueltas, ocasiones cambiadas o borradas: la serie ya no se puede contar con una regla simple.
            o.put("x", !s(c, 10).isEmpty() || !s(c, 11).isEmpty() || !s(c, 12).isEmpty() || !c.isNull(13)
                || (!s(c, 9).isEmpty() && count(Events.CONTENT_URI, Events.ORIGINAL_ID + "=?", String.valueOf(id)) > 0));
            o.put("no", c.getInt(14) == Events.STATUS_CANCELED);
            o.put("org", c.getInt(15) == 1);
            o.put("w", c.getInt(16) >= Calendars.CAL_ACCESS_CONTRIBUTOR);
            o.put("gu", count(CalendarContract.Attendees.CONTENT_URI, CalendarContract.Attendees.EVENT_ID + "=?", String.valueOf(id)));
            return o;
        }
    }

    /** Busca por número; si no está, o si ese número hoy es de otro evento, busca por el identificador de Google. */
    private JSObject find(long id, String sy) {
        JSObject o = id > 0 ? one(Events._ID + "=?", String.valueOf(id)) : null;
        boolean hay = sy != null && !sy.isEmpty();
        if (o != null && hay && !sy.equals(o.getString("sy", ""))) o = null;
        if (o == null && hay) o = one(Events._SYNC_ID + "=?", sy);
        return o;
    }

    @PluginMethod
    public void get(PluginCall call) {
        if (!can("cal")) { call.reject("sin permiso"); return; }
        JSArray refs = call.getArray("refs", new JSArray()), out = new JSArray();
        try {
            for (int i = 0; i < refs.length(); i++) {
                JSONObject q = refs.getJSONObject(i);
                JSObject o = find(q.optLong("id", 0), q.optString("sy", ""));
                out.put(o == null ? JSONObject.NULL : o);
            }
        } catch (Exception e) { call.reject(e.getMessage()); return; }
        JSObject r = new JSObject();
        r.put("items", out);
        call.resolve(r);
    }

    /** Crea (sin id) o cambia (con id) un evento. Al cambiar solo toca los datos que recibe: la descripción y lo demás quedan igual. */
    @PluginMethod
    public void put(PluginCall call) {
        if (!can("calw")) { call.reject("sin permiso"); return; }
        long id = call.getData().optLong("id", 0L);
        JSObject ev = call.getObject("ev", new JSObject());
        try {
            ContentValues v = new ContentValues();
            if (ev.has("t")) v.put(Events.TITLE, ev.getString("t"));
            if (ev.has("lu")) v.put(Events.EVENT_LOCATION, ev.getString("lu"));
            JSObject was = id > 0 ? one(Events._ID + "=?", String.valueOf(id)) : null;
            if (id > 0 && (was == null || !was.optBoolean("w") || was.optInt("gu") > 1)) { call.reject("no se puede cambiar"); return; }
            if (ev.has("s")) {
                long st = ev.getLong("s"), en = ev.getLong("e");
                boolean ad = ev.optBoolean("ad");
                String rr = ev.optString("rr", "");
                v.put(Events.DTSTART, st);
                v.put(Events.ALL_DAY, ad ? 1 : 0);
                if (ad) v.put(Events.EVENT_TIMEZONE, "UTC");
                else if (was == null || was.optBoolean("ad")) v.put(Events.EVENT_TIMEZONE, TimeZone.getDefault().getID());
                if (rr.isEmpty()) {
                    v.put(Events.DTEND, en);
                    v.putNull(Events.DURATION);
                    v.putNull(Events.RRULE);
                } else {
                    v.putNull(Events.DTEND);
                    v.put(Events.DURATION, ad ? "P" + Math.max(1, (en - st) / 86400000L) + "D" : "P" + Math.max(0, (en - st) / 1000L) + "S");
                    v.put(Events.RRULE, rr);
                }
            }
            if (id > 0) {
                if (v.size() > 0 && cr().update(ContentUris.withAppendedId(Events.CONTENT_URI, id), v, null, null) < 1) { call.reject("no se cambió"); return; }
            } else {
                v.put(Events.CALENDAR_ID, call.getData().optLong("cal", 0L));
                Uri u = cr().insert(Events.CONTENT_URI, v);
                if (u == null) { call.reject("no se creó"); return; }
                id = ContentUris.parseId(u);
            }
            JSObject r = new JSObject();
            r.put("item", one(Events._ID + "=?", String.valueOf(id)));
            call.resolve(r);
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    /** Borra un evento. Con invitados no: Google les avisaría la cancelación. */
    @PluginMethod
    public void del(PluginCall call) {
        if (!can("calw")) { call.reject("sin permiso"); return; }
        try {
            JSObject o = find(call.getData().optLong("id", 0L), call.getString("sy", "")), r = new JSObject();
            boolean ok = o == null;
            if (o != null && o.optBoolean("w") && o.optInt("gu") <= 1)
                ok = cr().delete(ContentUris.withAppendedId(Events.CONTENT_URI, o.optLong("id")), null, null) > 0;
            r.put("ok", ok);
            call.resolve(r);
        } catch (Exception e) { call.reject(e.getMessage()); }
    }
}
