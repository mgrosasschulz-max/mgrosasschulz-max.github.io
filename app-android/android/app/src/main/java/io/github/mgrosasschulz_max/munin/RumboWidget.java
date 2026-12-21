package io.github.mgrosasschulz_max.munin;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Widget 4x1 «Rumbo · Hoy»: encabezado chico a la izquierda y lista deslizable con lo que queda. */
public class RumboWidget extends AppWidgetProvider {

    static final String PREFS = "rumbo_widget";
    static final String KEY = "data";

    /** Un renglón ya filtrado para mostrar. */
    static final class Row {
        final String when, text;
        Row(String w, String t) { when = w; text = t; }
    }

    static int pending = 0;

    /** Lo último que mandó la app: items, idioma (loc), formato de fecha (md) y textos (tx). */
    static JSONObject datos(Context ctx) {
        try {
            return new JSONObject(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    /** Texto en el idioma elegido en la app, o en español si la app todavía no lo mandó. */
    static String texto(JSONObject o, String k, String es) {
        JSONObject tx = o.optJSONObject("tx");
        return tx == null ? es : tx.optString(k, es);
    }

    /** Lee lo que mandó la app y arma la lista: hoy (sin lo terminado) y los próximos días. */
    static List<Row> rows(Context ctx) {
        List<Row> out = new ArrayList<>();
        Date now = new Date();
        String hoy = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now);
        String hora = new SimpleDateFormat("HH:mm", Locale.US).format(now);
        int pend = 0;
        try {
            JSONObject o = datos(ctx);
            String todo = texto(o, "dia", "Todo el día"), esHoy = texto(o, "hoy", "Hoy");
            boolean mesDia = o.optBoolean("md");
            JSONArray it = o.optJSONArray("items");
            if (it != null) {
                for (int i = 0; i < it.length(); i++) {
                    JSONObject x = it.getJSONObject(i);
                    String d = x.optString("d"), h = x.optString("h"), he = x.optString("he");
                    boolean ev = x.optBoolean("ev"), done = x.optBoolean("done");
                    if (d.compareTo(hoy) < 0) continue;
                    if (d.equals(hoy) && !ev && !done) pend++;
                    if (done) continue;
                    if (d.equals(hoy) && ev && !h.isEmpty() && (he.isEmpty() ? h : he).compareTo(hora) < 0) continue;
                    String when = d.equals(hoy) ? (h.isEmpty() ? (ev ? todo : esHoy) : h) : ((mesDia ? d.substring(5, 7) + "/" + d.substring(8) : d.substring(8) + "/" + d.substring(5, 7)) + (h.isEmpty() ? "" : " " + h));
                    out.add(new Row(when, (ev ? "◷ " : "○ ") + x.optString("t")));
                }
            }
        } catch (Exception ignored) {}
        pending = pend;
        return out;
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) draw(ctx, mgr, id);
    }

    static void draw(Context ctx, AppWidgetManager mgr, int id) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.rumbo_widget);
        Date now = new Date();
        JSONObject o = datos(ctx);
        v.setTextViewText(R.id.w_dia, new SimpleDateFormat("EEE d", Locale.forLanguageTag(o.optString("loc", "es-AR"))).format(now));
        rows(ctx);
        v.setTextViewText(R.id.w_pend, pending == 0 ? texto(o, "ok", "al día") : pending + " " + (pending == 1 ? texto(o, "p1", "pendiente") : texto(o, "pn", "pendientes")));
        v.setTextViewText(R.id.w_vacio, texto(o, "no", "Nada pendiente. ¡Todo al día!"));

        Intent svc = new Intent(ctx, RumboWidgetService.class);
        svc.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        svc.setData(Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(R.id.w_list, svc);
        v.setEmptyView(R.id.w_list, R.id.w_vacio);

        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_head, pi);
        v.setOnClickPendingIntent(R.id.w_vacio, pi);
        // Las filas de la lista usan una plantilla mutable (requisito de Android para colecciones).
        PendingIntent tpl = PendingIntent.getActivity(ctx, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
        v.setPendingIntentTemplate(R.id.w_list, tpl);
        mgr.updateAppWidget(id, v);
        mgr.notifyAppWidgetViewDataChanged(id, R.id.w_list);
    }
}
