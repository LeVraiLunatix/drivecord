package com.lunatix.drivecord;

import android.Manifest;
import android.content.ContentUris;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.UUID;

/**
 * Camera-roll access for the backup. Same contract as the iOS plugin (AppDelegate.swift),
 * used by src/lib/camera-roll.ts. Identifiers are "image:<id>" / "video:<id>".
 */
@CapacitorPlugin(name = "DrivecordMedia", permissions = {
        // ACCESS_MEDIA_LOCATION: without it Android strips the GPS data from the copies.
        @Permission(alias = "media", strings = {
                Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO,
                Manifest.permission.ACCESS_MEDIA_LOCATION}),
        @Permission(alias = "legacy", strings = {Manifest.permission.READ_EXTERNAL_STORAGE})
})
public class DrivecordMediaPlugin extends Plugin {

    private static String alias() {
        return Build.VERSION.SDK_INT >= 33 ? "media" : "legacy";
    }

    private boolean has(String permission) {
        return getContext().checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean granted() {
        if (Build.VERSION.SDK_INT < 33) return has(Manifest.permission.READ_EXTERNAL_STORAGE);
        // Photos/videos are what matters (location is a bonus). Android 14 "selected photos
        // only" is enough to back up what was picked.
        return (has(Manifest.permission.READ_MEDIA_IMAGES) && has(Manifest.permission.READ_MEDIA_VIDEO))
                || (Build.VERSION.SDK_INT >= 34 && has(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED));
    }

    @PluginMethod
    public void listAssets(PluginCall call) {
        if (granted()) list(call);
        else requestPermissionForAlias(alias(), call, "afterPermission");
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (granted()) list(call);
        else call.reject("Accès aux photos refusé", "ACCESS_DENIED");
    }

    private void list(PluginCall call) {
        Uri files = MediaStore.Files.getContentUri("external");
        String[] columns = {MediaStore.Files.FileColumns._ID, MediaStore.Files.FileColumns.MEDIA_TYPE, "bucket_display_name"};
        String where = MediaStore.Files.FileColumns.MEDIA_TYPE + " IN ("
                + MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE + "," + MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO + ")";
        JSArray items = new JSArray();
        try (Cursor c = getContext().getContentResolver()
                .query(files, columns, where, null, MediaStore.Files.FileColumns.DATE_ADDED + " DESC")) {
            while (c != null && c.moveToNext()) {
                boolean video = c.getInt(1) == MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO;
                JSObject item = new JSObject();
                item.put("identifier", (video ? "video:" : "image:") + c.getLong(0));
                item.put("type", video ? "video" : "photo");
                String album = c.getString(2);
                // The camera folder is the camera roll itself, not an album.
                if (album != null && !album.equals("Camera")) item.put("album", album);
                items.put(item);
            }
        } catch (Exception e) {
            call.reject("Lecture de la galerie impossible : " + e.getMessage());
            return;
        }
        JSObject result = new JSObject();
        result.put("items", items);
        call.resolve(result);
    }

    private File exportDir() {
        return new File(getContext().getCacheDir(), "dc-export");
    }

    /** Stream one original into cache/dc-export; returns its path. */
    @PluginMethod
    public void exportAsset(PluginCall call) {
        String[] parts = call.getString("identifier", "").split(":");
        if (parts.length != 2 || !parts[1].matches("\\d+")) {
            call.reject("identifier manquant");
            return;
        }
        Uri base = parts[0].equals("video")
                ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        Uri uri = ContentUris.withAppendedId(base, Long.parseLong(parts[1]));

        String name = null;
        String mime = null;
        try (Cursor c = getContext().getContentResolver().query(uri,
                new String[]{MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.MIME_TYPE}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                name = c.getString(0);
                mime = c.getString(1);
            }
        }
        if (name == null) {
            call.reject("Média introuvable", "NOT_FOUND");
            return;
        }

        File dir = exportDir();
        dir.mkdirs();
        // Characters that would break the file:// URL the web view reads it back through.
        File out = new File(dir, UUID.randomUUID() + "-" + name.replaceAll("[/\\\\:#?%]", "_"));
        if (Build.VERSION.SDK_INT >= 29 && has(Manifest.permission.ACCESS_MEDIA_LOCATION)) {
            uri = MediaStore.setRequireOriginal(uri);
        }
        try (InputStream in = getContext().getContentResolver().openInputStream(uri);
             OutputStream os = new FileOutputStream(out)) {
            copy(in, os);
        } catch (Exception e) {
            out.delete();
            call.reject("Export impossible : " + e.getMessage(), "EXPORT_FAILED");
            return;
        }
        JSObject result = new JSObject();
        result.put("path", Uri.fromFile(out).toString());
        result.put("size", out.length());
        result.put("filename", name);
        result.put("mimeType", mime == null ? "" : mime);
        call.resolve(result);
    }

    /** Delete every exported copy (left by a crash, a stop, a timeout…). */
    @PluginMethod
    public void clearExports(PluginCall call) {
        int removed = 0;
        File[] files = exportDir().listFiles();
        if (files != null) for (File f : files) if (f.delete()) removed++;
        JSObject result = new JSObject();
        result.put("removed", removed);
        call.resolve(result);
    }

    static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buffer = new byte[256 * 1024];
        int n;
        while ((n = in.read(buffer)) > 0) out.write(buffer, 0, n);
    }
}
