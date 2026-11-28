package com.lunatix.drivecord;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.widget.Toast;

import androidx.appcompat.app.AlertDialog;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.DigestInputStream;
import java.security.MessageDigest;

/**
 * No Play Store: at launch, compare with android.json of the public releases repo
 * (written by scripts/release-android.mjs), download the APK and hand it to Android's
 * installer. Android refuses an APK that isn't signed with our key.
 */
final class Updater {

    private static final String MANIFEST =
            "https://raw.githubusercontent.com/LeVraiLunatix/drivecord-releases/main/android.json";
    private static final String DOWNLOADS =
            "https://github.com/LeVraiLunatix/drivecord-releases/releases/download/";

    static void check(Activity activity) {
        // Debug builds only: point the check at a local server (adb reverse) to test it.
        boolean debug = (activity.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        String test = debug ? activity.getIntent().getStringExtra("updateUrl") : null;
        String manifest = test != null ? test : MANIFEST;
        String prefix = test != null ? test.substring(0, test.lastIndexOf('/') + 1) : DOWNLOADS;
        new Thread(() -> {
            try {
                ByteArrayOutputStream body = new ByteArrayOutputStream();
                try (InputStream in = open(manifest)) {
                    DrivecordMediaPlugin.copy(in, body);
                }
                JSONObject json = new JSONObject(body.toString("UTF-8"));
                PackageInfo info = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
                if (json.getLong("versionCode") <= PackageInfoCompat.getLongVersionCode(info)) return;
                String url = json.getString("url");
                String sha256 = json.getString("sha256");
                if (!url.startsWith(prefix)) return;
                String version = json.getString("versionName");
                String notes = json.optString("notes");
                activity.runOnUiThread(() -> {
                    if (activity.isFinishing()) return;
                    new AlertDialog.Builder(activity)
                            .setTitle("Mise à jour " + version)
                            .setMessage(notes.isEmpty() ? "Une nouvelle version de Drivecord est disponible." : notes)
                            .setPositiveButton("Installer", (d, w) -> download(activity, url, sha256))
                            .setNegativeButton("Plus tard", null)
                            .show();
                });
            } catch (Exception e) {
                // Offline, or nothing published yet: try again next launch.
            }
        }).start();
    }

    private static void download(Activity activity, String url, String sha256) {
        Toast.makeText(activity, "Téléchargement de la mise à jour…", Toast.LENGTH_LONG).show();
        new Thread(() -> {
            File dir = new File(activity.getCacheDir(), "dc-update");
            File apk = new File(dir, "Drivecord.apk");
            try {
                dir.mkdirs();
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                try (InputStream in = new DigestInputStream(open(url), digest);
                     OutputStream out = new FileOutputStream(apk)) {
                    DrivecordMediaPlugin.copy(in, out);
                }
                StringBuilder hex = new StringBuilder();
                for (byte b : digest.digest()) hex.append(String.format("%02x", b));
                if (!hex.toString().equalsIgnoreCase(sha256)) throw new IOException("fichier corrompu");
                Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", apk);
                activity.runOnUiThread(() -> activity.startActivity(new Intent(Intent.ACTION_VIEW)
                        .setDataAndType(uri, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)));
            } catch (Exception e) {
                apk.delete();
                activity.runOnUiThread(() -> Toast.makeText(activity,
                        "Mise à jour impossible : " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    private static InputStream open(String url) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(15_000);
        connection.setReadTimeout(30_000);
        connection.setUseCaches(false);
        if (connection.getResponseCode() != 200) throw new IOException("HTTP " + connection.getResponseCode());
        return connection.getInputStream();
    }
}
