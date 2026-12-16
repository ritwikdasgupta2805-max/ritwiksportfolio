(() => {
  const $ = s => document.querySelector(s), EP = window.EPISODES, N = EP.length, root = document.documentElement, body = document.body;
  const au = $('#audio'), peasEl = $('#peas'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const LOOK = [ // deep = bottom of the world, tints = the two voices, orb = fallback colours
    { deep: '#0b081e', tints: ['#ffd08a', '#c3bcff'], orb: 'radial-gradient(#4a3a86,#120d30)' },
    { deep: '#04150d', tints: ['#bff0d6', '#ffe06b'], orb: 'radial-gradient(#2c7a45,#06180f)' },
    { deep: '#1f0a05', tints: ['#ffd9b8', '#ffa24d'], orb: 'radial-gradient(#d96f22,#2a0d06)' },
    { deep: '#030f10', tints: ['#ffc2b0', '#a9ded6'], orb: 'radial-gradient(#1f4a4a,#030f10)' }];
  const ICON = { play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8c0 .9 1 1.500 1.800 1l10-6.400c.7-.5.7-1.500 0-2l-10-6.400C9 4.100 8 4.700 8 5.600z"/></svg>', pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4.500" width="4.400" height="15" rx="1.600"/><rect x="13.600" y="4.500" width="4.400" height="15" rx="1.600"/></svg>' };
  const store = { get() { try { return JSON.parse(localStorage.getItem('pickapod.v1')) || {}; } catch { return {}; } }, set(o) { try { localStorage.setItem('pickapod.v1', JSON.stringify(o)); } catch {} } };
  const mem = Object.assign({ at: {}, heard: {}, mins: 20, rate: 1 }, store.get());
  const mmss = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const buzz = n => { try { navigator.vibrate && navigator.vibrate(n); } catch {} };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const words = ['none', 'one', 'two', 'three', 'four', 'five'];

  // ---------- a soft pop when a pea leaves the pod
  let ac; const pop = (f = 430, g = .09) => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const t = ac.currentTime, o = ac.createOscillator(), v = ac.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .36, t + .09); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + .006); v.gain.exponentialRampToValueAtTime(.0001, t + .13); o.connect(v).connect(ac.destination); o.start(t); o.stop(t + .15); } catch {} };

  // ---------- state
  let W = 0, H = 0, wide = false, R = 60, geo = [0, 0, 1, 0], active = -1, want = -1, open = 0, openTo = 0, openFrom = 0, openAt = 0, pod = 0, time = 0, pace = 1, energy = 0, turn = 0, fits = EP.map(() => true), session = new Set();
  const pea = EP.map((e, i) => ({ i, x: 0, y: 0, r: 0, dx: 0, dy: 0, vx: 0, vy: 0, vr: 0, hx: 0, hy: 0, hr: 0, held: false }));
  const world = new URLSearchParams(location.search).has('nogl') ? null : window.makeWorld($('#world')); if (!world) body.classList.add('nogl');
  let quality = Math.min(window.devicePixelRatio || 1, 2); const forced = +new URLSearchParams(location.search).get('q'); if (forced) quality = forced;

  // ---------- home
  EP.forEach((e, i) => { const b = document.createElement('button'); b.className = 'pea'; b.type = 'button'; b.innerHTML = `<i class="orb" style="--orb:${LOOK[e.world].orb}"></i><span class="txt"><b></b><small></small></span>`; b.querySelector('b').textContent = e.title; peasEl.append(b); pea[i].el = b; pea[i].txt = b.querySelector('.txt'); pea[i].sub = b.querySelector('small'); hold(b, i); });
  const subs = () => EP.forEach((e, i) => { const at = mem.at[e.id] || 0, left = Math.ceil((e.dur - at) / 60); const s = i === want && !au.paused ? 'Playing now' : at > 15 ? `${left} min left` : mem.heard[e.id] ? 'Heard' : `${Math.round(e.dur / 60)} min`; pea[i].sub.textContent = `${e.by}, ${s}`; pea[i].sub.innerHTML = pea[i].sub.textContent.replace(/, ([^,]*)$/, '<br>$1'); });

  function layout() {
    W = innerWidth; H = innerHeight; wide = (W >= 760 && W > H * .95) || (H < 480 && W > H * 1.2); const short = wide && H < 520; root.classList.toggle('wide', wide); root.classList.toggle('short', short);
    const top = $('header').getBoundingClientRect().bottom, bot = $('#dock').getBoundingClientRect().top, pr = getComputedStyle(root); void pr;
    if (wide) {
      const span = short ? W - 290 : W, sp = Math.min((span - (short ? 40 : 150)) / N, 285); R = Math.min(sp * (short ? .37 : .41), ((short ? H : bot) - top - 100) / 3.3, 112); const bend = R * .3, cx = span / 2 + (short ? 10 : 0), along = Math.min(sp, R * 2.5), hl = along * (N - 1) / 2 + R * 1.62, cross = top + 10 + R * 1.5;
      geo = [cross, cx, hl, bend]; pea.forEach((p, i) => { p.hx = cx + (i - (N - 1) / 2) * along; const s = (p.hx - cx) / hl; p.hy = cross + bend * (1 - s * s); p.w = 1.36 * R * Math.pow(1 - Math.pow(Math.abs(s), 2.4), .62); p.txt.style.cssText = `width:${along - 18}px;left:${R - (along - 18) / 2}px;top:${cross + bend + 1.36 * R + 18 - (p.hy - R)}px`; });
    } else {
      const room = bot - top - 12; R = Math.min(room / (2.42 * (N - 1) + 3.24 + .75), W * .168, 92); const along = R * 2.42, bend = R * .5, hl = along * (N - 1) / 2 + R * 1.62, cy = top + R * .55 + hl + Math.max(0, (room - 2 * hl - R * .6) / 2), cross = Math.max(16, (W - 560) / 2) + 1.36 * R + bend;
      geo = [cross, cy, hl, bend]; pea.forEach((p, i) => { p.hy = cy + (i - (N - 1) / 2) * along; const s = (p.hy - cy) / hl; p.hx = cross - bend * (1 - s * s); p.w = 1.36 * R * Math.pow(1 - Math.pow(Math.abs(s), 2.4), .62); const l = R + p.w + 15; p.txt.style.cssText = `left:${l}px;width:${Math.min(W - (p.hx - R + l) - 14, 320)}px;top:${R}px;translate:0 -50%`; });
    }
    root.style.setProperty('--ts', short ? '16px' : wide ? '23px' : clamp(R * .36, 18, 26) + 'px');
    pea.forEach(p => { p.hr = fits[p.i] ? R : R * .42; p.el.style.width = p.el.style.height = R * 2 + 'px'; if (!p.r) p.r = .01; });
    if (world) { const cap = Math.sqrt(1500000 / (W * H)); world.size(W, H, Math.min(quality, cap)); }
    sizeWave();
  }

  // press, pull or tap a pea
  function hold(b, i) {
    let sx, sy, moved, id = null; const p = pea[i];
    b.addEventListener('pointerdown', e => { id = e.pointerId; sx = e.clientX; sy = e.clientY; moved = 0; p.held = true; b.setPointerCapture(id); buzz(4); });
    b.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const dx = e.clientX - sx, dy = e.clientY - sy; moved = Math.max(moved, Math.hypot(dx, dy)); const k = 1 / (1 + Math.hypot(dx, dy) / 260); p.dx = dx * k; p.dy = dy * k; p.vx = p.vy = 0; });
    const end = e => { if (e.pointerId !== id) return; id = null; p.held = false; if (e.type === 'pointerup' && (moved < 9 || moved > R * .9)) { b.dataset.did = 1; pick(i); } };
    b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
    b.addEventListener('click', () => { if (b.dataset.did) delete b.dataset.did; else pick(i); }); // keyboard and screen readers
  }

  // how long have you got: the set of episodes that fills the time best
  function choose() {
    let best = 0, bt = 0; for (let m = 1; m < 1 << N; m++) { let t = 0; EP.forEach((e, i) => { if (m >> i & 1) t += e.dur; }); if (t <= mem.mins * 60 + 24 && t > bt) { bt = t; best = m; } }
    const was = fits.join(); fits = EP.map((e, i) => !!(best >> i & 1)); const n = fits.filter(Boolean).length;
    pea.forEach(p => { p.hr = fits[p.i] ? R : R * .42; p.el.classList.toggle('out', !fits[p.i]); });
    $('#mins').textContent = mem.mins + ' minutes'; $('#time').value = mem.mins; $('#time').setAttribute('aria-valuetext', mem.mins + ' minutes'); const f = (mem.mins - 3) / 17; $('#fill').style.width = `calc(17px + (100% - 34px) * ${f})`;
    $('#playall span').textContent = n === N ? `Play all ${words[n]}` : n === 1 ? 'Play this one' : `Play these ${words[n]}`;
    if (was !== fits.join()) return true;
  }
  $('#time').addEventListener('input', e => { mem.mins = +e.target.value; if (choose()) { buzz(6); pop(300, .035); } });
  $('#time').addEventListener('change', save);
  $('#playall').addEventListener('click', () => { session.clear(); const i = EP.findIndex((e, j) => fits[j] && !mem.heard[e.id]); pick(i < 0 ? fits.indexOf(true) : i); });

  // ---------- listening
  function nextOf(i) { for (let k = 1; k < N; k++) { const j = (i + k) % N; if (fits[j] && !session.has(j)) return j; } return -1; }
  function load(i, play = true) {
    const e = EP[i]; if (want !== i) { want = i; au.src = `audio/${e.id}.m4a`; au.playbackRate = au.defaultPlaybackRate = mem.rate; const at = mem.at[e.id] || 0; if (at > 5 && at < e.dur - 8) { const go = () => { au.currentTime = at; }; au.readyState > 0 ? go() : au.addEventListener('loadedmetadata', go, { once: true }); } paint(i); }
    session.add(i); if (play) { const pr = au.play(); pr && pr.catch(() => keys()); } upNext(); subs(); media(e); document.title = e.title + ' on PickaPod';
  }
  function pick(i) {
    pop(); buzz(10); if (i !== want && want >= 0) remember();
    if (want === i) { if (au.paused) au.play().catch(() => {}); } else load(i); show(i);
    if (!history.state || !history.state.in) history.pushState({ in: 1 }, '', '#' + EP[i].id); else history.replaceState({ in: 1 }, '', '#' + EP[i].id);
  }
  // put the pea back, then open the next one
  let queued = -1; function show(i) { if (active === i && openTo === 1) return; if (active >= 0 && active !== i && open > .02) { queued = i; aim(0); } else { active = i; turn = 0; aim(1); } }
  function aim(v) { openFrom = open; openTo = v; openAt = performance.now(); const inn = v === 1; root.classList.toggle('open', inn || queued >= 0); if (!inn) inside(false); if (inn) root.style.setProperty('--deep', LOOK[EP[active].world].deep); tone(); }
  function inside(v) { root.classList.toggle('inside', v); $('#player').inert = !v; $('#home').inert = v; }
  function tone() { document.querySelector('meta[name=theme-color]').content = openTo ? LOOK[EP[active].world].deep : '#E2DDF6'; }
  function home(fromPop) { if (openTo === 0 && queued < 0) return; queued = -1; aim(0); $('#sheet').open && $('#sheet').close(); dock(); buzz(6); if (!fromPop && history.state && history.state.in) history.back(); setTimeout(() => pea[want] && pea[want].el.focus({ preventScroll: true }), 50); }
  addEventListener('popstate', () => { if (openTo) home(true); });
  function skip(d) { const e = want; remember(); let j = d > 0 ? nextOf(e) : (e - 1 + N) % N; if (d > 0 && j < 0) j = (e + 1) % N; load(j); show(j); history.replaceState({ in: 1 }, '', '#' + EP[j].id); pop(); }
  au.addEventListener('ended', () => {
    const e = EP[want]; mem.heard[e.id] = 1; delete mem.at[e.id]; save(); const j = nextOf(want);
    if (j >= 0) { load(j); if (openTo || queued >= 0) { show(j); history.replaceState({ in: 1 }, '', '#' + EP[j].id); } else active = j; $('#live').textContent = 'Now playing ' + EP[j].title; buzz(10); }
    else { session.clear(); home(); want = -1; dock(); subs(); say("That was the whole pod."); }
  });
  function say(t) { const p = $('header p'); p.textContent = t; $('#live').textContent = t; setTimeout(() => { p.textContent = 'Pick one. Step inside.'; }, 9000); }
  function remember() { if (want >= 0 && au.currentTime > 3 && au.currentTime < EP[want].dur - 3) { mem.at[EP[want].id] = Math.round(au.currentTime); save(); } }
  function save() { store.set(mem); }
  let broken = false; const toggle = () => { if (broken) { broken = false; const t = mem.at[EP[want].id] || 0; upNext(); au.load(); au.addEventListener('loadedmetadata', () => { au.currentTime = t; }, { once: true }); } au.paused ? au.play().catch(() => {}) : au.pause(); buzz(6); };
  const jump = d => { au.currentTime = clamp(au.currentTime + d, 0, (EP[want] || EP[0]).dur - .5); buzz(4); tick(); };
  function keys() { const on = !au.paused; for (const b of [$('#play'), $('#nowplay')]) { b.innerHTML = on ? ICON.pause : ICON.play; b.setAttribute('aria-label', on ? 'Pause' : 'Play'); } dock(); subs(); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused'; }
  au.addEventListener('play', keys); au.addEventListener('pause', () => { remember(); keys(); });
  au.addEventListener('error', () => { if (want < 0) return; broken = true; $('#upnext').textContent = "This episode didn't load. Check your connection, then press play."; keys(); });
  function dock() { const on = want >= 0; $('#now').hidden = !on; $('#playall').hidden = on; if (on) { $('#nowopen b').textContent = EP[want].title; $('#nowopen span').textContent = `${EP[want].show}, ${Math.ceil((EP[want].dur - au.currentTime) / 60)} min left`; } }
  function upNext() { const j = nextOf(want); $('#upnext').textContent = j >= 0 ? `Next: ${EP[j].title}` : 'Last one for now'; }
  function media(e) {
    if (!('mediaSession' in navigator)) return; const m = navigator.mediaSession;
    m.metadata = new MediaMetadata({ title: e.title, artist: e.show, album: 'PickaPod, voices by AI', artwork: [{ src: `img/${e.id}.jpg`, sizes: '512x512', type: 'image/jpeg' }] });
    const on = (a, f) => { try { m.setActionHandler(a, f); } catch {} }; on('play', () => au.play()); on('pause', () => au.pause()); on('nexttrack', () => skip(1)); on('previoustrack', () => au.currentTime > 4 ? jump(-1e4) : skip(-1)); on('seekbackward', () => jump(-15)); on('seekforward', () => jump(30)); on('seekto', d => { au.currentTime = d.seekTime; });
  }
  $('#play').onclick = $('#nowplay').onclick = toggle; $('#back').onclick = () => jump(-15); $('#fwd').onclick = () => jump(30); $('#next').onclick = () => skip(1); $('#close').onclick = () => home(); $('#nowopen').onclick = () => pick(want);
  const rates = [1, 1.2, 1.5, .85]; $('#speed').onclick = () => { mem.rate = rates[(rates.indexOf(mem.rate) + 1) % rates.length]; au.playbackRate = au.defaultPlaybackRate = mem.rate; rate(); save(); buzz(4); }; const rate = () => { $('#speed').textContent = mem.rate + 'x'; $('#speed').setAttribute('aria-label', `Speed, ${mem.rate} times`); };
  addEventListener('keydown', e => { if (want < 0 || $('#sheet').open || /INPUT|A/.test(e.target.tagName) || e.metaKey || e.ctrlKey) return; if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); } if (e.key === 'ArrowLeft') jump(-15); if (e.key === 'ArrowRight') jump(30); if (e.key === 'Escape' && openTo) home(); });
  // in a world: swipe down to leave, sideways to change episode
  { let s = null; const pl = $('#player'); pl.addEventListener('pointerdown', e => { s = e.target.closest('button,a,input') ? null : [e.clientX, e.clientY]; }); pl.addEventListener('pointerup', e => { if (!s) return; const dx = e.clientX - s[0], dy = e.clientY - s[1]; s = null; if (dy > 70 && dy > Math.abs(dx) * 1.3) home(); else if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.3) skip(dx < 0 ? 1 : -1); else if (Math.hypot(dx, dy) < 8 && e.clientY < H * .5) toggle(); }); }

  // ---------- captions that perform: heavier when a word is leaned on, lighter when it's thrown away
  let lineAt = -1, chunk = null, spans = [];
  function paint(i) { const e = EP[i]; $('#title').textContent = e.title; $('#show').textContent = `${e.show}, with ${e.by}`; lineAt = -1; chunk = null; $('#say').textContent = ''; $('#who').textContent = ''; $('#receipt').classList.remove('on'); $('#seek').max = e.dur; wavePeaks(e); tick(); }
  function caption(e, t) {
    const L = e.lines; let k = lineAt; if (k < 0 || t < L[k].t || (L[k + 1] && t >= L[k + 1].t)) { k = -1; for (let j = 0; j < L.length && L[j].t <= t; j++) k = j; }
    const l = L[k], cap = $('#cap'), sayEl = $('#say'); const nextT = L[k + 1] ? L[k + 1].t : e.dur, past = !l || t > l.t + l.d + .5;
    if (past && (!l || nextT - (l.t + l.d) > 2.6)) { const card = t < 40; if (chunk !== 'gap') { chunk = 'gap'; spans = []; sayEl.className = card ? 'card' : ''; sayEl.textContent = card ? e.show : ''; $('#who').textContent = ''; } cap.classList.toggle('off', !card || nextT - t < .5); receipt(null); lineAt = k; return; }
    cap.classList.remove('off'); if (!l) return; let c = l.c[0]; for (const q of l.c) if (q[0][2] - .12 <= t) c = q;
    if (chunk !== c) { chunk = c; sayEl.className = ''; sayEl.textContent = ''; spans = c.map(([w, m, at]) => { const s = document.createElement('span'); s.textContent = w; if (m) s.className = m === 1 ? 'hi' : 'lo'; sayEl.append(s, ' '); return [s, at]; }); const ks = Object.keys(e.people); $('#who').textContent = e.people[l.w][0]; $('#who').style.color = LOOK[e.world].tints[ks.indexOf(l.w)]; }
    for (const [s, at] of spans) s.classList.toggle('on', t >= at - .06); if (k !== lineAt) { lineAt = k; receipt(l.s ? e.src[l.s[0]] : null); }
  }
  let rcT; function receipt(s) { const r = $('#receipt'); clearTimeout(rcT); if (s) { r.href = s[2]; r.textContent = 'Source: ' + s[0]; r.classList.add('on'); } else rcT = setTimeout(() => r.classList.remove('on'), r.classList.contains('on') ? 1800 : 0); }

  // ---------- the shape of the conversation
  const wv = $('#wave'), wx = wv.getContext('2d'); let peaks = [], wW = 0; const BAR = 5;
  function sizeWave() { const d = Math.min(devicePixelRatio || 1, 2); wW = wv.clientWidth; wv.width = wW * d; wv.height = 48 * d; wx.setTransform(d, 0, 0, d, 0, 0); if (want >= 0) wavePeaks(EP[want]); }
  function wavePeaks(e) { const n = Math.floor(wW / BAR), ks = Object.keys(e.people), env = e.env; peaks = []; for (let i = 0; i < n; i++) { const a = Math.floor(i / n * env.length), b = Math.floor((i + 1) / n * env.length); let s = 0; for (let j = a; j < b; j++) s += parseInt(env[j], 36); s /= (b - a) * 35 || 1; const t = (i + .5) / n * e.dur; let w = 0; for (const l of e.lines) if (l.t <= t) w = ks.indexOf(l.w); peaks.push([s, w]); } drawWave(); }
  function drawWave() { if (want < 0 || !peaks.length) return; const e = EP[want], f = au.currentTime / e.dur * peaks.length, T = LOOK[e.world].tints; wx.clearRect(0, 0, wW, 48); peaks.forEach(([s, w], i) => { const h = 4 + Math.pow(s, .8) * 40, near = Math.max(0, 1 - Math.abs(i - f) / 2.2), hh = h + near * 5 * (au.paused ? 0 : .5 + energy); wx.globalAlpha = i < f ? 1 : .3; wx.fillStyle = T[w]; wx.beginPath(); wx.roundRect ? wx.roundRect(i * BAR + 1, 24 - hh / 2, 3, hh, 1.5) : wx.rect(i * BAR + 1, 24 - hh / 2, 3, hh); wx.fill(); }); wx.globalAlpha = 1; }
  $('#seek').addEventListener('input', e => { au.currentTime = +e.target.value; tick(); });
  function tick() { if (want < 0) return; const e = EP[want], t = au.currentTime || 0; $('#cur').textContent = mmss(t); $('#left').textContent = '-' + mmss(e.dur - t); if (document.activeElement !== $('#seek')) $('#seek').value = t; $('#seek').setAttribute('aria-valuetext', `${mmss(t)} of ${mmss(e.dur)}`); caption(e, t); drawWave(); }
  let pre = null, lastSave = 0; au.addEventListener('timeupdate', () => { tick(); const now = Date.now(); if (now - lastSave > 5000) { lastSave = now; remember(); dock(); } if (want >= 0 && EP[want].dur - au.currentTime < 40) { const j = nextOf(want); if (j >= 0 && pre !== j) { pre = j; const l = document.createElement('link'); l.rel = 'prefetch'; l.href = `audio/${EP[j].id}.m4a`; document.head.append(l); } } });
  addEventListener('pagehide', remember); document.addEventListener('visibilitychange', () => { if (document.hidden) remember(); });

  // ---------- sources and words
  const sheet = $('#sheet'), esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  $('#more').onclick = () => {
    const e = EP[want]; let last = ''; const L = e.lines.map((l, i) => { const nm = e.people[l.w][0], b = nm !== last ? `<b>${esc(nm)}</b>` : ''; last = nm; const tx = l.c.flat().map(w => w[0]).join(' '); return `<button type="button" class="ln" data-t="${l.t}">${b}${esc(tx)}</button>` + (l.s || []).map(s => `<a class="lk" target="_blank" rel="noopener" href="${esc(e.src[s][2])}">Source: ${esc(e.src[s][0])}</a>`).join(''); }).join('');
    $('#sheetbody').innerHTML = `<h3 id="sheet-title">${esc(e.title)}</h3><p>${esc(e.about)}</p><p class="ai">These voices are made by AI, and the hosts are fictional characters. The facts come from the sources below.</p><h4>Sources</h4><ul class="src">${e.src.map(s => `<li><a target="_blank" rel="noopener" href="${esc(s[2])}"><b>${esc(s[0])}</b><span>${esc(s[1])}</span></a></li>`).join('')}</ul><h4>Who you're hearing</h4><div class="cast">${Object.values(e.people).map(p => `<div><b>${esc(p[1])}</b><p>${esc(p[2])}</p></div>`).join('')}</div><h4>Every word</h4>${L}`;
    sheet.showModal(); $('#sheetbody').scrollTop = 0; const c = $('#sheetbody').querySelectorAll('.ln')[lineAt]; c && c.classList.add('cur');
  };
  $('#sheetbody').addEventListener('click', e => { const b = e.target.closest('.ln'); if (b && !String(getSelection())) { au.currentTime = +b.dataset.t; au.play().catch(() => {}); sheet.close(); } });
  $('#sheetclose').onclick = () => sheet.close(); sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
  { let y0 = null; const g = $('#sheetclose'); g.addEventListener('pointerdown', e => { y0 = e.clientY; g.setPointerCapture(e.pointerId); }); g.addEventListener('pointermove', e => { if (y0 !== null) sheet.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; }); const up = () => { y0 = null; sheet.style.transform = ''; }; g.addEventListener('pointerup', e => { const d = e.clientY - y0; up(); if (d > 60) sheet.close(); }); g.addEventListener('pointercancel', up); }

  // ---------- every frame
  const buf = new Float32Array(16), ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; let prev = performance.now(), slow = 0, born = prev;
  function frame(now) {
    const dt = Math.min((now - prev) / 1000, .05); prev = now; const q = calm.matches;
    pace = mix(pace, openTo && au.paused ? .12 : q ? .25 : 1, 1 - Math.exp(-dt * 3)); time += dt * pace;
    const e = EP[want]; let lv = 0; if (e && !au.paused) { const i = Math.floor(au.currentTime * 20); lv = parseInt(e.env[i] || '0', 36) / 35; } energy = mix(energy, lv, 1 - Math.exp(-dt * (lv > energy ? 16 : 5)));
    if (e && e.turn) turn = mix(turn, au.currentTime > e.turn ? 1 : 0, 1 - Math.exp(-dt * .35)); else turn = 0;
    const age = (now - born) / 1000; pod = q ? 1 : clamp((age - .25) / .9, 0, 1); pod = 1 - Math.pow(1 - pod, 3);
    const dur = q ? 10 : openTo ? 950 : queued >= 0 ? 560 : 680, k = clamp((now - openAt) / dur, 0, 1); open = mix(openFrom, openTo, ease(k)); if (active < 0) open = 0;
    if (k >= 1) { open = openTo; if (openTo && !root.classList.contains('inside')) inside(true); if (!openTo && queued >= 0) { active = queued; queued = -1; turn = 0; aim(1); } }
    const eye = H * (wide ? .46 : .43), full = Math.hypot(W / 2, H - eye) * 1.03, zoom = full / (H * (wide ? .78 : .56));
    pea.forEach((p, i) => {
      const born2 = q || age > .45 + i * .11, tr = born2 ? p.hr * (p.held ? 1.08 : 1) * (i === want && !openTo && !au.paused ? 1 + .05 * energy : 1) : .01;
      const n = 3; for (let s = 0; s < n; s++) { const h = dt / n; p.vr += ((tr - p.r) * 210 - p.vr * 17) * h; p.r += p.vr * h; if (!p.held) { p.vx += (-p.dx * 190 - p.vx * 13) * h; p.vy += (-p.dy * 190 - p.vy * 13) * h; p.dx += p.vx * h; p.dy += p.vy * h; } }
      let x = p.hx + p.dx, y = p.hy + p.dy + (q ? 0 : Math.sin(time * 1.1 + i * 1.7) * R * .012), r = Math.max(p.r, .02); if (!(Math.abs(p.r) < 1e4)) { p.r = p.hr; p.vr = 0; }
      const o = i === active ? open : 0; if (o > 0) { const a = Math.pow(o, .8); x = mix(x, W / 2, a); y = mix(y, eye, a); r = Math.exp(mix(Math.log(Math.max(r, 1)), Math.log(full), o)); }
      buf.set([x, y, r, i], i * 4); p.el.style.transform = `translate(${(p.hx - R + p.dx * .35).toFixed(1)}px,${(p.hy - R + p.dy * .35).toFixed(1)}px)`;
    });
    if (world && !document.hidden) { world.draw({ t: time, energy, progress: e ? au.currentTime / e.dur : 0, active, open, pod, wide, turn, peas: buf, geo, r: R, zoom }); }
    if (!world) body.style.background = open > .5 ? LOOK[EP[active].world].orb : '';
    if (openTo && !au.paused) tick();
    if (world && !forced && age > 2) { slow = mix(slow, now - (frame.l || now), .04); if (slow > 24 && quality > .7) { quality = Math.max(.7, Math.min(quality, Math.sqrt(1500000 / (W * H))) * .8); slow = 12; layout(); } } frame.l = now;
    requestAnimationFrame(frame);
  }
  addEventListener('resize', layout); $('#world').addEventListener('webglcontextlost', () => setTimeout(() => location.reload(), 400));
  rate(); keys(); layout(); choose(); subs(); if (document.fonts) document.fonts.ready.then(layout);
  setTimeout(() => root.classList.add('ready'), calm.matches ? 0 : 900);
  const deep = EP.findIndex(e => '#' + e.id === location.hash); history.replaceState({}, '', location.pathname + location.search); if (deep >= 0) { load(deep, false); show(deep); history.pushState({ in: 1 }, '', '#' + EP[deep].id); }
  requestAnimationFrame(frame);
  window.__pod = { au, EP, state: () => ({ active, want, open, openTo, quality }) };
})();
