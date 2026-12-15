package io.github.mgrosasschulz_max.munin;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Widget de pantalla de inicio: lo que queda de hoy (eventos y tareas) y lo próximo. */
public class RumboWidget extends AppWidgetProvider {

    static final String PREFS = "rumbo_widget";
    static final String KEY = "data";
    private static final int[] ROWS = { R.id.w_r1, R.id.w_r2, R.id.w_r3, R.id.w_r4, R.id.w_r5 };
    private static final int[] TIMES = { R.id.w_t1, R.id.w_t2, R.id.w_t3, R.id.w_t4, R.id.w_t5 };
    private static final int[] TEXTS = { R.id.w_x1, R.id.w_x2, R.id.w_x3, R.id.w_x4, R.id.w_x5 };

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) draw(ctx, mgr, id);
    }

    static void draw(Context ctx, AppWidgetManager mgr, int id) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.rumbo_widget);
        Date now = new Date();
        String hoy = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now);
        String hora = new SimpleDateFormat("HH:mm", Locale.US).format(now);
        v.setTextViewText(R.id.w_fecha, new SimpleDateFormat("EEEE d 'de' MMMM", new Locale("es", "AR")).format(now));
        int n = 0, pend = 0;
        boolean locked = false;
        try {
            JSONObject o = new JSONObject(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "{}"));
            locked = o.optBoolean("oculto", false);
            JSONArray it = o.optJSONArray("items");
            if (it != null) {
                for (int i = 0; i < it.length(); i++) {
                    JSONObject x = it.getJSONObject(i);
                    String d = x.optString("d"), h = x.optString("h"), he = x.optString("he");
                    boolean ev = x.optBoolean("ev"), done = x.optBoolean("done");
                    if (d.compareTo(hoy) < 0) continue;
                    if (d.equals(hoy) && !ev && !done) pend++;
                    if (done) continue;
                    // eventos de hoy que ya terminaron no se muestran
                    if (d.equals(hoy) && ev && !h.isEmpty() && (he.isEmpty() ? h : he).compareTo(hora) < 0) continue;
                    if (n >= ROWS.length) continue;
                    String cuando = d.equals(hoy) ? (h.isEmpty() ? (ev ? "Todo el día" : "Hoy") : h) : (d.substring(8) + "/" + d.substring(5, 7) + (h.isEmpty() ? "" : " " + h));
                    v.setTextViewText(TIMES[n], cuando);
                    v.setTextViewText(TEXTS[n], (ev ? "◷ " : "○ ") + x.optString("t"));
                    v.setViewVisibility(ROWS[n], View.VISIBLE);
                    n++;
                }
            }
        } catch (Exception ignored) {}
        for (int i = n; i < ROWS.length; i++) v.setViewVisibility(ROWS[i], View.GONE);
        v.setViewVisibility(R.id.w_vacio, n == 0 ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.w_vacio, locked ? "Abre Rumbo para ver tu agenda" : "Nada pendiente. ¡Todo al día!");
        v.setTextViewText(R.id.w_pend, pend == 0 ? "" : pend + (pend == 1 ? " tarea pendiente" : " tareas pendientes"));
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, pi);
        mgr.updateAppWidget(id, v);
    }
}
