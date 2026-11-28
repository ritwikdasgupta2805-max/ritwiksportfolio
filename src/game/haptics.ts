/**
 * A short haptic tap on mobile.
 *  - The native app (Capacitor): the Haptics plugin (Taptic Engine / Android haptics).
 *  - Android browsers: the Vibration API.
 *  - iPhone browsers (iOS 18+): there is no Vibration API, but toggling a native
 *    `<input type="checkbox" switch>` plays the system haptic tick. WebKit only allows it
 *    inside a user gesture, and a touch only counts as one when it ends — so a kill marks a
 *    tap as pending and the tap plays as the finger lifts (a kill lands well inside a tap).
 */
import { prefs } from "./prefs";

type NativeHaptics = { impact: (o: { style: string }) => void };
let label: HTMLLabelElement | null = null;
let pending = 0;
let pendingStrong = false;

function iosSwitch() {
  if (label || typeof document === "undefined") return label;
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.id = "kage-haptic";
  // kept in the viewport (WebKit ignores fully hidden controls), invisible and untouchable
  const css = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0.01;pointer-events:none;z-index:-1";
  input.style.cssText = css;
  label = document.createElement("label");
  label.htmlFor = input.id;
  label.style.cssText = css;
  input.setAttribute("aria-hidden", "true");
  input.tabIndex = -1;
  label.setAttribute("aria-hidden", "true");
  document.body.append(input, label);
  return label;
}

const native = (): NativeHaptics | undefined =>
  (globalThis as unknown as { Capacitor?: { Plugins?: { Haptics?: NativeHaptics } } }).Capacitor?.Plugins?.Haptics;
const canVibrate = () => typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
const isIOS = () => typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

let last = 0;
/** play a tap now where the platform allows it; on iPhone browsers, as the finger lifts */
export function haptic(ms = 18) {
  if (!prefs.haptics) return;
  const now = performance.now();
  if (now - last < 45) return;
  last = now;
  try {
    const n = native();
    if (n) return void n.impact({ style: ms >= 30 ? "MEDIUM" : "LIGHT" });
    if (canVibrate() && !isIOS()) return void navigator.vibrate(ms);
    pending = now;
    pendingStrong = ms >= 30;
  } catch {
    /* no haptics here */
  }
}

/** play a pending tap inside a user gesture (touch end) */
function flush() {
  if (!pending || performance.now() - pending > 700) return;
  pending = 0;
  try {
    const l = iosSwitch();
    l?.click();
    if (pendingStrong) setTimeout(() => l?.click(), 0);
  } catch {
    /* ignore */
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("touchend", flush, { capture: true, passive: true });
  document.addEventListener("pointerup", flush, { capture: true, passive: true });
  document.addEventListener("click", flush, { capture: true, passive: true });
}
