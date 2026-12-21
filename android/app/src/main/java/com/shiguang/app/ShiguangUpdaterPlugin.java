package com.shiguang.app;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 拾光应用内更新（自托管 APK）：
 * 1) 在应用内下载新版本 APK 到 cacheDir/updates/（可通过 sha256 校验完整性）；
 * 2) 通过 FileProvider 调起系统安装器覆盖安装（同签名，数据与登录状态保留）。
 * 首次使用需用户在系统设置中允许「拾光」安装未知应用。
 */
@CapacitorPlugin(name = "ShiguangUpdater")
public class ShiguangUpdaterPlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String urlStr = call.getString("url");
        final String fileName = call.getString("fileName", "shiguang-update.apk");
        final String expectedSha = call.getString("sha256");
        if (urlStr == null || urlStr.isEmpty()) {
            call.reject("缺少下载地址", "INVALID_URL");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            PackageManager pm = getContext().getPackageManager();
            if (!pm.canRequestPackageInstalls()) {
                openInstallPermissionSettings();
                call.reject("需要允许安装未知应用", "NEED_INSTALL_PERMISSION");
                return;
            }
        }

        executor.execute(() -> {
            File dir = new File(getContext().getCacheDir(), "updates");
            if (!dir.exists() && !dir.mkdirs()) {
                call.reject("无法创建更新目录", "IO_ERROR");
                return;
            }
            File outFile = new File(dir, sanitize(fileName));
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.setInstanceFollowRedirects(true);
                int status = conn.getResponseCode();
                if (status != HttpURLConnection.HTTP_OK) {
                    call.reject("下载失败：HTTP " + status, "DOWNLOAD_FAILED");
                    return;
                }
                long total = conn.getContentLengthLong();
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                byte[] buf = new byte[16 * 1024];
                long done = 0;
                int lastPercent = -1;
                try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(outFile)) {
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        md.update(buf, 0, n);
                        done += n;
                        if (total > 0) {
                            int percent = (int) (done * 100 / total);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                JSObject data = new JSObject();
                                data.put("percent", percent);
                                notifyListeners("downloadProgress", data);
                            }
                        }
                    }
                }
                if (expectedSha != null && !expectedSha.isEmpty()) {
                    String actual = toHex(md.digest());
                    if (!actual.equalsIgnoreCase(expectedSha)) {
                        //noinspection ResultOfMethodCallIgnored
                        outFile.delete();
                        call.reject("安装包校验失败，请重试", "HASH_MISMATCH");
                        return;
                    }
                }
                getActivity().runOnUiThread(() -> {
                    try {
                        installApk(outFile);
                        JSObject ret = new JSObject();
                        ret.put("started", true);
                        call.resolve(ret);
                    } catch (Exception e) {
                        call.reject("无法打开系统安装器：" + e.getMessage(), "INSTALL_FAILED");
                    }
                });
            } catch (Exception e) {
                call.reject("下载失败：" + e.getMessage(), "DOWNLOAD_FAILED");
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            granted = getContext().getPackageManager().canRequestPackageInstalls();
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        openInstallPermissionSettings();
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    private void openInstallPermissionSettings() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
    }

    private void installApk(File apkFile) {
        Uri apkUri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                apkFile
        );
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }

    private static String sanitize(String name) {
        return name.replaceAll("[^A-Za-z0-9._-]", "_");
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        executor.shutdownNow();
    }
}
