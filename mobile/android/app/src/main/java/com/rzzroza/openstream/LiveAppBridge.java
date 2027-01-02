package com.rzzroza.openstream;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.Bridge;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLConnection;

import org.json.JSONException;

public class LiveAppBridge {
    private static final String PREFS = "open_stream";
    private static final String KEY_URL = "server_url";
    private static final String KEY_TOKEN = "host_token";
    private static final String KEY_UPDATE = "update_state";
    // Kemajuan dikirim tiap 512 KB, bukan tiap byte: evaluateJavascript lintas jembatan
    // jauh lebih mahal daripada akumulasi byte-nya sendiri.
    private static final long PROGRESS_STEP = 512 * 1024;

    private final Context context;
    private final Bridge bridge;
    private final Handler main = new Handler(Looper.getMainLooper());

    LiveAppBridge(Context context, Bridge bridge) {
        this.context = context.getApplicationContext();
        this.bridge = bridge;
    }

    private SharedPreferences prefs() {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    @JavascriptInterface
    public String getInfo() {
        try {
            JSONObject o = new JSONObject();
            o.put("versionCode", BuildConfig.APP_VERSION_CODE);
            o.put("versionName", BuildConfig.APP_VERSION_NAME);
            o.put("repo", BuildConfig.APP_REPO);
            String[] abis = Build.SUPPORTED_ABIS;
            o.put("abi", abis != null && abis.length > 0 ? abis[0] : "");
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    @JavascriptInterface
    public String getServerUrl() {
        return prefs().getString(KEY_URL, "");
    }

    @JavascriptInterface
    public String getServerToken() {
        return prefs().getString(KEY_TOKEN, "");
    }

    @JavascriptInterface
    public boolean saveServer(String url, String token) {
        if (!isHttpUrl(url)) return false;
        String clean = url.trim();
        String t = token == null ? "" : token.trim();
        SharedPreferences.Editor edit = prefs().edit();
        boolean sameServer = clean.equals(prefs().getString(KEY_URL, ""));
        edit.putString(KEY_URL, clean);
        if (!t.isEmpty()) edit.putString(KEY_TOKEN, t);
        else if (!sameServer) edit.remove(KEY_TOKEN);
        return edit.commit();
    }

    @JavascriptInterface
    public boolean clearServer() {
        return prefs().edit().remove(KEY_URL).remove(KEY_TOKEN).commit();
    }

    @JavascriptInterface
    public void bindBack() {
        // Tombol kembali ditangani MainActivity lewat window.openStreamBack.
    }

    // Overlay memakai seluruh layar: status bar dan navigasi Android hanya mengganggu.
    // getActivity() ada di Bridge, bukan di kelas ini, dan Bridge dipegang sebagai field final.
    @JavascriptInterface
    public void setImmersive(final boolean on) {
        if (bridge == null) return;
        final Activity act = bridge.getActivity();
        if (act == null) return;
        act.runOnUiThread(() -> {
            Window w = act.getWindow();
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
            if (on) {
                c.hide(WindowInsetsCompat.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            } else {
                c.show(WindowInsetsCompat.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_DEFAULT);
            }
        });
    }

    @JavascriptInterface
    public void startServerService() {
        main.post(() -> {
            Intent intent = new Intent(context, OpenStreamService.class);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent);
                else context.startService(intent);
            } catch (Exception ignored) {}
        });
    }

    @JavascriptInterface
    public void stopServerService() {
        main.post(() -> {
            try { context.stopService(new Intent(context, OpenStreamService.class)); } catch (Exception ignored) {}
        });
    }

    @JavascriptInterface
    public boolean isBatteryOptimized() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return false;
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        return pm != null && !pm.isIgnoringBatteryOptimizations(context.getPackageName());
    }

    @JavascriptInterface
    public void openBatterySettings() {
        main.post(() -> {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                    if (pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName())) {
                        toast("Izin baterai sudah aktif.");
                        return;
                    }
                    Intent request = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + context.getPackageName()));
                    request.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(request);
                    return;
                }
            } catch (Exception ignored) {}
            try {
                Intent settings = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(settings);
            } catch (Exception ignored) {}
        });
    }

    @JavascriptInterface
    public void openServerSetup() {
        main.post(() -> {
            WebView webView = bridge.getWebView();
            String local = bridge.getLocalUrl();
            if (local == null) local = "https://localhost";
            webView.loadUrl(local + "/index.html?setup=1");
        });
    }

    @JavascriptInterface
    public String installUpdate(String url, String name) {
        if (!isAllowedUpdateUrl(url)) return "invalid";
        String fileName = sanitizeApkName(url, name);
        if (fileName == null) return "invalid";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + context.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
            } catch (Exception ignored) {}
            return "izin";
        }
        saveUpdateState("downloading", 0, 0, System.currentTimeMillis());
        new Thread(() -> downloadAndInstall(url, fileName)).start();
        return "mulai";
    }

    /**
     * Status unduhan terakhir, dalam JSON. Halaman memakainya untuk tahu bahwa unduhan
     * 133 MB masih berjalan setelah WebView dimuat ulang, bukan menampilkan tombol
     * seolah tidak terjadi apa-apa.
     */
    @JavascriptInterface
    public String getUpdateState() {
        return prefs().getString(KEY_UPDATE, "{}");
    }

    private void saveUpdateState(String state, long done, long total, long startedAt) {
        try {
            JSONObject o = new JSONObject();
            o.put("state", state);
            o.put("done", done);
            o.put("total", total);
            o.put("startedAt", startedAt);
            prefs().edit().putString(KEY_UPDATE, o.toString()).apply();
        } catch (JSONException ignored) {}
    }

    private boolean isHttpUrl(String raw) {
        try {
            URL u = new URL(String.valueOf(raw).trim());
            String p = u.getProtocol();
            return ("http".equals(p) || "https".equals(p)) && u.getHost() != null && !u.getHost().isEmpty()
                && u.getUserInfo() == null;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isAllowedUpdateUrl(String raw) {
        try {
            URL u = new URL(String.valueOf(raw).trim());
            String repo = BuildConfig.APP_REPO;
            return "https".equals(u.getProtocol()) && "github.com".equalsIgnoreCase(u.getHost())
                && repo != null && !repo.isEmpty()
                && u.getPath().startsWith("/" + repo + "/releases/download/")
                && u.getPath().toLowerCase().endsWith(".apk");
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isAllowedDownloadUrl(String raw) {
        try {
            URL u = new URL(String.valueOf(raw).trim());
            if (!"https".equals(u.getProtocol()) || u.getUserInfo() != null) return false;
            if (u.getPort() != -1 && u.getPort() != 443) return false;
            String host = u.getHost().toLowerCase();
            if ("github.com".equals(host)) return isAllowedUpdateUrl(raw);
            return host.equals("githubusercontent.com") || host.endsWith(".githubusercontent.com");
        } catch (Exception e) {
            return false;
        }
    }

    private String sanitizeApkName(String rawUrl, String passed) {
        try {
            URL u = new URL(String.valueOf(rawUrl).trim());
            String path = u.getPath();
            String base = path.substring(path.lastIndexOf('/') + 1);
            if (!base.toLowerCase().endsWith(".apk")) return null;
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < base.length(); i++) {
                char c = base.charAt(i);
                if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '.' || c == '-' || c == '_') sb.append(c);
            }
            String clean = sb.toString();
            if (!clean.toLowerCase().endsWith(".apk") || clean.contains("..")) return null;
            return clean;
        } catch (Exception e) {
            return null;
        }
    }

    // Unduhan yang terpotong menghasilkan APK setengah jadi. Android lalu menolaknya dengan
    // "There was a problem parsing the package", pesan yang tidak menjelaskan apa pun.
    // Periksa struktur ZIP-nya sebelum pemasang dibuka, supaya pengguna diberi tahu untuk
    // mengunduh ulang alih-alih menebak-nebak.
    private static boolean looksLikeApk(File f) {
        if (!f.isFile() || f.length() < 1024 * 1024) return false;
        try (RandomAccessFile raf = new RandomAccessFile(f, "r")) {
            byte[] magic = new byte[4];
            raf.readFully(magic);
            if (magic[0] != 'P' || magic[1] != 'K' || magic[2] != 3 || magic[3] != 4) return false;
            long len = raf.length();
            int tailLen = (int) Math.min(len, 66_000L);
            byte[] tail = new byte[tailLen];
            raf.seek(len - tailLen);
            raf.readFully(tail);
            // End of central directory: PK\x05\x06. Tanpanya, berkas pasti terpotong.
            for (int i = tailLen - 22; i >= 0; i--) {
                if (tail[i] == 'P' && tail[i + 1] == 'K' && tail[i + 2] == 5 && tail[i + 3] == 6) return true;
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    // APK dengan kunci berbeda tidak bisa dipasang di atas aplikasi ini: Android menolaknya
    // dengan pesan "aplikasi tidak terpasang", tanpa menyebut sebabnya. Bandingkan sidik
    // sertifikat sebelum pemasang dibuka, supaya pengguna diberi tahu artinya.
    private boolean signatureMatches(File apk) {
        try {
            PackageManager pm = context.getPackageManager();
            Signature[] baru = signaturesOf(pm.getPackageArchiveInfo(apk.getAbsolutePath(), PackageManager.GET_SIGNING_CERTIFICATES));
            Signature[] lama = signaturesOf(pm.getPackageInfo(context.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES));
            if (baru == null || lama == null || baru.length == 0 || lama.length == 0) return true;
            for (Signature s : baru) {
                for (Signature o : lama) {
                    if (s.equals(o)) return true;
                }
            }
            return false;
        } catch (Throwable e) {
            // Tidak bisa memeriksa bukan alasan menolak pembaruan; Android tetap memverifikasi.
            return true;
        }
    }

    private static Signature[] signaturesOf(PackageInfo info) {
        if (info == null) return null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            if (info.signingInfo == null) return null;
            return info.signingInfo.hasMultipleSigners()
                ? info.signingInfo.getApkContentsSigners()
                : info.signingInfo.getSigningCertificateHistory();
        }
        return info.signatures;
    }

    private void downloadAndInstall(String rawUrl, String fileName) {
        File dir = new File(context.getCacheDir(), "updates");
        if (!dir.exists() && !dir.mkdirs()) {
            failDownload("storageFailed");
            toast("Gagal menyiapkan folder unduhan. Penyimpanan perangkat penuh?");
            return;
        }
        File target = new File(dir, fileName);
        File tmp = new File(dir, fileName + ".part");
        HttpURLConnection conn = null;
        String current = rawUrl;
        long startedAt = System.currentTimeMillis();
        try {
            long total = 0;
            for (int hop = 0; ; hop++) {
                if (!isAllowedDownloadUrl(current)) throw new IllegalStateException("URL tidak diizinkan");
                conn = (HttpURLConnection) new URL(current).openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(20000);
                conn.setReadTimeout(60000);
                conn.setRequestProperty("User-Agent", "OpenStream-Updater");
                conn.setRequestProperty("Accept", "application/octet-stream");
                int code = conn.getResponseCode();
                if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                    String location = conn.getHeaderField("Location");
                    conn.disconnect();
                    conn = null;
                    if (location == null || location.isEmpty() || hop >= 5) throw new IllegalStateException("Pengalihan tidak valid");
                    current = new URL(new URL(current), location).toString();
                    continue;
                }
                if (code != HttpURLConnection.HTTP_OK) {
                    // 404 beda artinya dengan koneksi putus: menyuruh "periksa koneksi"
                    // untuk rilis yang sudah tidak ada membuat pengguna mencoba selamanya.
                    failDownload("httpFailed:" + code);
                    toast("Rilis pembaruan tidak bisa diunduh (HTTP " + code + "). Coba lagi nanti.");
                    return;
                }
                total = contentLength(conn);
                break;
            }
            long done = 0;
            long lastReport = 0;
            try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    done += n;
                    if (done - lastReport >= PROGRESS_STEP) {
                        lastReport = done;
                        saveUpdateState("downloading", done, total, startedAt);
                        postProgress(done, total, startedAt);
                    }
                }
            }
            if (tmp.length() < 1024) {
                failDownload("downloadFailed");
                toast("Berkas unduhan terlalu kecil. Coba lagi.");
                return;
            }
            if (!looksLikeApk(tmp)) {
                try { tmp.delete(); } catch (Exception ignored) {}
                failDownload("downloadFailed");
                toast("Unduhan tidak utuh. Coba Perbarui sekali lagi lewat Wi-Fi.");
                return;
            }
            if (!signatureMatches(tmp)) {
                try { tmp.delete(); } catch (Exception ignored) {}
                failDownload("signatureMismatch");
                toast("Pembaruan ini ditandatangani kunci berbeda, jadi tidak bisa dipasang di atas aplikasi yang ada. Unduh APK dari halaman rilis lalu pasang setelah menghapus aplikasi ini.");
                return;
            }
            // Ruang penyimpanan penuh muncul di sini, bukan saat unduhan: berkas .part
            // sudah ditulis tapi berkas akhir tidak bisa dibuat.
            if (target.exists() && !target.delete()) {
                failDownload("storageFailed");
                toast("Gagal mengganti berkas pembaruan. Penyimpanan perangkat penuh?");
                return;
            }
            if (!tmp.renameTo(target)) {
                failDownload("storageFailed");
                toast("Gagal menyimpan berkas pembaruan. Penyimpanan perangkat penuh?");
                return;
            }
            saveUpdateState("ready", tmp.length(), total, startedAt);
            final long finalDone = tmp.length();
            final long finalTotal = total;
            Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", target);
            main.post(() -> {
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    context.startActivity(intent);
                    toast("Pembaruan siap dipasang.");
                    postUpdateState("ready");
                } catch (Exception e) {
                    saveUpdateState("installFailed", finalDone, finalTotal, startedAt);
                    toast("Gagal membuka pemasang aplikasi.");
                    postUpdateState("installFailed");
                }
            });
        } catch (Exception e) {
            try { if (tmp.exists()) tmp.delete(); } catch (Exception ignored) {}
            failDownload("downloadFailed");
            toast("Gagal mengunduh pembaruan.");
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static long contentLength(URLConnection conn) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            long n = conn.getContentLengthLong();
            return n > 0 ? n : 0;
        }
        int n = conn.getContentLength();
        return n > 0 ? n : 0;
    }

    private void failDownload(String state) {
        saveUpdateState(state, 0, 0, System.currentTimeMillis());
        // Status diteruskan apa adanya: 404 dan penyimpanan penuh bukan masalah koneksi,
        // dan menyuruh pengguna "periksa koneksi" untuk keduanya membuat mereka mencoba selamanya.
        postUpdateState(state);
    }

    // Beri tahu halaman supaya tombol "Perbarui" tidak terus terlihat setelah unduhan selesai.
    private void postUpdateState(String state) {
        evaluate("(function(){try{window.OpenStreamUpdate&&window.OpenStreamUpdate.onNative&&window.OpenStreamUpdate.onNative('" + state + "');}catch(e){}})()");
    }

    // Kemajuan unduhan. Tanpa ini satu-satunya tanda hidup hanyalah kata "Mengunduh"
    // yang tidak pernah berubah selama unduhan 133 MB berjalan.
    private void postProgress(long done, long total, long startedAt) {
        evaluate("(function(){try{window.OpenStreamUpdate&&window.OpenStreamUpdate.onProgress&&window.OpenStreamUpdate.onProgress({done:" + done + ",total:" + total + ",startedAt:" + startedAt + "});}catch(e){}})()");
    }

    private void evaluate(String js) {
        if (bridge == null || bridge.getWebView() == null) return;
        main.post(() -> {
            try { bridge.getWebView().evaluateJavascript(js, null); } catch (Exception ignored) {}
        });
    }

    private void toast(String text) {
        main.post(() -> Toast.makeText(context, text, Toast.LENGTH_LONG).show());
    }
}
