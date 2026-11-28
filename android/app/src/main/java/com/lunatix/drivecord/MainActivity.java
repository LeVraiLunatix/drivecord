package com.lunatix.drivecord;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.Logger;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // App-local plugins must be registered before the bridge starts.
        registerPlugin(DrivecordMediaPlugin.class);
        registerPlugin(GalleryPlugin.class);
        registerPlugin(ShellPlugin.class);
        super.onCreate(savedInstanceState);
        injectShell();
        if (savedInstanceState == null) Updater.check(this);
        getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // Sign-in must leave the WebView (Google refuses it, passkeys don't work there):
                // it comes back through drivecord://auth (see src/lib/native-auth.ts).
                Uri url = request.getUrl();
                if (request.isForMainFrame() && "/native-login".equals(url.getPath())
                        && Uri.parse(getBridge().getServerUrl()).getHost().equals(url.getHost())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url));
                        return true;
                    } catch (ActivityNotFoundException e) {
                        // No browser installed: let the WebView try.
                    }
                }
                return super.shouldOverrideUrlLoading(view, request);
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse export = ExportRanges.serve(MainActivity.this,
                        Uri.parse(getBridge().getServerUrl()).getHost(), request);
                return export != null ? export : super.shouldInterceptRequest(view, request);
            }

            // A new page: what the previous one asked for no longer holds.
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                stopService(new Intent(MainActivity.this, PlaybackService.class));
            }

            // The UI is the remote site: without network show our own page instead of Chrome's.
            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request.isForMainFrame() && "GET".equals(request.getMethod())) {
                    view.loadDataWithBaseURL("file:///android_asset/", offlinePage(), "text/html", "utf-8", null);
                }
            }
        });
    }

    /** assets/shell.js, before the site's own scripts and on our origin only. */
    private void injectShell() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return;
        Uri server = Uri.parse(getBridge().getServerUrl());
        try (InputStream in = getAssets().open("shell.js")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            DrivecordMediaPlugin.copy(in, out);
            WebViewCompat.addDocumentStartJavaScript(getBridge().getWebView(), out.toString("UTF-8"),
                    Collections.singleton(server.getScheme() + "://" + server.getAuthority()));
        } catch (IOException e) {
            Logger.error("shell.js", e);
        }
    }

    @Override
    public void onDestroy() {
        stopService(new Intent(this, PlaybackService.class));
        super.onDestroy();
    }

    private String offlinePage() {
        try (InputStream in = getAssets().open("offline.html")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            DrivecordMediaPlugin.copy(in, out);
            return out.toString("UTF-8").replace("__SERVER__", getBridge().getServerUrl());
        } catch (IOException e) {
            return "Pas de connexion";
        }
    }

    // Capacitor picks the system bar icons from the phone's theme: black on our dark
    // background on a phone in light mode. Force light icons.
    // shortcut: doesn't follow the web app's light theme; add a plugin if that matters.
    private void lightBarIcons() {
        getWindow().getDecorView().post(() -> {
            WindowInsetsControllerCompat bars =
                    WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            bars.setAppearanceLightStatusBars(false);
            bars.setAppearanceLightNavigationBars(false);
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        lightBarIcons();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        lightBarIcons();
    }
}
