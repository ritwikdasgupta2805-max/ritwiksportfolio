# KAGE native app: memory and graphics safety

The game already protects a run on its own (web and app alike):

| Trouble | What the game sees | What it does |
| --- | --- | --- |
| The phone resets the graphics (GPU memory) | `webglcontextlost` / `webglcontextrestored` on the canvas | pauses, shows **GRAPHICS INTERRUPTED · WAITING…**; when the graphics come back it repaints the scenery and offers **RESUME**; if they never come back (6 s), **RELOAD** |
| The device is straining (two freezes over 0.7 s within 15 s) | frame timing | frees textures not on screen, lowers resolution a step, pauses with **PHONE RUNNING LOW · RESUME** |
| Level 6 scenery late on a slow connection | a panorama chunk missing from the screen for 2.5 s | pauses with **SLOW CONNECTION**, **RESUME** once it has arrived |

What only the app can add is the **operating system's own low-memory warning**, which arrives *before* iOS or Android
kills anything. The game listens for it already — either of these, from the native side, triggers the same
protection as the strain watchdog (free memory, lower resolution, pause with **PHONE RUNNING LOW**):

```js
window.dispatchEvent(new Event("kage:memorywarning"));
// or
window.__kageMemoryWarning?.();
```

The app shell only has to forward the warning. Add these when the Capacitor project is generated
(`npx cap add ios`, `npx cap add android`).

## iOS (`ios/App/App/MainViewController.swift`)

Point `Main.storyboard`'s view controller at this class (Custom Class: `MainViewController`, Module: `App`).

```swift
import UIKit
import WebKit
import Capacitor

class MainViewController: CAPBridgeViewController {
    // iOS: memory is running low — tell the game before the system has to kill anything
    override func didReceiveMemoryWarning() {
        super.didReceiveMemoryWarning()
        webView?.evaluateJavaScript("window.dispatchEvent(new Event('kage:memorywarning'))", completionHandler: nil)
    }
}
```

If iOS ever kills the web content process anyway (the classic blank screen in a WKWebView app), the web view has
to be reloaded. Check on a device whether Capacitor's bridge already does this (background the app, open several
heavy apps, return to it). If the screen stays blank, reload it from `MainViewController` by handling
`webViewWebContentProcessDidTerminate(_:)` and calling `webView.reload()`. The player then lands on the game's
home screen with their saved progress.

## Android (`android/app/src/main/java/.../MainActivity.java`)

```java
import android.content.ComponentCallbacks2;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    // Android: the system is short of memory while we are in the foreground — tell the game
    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level == ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW || level == ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL) {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().post(() ->
                    getBridge().getWebView().evaluateJavascript("window.dispatchEvent(new Event('kage:memorywarning'))", null));
            }
        }
    }
}
```

## Also for the app build

- Bundle the Level 6 panoramas (`public/art/volc-pano-*.webp`) in the app, as Capacitor does with everything
  in the web build: the slow-connection pause then never appears in the app.
- Test on a real iPhone: Safari's Web Inspector → Timelines → Memory while playing Levels 4 and 6.
