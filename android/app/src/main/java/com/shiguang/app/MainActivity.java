package com.shiguang.app;
import android.os.*;
import android.view.*;
import android.widget.Button;
import android.hardware.biometrics.BiometricPrompt;
import android.hardware.biometrics.BiometricManager;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginCall;

public class MainActivity extends BridgeActivity {
    private Button cover;
    private CancellationSignal pending;
    private boolean locked() { return TodayWidget.prefs(this).getBoolean("lock",false); }
    @Override public void onCreate(Bundle b) {
        registerPlugin(ShiguangUpdaterPlugin.class);
        registerPlugin(PlannerPlugin.class);
        super.onCreate(b);
        cover = new Button(this);
        cover.setBackgroundColor(0xff20352e);
        cover.setTextColor(0xffffffff);
        cover.setText("拾光已锁定 · 点击解锁");
        cover.setOnClickListener(v -> authenticate(null));
        addContentView(cover,new ViewGroup.LayoutParams(-1,-1));
        cover.setVisibility(locked()?View.VISIBLE:View.GONE);
        if (locked()) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }
    @Override public void onPause() {
        if (cover != null && locked()) cover.setVisibility(View.VISIBLE);
        super.onPause();
    }
    @Override public void onStop() {
        if (pending != null) pending.cancel();
        super.onStop();
    }
    @Override public void onResume() {
        super.onResume();
        if (cover != null && locked() && cover.getVisibility()==View.VISIBLE) authenticate(null);
    }
    @Override public void onBackPressed() {
        if (cover != null && cover.getVisibility()==View.VISIBLE) moveTaskToBack(true);
        else super.onBackPressed();
    }
    void authenticate(PluginCall call) {
        if (Build.VERSION.SDK_INT<30 || pending!=null) {
            if (call!=null) call.reject("设备不支持或正在验证");
            return;
        }
        int modes = BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
        pending=new CancellationSignal();
        new BiometricPrompt.Builder(this).setTitle("验证身份 · 拾光").setAllowedAuthenticators(modes).build()
            .authenticate(pending,getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
                @Override public void onAuthenticationError(int code,CharSequence msg) {
                    pending=null;
                    if (call!=null) call.reject(msg.toString());
                }
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                    boolean cancelled=pending==null || pending.isCanceled();
                    pending=null;
                    if (cancelled) { if(call!=null) call.reject("已取消"); return; }
                    if (call!=null) {
                        boolean enabled=call.getBoolean("enabled",false);
                        TodayWidget.prefs(MainActivity.this).edit().putBoolean("lock",enabled).remove("items").remove("date").apply();
                        if (enabled) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                        TodayWidget.refresh(MainActivity.this);
                        call.resolve();
                    }
                    cover.setVisibility(View.GONE);
                }
            });
    }
}