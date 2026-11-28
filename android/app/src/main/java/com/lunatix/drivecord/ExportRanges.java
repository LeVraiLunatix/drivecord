package com.lunatix.drivecord;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.File;
import java.io.FileInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Serves the exported camera-roll files by exact byte ranges. Capacitor ignores the END of a
 * Range header and returns everything after the start: the backup then held a whole video in
 * memory (src/lib/camera-roll.ts › streamCameraItemRanged).
 */
final class ExportRanges {

    private static final String PREFIX = "/_capacitor_file_";
    private static final Pattern RANGE = Pattern.compile("bytes=(\\d+)-(\\d*)");

    /** null = not ours, let Capacitor handle it. */
    static WebResourceResponse serve(Context context, String appHost, WebResourceRequest request) {
        Uri url = request.getUrl();
        String path = url.getPath();
        if (request.isForMainFrame() || path == null || !path.startsWith(PREFIX)
                || appHost == null || !appHost.equals(url.getHost())) return null;
        String range = request.getRequestHeaders().get("Range");
        if (range == null) range = request.getRequestHeaders().get("range");
        Matcher m = range == null ? null : RANGE.matcher(range);
        if (m == null || !m.matches()) return null;
        try {
            File file = new File(path.substring(PREFIX.length())).getCanonicalFile();
            File dir = new File(context.getCacheDir(), "dc-export").getCanonicalFile();
            if (!dir.equals(file.getParentFile()) || !file.isFile()) return null;
            long size = file.length();
            long from = Long.parseLong(m.group(1));
            if (from >= size) return null;
            long to = m.group(2).isEmpty() ? size - 1 : Math.min(Long.parseLong(m.group(2)), size - 1);
            Map<String, String> headers = new HashMap<>();
            headers.put("Accept-Ranges", "bytes");
            headers.put("Content-Range", "bytes " + from + "-" + to + "/" + size);
            headers.put("Cache-Control", "no-store");
            headers.put("Content-Security-Policy", "sandbox; frame-ancestors 'none'");
            // The WebView itself skips the first `from` bytes: only the end has to be cut.
            return new WebResourceResponse("application/octet-stream", null, 206, "Partial Content",
                    headers, new Limited(new FileInputStream(file), to + 1));
        } catch (IOException | NumberFormatException e) {
            return null;
        }
    }

    /** The first `left` bytes of a stream. */
    static final class Limited extends FilterInputStream {
        private long left;

        Limited(InputStream in, long limit) {
            super(in);
            left = limit;
        }

        @Override
        public int read() throws IOException {
            if (left <= 0) return -1;
            int b = super.read();
            if (b >= 0) left--;
            return b;
        }

        @Override
        public int read(byte[] buffer, int offset, int length) throws IOException {
            if (left <= 0) return -1;
            int n = super.read(buffer, offset, (int) Math.min(length, left));
            if (n > 0) left -= n;
            return n;
        }

        @Override
        public long skip(long n) throws IOException {
            long skipped = super.skip(Math.min(n, left));
            left -= skipped;
            return skipped;
        }

        @Override
        public int available() throws IOException {
            return (int) Math.min(super.available(), left);
        }
    }
}
