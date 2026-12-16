package io.github.mgrosasschulz_max.munin;

import android.app.Notification;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Lee las notificaciones que llegan al teléfono y guarda solo las que parecen
 * un movimiento de plata (monto + palabra como compra, transferencia, acreditación).
 * El resto se ignora y no se guarda. Todo queda en el teléfono.
 */
public class RumboAvisosBanco extends NotificationListenerService {
    static final String PREFS = "rumbo_banco", KEY = "cola";
    static final int MAX = 60;
    private static final Pattern MONTO = Pattern.compile("(\\$|U\\$S|US\\$|USD|ARS)\\s?-?\\d");
    private static final Pattern CLAVE = Pattern.compile(
        "(compra|pago|pagaste|consumo|d[eé]bito|debitamos|transferencia|transferiste|te transfiri|recibiste|acredita|ingreso|ingres[oó]|dep[oó]sito|extracci[oó]n|retiro|cobro|cobraste|enviaste|te enviaron|cargo|plazo fijo|haberes|sueldo)",
        Pattern.CASE_INSENSITIVE);

    private static final Pattern PROMO = Pattern.compile(
        "(descuento|promo|beneficio|hasta \\$|cuotas sin inter|reintegro de hasta|ahorr[aá]|gan[aá] |sorteo|oferta|black friday|cyber|pr[eé]stamo preaprobado|aprovech)",
        Pattern.CASE_INSENSITIVE);

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            String pkg = sbn.getPackageName();
            if (pkg == null || pkg.equals(getPackageName())) return;
            Notification n = sbn.getNotification();
            if (n == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            Bundle ex = n.extras;
            String title = str(ex.getCharSequence(Notification.EXTRA_TITLE));
            String text = str(ex.getCharSequence(Notification.EXTRA_BIG_TEXT));
            if (text.isEmpty()) text = str(ex.getCharSequence(Notification.EXTRA_TEXT));
            String all = title + " " + text;
            if (!MONTO.matcher(all).find() || !CLAVE.matcher(all).find() || PROMO.matcher(all).find()) return;
            String app = pkg;
            try {
                PackageManager pm = getPackageManager();
                ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
                app = String.valueOf(pm.getApplicationLabel(ai));
            } catch (Exception ignored) {}
            guardar(this, sbn.getKey() + "|" + sbn.getPostTime(), pkg, app, title, text, sbn.getPostTime());
        } catch (Exception ignored) {}
    }

    private static String str(CharSequence c) { return c == null ? "" : c.toString().trim(); }

    static synchronized void guardar(Context ctx, String id, String pkg, String app, String title, String text, long when) throws Exception {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray a = new JSONArray(p.getString(KEY, "[]"));
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i);
            if (o.optString("id").equals(id) || (o.optString("tx").equals(text) && o.optString("ti").equals(title) && Math.abs(o.optLong("at") - when) < 120000)) return;
        }
        JSONObject o = new JSONObject();
        o.put("id", id); o.put("pkg", pkg); o.put("app", app); o.put("ti", title); o.put("tx", text); o.put("at", when);
        a.put(o);
        while (a.length() > MAX) a.remove(0);
        p.edit().putString(KEY, a.toString()).apply();
    }
}
