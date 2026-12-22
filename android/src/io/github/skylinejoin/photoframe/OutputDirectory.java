package io.github.skylinejoin.photoframe;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

public final class OutputDirectory {
    private static final String TREE = "output_tree";
    private static final String LABEL = "output_label";
    private static final int URI_PERMISSIONS = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private final MainActivity activity;
    private final SharedPreferences preferences;
    private volatile ExportedPhoto lastExport;

    private static final class ExportedPhoto {
        final Uri uri;
        final String mime;

        ExportedPhoto(Uri uri, String mime) {
            this.uri = uri;
            this.mime = mime;
        }
    }

    OutputDirectory(MainActivity activity) {
        this.activity = activity;
        preferences = activity.getSharedPreferences("skyline-photoframe_output", MainActivity.MODE_PRIVATE);
    }

    Uri tree() {
        String saved = preferences.getString(TREE, null);
        return saved == null ? null : Uri.parse(saved);
    }

    String documentId(Uri tree) {
        return DocumentsContract.getTreeDocumentId(tree);
    }

    void accept(Intent result) {
        Uri selected = result.getData();
        if (selected == null || !DocumentsContract.isTreeUri(selected)) return;
        try {
            int allowed = result.getFlags() & URI_PERMISSIONS;
            if ((allowed & Intent.FLAG_GRANT_WRITE_URI_PERMISSION) == 0) {
                Toast.makeText(activity, "这个目录没有写入权限", Toast.LENGTH_SHORT).show();
                return;
            }
            activity.getContentResolver().takePersistableUriPermission(selected, allowed);
            Uri previous = tree();
            preferences.edit().putString(TREE, selected.toString()).putString(LABEL, displayName(selected)).apply();
            if (previous != null && !previous.equals(selected)) release(previous);
            activity.notifyOutputDirectory(outputLabel());
        } catch (RuntimeException failure) {
            Toast.makeText(activity, "无法使用这个输出目录", Toast.LENGTH_SHORT).show();
        }
    }

    private Uri document(Uri tree) {
        return DocumentsContract.buildDocumentUriUsingTree(tree, documentId(tree));
    }

    private String displayName(Uri tree) {
        try (Cursor cursor = activity.getContentResolver().query(document(tree),
            new String[] { DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) return cursor.getString(0);
        } catch (RuntimeException ignored) {
            // Some providers do not expose a display name for their root.
        }
        return documentId(tree);
    }

    private void release(Uri uri) {
        try {
            activity.getContentResolver().releasePersistableUriPermission(uri, URI_PERMISSIONS);
        } catch (RuntimeException ignored) {
            // Android may already have removed a provider's grant.
        }
    }

    void exported(Uri uri, String mime) {
        lastExport = new ExportedPhoto(uri, mime);
    }

    @JavascriptInterface
    public String outputLabel() {
        return preferences.getString(LABEL, "相册 › Skyline PhotoFrame");
    }

    @JavascriptInterface
    public void choose() {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.chooseOutputDirectory(); }
        });
    }

    @JavascriptInterface
    public void useGallery() {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() {
                Uri previous = tree();
                preferences.edit().remove(TREE).remove(LABEL).apply();
                if (previous != null) release(previous);
                activity.notifyOutputDirectory(outputLabel());
            }
        });
    }

    @JavascriptInterface
    public void open() {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() {
                Uri outputTree = tree();
                Intent intent = new Intent(Intent.ACTION_VIEW);
                if (outputTree != null) {
                    intent.setDataAndType(document(outputTree), DocumentsContract.Document.MIME_TYPE_DIR);
                } else if (lastExport != null) {
                    ExportedPhoto recent = lastExport;
                    intent.setDataAndType(recent.uri, recent.mime);
                } else {
                    intent = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_GALLERY);
                }
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try {
                    activity.startActivity(intent);
                } catch (ActivityNotFoundException | SecurityException ignored) {
                    activity.browseOutput(outputTree == null ? null : document(outputTree));
                }
            }
        });
    }

    @JavascriptInterface
    public void copyText(String text) {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() {
                ClipboardManager clipboard = activity.getSystemService(ClipboardManager.class);
                if (clipboard != null) clipboard.setPrimaryClip(ClipData.newPlainText("Skyline PhotoFrame相机信息", text));
            }
        });
    }
}
