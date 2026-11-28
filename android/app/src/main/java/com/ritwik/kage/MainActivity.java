package com.ritwik.kage;

import android.content.ComponentCallbacks2;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/**
 * KAGE's Android shell: the game full screen (no status or navigation bar; a swipe from the edge shows them for a
 * moment), the screen kept awake while playing, music allowed to start without a tap, the back button handed to the
 * game, and the system's low-memory warning passed on to it (see native/MEMORY.md).
 */
public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        immersive();
        WebView wv = webView();
        if (wv != null) {
            wv.getSettings().setMediaPlaybackRequiresUserGesture(false);
            wv.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        }
        // back: the game decides (pause a run, close a screen, go home); at the home screen it leaves the app
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView w = webView();
                if (w == null) {
                    finish();
                    return;
                }
                w.evaluateJavascript("(window.__kageBack && window.__kageBack()) ? 1 : 0", (v) -> {
                    if (!"1".equals(v)) finish();
                });
            }
        });
    }

    private WebView webView() {
        return getBridge() != null ? getBridge().getWebView() : null;
    }

    private void immersive() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.hide(WindowInsetsCompat.Type.systemBars());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    // Android: the system is short of memory while we are in the foreground — tell the game
    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level == ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW || level == ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL) {
            WebView w = webView();
            if (w != null) w.post(() -> w.evaluateJavascript("window.dispatchEvent(new Event('kage:memorywarning'))", null));
        }
    }
}
