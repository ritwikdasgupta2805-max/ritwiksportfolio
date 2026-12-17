(() => {
  const $ = s => document.querySelector(s), EP = window.EPISODES, N = EP.length, root = document.documentElement, body = document.body;
  const au = $('#audio'), homeEl = $('#home'), LIB = window.LIBRARY, calm = matchMedia('(prefers-reduced-motion: reduce)');
  const LOOK = [ // deep = bottom of the world, tints = the two voices
    { deep: '#0b081e', tints: ['#ffd08a', '#c3bcff'] },
    { deep: '#04150d', tints: ['#bff0d6', '#ffe06b'] },
    { deep: '#1f0a05', tints: ['#ffd9b8', '#ffa24d'] },
    { deep: '#030f10', tints: ['#ffc2b0', '#a9ded6'] },
    { deep: '#041022', tints: ['#ffe0a0', '#b5deff'] },
    { deep: '#020206', tints: ['#ffc9a0', '#cfdcff'] },
    { deep: '#02050b', tints: ['#ffc56b', '#8fd8ff'] },
    { deep: '#00060f', tints: ['#ffd98a', '#8fe6e0'] },
    { deep: '#0d0302', tints: ['#ffe2b0', '#ffa45c'] },
    { deep: '#030305', tints: ['#ffd9a0', '#c9d6ee'] },
    { deep: '#020d0a', tints: ['#ffd9a0', '#a4ecc9'] },
    { deep: '#020906', tints: ['#ffd9a0', '#b4eab0'] },
    { deep: '#0a0408', tints: ['#ffd9a0', '#ffb3d2'] },
    { deep: '#060302', tints: ['#ffd9a0', '#f3c9a8'] },
    { deep: '#0c0805', tints: ['#ffe08a', '#ffd9c0'] },
    { deep: '#0c0603', tints: ['#ffcf8a', '#ffc9b0'] },
    { deep: '#050506', tints: ['#ffd9a0', '#bcd9f2'] }];
  const ICON = { play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8c0 .9 1 1.500 1.800 1l10-6.400c.7-.5.7-1.500 0-2l-10-6.400C9 4.100 8 4.700 8 5.600z"/></svg>', pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4.500" width="4.400" height="15" rx="1.600"/><rect x="13.600" y="4.500" width="4.400" height="15" rx="1.600"/></svg>' };
  const store = { get() { try { return JSON.parse(localStorage.getItem('pickapod.v1')) || {}; } catch { return {}; } }, set(o) { try { localStorage.setItem('pickapod.v1', JSON.stringify(o)); } catch {} } };
  const mem = Object.assign({ at: {}, heard: {}, mins: 20, rate: 1 }, store.get());
  const mmss = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const buzz = n => { try { navigator.vibrate && navigator.vibrate(n); } catch {} };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const words = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

  // ---------- a soft pop when a poster opens
  let ac; const pop = (f = 430, g = .09) => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const t = ac.currentTime, o = ac.createOscillator(), v = ac.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .36, t + .09); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + .006); v.gain.exponentialRampToValueAtTime(.0001, t + .13); o.connect(v).connect(ac.destination); o.start(t); o.stop(t + .15); } catch {} };


  // ---------- state
  let W = 0, H = 0, wide = false, active = -1, want = -1, open = 0, openTo = 0, openFrom = 0, openAt = 0, time = 0, pace = 1, energy = 0, turn = 0, tint = '#f7f7f9', fits = EP.map(() => true), session = new Set();
  const qs = new URLSearchParams(location.search), world = qs.has('nogl') ? null : window.makeWorld($('#world')), FILMS = window.FILMS; if (!world) body.classList.add('nogl');
  const forced = +qs.get('q');
  const idx = id => EP.findIndex(e => e.id === id), el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x) n.textContent = x; return n; };

  // ---------- home: sections of posters. Recorded ones are live windows into their world
  const live = []; // { i, cv, cx, card, seen }
  const eye = new IntersectionObserver(es => es.forEach(x => { const l = live.find(q => q.cv === x.target); if (l) { l.seen = x.isIntersecting; l.fresh = false; } }), { rootMargin: '60px' });
  function window_(i, cv, card, shelf) { live.push({ i, cv, cx: cv.getContext('2d'), card, shelf, seen: false }); eye.observe(cv); }
  const toneOf = i => (LIB.find(x => x.items.includes(EP[i].id)) || LIB[0]).tone;
  // a card is a live window with a flat strip of its section's colour under it: play, the shape of the voices, the time
  function poster(i, shelf, bars) {
    const e = EP[i], b = el('button', 'card ' + toneOf(i)), p = el('span', 'poster'), cv = el('canvas'), s = el('span', 'strip'), go = el('i', 'go'), w = el('span', 'bars'); b.type = 'button'; p.style.backgroundImage = `url(img/${e.id}.jpg)`; p.append(cv); if (shelf === undefined) b.setAttribute('aria-label', 'Play ' + e.title); go.innerHTML = ICON.play;
    for (let k = 0; k < bars; k++) { const x = el('i'), at = Math.floor(k / bars * e.env.length), q = [...e.env.slice(at, at + 12)].reduce((m, c) => m + parseInt(c, 36), 0) / 420; x.style.height = 16 + Math.min(1, q * 1.5) * 84 + '%'; w.append(x); }
    s.append(go, w, el('small')); b.append(p, ...(shelf === undefined ? [] : [FILMS[e.id].tag ? el('em', '', FILMS[e.id].tag) : '', el('b', '', e.title)]), s); b.onclick = () => { if (shelf === undefined && b !== front) return center(b); pick(i, shelf, p); }; b._i = i; window_(i, cv, b, shelf); return b;
  }
  LIB.forEach((x, k) => {
    const s = el('section', 'shelf ' + x.tone), row = el('div', 'row' + (x.wide ? ' wide-row' : '')); s.append(el('h3', '', x.name), el('p', 'note', x.note), row);
    x.items.forEach(n => { if (typeof n === 'string') return row.append(poster(idx(n), k, x.wide ? 30 : 11)); const c = el('div', 'card soon ' + x.tone); const t = el('span'); t.append(n.tag ? el('em', '', n.tag) : '', el('b', '', n.title)); c.append(t, el('small', '', 'Coming soon')); row.append(c); });
    $('#shelves').append(s);
  });
  function subs() {
    document.querySelectorAll('button.card').forEach(b => { const e = EP[b._i], at = mem.at[e.id] || 0, left = Math.ceil((e.dur - at) / 60), on = b._i === want && !au.paused, f = at > 15 ? at / e.dur : on ? 0 : 1, B = b.querySelector('.bars').children; b.querySelector('small').textContent = on ? 'Playing' : at > 15 ? `${left} min left` : mem.heard[e.id] ? 'Heard' : `${Math.round(e.dur / 60)} min`; b.querySelector('.go').innerHTML = on ? ICON.pause : ICON.play; for (let k = 0; k < B.length; k++) B[k].className = k < f * B.length ? '' : 'dim'; });
  }
  // the big ones: whatever you left halfway comes first, then what you haven't heard, starting somewhere new each day
  const NEWEST = 'heist', stars = $('#stars'); let front = null;
  { const day = Math.floor(Date.now() / 864e5), all = ['heist', 'bread', 'carson', 'ladder', 'glove', 'switch', 'ghost', 'artemis', 'eclipse', 'mothman', 'sky', 'dark', 'ocean', 'butterfly', 'sun', 'warriors', 'bills'].map(idx).filter(i => i >= 0), turned = all.map((_, k) => all[(k + day) % all.length]), rank = i => (mem.at[EP[i].id] || 0) > 15 ? 0 : mem.heard[EP[i].id] ? 3 : EP[i].id === NEWEST ? 1 : 2; const top = turned.sort((p, q) => rank(p) - rank(q)).slice(0, 5); [top[3], top[0], top[1], top[2], top[4]].forEach(i => stars.append(poster(i, undefined, 34))); }
  const center = (b, quick) => stars.scrollTo({ left: b.offsetLeft - (stars.clientWidth - b.offsetWidth) / 2, behavior: quick || calm.matches ? 'auto' : 'smooth' });
  function lean() { const mid = stars.scrollLeft + stars.clientWidth / 2; let near = null, nd = 1e9; for (const b of stars.children) { const d = (b.offsetLeft + b.offsetWidth / 2 - mid) / b.offsetWidth, k = Math.min(1, Math.abs(d)); b.style.transform = calm.matches ? '' : `translateX(${-d * 3}%) scale(${1 - k * .13})`; if (Math.abs(d) < nd) { nd = Math.abs(d); near = b; } } if (near !== front) { if (front) buzz(4); front = near; const e = EP[near._i]; $('#hero-title').textContent = e.title; $('#hero-about').textContent = `${e.show}, with ${e.by}`; } }
  stars.addEventListener('scroll', lean, { passive: true }); homeEl.addEventListener('scroll', () => $('header').classList.toggle('lift', homeEl.scrollTop > 12), { passive: true });
  // the poster an episode belongs to, on the shelf being played; scrolled to where it can be seen
  let shelfNow = null; const cardOf = i => live.filter(l => l.i === i && l.shelf !== undefined)[0];
  function reveal(i, j) { const a = cardOf(j === undefined ? i : j); if (!a) return; const top = homeEl.scrollTop + a.card.getBoundingClientRect().top; homeEl.scrollTop = top - (H - a.card.offsetHeight) / 2; const row = a.card.parentNode; row.scrollLeft = a.card.offsetLeft - row.offsetLeft - (row.clientWidth - a.card.offsetWidth) / 2; origin = cardOf(i).cv.parentNode; }
  function hide() { live.forEach(l => l.shelf !== undefined && l.card.classList.toggle('gone', open + openTo > 0 && l.i === active && l.cv.parentNode === origin)); }

  // how long have you got: the set of episodes that fills the time best
  EP.forEach(e => { const s = el('span'); s.style.backgroundImage = `url(img/${e.id}.jpg)`; $('#lineup').append(s); });
  function choose() {
    let best = 0, bt = 0; for (let m = 1; m < 1 << N; m++) { let t = 0; EP.forEach((e, i) => { if (m >> i & 1) t += e.dur; }); if (t <= mem.mins * 60 + 24 && t > bt) { bt = t; best = m; } }
    const MAX = +$('#time').max, was = fits.join(); fits = EP.map((e, i) => !!(best >> i & 1)); const n = fits.filter(Boolean).length; [...$('#lineup').children].forEach((s, i) => s.classList.toggle('out', !fits[i]));
    $('#mins').textContent = mem.mins + ' minutes'; $('#time').value = mem.mins; $('#time').setAttribute('aria-valuetext', mem.mins + ' minutes'); $('#fill').style.width = `calc(16px + (100% - 32px) * ${(mem.mins - 3) / (MAX - 3)})`; $('#playall').innerHTML = `${ICON.play}<span>${n === 1 ? 'Play ' + EP[fits.indexOf(true)].title : `Play these ${words[n]}`}</span>`; return was !== fits.join();
  }
  $('#time').addEventListener('input', e => { mem.mins = +e.target.value; if (choose()) buzz(6); }); $('#time').addEventListener('change', () => save());
  $('#playall').onclick = () => { const l = EP.map((e, i) => i).filter(i => fits[i]); pick(l[0], undefined, $('#lineup').children[l[0]], l); };

  const dpr = () => forced || Math.min(window.devicePixelRatio || 1, 3);
  function sizeWorld() { if (world) world.size(W, H, Math.min(dpr(), Math.sqrt(3600000 / (W * H)))); }

  // ---------- the footage. One video element: it plays the card you are looking at, or the episode you are inside
  const vid = $('#film'); let reel = -1, blend = 0, shot = -1, wish = -1, wishAt = 0, stuck = 0;
  if (world) EP.forEach(e => { const m = new Image(); m.onload = () => { world.still(e.id, m); live.forEach(l => { if (EP[l.i] === e) l.fresh = false; }); }; m.src = `film/${e.id}.jpg`; });
  function roll(now, dt) {
    if (!world || calm.matches) return; const inside_ = openTo || open > 0, to = inside_ ? active : front && homeEl.scrollTop < H * .6 && !(navigator.connection && navigator.connection.saveData) ? front._i : -1;
    if (to !== wish) { wish = to; wishAt = now; } if (reel !== wish && (inside_ || now - wishAt > 450)) { reel = wish; blend = 0; shot = -1; live.forEach(l => { l.fresh = false; }); if (reel < 0) vid.pause(); else { vid.loop = true; vid.src = `film/${EP[reel].id}.mp4?d=${EP[reel].dur}` + (!inside_ && FILMS[EP[reel].id].at ? '#t=' + FILMS[EP[reel].id].at : ''); vid.load(); } }
    if (reel < 0) return; const e = EP[reel], tied = FILMS[e.id].sync && reel === want, still_ = inside_ && au.paused;
    if (still_ ? !vid.paused : vid.paused && now > stuck) { if (still_) vid.pause(); else { stuck = now + 1500; const p = vid.play(); p && p.catch(() => {}); } }
    if (tied && vid.readyState > 0 && Math.abs(vid.currentTime - au.currentTime) > .8 && !vid.seeking && au.currentTime < vid.duration) vid.currentTime = au.currentTime; const r = tied ? mem.rate : 1; if (vid.playbackRate !== r) vid.playbackRate = r;
    if (vid.readyState > 1 && !vid.seeking && vid.currentTime !== shot) { shot = vid.currentTime; try { world.frame(vid); } catch { return; } } if (shot >= 0) blend = Math.min(1, blend + dt * 1.8);
  }
  function layout() {
    W = innerWidth; H = innerHeight; const short = H < 520 && W > H * 1.2; wide = W >= 760 && W > H * .95 || short; root.classList.toggle('wide', wide); root.classList.toggle('short', short);
    sizeWorld(); live.forEach(l => { l.w = l.cv.clientWidth; l.h = l.cv.clientHeight; l.fresh = false; }); $('#player').style.setProperty('--lift', $('.deck').offsetHeight + 'px'); center(front || stars.children[1], true); lean();
  }

  // ---------- listening
  // what plays after what: along the shelf you started on, then on to the next shelf
  let queue = [];
  function line(i, shelf) { const all = LIB.map(x => x.items.filter(n => typeof n === 'string').map(n => EP.findIndex(e => e.id === n))); const k = Math.max(0, shelf == null ? all.findIndex(a => a.includes(i)) : shelf), own = all[k], at = own.indexOf(i); queue = [...own.slice(at), ...own.slice(0, at), ...all.slice(k + 1).flat(), ...all.slice(0, k).flat()].filter((v, j, a) => a.indexOf(v) === j); }
  const nextOf = i => { const at = queue.indexOf(i); for (let k = 1; k < queue.length; k++) { const j = queue[(at + k) % queue.length]; if (!session.has(j)) return j; } return -1; };
  function load(i, play = true) {
    const e = EP[i]; if (want !== i) { want = i; au.src = `audio/${e.id}.m4a?d=${e.dur}`; au.playbackRate = au.defaultPlaybackRate = mem.rate; const at = mem.at[e.id] || 0; if (at > 5 && at < e.dur - 8) { const go = () => { au.currentTime = at; }; au.readyState > 0 ? go() : au.addEventListener('loadedmetadata', go, { once: true }); } paint(i); }
    session.add(i); if (play) { const pr = au.play(); pr && pr.catch(() => keys()); } upNext(); subs(); media(e); document.title = e.title + ' on PickaPod';
  }
  // open an episode from a poster. `from` is the element it grows out of
  function pick(i, shelf, from, list) {
    pop(); buzz(10); if (i !== want && want >= 0) remember(); if (list) queue = list; else if (shelf !== undefined || !queue.includes(i)) line(i, shelf); if (i !== want) session.clear();
    if (want === i) { if (au.paused) au.play().catch(() => {}); upNext(); } else load(i); origin = from || null; show(i);
    if (!history.state || !history.state.in) history.pushState({ in: 1 }, '', '#' + EP[i].id); else history.replaceState({ in: 1 }, '', '#' + EP[i].id);
  }
  // going to another episode: fold this one back into its poster, then open the next one out of its own
  let queued = -1, origin = null;
  function show(i) { if (active === i && openTo === 1) return; if (active >= 0 && active !== i && open > .02) { queued = i; reveal(active, i); aim(0); } else { active = i; turn = 0; if (!origin) reveal(i); hide(); aim(1); } }
  function aim(v) { openFrom = open; openTo = v; openAt = performance.now(); if (v) { root.classList.add('open'); root.style.setProperty('--deep', LOOK[EP[active].world].deep); } else inside(false); tone(); }
  // the controls come when you tap, and leave on their own. Paused, they stay
  let uiT = 0, held = false; function ui(on) { clearTimeout(uiT); root.classList.toggle('ui', on); if (on && !au.paused && !held) uiT = setTimeout(() => ui(false), 3800); }
  function inside(v) { if (v) { $('#player').style.setProperty('--lift', $('.deck').offsetHeight + 'px'); ui(true); } root.classList.toggle('inside', v); $('#player').inert = !v; $('#home').inert = v; $('#now').inert = v; }
  function tone() { document.querySelector('meta[name=theme-color]').content = openTo ? LOOK[EP[active].world].deep : tint; }
  function home(fromPop) { if (openTo === 0 && queued < 0) return; queued = -1; reveal(active); aim(0); $('#sheet').open && $('#sheet').close(); dock(); buzz(6); subs(); if (!fromPop && history.state && history.state.in) history.back();  }
  addEventListener('popstate', () => { if (openTo) home(true); });
  function skip(d) { const e = want; remember(); const at = queue.indexOf(e), M = queue.length; let j = d > 0 ? nextOf(e) : queue[(at - 1 + M) % M]; if (j < 0) j = queue[(at + 1) % M]; origin = null; load(j); show(j); history.replaceState({ in: 1 }, '', '#' + EP[j].id); pop(); }
  au.addEventListener('ended', () => {
    const e = EP[want]; mem.heard[e.id] = 1; delete mem.at[e.id]; save(); const j = nextOf(want);
    if (j >= 0) { load(j); if (openTo || queued >= 0) { show(j); history.replaceState({ in: 1 }, '', '#' + EP[j].id); } $('#live').textContent = 'Now playing ' + EP[j].title; buzz(10); }
    else { session.clear(); home(); want = -1; dock(); subs(); $('#live').textContent = 'You have reached the end.'; }
  });
  function remember() { if (want >= 0 && au.currentTime > 3 && au.currentTime < EP[want].dur - 3) { mem.at[EP[want].id] = Math.round(au.currentTime); save(); } }
  function save() { store.set(mem); }
  let broken = false; const toggle = () => { if (broken) { broken = false; const t = mem.at[EP[want].id] || 0; upNext(); au.load(); au.addEventListener('loadedmetadata', () => { au.currentTime = t; }, { once: true }); } au.paused ? au.play().catch(() => {}) : au.pause(); buzz(6); };
  const jump = d => { au.currentTime = clamp(au.currentTime + d, 0, (EP[want] || EP[0]).dur - .5); buzz(4); tick(); };
  function keys() { const on = !au.paused; for (const b of [$('#play'), $('#nowplay')]) { b.innerHTML = on ? ICON.pause : ICON.play; b.setAttribute('aria-label', on ? 'Pause' : 'Play'); } dock(); subs(); if (openTo) ui(true); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused'; }
  au.addEventListener('play', keys); au.addEventListener('pause', () => { remember(); keys(); });
  au.addEventListener('error', () => { if (want < 0) return; broken = true; $('#next').textContent = "This episode didn't load. Check your connection, then press play."; keys(); });
  function dock() { const on = want >= 0; $('#now').hidden = !on; if (on) { const e = EP[want]; $('#nowopen b').textContent = e.title; $('#nowart').style.backgroundImage = `url(img/${e.id}.jpg)`; $('#nowopen small').textContent = `${e.show}, ${Math.max(1, Math.ceil((e.dur - au.currentTime) / 60))} min left`; $('#nowbar').style.width = au.currentTime / e.dur * 100 + '%'; } }
  function upNext() { const j = nextOf(want); $('#next').textContent = j >= 0 ? `Next: ${EP[j].title}` : 'Play another'; }
  function media(e) {
    if (!('mediaSession' in navigator)) return; const m = navigator.mediaSession;
    m.metadata = new MediaMetadata({ title: e.title, artist: e.show, album: 'PickaPod, voices by AI', artwork: [{ src: `img/${e.id}.jpg`, sizes: '512x512', type: 'image/jpeg' }] });
    const on = (a, f) => { try { m.setActionHandler(a, f); } catch {} }; on('play', () => au.play()); on('pause', () => au.pause()); on('nexttrack', () => skip(1)); on('previoustrack', () => au.currentTime > 4 ? jump(-1e4) : skip(-1)); on('seekbackward', () => jump(-15)); on('seekforward', () => jump(30)); on('seekto', d => { au.currentTime = d.seekTime; });
  }
  $('#play').onclick = $('#nowplay').onclick = toggle; $('#back').onclick = () => jump(-15); $('#fwd').onclick = () => jump(30); $('#next').onclick = () => skip(1); $('#close').onclick = () => home(); $('#nowopen').onclick = () => pick(want, undefined, $('#nowart'));
  const rates = [.85, 1, 1.2, 1.5]; $('#sheetbody').addEventListener('click', e => { const b = e.target.closest('[data-rate]'); if (!b) return; mem.rate = +b.dataset.rate; rate(); save(); buzz(4); $('#sheetbody').querySelectorAll('[data-rate]').forEach(x => x.setAttribute('aria-pressed', x === b)); }); const rate = () => { au.playbackRate = au.defaultPlaybackRate = mem.rate; };
  addEventListener('keydown', e => { if (want < 0 || $('#sheet').open || /INPUT|A/.test(e.target.tagName) || e.metaKey || e.ctrlKey) return; if (openTo) ui(true); if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); } if (e.key === 'ArrowLeft') jump(-15); if (e.key === 'ArrowRight') jump(30); if (e.key === 'Escape' && openTo) home(); });
  // in a world: swipe down to leave, sideways to change episode
  { let s = null; const pl = $('#player'); pl.addEventListener('pointerdown', e => { s = e.target.closest('button,a,input') ? null : [e.clientX, e.clientY]; }); pl.addEventListener('pointerup', e => { if (!s) return; const dx = e.clientX - s[0], dy = e.clientY - s[1]; s = null; if (dy > 70 && dy > Math.abs(dx) * 1.3) home(); else if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.3) skip(dx < 0 ? 1 : -1); else if (Math.hypot(dx, dy) < 8) ui(!root.classList.contains('ui')); });
    pl.addEventListener('click', e => { if (e.target.closest('.calm')) ui(true); }); pl.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) ui(true); }); const sk = $('#seek'); sk.addEventListener('pointerdown', () => { held = true; ui(true); }); for (const n of ['pointerup', 'pointercancel']) sk.addEventListener(n, () => { held = false; ui(true); }); }

  // ---------- captions that perform: heavier when a word is leaned on, lighter when it's thrown away
  let lineAt = -1, chunk = null, spans = [];
  function paint(i) { const e = EP[i]; $('#title').textContent = e.title; $('#show').textContent = `${e.show}, with ${e.by}`; lineAt = -1; chunk = null; $('#say').textContent = ''; $('#who').textContent = ''; $('#receipt').classList.remove('on'); $('#seek').max = e.dur; tick(); }
  function caption(e, t) {
    const L = e.lines; let k = lineAt; if (k < 0 || t < L[k].t || (L[k + 1] && t >= L[k + 1].t)) { k = -1; for (let j = 0; j < L.length && L[j].t <= t; j++) k = j; }
    const l = L[k], cap = $('#cap'), sayEl = $('#say'); const nextT = L[k + 1] ? L[k + 1].t : e.dur, past = !l || t > l.t + l.d + .5;
    if (past && (!l || nextT - (l.t + l.d) > 2.6)) { const card = t > 3 && t < 40; if (chunk !== 'gap') { chunk = 'gap'; spans = []; sayEl.className = card ? 'card' : ''; sayEl.textContent = card ? e.show : ''; $('#who').textContent = ''; } cap.classList.toggle('off', !card || nextT - t < .5); receipt(null); lineAt = k; return; }
    cap.classList.remove('off'); if (!l) return; let c = l.c[0]; for (const q of l.c) if (q[0][2] - .12 <= t) c = q;
    if (chunk !== c) { chunk = c; sayEl.className = ''; sayEl.textContent = ''; spans = c.map(([w, m, at]) => { const s = document.createElement('span'); s.textContent = w; if (m) s.className = m === 1 ? 'hi' : 'lo'; sayEl.append(s, ' '); return [s, at]; }); const ks = Object.keys(e.people); $('#who').textContent = e.people[l.w][0]; $('#who').style.color = LOOK[e.world].tints[ks.indexOf(l.w)]; }
    for (const [s, at] of spans) s.classList.toggle('on', t >= at - .06); if (k !== lineAt) { lineAt = k; receipt(l.s ? e.src[l.s[0]] : null); }
  }
  let rcT; function receipt(s) { const r = $('#receipt'); clearTimeout(rcT); if (s) { r.href = s[2]; r.textContent = s[0]; r.classList.add('on'); } else rcT = setTimeout(() => r.classList.remove('on'), r.classList.contains('on') ? 1800 : 0); }

  // ---------- position
  $('#seek').addEventListener('input', e => { au.currentTime = +e.target.value; tick(); });
  function tick() { if (want < 0) return; const e = EP[want], t = au.currentTime || 0; $('#cur').textContent = mmss(t); $('#left').textContent = '-' + mmss(e.dur - t); if (document.activeElement !== $('#seek')) $('#seek').value = t; $('#seek').setAttribute('aria-valuetext', `${mmss(t)} of ${mmss(e.dur)}`); const f = t / e.dur * 100 + '%'; $('#seek').style.setProperty('--f', f); $('#line i').style.width = f; caption(e, t); }
  let pre = null, lastSave = 0; au.addEventListener('timeupdate', () => { tick(); const now = Date.now(); if (now - lastSave > 5000) { lastSave = now; remember(); dock(); } if (want >= 0 && EP[want].dur - au.currentTime < 40) { const j = nextOf(want); if (j >= 0 && pre !== j) { pre = j; const l = document.createElement('link'); l.rel = 'prefetch'; l.href = `audio/${EP[j].id}.m4a?d=${EP[j].dur}`; document.head.append(l); } } });
  addEventListener('pagehide', remember); document.addEventListener('visibilitychange', () => { if (document.hidden) remember(); });

  // ---------- sources and words
  const sheet = $('#sheet'), esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  $('#more').onclick = () => {
    const e = EP[want]; let last = ''; const L = e.lines.map((l, i) => { const nm = e.people[l.w][0], b = nm !== last ? `<b>${esc(nm)}</b>` : ''; last = nm; const tx = l.c.flat().map(w => w[0]).join(' '); return `<button type="button" class="ln" data-t="${l.t}">${b}${esc(tx)}</button>` + (l.s || []).map(s => `<a class="lk" target="_blank" rel="noopener" href="${esc(e.src[s][2])}">Source: ${esc(e.src[s][0])}</a>`).join(''); }).join('');
    $('#sheetbody').innerHTML = `<h3 id="sheet-title">${esc(e.title)}</h3><p>${esc(e.about)}</p><p class="ai">These voices are made by AI, and the hosts are fictional characters. The facts come from the sources below.</p><div class="rate" role="group" aria-label="Speed">${rates.map(r => `<button type="button" data-rate="${r}" aria-pressed="${r === mem.rate}">${r}x</button>`).join('')}</div><h4>Sources</h4><ul class="src">${e.src.map(s => `<li><a target="_blank" rel="noopener" href="${esc(s[2])}"><b>${esc(s[0])}</b><span>${esc(s[1])}</span></a></li>`).join('')}</ul><h4>What you're watching</h4><ul class="src"><li><a target="_blank" rel="noopener" href="${esc(FILMS[e.id].url)}"><b>${esc(FILMS[e.id].by)}</b><span>${esc(FILMS[e.id].what)}</span></a></li></ul><h4>Who you're hearing</h4><div class="cast">${Object.values(e.people).map(p => `<div><b>${esc(p[1])}</b><p>${esc(p[2])}</p></div>`).join('')}</div><h4>Every word</h4>${L}`;
    sheet.showModal(); $('#sheetbody').scrollTop = 0; const c = $('#sheetbody').querySelectorAll('.ln')[lineAt]; c && c.classList.add('cur');
  };
  $('#ai').onclick = () => { $('#sheetbody').innerHTML = `<h3 id="sheet-title">Voices by AI</h3><p class="ai">Nobody you hear on PickaPod is a real person. The voices are made by AI, and the hosts, their families and their memories are fictional.</p><p>The stories and facts are real. Each episode is researched first, and every source is listed inside it. Where a line can be matched to an article, you'll see its source as it's spoken.</p><p>AI can still get things wrong. If something matters to you, open the source and check.</p>`; sheet.showModal(); };
  $('#sheetbody').addEventListener('click', e => { const b = e.target.closest('.ln'); if (b && !String(getSelection())) { au.currentTime = +b.dataset.t; au.play().catch(() => {}); sheet.close(); } });
  $('#sheetclose').onclick = () => sheet.close(); sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
  { let y0 = null; const g = $('#sheetclose'); g.addEventListener('pointerdown', e => { y0 = e.clientY; g.setPointerCapture(e.pointerId); }); g.addEventListener('pointermove', e => { if (y0 !== null) sheet.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; }); const up = () => { y0 = null; sheet.style.transform = ''; }; g.addEventListener('pointerup', e => { const d = e.clientY - y0; up(); if (d > 60) sheet.close(); }); g.addEventListener('pointercancel', up); }

  // ---------- every frame
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; let prev = performance.now(), born = prev;
  const viewOf = (w, h) => { const f = Math.max(h, w * 16 / 9); return [(w - f * 9 / 16) / 2, (h - f) * .28, f]; };
  function frame(now) {
    const dt = Math.min((now - prev) / 1000, .05); prev = now; const q = calm.matches;
    pace = mix(pace, openTo && au.paused ? .12 : q ? .25 : 1, 1 - Math.exp(-dt * 3)); time += dt * pace;
    const e = EP[want]; let lv = 0; if (e && !au.paused) lv = parseInt(e.env[Math.floor(au.currentTime * 20)] || '0', 36) / 35; energy = mix(energy, lv, 1 - Math.exp(-dt * (lv > energy ? 16 : 5)));
    if (e && e.turn) turn = mix(turn, au.currentTime > e.turn ? 1 : 0, 1 - Math.exp(-dt * .35)); else turn = 0;
    const k = clamp((now - openAt) / (q ? 10 : openTo ? 720 : queued >= 0 ? 480 : 520), 0, 1); open = active < 0 ? 0 : mix(openFrom, openTo, ease(k));
    if (k >= 1 && active >= 0) {
      open = openTo; if (openTo && !root.classList.contains('inside')) { inside(true); $('#world').style.clipPath = ''; }
      if (!openTo && root.classList.contains('open')) { if (queued >= 0) { active = queued; queued = -1; turn = 0; origin = cardOf(active).cv.parentNode; hide(); aim(1); } else { root.classList.remove('open'); hide(); active = -1; origin = null; subs(); } }
    }
    roll(now, dt);
    const st = (i, view) => ({ t: time, id: EP[i].id, kind: FILMS[EP[i].id].kind, mix: i === reel ? blend : 0, view, energy: i === want ? energy : 0, progress: i === want ? au.currentTime / EP[i].dur : 0, turn: i === want ? turn : 0 });
    if (world && !document.hidden) {
      if (!root.classList.contains('open')) for (const l of live) { // posters hold still and cost nothing; only the one whose film is running is repainted
        if (!l.seen || !l.w || l.fresh && !(l.i === reel && l.card === front)) continue; const d = Math.min(dpr(), l.w > 500 ? 1.5 : 3), qq = world.canvas.width / W, tw = Math.min(l.w * d / qq, W, l.w * H / l.h), s = tw / l.w, th = l.h * s, v = viewOf(l.w, l.h).map(n => n * s);
        const [pw, ph] = world.draw(tw, th, { ...st(l.i, v), mix: l.card === front && l.i === reel ? blend : 0 }); if (l.cv.width !== pw || l.cv.height !== ph) { l.cv.width = pw; l.cv.height = ph; } l.cx.drawImage(world.canvas, 0, 0, pw, ph, 0, 0, pw, ph); l.fresh = true;
      } else {
        const f = viewOf(W, H); { const z = calm.matches ? 0 : .04 * (1 - Math.cos(time * .07)), g = f[2] * z; f[0] -= g * 9 / 32; f[1] -= H * (FILMS[EP[active].id].up || 0) * .6 + g * .4; f[2] += g; } let v = f;
        if (open < 1 && origin) { const b = origin.getBoundingClientRect(), o = viewOf(b.width, b.height), a = [o[0] + b.left, o[1] + b.top, o[2]]; v = [mix(a[0], f[0], open), mix(a[1], f[1], open), mix(a[2], f[2], open)]; const m = 1 - open; $('#world').style.clipPath = `inset(${b.top * m}px ${(W - b.right) * m}px ${(H - b.bottom) * m}px ${b.left * m}px round ${16 * m + 2}px)`; }
        world.draw(W, H, st(active, v));
      }
    }
    if (!world) { $('#world').style.background = openTo ? `center / cover url(film/${EP[active].id}.jpg)` : ''; }
    if (openTo && !au.paused) tick();
    requestAnimationFrame(frame);
  }
  addEventListener('resize', layout); $('#world').addEventListener('webglcontextlost', () => setTimeout(() => location.reload(), 400));
  EP.forEach((e, i) => line(i)); $('#time').max = Math.ceil(EP.reduce((a, e) => a + e.dur, 0) / 60); choose(); rate(); keys(); layout(); if (document.fonts) document.fonts.ready.then(layout);
  const deep = EP.findIndex(e => '#' + e.id === location.hash); history.replaceState({}, '', location.pathname + location.search); if (deep >= 0) { line(deep); load(deep, false); show(deep); history.pushState({ in: 1 }, '', '#' + EP[deep].id); }
  requestAnimationFrame(frame);
  window.__pod = { au, EP, state: () => ({ active, want, open, openTo, film: reel >= 0 ? EP[reel].id : '', blend, queue: queue.map(i => EP[i].id).join('>') }) };
})();
