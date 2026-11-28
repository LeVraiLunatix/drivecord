package com.lunatix.drivecord;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.MimeTypeMap;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;

/**
 * Downloaded photos and videos go to the gallery. Takes the "Media" name so that
 * src/lib/native-save.ts works unchanged (the community plugin needs an album id on Android).
 */
@CapacitorPlugin(name = "Media", permissions = {
        @Permission(alias = "write", strings = {Manifest.permission.WRITE_EXTERNAL_STORAGE})
})
public class GalleryPlugin extends Plugin {

    @PluginMethod
    public void savePhoto(PluginCall call) {
        save(call);
    }

    @PluginMethod
    public void saveVideo(PluginCall call) {
        save(call);
    }

    private void save(PluginCall call) {
        // Android 9 and older need the storage permission; later versions don't.
        if (Build.VERSION.SDK_INT < 29 && getPermissionState("write") != PermissionState.GRANTED) {
            requestPermissionForAlias("write", call, "afterPermission");
            return;
        }
        write(call);
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (getPermissionState("write") == PermissionState.GRANTED) write(call);
        else call.reject("Accès au stockage refusé");
    }

    private void write(PluginCall call) {
        String path = call.getString("path");
        String sourcePath = path == null ? null : Uri.parse(path).getPath();
        if (sourcePath == null) {
            call.reject("path manquant");
            return;
        }
        File file = new File(sourcePath);
        try {
            // Only this app's own cache: the page must not pick arbitrary files.
            if (!file.getCanonicalPath().startsWith(getContext().getCacheDir().getCanonicalPath() + File.separator)) {
                call.reject("Fichier hors du cache de l'app");
                return;
            }
            // native-save.ts stages downloads as dc-<time>-<name>.
            String name = file.getName().replaceFirst("^dc-\\d+-", "");
            String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
            String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
            boolean video = mime != null && mime.startsWith("video/");
            if (mime == null || !(video || mime.startsWith("image/"))) {
                call.reject("Format non pris en charge par la galerie");
                return;
            }
            String folder = (video ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES) + "/Drivecord";
            String saved = Build.VERSION.SDK_INT >= 29
                    ? insert(file, name, mime, video, folder)
                    : legacyCopy(file, name, mime, folder);
            JSObject result = new JSObject();
            result.put("filePath", saved);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Enregistrement impossible : " + e.getMessage());
        }
    }

    private String insert(File file, String name, String mime, boolean video, String folder) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, folder);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri target = resolver.insert(video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                : MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
        if (target == null) throw new IOException("insertion refusée");
        try (InputStream in = new FileInputStream(file); OutputStream out = resolver.openOutputStream(target)) {
            DrivecordMediaPlugin.copy(in, out);
        } catch (Exception e) {
            resolver.delete(target, null, null);
            throw new IOException(e);
        }
        values.clear();
        values.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(target, values, null, null);
        return target.toString();
    }

    private String legacyCopy(File file, String name, String mime, String folder) throws IOException {
        File dir = Environment.getExternalStoragePublicDirectory(folder);
        dir.mkdirs();
        File target = new File(dir, name);
        for (int i = 2; target.exists(); i++) target = new File(dir, i + "-" + name);
        try (InputStream in = new FileInputStream(file); OutputStream out = new FileOutputStream(target)) {
            DrivecordMediaPlugin.copy(in, out);
        }
        MediaScannerConnection.scanFile(getContext(), new String[]{target.getPath()}, new String[]{mime}, null);
        return target.getPath();
    }
}
