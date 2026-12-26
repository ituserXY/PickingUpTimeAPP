package com.shiguang.app;
import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
public class TodayWidget extends AppWidgetProvider {
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("today",Context.MODE_PRIVATE); }
    static void refresh(Context c) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(c);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(c,TodayWidget.class));
        if (ids.length == 0) return;
        RemoteViews v = new RemoteViews(c.getPackageName(),R.layout.today_widget);
        SharedPreferences p = prefs(c);
        String today = new java.text.SimpleDateFormat("yyyy-MM-dd",java.util.Locale.US).format(new java.util.Date());
        String text = p.getBoolean("lock",false) ? "已锁定 · 打开拾光查看" :
            today.equals(p.getString("date","")) ? p.getString("items","") : "打开拾光刷新今日待办";
        v.setTextViewText(R.id.items,"拾光    /    今日待办\n"+text);
        Intent open = new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        v.setOnClickPendingIntent(R.id.items,PendingIntent.getActivity(c,0,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT));
        mgr.updateAppWidget(ids,v);
    }
    @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids) { refresh(c); }
}