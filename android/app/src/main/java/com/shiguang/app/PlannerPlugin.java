package com.shiguang.app;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
@CapacitorPlugin(name="Planner")
public class PlannerPlugin extends Plugin {
    @PluginMethod public void status(PluginCall call) {
        JSObject value = new JSObject();
        value.put("enabled", TodayWidget.prefs(getContext()).getBoolean("lock",false));
        value.put("supported",android.os.Build.VERSION.SDK_INT >= 30);
        call.resolve(value);
    }
    @PluginMethod public void setLock(PluginCall call) {
        getActivity().runOnUiThread(() -> ((MainActivity)getActivity()).authenticate(call));
    }
    @PluginMethod public void update(PluginCall call) {
        android.content.SharedPreferences p = TodayWidget.prefs(getContext());
        if (!p.getBoolean("lock",false)) p.edit().putString("date",call.getString("date","")).putString("items",call.getString("items","")).apply();
        TodayWidget.refresh(getContext());
        call.resolve();
    }
}