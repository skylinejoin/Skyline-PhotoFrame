package io.github.skylinejoin.photoframe;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final int PICK_PHOTOS = 1;
    private static final int PICK_DIRECTORY = 2;
    private static final int BROWSE_DIRECTORY = 3;
    private static final int CREATE_PRESET_FILE = 4;
    private static final int LIGHT_BACKGROUND = Color.rgb(243, 241, 236);
    private static final int DARK_BACKGROUND = Color.rgb(28, 25, 22);
    private ValueCallback<Uri[]> chooser;
    private GalleryWriter gallery;
    private OutputDirectory directory;
    private SharedPhotos sharedPhotos;
    private PresetFileWriter presetFile;
    private WebView webView;
    private FrameLayout editorRoot;
    private int editorBackground;
    private boolean darkAppearance;
    private boolean fullscreen;
    private boolean backPending;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        editorRoot = root;
        darkAppearance = systemDark();
        editorBackground = darkAppearance ? DARK_BACKGROUND : LIGHT_BACKGROUND;
        root.setBackgroundColor(editorBackground);
        root.setForceDarkAllowed(false);
        setContentView(root);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(editorBackground);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.post(new Runnable() {
                @Override
                public void run() {
                    applySystemBarAppearance();
                }
            });
            root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                    Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    Insets keyboard = insets.getInsets(WindowInsets.Type.ime());
                    view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
                    return WindowInsets.CONSUMED;
                }
            });
        } else {
            applySystemBarAppearance();
        }

        directory = new OutputDirectory(this);
        gallery = new GalleryWriter(getContentResolver(), directory);
        sharedPhotos = new SharedPhotos(this);
        presetFile = new PresetFileWriter(this);
        webView = new WebView(this);
        webView.setBackgroundColor(editorBackground);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(false);
        webView.getSettings().setAllowContentAccess(true);
        webView.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.addJavascriptInterface(gallery, "SkylinePhotoFrameAndroid");
        webView.addJavascriptInterface(directory, "SkylinePhotoFrameDirectory");
        webView.addJavascriptInterface(sharedPhotos, "SkylinePhotoFrameShare");
        webView.addJavascriptInterface(presetFile, "SkylinePhotoFramePresetFile");
        webView.addJavascriptInterface(new EditorView(), "SkylinePhotoFrameView");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && ASSET_HOST.equals(uri.getHost())) {
                    if ("GET".equals(request.getMethod()) && !request.isForMainFrame()) {
                        WebResourceResponse shared = sharedPhotos.open(uri.getPath());
                        if (shared != null) return shared;
                    }
                    return localAsset(uri);
                }
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (chooser != null) {
                    callback.onReceiveValue(null);
                    return true;
                }
                chooser = callback;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("*/*");
                pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(pick, PICK_PHOTOS);
                } catch (ActivityNotFoundException | SecurityException error) {
                    chooser.onReceiveValue(null);
                    chooser = null;
                    Toast.makeText(MainActivity.this, "找不到系统选图应用", Toast.LENGTH_SHORT).show();
                }
                return true;
            }
        });
        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        webView.loadUrl("https://" + ASSET_HOST + "/www/index.html");
        sharedPhotos.receive(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        sharedPhotos.receive(intent);
    }

    private boolean systemDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
    }

    @Override
    public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        if (webView != null) webView.evaluateJavascript(
            "window.onSkylinePhotoFrameSystemModeChanged && window.onSkylinePhotoFrameSystemModeChanged(" + systemDark() + ")", null);
    }

    private void applySystemBarAppearance() {
        if (editorRoot != null) editorRoot.setBackgroundColor(editorBackground);
        if (webView != null) webView.setBackgroundColor(editorBackground);
        getWindow().setNavigationBarColor(editorBackground);
        View decor = getWindow().getDecorView();
        boolean light = !darkAppearance && !fullscreen;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controls = decor.getWindowInsetsController();
            if (controls != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controls.setSystemBarsAppearance(light ? mask : 0, mask);
            }
        } else {
            getWindow().setStatusBarColor(editorBackground);
            int flags = light ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0;
            if (fullscreen) flags |= View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
            decor.setSystemUiVisibility(flags);
        }
    }

    void deliverSharedPhotos(JSONObject data) {
        if (webView != null) webView.evaluateJavascript(
            "window.onSkylinePhotoFrameSharedPhotos && window.onSkylinePhotoFrameSharedPhotos(" + data + ")", null);
    }

    @Override
    public void onBackPressed() {
        if (backPending || isFinishing() || isDestroyed()) return;
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        backPending = true;
        webView.evaluateJavascript("Boolean(window.onSkylinePhotoFrameBack && window.onSkylinePhotoFrameBack())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) {
                backPending = false;
                if (!"true".equals(handled) && !isFinishing() && !isDestroyed()) MainActivity.super.onBackPressed();
            }
        });
    }

    public final class EditorView {
        @JavascriptInterface
        public boolean isSystemDark() {
            return systemDark();
        }

        @JavascriptInterface
        public void applyAppearance(String background, boolean dark) {
            if (background == null || !background.matches("#[0-9a-fA-F]{6}")) return;
            final int color = Color.parseColor(background);
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    editorBackground = color;
                    darkAppearance = dark;
                    applySystemBarAppearance();
                }
            });
        }

        @JavascriptInterface
        public void setEditorOrientation(String mode) {
            final int orientation;
            if ("system".equals(mode)) orientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
            else if ("portrait".equals(mode)) orientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
            else if ("landscape".equals(mode)) orientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
            else return;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (getRequestedOrientation() != orientation) setRequestedOrientation(orientation);
                }
            });
        }

        @JavascriptInterface
        public void invalidate() {
            WebView editor = webView;
            if (editor != null) editor.postInvalidateOnAnimation();
        }

        @JavascriptInterface
        public void setFullscreen(boolean full) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    fullscreen = full;
                    View decor = getWindow().getDecorView();
                    if (Build.VERSION.SDK_INT >= 30) {
                        WindowInsetsController controls = decor.getWindowInsetsController();
                        if (controls != null && full) {
                            controls.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                            controls.hide(WindowInsets.Type.systemBars());
                        } else if (controls != null) controls.show(WindowInsets.Type.systemBars());
                    }
                    applySystemBarAppearance();
                }
            });
        }
    }

    private WebResourceResponse localAsset(Uri uri) {
        String path = uri.getPath();
        if (path != null && path.startsWith("/www/") && !path.contains("..") && !path.contains("\\")) {
            String extension = MimeTypeMap.getFileExtensionFromUrl(path).toLowerCase(Locale.ROOT);
            String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
            if ("html".equals(extension)) type = "text/html";
            if ("css".equals(extension)) type = "text/css";
            if ("js".equals(extension)) type = "application/javascript";
            if ("wasm".equals(extension)) type = "application/wasm";
            if ("woff2".equals(extension)) type = "font/woff2";
            if ("ttf".equals(extension)) type = "font/ttf";
            if ("svg".equals(extension)) type = "image/svg+xml";
            try {
                return new WebResourceResponse(type == null ? "application/octet-stream" : type, "UTF-8",
                    200, "OK", Collections.singletonMap("X-Content-Type-Options", "nosniff"),
                    getAssets().open(path.substring(1)));
            } catch (IOException ignored) {
                // Respond with a local 404.
            }
        }
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == CREATE_PRESET_FILE) {
            presetFile.selected(result == RESULT_OK && data != null ? data.getData() : null, result == RESULT_CANCELED);
            return;
        }
        if (request == PICK_DIRECTORY && result == RESULT_OK && data != null) {
            directory.accept(data);
            return;
        }
        if (request != PICK_PHOTOS || chooser == null) return;
        Uri[] selection = WebChromeClient.FileChooserParams.parseResult(result, data);
        if (result == RESULT_OK && data != null && data.getClipData() != null) {
            selection = new Uri[data.getClipData().getItemCount()];
            for (int i = 0; i < selection.length; i++) selection[i] = data.getClipData().getItemAt(i).getUri();
        }
        if (selection != null) {
            for (Uri item : selection) {
                if (item == null || !"content".equals(item.getScheme())) {
                    selection = null;
                    break;
                }
            }
        }
        ValueCallback<Uri[]> callback = chooser;
        chooser = null;
        callback.onReceiveValue(selection);
    }

    void chooseOutputDirectory() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        try {
            startActivityForResult(intent, PICK_DIRECTORY);
        } catch (ActivityNotFoundException | SecurityException ignored) {
            Toast.makeText(this, "找不到系统目录选择器", Toast.LENGTH_SHORT).show();
        }
    }

    void choosePresetFile(String filename) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        try {
            startActivityForResult(intent, CREATE_PRESET_FILE);
        } catch (ActivityNotFoundException | SecurityException ignored) {
            notifyPresetDestination("failed");
        }
    }

    void notifyPresetDestination(String state) {
        if (webView != null) webView.evaluateJavascript(
            "window.onSkylinePhotoFramePresetDestination && window.onSkylinePhotoFramePresetDestination(" + JSONObject.quote(state) + ")", null);
    }

    void browseOutput(Uri initial) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*");
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        if (initial != null) intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, initial);
        try {
            startActivityForResult(intent, BROWSE_DIRECTORY);
        } catch (ActivityNotFoundException | SecurityException ignored) {
            Toast.makeText(this, "找不到可打开输出位置的应用", Toast.LENGTH_SHORT).show();
        }
    }

    void notifyOutputDirectory(String label) {
        if (webView != null) webView.evaluateJavascript(
            "window.onSkylinePhotoFrameDirectoryChanged && window.onSkylinePhotoFrameDirectoryChanged(" + JSONObject.quote(label) + ")", null);
    }

    @Override
    protected void onDestroy() {
        if (chooser != null) chooser.onReceiveValue(null);
        if (gallery != null) gallery.cancelSave();
        if (presetFile != null) presetFile.cancelSave();
        if (sharedPhotos != null) sharedPhotos.close();
        if (webView != null) {
            ((FrameLayout) webView.getParent()).removeView(webView);
            webView.removeJavascriptInterface("SkylinePhotoFrameAndroid");
            webView.removeJavascriptInterface("SkylinePhotoFrameDirectory");
            webView.removeJavascriptInterface("SkylinePhotoFrameShare");
            webView.removeJavascriptInterface("SkylinePhotoFramePresetFile");
            webView.removeJavascriptInterface("SkylinePhotoFrameView");
            webView.destroy();
        }
        super.onDestroy();
    }
}
