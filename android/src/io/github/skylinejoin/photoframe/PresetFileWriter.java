package io.github.skylinejoin.photoframe;

import android.content.ContentResolver;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import java.io.IOException;
import java.io.OutputStream;

public final class PresetFileWriter {
    private static final int LIMIT = 40 * 1024 * 1024;
    private final MainActivity activity;
    private final ContentResolver resolver;
    private Uri destination;
    private OutputStream output;
    private int bytes;

    PresetFileWriter(MainActivity activity) {
        this.activity = activity;
        resolver = activity.getContentResolver();
    }

    @JavascriptInterface
    public void choose(String name) {
        final String filename = name == null ? "Skyline PhotoFrame预设.skyline-photoframe.json"
            : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.choosePresetFile(filename); }
        });
    }

    void selected(Uri uri, boolean cancelled) {
        if (cancelled) {
            activity.notifyPresetDestination("cancelled");
            return;
        }
        if (uri == null || !"content".equals(uri.getScheme())) {
            activity.notifyPresetDestination("failed");
            return;
        }
        synchronized (this) {
            destination = uri;
            bytes = 0;
        }
        activity.notifyPresetDestination("ready");
    }

    @JavascriptInterface
    public synchronized boolean beginSave() {
        if (destination == null || output != null) return false;
        try {
            output = resolver.openOutputStream(destination, "w");
            return output != null;
        } catch (IOException | RuntimeException error) {
            return false;
        }
    }

    @JavascriptInterface
    public synchronized boolean appendSave(String content) {
        if (output == null || content == null || content.length() > 350_000) return false;
        try {
            byte[] data = Base64.decode(content, Base64.NO_WRAP);
            if (bytes + data.length > LIMIT) return false;
            output.write(data);
            bytes += data.length;
            return true;
        } catch (IOException | RuntimeException error) {
            return false;
        }
    }

    @JavascriptInterface
    public synchronized boolean finishSave() {
        if (output == null || bytes == 0) return false;
        try {
            output.close();
            output = null;
            destination = null;
            return true;
        } catch (IOException error) {
            return false;
        }
    }

    @JavascriptInterface
    public synchronized void cancelSave() {
        if (output != null) {
            try { output.close(); } catch (IOException ignored) { }
            output = null;
        }
        if (destination != null) {
            try { DocumentsContract.deleteDocument(resolver, destination); }
            catch (IOException | RuntimeException ignored) { }
            destination = null;
        }
        bytes = 0;
    }
}
