package io.github.skylinejoin.photoframe;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import java.io.IOException;
import java.io.OutputStream;

public final class GalleryWriter {
    private static final int MAX_BYTES = 160 * 1024 * 1024;
    private final ContentResolver resolver;
    private final OutputDirectory directory;
    private Uri pending;
    private boolean customPending;
    private OutputStream output;
    private String mime;
    private int written;

    GalleryWriter(ContentResolver resolver, OutputDirectory directory) {
        this.resolver = resolver;
        this.directory = directory;
    }

    @JavascriptInterface
    public synchronized boolean beginSave(String name, String mimeType) {
        if (pending != null || name == null || (!"image/jpeg".equals(mimeType) && !"image/png".equals(mimeType)
            && !"image/webp".equals(mimeType))) return false;
        mime = mimeType;
        String filename = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, filename);
        values.put(MediaStore.Images.Media.MIME_TYPE, mime);
        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Skyline PhotoFrame");
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        try {
            Uri tree = directory.tree();
            customPending = tree != null;
            if (customPending) {
                Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree, directory.documentId(tree));
                pending = DocumentsContract.createDocument(resolver, parent, mime, filename);
            } else {
                pending = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
            }
            if (pending != null) output = resolver.openOutputStream(pending, "w");
            if (output != null) {
                written = 0;
                return true;
            }
        } catch (IOException | RuntimeException ignored) {
            // Report the error to the editor and discard the pending record.
        }
        cancelSave();
        return false;
    }

    @JavascriptInterface
    public synchronized boolean appendSave(String encoded) {
        if (output == null || encoded.length() > 350_000) return false;
        try {
            byte[] bytes = Base64.decode(encoded, Base64.NO_WRAP);
            if (written + bytes.length > MAX_BYTES) return false;
            output.write(bytes);
            written += bytes.length;
            return true;
        } catch (IOException | RuntimeException error) {
            return false;
        }
    }

    @JavascriptInterface
    public synchronized boolean finishSave() {
        if (output == null || written == 0) return false;
        try {
            output.close();
            output = null;
            ContentValues values = new ContentValues();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            if (customPending || resolver.update(pending, values, null, null) == 1) {
                directory.exported(pending, mime);
                pending = null;
                return true;
            }
        } catch (IOException | RuntimeException ignored) {
            // The editor can retry after this pending record is removed.
        }
        cancelSave();
        return false;
    }

    @JavascriptInterface
    public synchronized void cancelSave() {
        if (output != null) {
            try {
                output.close();
            } catch (IOException ignored) {
                // Deletion below also removes an incompletely written file.
            }
            output = null;
        }
        if (pending != null) {
            try {
                if (customPending) DocumentsContract.deleteDocument(resolver, pending);
                else resolver.delete(pending, null, null);
            } catch (IOException | RuntimeException ignored) {
                // Android can expire pending MediaStore entries.
            }
            pending = null;
        }
        customPending = false;
        written = 0;
    }
}
