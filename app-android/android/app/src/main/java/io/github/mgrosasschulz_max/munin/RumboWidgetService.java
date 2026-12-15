package io.github.mgrosasschulz_max.munin;

import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import java.util.ArrayList;
import java.util.List;

/** Provee los renglones de la lista deslizable del widget. */
public class RumboWidgetService extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Factory(getApplicationContext());
    }

    static final class Factory implements RemoteViewsFactory {
        private final Context ctx;
        private List<RumboWidget.Row> data = new ArrayList<>();

        Factory(Context c) { ctx = c; }

        @Override public void onCreate() {}
        @Override public void onDataSetChanged() { data = RumboWidget.rows(ctx); }
        @Override public void onDestroy() { data.clear(); }
        @Override public int getCount() { return data.size(); }

        @Override
        public RemoteViews getViewAt(int i) {
            RemoteViews r = new RemoteViews(ctx.getPackageName(), R.layout.rumbo_widget_row);
            if (i >= data.size()) return r;
            r.setTextViewText(R.id.w_t, data.get(i).when);
            r.setTextViewText(R.id.w_x, data.get(i).text);
            r.setOnClickFillInIntent(R.id.w_row, new Intent());
            return r;
        }

        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int i) { return i; }
        @Override public boolean hasStableIds() { return false; }
    }
}
