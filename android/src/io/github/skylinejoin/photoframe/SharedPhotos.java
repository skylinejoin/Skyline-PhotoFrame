package io.github.skylinejoin.photoframe;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceResponse;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class SharedPhotos {
    private static final int BATCH_LIMIT = 40;
    private static final long BYTE_LIMIT = 192L * 1024 * 1024;
    private static final long CACHE_LIMIT = 512L * 1024 * 1024;
    private static boolean clearedPreviousCache;
    private final MainActivity activity;
    private final ContentResolver resolver;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final File cacheDirectory;
    private final ShareCache cache;
    private final ArrayList<JSONObject> waiting = new ArrayList<>();
    private boolean ready;
    private volatile boolean closed;

    SharedPhotos(MainActivity activity) {
        this.activity = activity;
        resolver = activity.getContentResolver();
        cacheDirectory = new File(activity.getCacheDir(), "shared");
        cache = new ShareCache(cacheDirectory, BATCH_LIMIT * 2, CACHE_LIMIT, BYTE_LIMIT);
        worker.execute(new Runnable() {
            @Override public void run() { clearPreviousCache(cacheDirectory); }
        });
    }

    void receive(Intent intent) {
        if (closed || intent == null || (!Intent.ACTION_SEND.equals(intent.getAction())
            && !Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction()))) return;
        LinkedHashSet<Uri> uris = new LinkedHashSet<>();
        try {
            ClipData clip = intent.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) {
                    addUri(uris, clip.getItemAt(i).getUri());
                }
            }
            if (Intent.ACTION_SEND.equals(intent.getAction())) {
                Uri uri = Build.VERSION.SDK_INT >= 33
                    ? intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class)
                    : intent.getParcelableExtra(Intent.EXTRA_STREAM);
                addUri(uris, uri);
            } else {
                ArrayList<Uri> streams = Build.VERSION.SDK_INT >= 33
                    ? intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri.class)
                    : intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (streams != null) {
                    for (Uri uri : streams) addUri(uris, uri);
                }
            }
        } catch (RuntimeException error) {
            // A malformed share can still contain usable ClipData.
        }
        int expected = Math.max(1, uris.size());
        String sharedType = intent.getType();
        worker.execute(new Runnable() {
            @Override public void run() {
                post("start", expected, 0, null);
                int attempts = 0;
                for (Uri uri : uris) {
                    if (closed || Thread.currentThread().isInterrupted() || attempts >= BATCH_LIMIT) break;
                    JSONObject entry = describe(uri, sharedType);
                    post("file", expected, ++attempts, entry);
                }
                post("finish", expected, expected, null);
            }
        });
    }

    private void addUri(LinkedHashSet<Uri> uris, Uri value) {
        if (value != null) uris.add(value);
    }

    private static synchronized void clearPreviousCache(File directory) {
        if (clearedPreviousCache) return;
        clearedPreviousCache = true;
        File[] files = directory.listFiles();
        if (files == null) return;
        for (File file : files) {
            if (file.getName().matches("photo-[0-9]+\\.tmp|[0-9a-f-]{36}")) file.delete();
        }
    }

    private JSONObject describe(Uri uri, String sharedType) {
        if (!"content".equals(uri.getScheme())) return null;
        try {
            String type = resolver.getType(uri);
            if (type == null || "application/octet-stream".equals(type)) type = sharedType;
            String name = null;
            try (Cursor cursor = resolver.query(uri, new String[] {
                OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE
            }, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (index >= 0) name = cursor.getString(index);
                    index = cursor.getColumnIndex(OpenableColumns.SIZE);
                    if (index >= 0 && !cursor.isNull(index) && cursor.getLong(index) > BYTE_LIMIT) return null;
                }
            } catch (RuntimeException ignored) {
                // The provider can omit display information and still supply a stream.
            }
            boolean image = type != null && type.startsWith("image/") && !type.equals("image/svg+xml");
            boolean byName = name != null && name.toLowerCase(Locale.ROOT)
                .matches(".*\\.(jpe?g|png|webp|avif|gif|bmp|tiff?|heic|heif|nef|nrw|dng|arw|cr2|cr3|raf|rw2|orf|pef|srw|3fr|iiq|mos|rwl|x3f)$");
            if (!image && !byName) return null;
            String extension = type == null ? null : MimeTypeMap.getSingleton().getExtensionFromMimeType(type);
            if (name == null || name.isEmpty()) name = "分享的照片" + (extension == null ? "" : "." + extension);
            String key = UUID.randomUUID().toString();
            JSONObject entry = new JSONObject();
            entry.put("path", "/incoming/" + key);
            entry.put("name", name);
            entry.put("type", image && type != null && type.length() <= 90 ? type : "application/octet-stream");
            return cache.store(key, new ShareCache.Source() {
                @Override public InputStream open() throws IOException {
                    return resolver.openInputStream(uri);
                }
            }) ? entry : null;
        } catch (JSONException | IOException | RuntimeException error) {
            return null;
        }
    }

    private void post(String phase, int expected, int processed, JSONObject entry) {
        if (closed) return;
        JSONObject result = new JSONObject();
        try {
            result.put("phase", phase);
            result.put("expected", expected);
            result.put("processed", processed);
            if (entry != null) result.put("entry", entry);
        } catch (JSONException ignored) {
            return;
        }
        activity.runOnUiThread(new Runnable() {
            @Override public void run() {
                if (closed) return;
                if (ready) activity.deliverSharedPhotos(result);
                else waiting.add(result);
            }
        });
    }

    @JavascriptInterface
    public void ready() {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() {
                if (closed) return;
                ready = true;
                for (JSONObject batch : waiting) activity.deliverSharedPhotos(batch);
                waiting.clear();
            }
        });
    }

    WebResourceResponse open(String path) {
        if (path == null || !path.startsWith("/incoming/")) return null;
        try {
            InputStream stream = cache.take(path.substring("/incoming/".length()));
            if (stream == null) return null;
            return new WebResourceResponse("application/octet-stream", null, 200, "OK",
                Collections.singletonMap("Cache-Control", "no-store"), stream);
        } catch (IOException | RuntimeException error) {
            return null;
        }
    }

    void close() {
        closed = true;
        worker.shutdownNow();
        cache.close();
        waiting.clear();
    }
}
