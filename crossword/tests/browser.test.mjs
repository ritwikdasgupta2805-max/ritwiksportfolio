// End-to-end tests in a real browser (Playwright + Chrome).
//   node crossword/tests/browser.test.mjs            (needs the "playwright" package available)
// Serves the whole site from this repo on a local port, so GRID POP and KAGE are checked too.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg' };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  try {
    const body = await readFile(join(SITE, p));
    res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise((r) => server.listen(0, r));
const BASE = `http://localhost:${server.address().port}`;
const URL_ = `${BASE}/crossword/`;

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const results = [];
async function scenario(name, fn) {
  const t = Date.now();
  try { await fn(); results.push(['✓', name, Date.now() - t]); }
  catch (e) {
    results.push(['✗', name, Date.now() - t, e]);
    if (process.env.SHOTS && lastPage) await lastPage.screenshot({ path: `${process.env.SHOTS}/fail-${results.length}.png` }).catch(() => {});
  }
}

/** A fresh phone context with console-error capture. */
let lastPage = null;
async function phone({ date } = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  lastPage = page;
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (date) await page.clock.setFixedTime(new Date(date));
  return { ctx, page, errors };
}
async function boot(page, { skipHelp = true } = {}) {
  await page.goto(URL_);
  await page.waitForFunction(() => window.__cwBooted);
  await page.waitForTimeout(600); // the first-visit how-to opens shortly after boot
  if (skipHelp && await page.locator('.cw-modal--howto').count()) { await page.click('.cw-modal--howto button.cw-btn'); await page.waitForSelector('.cw-modal-layer', { state: 'detached' }); }
  await page.waitForTimeout(300);
}
const game = (page, fn, arg) => page.evaluate(([f, a]) => {
  const s = window.__crossword.screen;
  // eslint-disable-next-line no-new-func
  return new Function('s', 'a', f)(s, a);
}, [fn, arg]);
/** Type every answer through the on-screen keyboard (or physical keys with keys=true). */
async function solveAll(page, { keys = false, skipLast = false } = {}) {
  const entries = await game(page, 'return s.model.entries.map((e) => ({ k: e.k, cells: e.cells }));');
  for (let n = 0; n < entries.length; n++) {
    const e = entries[n];
    const todo = await game(page, 'const e = s.model.entries[a]; return e.cells.filter((i) => !s.game.isLocked(i)).map((i) => [i, s.model.cells[i].solution]);', e.k);
    for (let j = 0; j < todo.length; j++) {
      const [i, ch] = todo[j];
      if (skipLast && n === entries.length - 1 && j === todo.length - 1) return { last: [i, ch], k: e.k };
      if (await game(page, 'return s.game.isLocked(a);', i)) continue;
      await game(page, 'const e = s.model.entries[a.k]; s.game.selectEntry(e.k); s.game.tap(a.i); if (s.game.current().k !== e.k) s.game.toggleDir();', { k: e.k, i });
      if (keys) await page.keyboard.press(ch);
      else await page.click(`.cw-key[aria-label="${ch}"]`);
    }
  }
  return null;
}

// ─────────────────────────────────────────────
await scenario('home loads on a phone with no console errors', async () => {
  const { ctx, page, errors } = await phone();
  await boot(page, { skipHelp: false });
  assert.ok(await page.locator('.cw-modal--howto').isVisible(), 'how-to shows on first visit');
  await page.click('.cw-modal--howto button.cw-btn');
  assert.ok(await page.locator('.cw-card--daily').isVisible());
  assert.ok(await page.locator('.cw-mode--journey').isVisible());
  assert.match(await page.locator('.cw-daily-status').innerText(), /New puzzle/);
  await page.reload(); await page.waitForFunction(() => window.__cwBooted); await page.waitForTimeout(400);
  assert.equal(await page.locator('.cw-modal--howto').count(), 0, 'how-to only once');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await scenario('selection, direction switching, typing, deleting, wrong and right words', async () => {
  const { ctx, page, errors } = await phone({ date: '2026-11-30T10:00:00' });
  await boot(page);
  await page.click('.cw-mode--journey');
  await page.waitForSelector('.cw-grid');
  // find a cell that belongs to both an across and a down word
  const both = await game(page, 'return s.model.cells.find((c) => !c.block && c.A >= 0 && c.D >= 0).i;');
  await page.click(`.cw-cell[data-i="${both}"]`);
  const d1 = await game(page, 'return s.game.sel.dir;');
  await page.click(`.cw-cell[data-i="${both}"]`);
  const d2 = await game(page, 'return s.game.sel.dir;');
  assert.notEqual(d1, d2, 'second tap switches direction');
  assert.match(await page.locator('.cw-cluebar-num').innerText(), d2 === 'A' ? /ACROSS/ : /DOWN/);
  // tapping the clue bar also switches
  await page.click('.cw-cluebar-body');
  assert.equal(await game(page, 'return s.game.sel.dir;'), d1);
  // highlighted word
  const wordLen = await game(page, 'return s.game.current().cells.length;');
  assert.equal(await page.locator('.cw-cell.is-word').count(), wordLen);
  // type a wrong full word → coral shake, nothing locked
  // starter letters are already in place and can't be typed over
  const givens = await game(page, 'return s.model.cells.filter((c) => s.game.isGiven(c.i)).map((c) => c.i);');
  assert.ok(givens.length >= 2, 'some letters are shown from the start');
  assert.equal(await page.locator('.cw-cell.is-given').count(), givens.length);
  const e = await game(page, 's.game.selectEntry(0); const e = s.game.current(); const open = e.cells.filter((i) => !s.game.isLocked(i)); return { cells: e.cells, open, ans: open.map((i) => s.model.cells[i].solution).join("") };');
  const wrong = e.ans.split('').map((c) => (c === 'Z' ? 'Q' : 'Z')).join('');
  for (const ch of wrong) await page.click(`.cw-key[aria-label="${ch}"]`);
  await page.waitForSelector('.cw-cell.cw-bad');
  assert.equal(await page.locator('.cw-cell.is-locked').count(), 0);
  // delete the whole word (starter letters stay)
  for (let i = 0; i < e.cells.length + 1; i++) await page.click('.cw-key[aria-label="Delete"]');
  assert.equal(await game(page, 'return a.map((i) => s.game.fills[i]).join("");', e.open), '');
  assert.ok(await game(page, 'return a.every((i) => s.game.fills[i] === s.model.cells[i].solution);', givens), 'starter letters survive deleting');
  // right word → lime confirmation and locked
  await game(page, 's.game.selectEntry(0);');
  for (const ch of e.ans) await page.click(`.cw-key[aria-label="${ch}"]`);
  await page.waitForSelector('.cw-cell.cw-ok');
  assert.ok(await page.locator('.cw-cell.is-locked').count() >= e.cells.length);
  // cursor moved on to another word
  assert.notEqual(await game(page, 'return s.game.current().k;'), 0);
  // next / previous clue buttons
  const k0 = await game(page, 'return s.game.current().k;');
  await page.click('[aria-label="Next clue"]');
  assert.notEqual(await game(page, 'return s.game.current().k;'), k0);
  // hide keyboard shows the clue list; tapping a clue jumps to it
  await page.click('[aria-label="Hide keyboard and show clues"]');
  assert.ok(await page.locator('.cw-clues').isVisible());
  const last = page.locator('.cw-clue').last();
  await last.click();
  assert.ok(await page.locator('.cw-keyboard').isVisible(), 'keyboard returns');
  assert.equal(await game(page, 'return s.game.current().k === s.model.entries.filter(x=>x.d==="D").slice(-1)[0].k;'), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await scenario('all three hints work and are limited', async () => {
  const { ctx, page, errors } = await phone();
  await boot(page);
  await page.click('.cw-mode--journey');
  await page.waitForSelector('.cw-grid');
  const e = await game(page, 's.game.selectEntry(1); const e = s.game.current(); const open = e.cells.filter((i) => !s.game.isLocked(i)); return { cells: open, ans: open.map((i) => s.model.cells[i].solution).join("") };');
  // type first open letter right, second wrong
  await page.click(`.cw-key[aria-label="${e.ans[0]}"]`);
  await page.click(`.cw-key[aria-label="${e.ans[1] === 'Z' ? 'Q' : 'Z'}"]`);
  await page.click('.cw-hint-btn');
  await page.click('text=Check word');
  await page.waitForSelector('.cw-cell.cw-bad');
  await page.waitForSelector('.cw-modal-layer', { state: 'detached' });
  await page.waitForTimeout(700);
  assert.equal(await game(page, 'return s.game.fills[a];', e.cells[1]), '', 'wrong letter cleared');
  assert.equal(await page.locator('.cw-hint-count').innerText(), '2');
  await page.click('.cw-hint-btn');
  await page.click('text=Reveal letter');
  await page.waitForSelector('.cw-modal-layer', { state: 'detached' });
  assert.equal(await game(page, 'return s.game.fills[a.i] === s.model.cells[a.i].solution;', { i: e.cells[1] }), true);
  assert.equal(await page.locator('.cw-cell.is-revealed').count(), 1);
  await page.click('.cw-hint-btn');
  assert.equal(await page.locator('.cw-hint-opt--word').count(), 0, 'no Reveal word without an ad provider (no fake ad buttons)');
  await page.click('text=Reveal letter');
  await page.waitForSelector('.cw-modal-layer', { state: 'detached' });
  await page.click('.cw-hint-btn');
  assert.equal(await page.locator('.cw-hint-opt:not([disabled])').count(), 0, 'all hint points spent');
  assert.ok(await page.locator('text=out of hints').isVisible());
  await page.click('text=Keep solving');
  await page.waitForSelector('.cw-modal-layer', { state: 'detached' });
  // with an ad provider plugged in, Reveal word appears behind an ad and works even with 0 points
  const shown = await page.evaluate(async () => {
    const v = localStorage.getItem('crossword_version');
    const m = await import(`/crossword/components/rewards.js?v=${v}`);
    window.__adCalls = [];
    m.setRewardProvider({ available: () => true, show: async (p) => { window.__adCalls.push(p); return window.__adOk !== false; } });
    return true;
  });
  assert.ok(shown);
  const target = await game(page, 'const e = s.model.entries.find((x) => x.cells.some((i) => !s.game.isLocked(i))); s.game.selectEntry(e.k); return e.k;');
  // a skipped ad reveals nothing
  await page.evaluate(() => { window.__adOk = false; });
  await page.click('.cw-hint-btn');
  assert.match(await page.locator('.cw-hint-opt--word').innerText(), /Ad/);
  await page.click('.cw-hint-opt--word');
  await page.waitForSelector('.cw-toast');
  assert.equal(await game(page, 'return s.model.entries[a].cells.every((i) => s.game.isLocked(i));', target), false);
  await page.waitForSelector('.cw-modal-layer', { state: 'detached' });
  // a finished ad reveals the word
  await page.evaluate(() => { window.__adOk = true; });
  await page.click('.cw-hint-btn');
  await page.click('.cw-hint-opt--word');
  await page.waitForFunction((k) => window.__crossword.screen.game.model.entries[k].cells.every((i) => window.__crossword.screen.game.isLocked(i)), target);
  assert.deepEqual(await page.evaluate(() => window.__adCalls), ['reveal_word', 'reveal_word']);
  assert.equal(await page.locator('.cw-hint-count').innerText(), '0', 'reveal word used no hint points');
  // with free hints used up, Check word and Reveal letter are still there behind an ad
  await game(page, 'const e = s.model.entries.find((x) => x.cells.some((i) => !s.game.isLocked(i))); s.game.selectEntry(e.k);');
  const before = await game(page, 'return s.model.cells.filter((c) => s.game.isLocked(c.i)).length;');
  await page.waitForSelector('.cw-modal-layer', { state: 'detached' });
  await page.click('.cw-hint-btn');
  assert.ok(await page.locator('.cw-hint-opt--letter.is-ad').isEnabled(), 'reveal letter offered behind an ad');
  assert.ok(await page.locator('.cw-hint-opt--check.is-ad').isEnabled(), 'check word offered behind an ad');
  await page.click('.cw-hint-opt--letter');
  await page.waitForFunction((n) => window.__crossword.screen.model.cells.filter((c) => window.__crossword.screen.game.isLocked(c.i)).length > n, before);
  assert.equal(await page.evaluate(() => window.__adCalls.slice(-1)[0]), 'reveal_letter');
  assert.equal(await page.locator('.cw-hint-count').innerText(), '0', 'ad hints never add to the free count');
  // reveal word on a fresh puzzle
  await game(page, 's.game.selectEntry(0);');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await scenario('daily: solve, celebrate once, streak, persistence, no reset on refresh', async () => {
  const { ctx, page, errors } = await phone({ date: '2026-11-30T09:00:00' });
  await boot(page);
  await page.click('.cw-card--daily .cw-btn');
  await page.waitForSelector('.cw-grid');
  const id = await game(page, 'return s.model.id;');
  // partial progress survives a refresh
  const r = await solveAll(page, { skipLast: true });
  await page.waitForTimeout(400);
  await page.reload(); await page.waitForFunction(() => window.__cwBooted); await page.waitForTimeout(300);
  assert.match(await page.locator('.cw-daily-status').innerText(), /In progress/);
  assert.match(await page.locator('.cw-card--daily .cw-btn').innerText(), /Continue/i);
  await page.click('.cw-card--daily .cw-btn');
  await page.waitForSelector('.cw-grid');
  assert.equal(await game(page, 'return s.model.id;'), id, 'same puzzle all day');
  const filled = await game(page, 'return s.game.fills.filter(Boolean).length;');
  const white = await game(page, 'return s.model.white;');
  assert.equal(filled, white - 1, 'all but one letter restored');
  // final letter
  await game(page, 's.game.selectEntry(a.k); s.game.tap(a.i); if (s.game.current().k !== a.k) s.game.toggleDir();', { k: r.k, i: r.last[0] });
  await page.click(`.cw-key[aria-label="${r.last[1]}"]`);
  await page.waitForSelector('.cw-cell.cw-final');
  await page.waitForSelector('.cw-cell.cw-wave');
  await page.waitForSelector('canvas.cw-confetti', { timeout: 4000 });
  await page.waitForSelector('.cw-modal--result', { timeout: 4000 });
  await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/daily-solved.png` : '/tmp/daily-solved.png' });
  assert.match(await page.locator('.cw-result-line').innerText(), /30 November/);
  assert.match(await page.locator('.cw-result-streak').innerText(), /1 day streak/);
  await page.click('text=Back home');
  // once today's daily is solved, the Journey takes over the hero card
  await page.waitForSelector('.cw-card--journey');
  assert.match(await page.locator('.cw-mode--daily').innerText(), /Solved/);
  // refresh / reopen: still solved, no second celebration
  await page.reload(); await page.waitForFunction(() => window.__cwBooted); await page.waitForTimeout(300);
  await page.click('.cw-mode--daily');
  await page.waitForSelector('.cw-done-banner');
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('.cw-modal--result').count(), 0, 'no celebration on reopen');
  assert.equal(await page.locator('canvas.cw-confetti').count(), 0);
  assert.match(await page.locator('.cw-done-banner').innerText(), /Solved in/);
  assert.equal(await game(page, 'return s.game.solved;'), true);
  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('crossword_save_v1')).stats.solved);
  assert.equal(stats, 1, 'counted once');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await scenario('daily dates: same date same puzzle, new date new puzzle, streaks across days', async () => {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const idFor = async (date) => {
    await page.clock.setFixedTime(new Date(date));
    await boot(page);
    await page.click('.cw-card--daily .cw-btn');
    await page.waitForSelector('.cw-grid');
    return game(page, 'return s.model.id;');
  };
  const a1 = await idFor('2026-12-01T08:00:00');
  const a2 = await idFor('2026-12-01T23:30:00');
  const b = await idFor('2026-12-02T00:10:00');
  assert.equal(a1, a2, 'same calendar day, same puzzle');
  assert.notEqual(a1, b, 'next day, new puzzle');
  // streak: solve Dec 1, Dec 2 → 2; skip Dec 3 → Dec 4 shows no streak, history kept
  const solveOn = async (date) => {
    await page.clock.setFixedTime(new Date(date));
    await boot(page);
    await page.click('.cw-card--daily .cw-btn');
    await page.waitForSelector('.cw-grid');
    await solveAll(page);
    await page.waitForSelector('.cw-modal--result', { timeout: 5000 });
    const txt = await page.locator('.cw-result-streak').innerText();
    await page.click('text=Back home');
    return txt;
  };
  assert.match(await solveOn('2026-12-01T12:00:00'), /1 day streak/);
  assert.match(await solveOn('2026-12-02T12:00:00'), /2 day streak/);
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00'));
  await boot(page);
  assert.equal((await page.locator('.cw-card--daily .cw-streak').innerText()).trim(), '2', 'alive until the day ends');
  await page.clock.setFixedTime(new Date('2026-12-04T12:00:00'));
  await boot(page);
  assert.equal(await page.locator('.cw-card--daily .cw-streak').count(), 0, 'missed day breaks the streak');
  await page.click('.cw-mode--stats');
  assert.match(await page.locator('.cw-stat-grid').innerText(), /2\s*Daily puzzles/i);
  assert.match(await page.locator('.cw-streak-best').innerText(), /2/);
  assert.equal(await page.locator('.cw-day.is-done').count(), 2, 'history kept');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await scenario('journey: unlock, locked levels, replay does not change progression', async () => {
  const { ctx, page, errors } = await phone();
  await boot(page);
  await page.click('.cw-mode--journey');
  await page.waitForSelector('.cw-grid');
  assert.match(await page.locator('.cw-game-title').innerText(), /Level 1/);
  await solveAll(page);
  await page.waitForSelector('.cw-modal--result', { timeout: 5000 });
  assert.match(await page.locator('.cw-unlock').innerText(), /Level 2 unlocked/);
  await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/journey-solved.png` : '/tmp/journey-solved.png' });
  await page.click('text=Journey map');
  await page.waitForSelector('.cw-journey-list');
  assert.equal(await page.locator('.cw-level.is-done').count(), 1);
  assert.match(await page.locator('.cw-level.is-current').innerText(), /2/);
  assert.equal(await page.locator('.cw-level.is-locked').count(), 148);
  await page.locator('.cw-level').nth(4).click({ force: true }); // locked level 5 (aria-disabled)
  await page.waitForSelector('.cw-toast', { timeout: 2000 });
  assert.match(await page.locator('.cw-toast').innerText(), /Solve level 2/);
  assert.equal(await page.locator('.cw-grid').count(), 0, 'locked level does not open');
  // replay level 1
  await page.locator('.cw-level').nth(0).click();
  await page.waitForSelector('.cw-grid');
  assert.match(await page.locator('.cw-game-title').innerText(), /replay/i);
  await solveAll(page);
  await page.waitForSelector('.cw-modal--result', { timeout: 5000 });
  assert.equal(await page.locator('.cw-unlock').count(), 0);
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('crossword_save_v1')));
  assert.deepEqual(Object.keys(save.journey), ['1']);
  assert.equal(save.stats.solved, 2);
  await page.click('text=Level 2');
  await page.waitForSelector('.cw-grid');
  assert.match(await page.locator('.cw-game-title').innerText(), /Level 2/);
  // progress in a level survives leaving and coming back
  await page.click(`.cw-key[aria-label="A"]`);
  await page.click('[aria-label="Back"]');
  await page.waitForSelector('.cw-journey-list'); // back goes to where we came from
  await page.click('[aria-label="Back"]');
  await page.waitForSelector('.cw-home');
  await page.click('.cw-mode--journey');
  await page.waitForSelector('.cw-grid');
  assert.equal(await game(page, 'return s.model.cells.filter((c) => s.game.fills[c.i] && !s.game.isGiven(c.i)).length;'), 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await scenario('settings: sound toggle, reduced motion, clear progress with confirmation', async () => {
  const { ctx, page, errors } = await phone();
  await boot(page);
  await page.click('[aria-label="Settings"]');
  await page.click('text=Sound & vibration');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('crossword_save_v1')).settings.sound), false);
  await page.click('text=Reduce motion');
  assert.ok(await page.locator('.cw-app.cw-reduce').count());
  await page.click('text=Clear saved progress');
  assert.ok(await page.locator('text=Clear all progress?').isVisible());
  await page.click('text=Cancel');
  await page.waitForSelector('.cw-modal-layer', { state: 'detached' });
  await page.click('[aria-label="Settings"]');
  await page.click('text=Clear saved progress');
  await page.click('text=Yes, clear everything');
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('crossword_save_v1')).settings.sound), true);
  // reduced motion: solving shows no confetti
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('crossword_save_v1')); d.settings.reduceMotion = true; d.seenHelp = true; localStorage.setItem('crossword_save_v1', JSON.stringify(d)); });
  await boot(page);
  await page.click('.cw-mode--journey');
  await page.waitForSelector('.cw-grid');
  await solveAll(page);
  await page.waitForSelector('.cw-modal--result', { timeout: 5000 });
  assert.equal(await page.locator('canvas.cw-confetti').count(), 0, 'no confetti with reduced motion');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await scenario('desktop: physical keyboard, arrows, tab, side clue list', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await boot(page);
  await page.click('.cw-card--daily .cw-btn');
  await page.waitForSelector('.cw-grid');
  assert.ok(await page.locator('.cw-game.is-wide .cw-side .cw-clues').isVisible(), 'clues beside the grid');
  assert.equal(await page.locator('.cw-keyboard').isVisible(), false, 'no on-screen keyboard with a mouse');
  const k0 = await game(page, 'return s.game.current().k;');
  await page.keyboard.press('Tab');
  assert.notEqual(await game(page, 'return s.game.current().k;'), k0);
  await page.keyboard.press('Shift+Tab');
  assert.equal(await game(page, 'return s.game.current().k;'), k0);
  const c0 = await game(page, 'return s.game.sel.cell;');
  await page.keyboard.press('x');
  assert.equal(await game(page, 'return s.game.fills[a];', c0), 'X');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  assert.equal(await game(page, 'return s.game.fills[a];', c0), '');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press(' ');
  await page.locator('.cw-side .cw-clue').nth(2).click();
  assert.equal(await game(page, 'return s.game.current().k;'), 2);
  await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/desktop.png` : '/tmp/desktop.png' });
  await solveAll(page, { keys: true });
  await page.waitForSelector('.cw-modal--result', { timeout: 5000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

await scenario('offline: after one online visit, Daily and Journey work with no network', async () => {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_);
  await page.waitForFunction(() => window.__cwBooted);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(async () => {
    const keys = await caches.keys();
    const mine = keys.find((k) => k.startsWith('crossword-'));
    if (!mine) return false;
    const n = (await (await caches.open(mine)).keys()).length;
    return n > 30;
  }, null, { timeout: 15000 });
  const cacheNames = await page.evaluate(() => caches.keys());
  assert.ok(cacheNames.every((k) => k.startsWith('crossword-')), 'only namespaced caches');
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => window.__cwBooted, null, { timeout: 10000 });
  const t = page.locator('.cw-modal--howto button.cw-btn'); if (await t.count()) await t.click();
  assert.ok(await page.locator('.cw-offline').isVisible(), 'offline indicator');
  await page.click('.cw-card--daily .cw-btn');
  await page.waitForSelector('.cw-grid');
  await page.click('.cw-key[aria-label="A"]');
  await page.click('[aria-label="Back"]');
  await page.click('.cw-mode--journey');
  await page.waitForSelector('.cw-grid');
  await page.click('[aria-label="Back"]');
  await page.click('.cw-mode--levels');
  await page.waitForSelector('.cw-journey-list');
  // a brand-new tab, still offline
  const p2 = await ctx.newPage();
  await p2.goto(URL_);
  await p2.waitForFunction(() => window.__cwBooted, null, { timeout: 10000 });
  await ctx.setOffline(false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await scenario('GRID POP, KAGE and the portfolio still load', async () => {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  for (const path of ['/patchwork/', '/kage/', '/', '/orbit/']) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const res = await page.goto(BASE + path);
    assert.equal(res.status(), 200, path);
    await page.waitForTimeout(1500);
    if (path === '/patchwork/') await page.waitForFunction(() => window.__pwBooted || document.querySelector('.pw-app'), null, { timeout: 8000 });
    assert.deepEqual(errors, [], `${path} has no script errors`);
    await page.close();
  }
  await ctx.close();
});

await browser.close();
server.close();
for (const [ok, name, ms, err] of results) {
  console.log(`${ok} ${name} (${ms} ms)`);
  if (err) console.log('   ', String(err.stack || err).split('\n').slice(0, 6).join('\n    '));
}
const failed = results.filter((r) => r[0] === '✗').length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
