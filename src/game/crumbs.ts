/**
 * Crash breadcrumbs. A phone can freeze or kill the page outright (no error is ever thrown), so the
 * game keeps a tiny diary in localStorage: what it is doing right now (each heavy step is written
 * just BEFORE it starts) and a heartbeat with distance, frame rate and resolution. If the page dies
 * mid-play, the diary is still marked "live" on the next launch, and the app shows what it was doing.
 */
/**
 * Remove a texture AND release its canvas right away. iPhone Safari keeps a discarded canvas's memory
 * until a garbage collection that may come far too late; shrinking it to 0×0 frees it now. Without this,
 * ground pieces painted during a long duel piled up until iOS killed the page (black screen, frozen).
 */
export function freeTexture(tm: { exists(k: string): boolean; get(k: string): { source: { image: unknown }[] }; remove(k: string): unknown }, key: string) {
  if (!tm.exists(key)) return;
  const imgs = tm.get(key).source.map((s) => s.image);
  tm.remove(key);
  for (const im of imgs) releaseCanvas(im);
}
export function releaseCanvas(c: unknown) {
  if (typeof HTMLCanvasElement !== "undefined" && c instanceof HTMLCanvasElement) {
    c.width = 0;
    c.height = 0;
  }
}

const KEY = "kage.crumb.v1";
type Crumb = Record<string, string | number | boolean | null>;
let cur: Crumb = {};
let lastWrite = 0;

function write() {
  try {
    localStorage.setItem(KEY, JSON.stringify(cur));
  } catch {
    /* storage full or blocked: the diary is best-effort */
  }
}

/** A heavy step is about to start (painting a layer, building a boss...). Written immediately. */
export function crumb(op: string) {
  // does not mark the diary live: painting also happens on the menus, where quitting is normal
  const now = Date.now();
  // a rolling log of the last steps (repeated steps of one kind collapse into one line with a count)
  const log = typeof cur.log === "string" && cur.log ? (cur.log as string).split("\n") : [];
  const kind = op.replace(/\d+/g, "#");
  const last = log[log.length - 1];
  if (last && last.slice(last.indexOf(" ") + 1).replace(/ ×\d+$/, "").replace(/\d+/g, "#") === kind) {
    const m = last.match(/ ×(\d+)$/);
    log[log.length - 1] = `${last.split(" ")[0]} ${op} ×${(m ? +m[1] : 1) + 1}`;
  } else log.push(`${(now % 100000) / 1000} ${op}`);
  cur = { ...cur, op, opAt: now, log: log.slice(-15).join("\n") };
  write();
}

/** Heartbeat during play (throttled to twice a second). */
export function beat(state: Crumb) {
  const now = Date.now();
  if (now - lastWrite < 500) return;
  lastWrite = now;
  cur = { ...cur, ...state, hb: now, live: true };
  write();
}

/** Play stopped normally (pause, menus, app in the background): a death now is not a freeze. */
export function settle() {
  if (!cur.live) return;
  cur = { ...cur, live: false };
  write();
}

/** Read the diary left by the previous launch, if it ended mid-play. Call before anything writes. */
export function previousFreeze(): Crumb | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Crumb;
    const at = Number(c.hb ?? c.opAt ?? 0);
    if (!c.live || !at || Date.now() - at > 3 * 864e5) return null;
    return c;
  } catch {
    return null;
  }
}

export function clearFreeze() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  cur = {};
}
