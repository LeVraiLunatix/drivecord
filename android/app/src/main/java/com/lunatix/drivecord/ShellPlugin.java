package com.lunatix.drivecord;

import android.content.Context;
import android.content.Intent;
import android.view.WindowManager;

import androidx.core.content.ContextCompat;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Locale;

/** What assets/shell.js needs from Android: the media notification and the screen lock. */
@CapacitorPlugin(name = "DrivecordShell")
public class ShellPlugin extends Plugin {

    @Override
    public void load() {
        PlaybackService.actions = (action, seconds) -> getBridge().getWebView().post(() ->
                getBridge().getWebView().evaluateJavascript(String.format(Locale.ROOT,
                        "window.__dcMediaAction&&window.__dcMediaAction('%s',%s)", action,
                        seconds < 0 ? "undefined" : Double.toString(seconds)), null));
    }

    @PluginMethod
    public void media(PluginCall call) {
        PlaybackService.Track track = new PlaybackService.Track(
                call.getString("state", "none"),
                call.getString("title", ""),
                call.getString("artist", ""),
                call.getData().optDouble("duration", 0),
                call.getData().optDouble("position", 0),
                call.getData().optDouble("rate", 1));
        getActivity().runOnUiThread(() -> apply(getContext(), track));
        call.resolve();
    }

    private static void apply(Context context, PlaybackService.Track track) {
        PlaybackService.track = track;
        PlaybackService service = PlaybackService.instance;
        if (track.state.equals("none")) {
            context.stopService(new Intent(context, PlaybackService.class));
        } else if (service != null) {
            service.refresh();
        } else if (track.state.equals("playing")) {
            try {
                ContextCompat.startForegroundService(context, new Intent(context, PlaybackService.class));
            } catch (IllegalStateException e) {
                // Started from the background: Android forbids it, playback goes on without controls.
            }
        }
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = call.getData().optBoolean("on");
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }
}
