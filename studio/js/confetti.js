// Money in: a short, classy celebration.
// Twin volleys of metallic foil, curling ribbons and pearl sequins in champagne, gold and celadon,
// lit as they tumble (each piece catches the light when it faces you), with air drag and a gentle sway.
// The amount rises in gold in the middle. Respects reduced motion: then only the amount shows.

const PALETTE = [
  // [shadow, base, highlight] — metals and glazes, never rainbow
  { w: 30, c: ['#7E5C1E', '#C8A253', '#F6E3A8'] },   // gold leaf
  { w: 16, c: ['#9C8763', '#E4D3B2', '#FFF6E4'] },   // champagne
  { w: 14, c: ['#B9B2A6', '#F4F0E8', '#FFFFFF'] },   // pearl / porcelain
  { w: 16, c: ['#245F43', '#6FAE8C', '#CFEBDD'] },   // celadon
  { w: 10, c: ['#5A3E1A', '#A8743A', '#E7B97A'] },   // copper lustre
  { w: 2,  c: ['#1C2F63', '#3557A8', '#A9BDF0'] },   // a touch of cobalt
];
const TOTAL_W = PALETTE.reduce((a, p) => a + p.w, 0);
const pickColour = () => { let r = Math.random() * TOTAL_W; for (const p of PALETTE) { if ((r -= p.w) < 0) return p.c; } return PALETTE[0].c; };
const rnd = (a, b) => a + Math.random() * (b - a);

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
// light 0..1: 0 = edge-on/back (shadow), .6 = base, 1 = facing the light (highlight)
function shade(c, light) {
  const [lo, mid, hi] = c.map(hex);
  const rgb = light < .6 ? mix(lo, mid, light / .6) : mix(mid, hi, (light - .6) / .4);
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

let running = null;

// celebrate('+ ₹2,400') for money; celebrate('Delivered', 'Lotus vases') for a delivery.
export function celebrate(big = '', caption = 'received') {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (big) showMoment(big, caption, reduce);
  if (reduce) return;
  if (running) running.add(); else running = start();
}

function start() {
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let W = 0, H = 0;
  const size = () => { W = innerWidth; H = innerHeight; canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size(); addEventListener('resize', size);

  const pieces = [];
  const scale = Math.min(1.25, Math.max(.75, Math.hypot(innerWidth, innerHeight) / 1000));
  function volley(side, n, power) {
    const x0 = side < 0 ? -10 : W + 10, y0 = H * .92;
    for (let k = 0; k < n; k++) {
      const kind = Math.random() < .12 ? 'ribbon' : Math.random() < .32 ? 'sequin' : 'foil';
      // inward and upward, a little spread so it blooms rather than sprays
      const ang = rnd(58, 78) * Math.PI / 180;
      const speed = rnd(.82, 1.12) * power * H * 2.0;
      const vx = Math.cos(ang) * speed * -side * rnd(.75, 1.05);
      const vy = -Math.sin(ang) * speed;
      pieces.push({
        kind, c: pickColour(), x: x0 + rnd(-8, 8), y: y0 + rnd(-20, 20), vx, vy,
        w: (kind === 'foil' ? rnd(9, 14) : kind === 'sequin' ? rnd(2.8, 4.4) : rnd(3.4, 4.6)) * scale,
        h: (kind === 'foil' ? rnd(5, 8) : 0) * scale,
        vt: kind === 'foil' ? rnd(55, 95) : kind === 'sequin' ? rnd(95, 135) : rnd(70, 105), flutter: false,
        rot: rnd(0, Math.PI * 2), vrot: rnd(-6, 6),
        flip: rnd(0, Math.PI * 2), vflip: rnd(5, 12) * (Math.random() < .5 ? -1 : 1),
        sway: kind === 'ribbon' ? rnd(55, 85) : rnd(18, 46), swayF: kind === 'ribbon' ? rnd(1.6, 2.4) : rnd(1.2, 2.6), ph: rnd(0, 7),
        drag: kind === 'ribbon' ? 1.45 : kind === 'sequin' ? 1.25 : 1.75,
        trail: kind === 'ribbon' ? [] : null, L: rnd(22, 34) * scale,
        age: 0, life: rnd(5.2, 7), delay: k * .003,
      });
    }
  }
  const fire = () => { volley(-1, 80, 1); volley(1, 80, 1); setTimeout(() => { volley(-1, 30, .78); volley(1, 30, .78); }, 180); };
  fire();

  let last = performance.now(), raf;
  const G = 900;    // px/s² while the volley is still rising
  function frame(now) {
    const dt = Math.min(.033, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, W, H);
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.age += dt;
      if (!p.flutter) {
        // the burst: thrown up and across, slowed by the air
        const k = Math.exp(-1.2 * dt);
        p.vx *= k; p.vy = p.vy * k + G * dt;
        if (p.vy > 0) p.flutter = true;
      } else {
        // the hang: drifts down at its own slow speed; foil catches the air more when it lies flat
        p.vx *= Math.exp(-2.2 * dt);
        const vt = p.kind === 'foil' ? p.vt * (.55 + .45 * Math.abs(Math.cos(p.flip + Math.PI / 2))) : p.vt;
        p.vy += (vt - p.vy) * Math.min(1, 2.4 * dt);
      }
      p.x += (p.vx + (p.flutter ? Math.sin(p.age * p.swayF * 2 + p.ph) * p.sway : 0)) * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt; p.flip += p.vflip * dt;
      const fade = Math.min(1, (p.life - p.age) / 1.1, p.age * 10);
      if (p.y > H + 40 || p.age > p.life) { pieces.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, fade);
      if (p.kind === 'ribbon') drawRibbon(p);
      else if (p.kind === 'sequin') drawSequin(p);
      else drawFoil(p);
    }
    ctx.globalAlpha = 1;
    if (pieces.length) raf = requestAnimationFrame(frame); else stop();
  }
  function drawFoil(p) {
    const f = Math.cos(p.flip);                      // how much of the face we see
    const light = .25 + .75 * Math.abs(f) * (.75 + .25 * Math.sin(p.rot * 2));
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.max(.08, Math.abs(f)));
    ctx.fillStyle = shade(p.c, f > 0 ? light : light * .7);
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    if (light > .9) { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * .35); }   // the glint
    ctx.restore();
  }
  function drawSequin(p) {
    const f = Math.abs(Math.cos(p.flip));
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.max(.15, f));
    ctx.beginPath(); ctx.arc(0, 0, p.w, 0, Math.PI * 2);
    ctx.fillStyle = shade(p.c, .3 + .7 * f); ctx.fill();
    if (f > .93) { ctx.beginPath(); ctx.arc(-p.w * .3, -p.w * .3, p.w * .45, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fill(); }
    ctx.restore();
  }
  // A ribbon is a strip along its own recent path; its width follows a twist, so it curls and shines.
  function drawRibbon(p) {
    // keep points a few px apart and the ribbon a fixed length, so it never smears into a streak
    const t = p.trail;
    // a dropped frame (phone busy) would leave one long jump: start the ribbon afresh instead of drawing a line
    if (t.length && Math.hypot(t[0][0] - p.x, t[0][1] - p.y) > p.L) t.length = 0;
    if (!t.length || Math.hypot(t[0][0] - p.x, t[0][1] - p.y) > 3) t.unshift([p.x, p.y]); else { t[0][0] = p.x; t[0][1] = p.y; }
    let len = 0;
    for (let j = 1; j < t.length; j++) {
      const seg = Math.hypot(t[j][0] - t[j - 1][0], t[j][1] - t[j - 1][1]);
      if (len + seg > p.L) {                       // cut the last piece exactly at the ribbon's length
        const k = (p.L - len) / (seg || 1);
        t[j] = [t[j - 1][0] + (t[j][0] - t[j - 1][0]) * k, t[j - 1][1] + (t[j][1] - t[j - 1][1]) * k];
        t.length = j + 1; break;
      }
      len += seg;
    }
    if (t.length < 3) return;
    for (let j = 0; j < t.length - 1; j++) {
      // a lazy curl along the length, so a falling ribbon never hangs like a stick
      const cx = (k) => Math.sin(p.age * 3 + k * .7 + p.ph) * 2.6 * (k / t.length);
      const x1 = t[j][0] + cx(j), y1 = t[j][1], x2 = t[j + 1][0] + cx(j + 1), y2 = t[j + 1][1];
      const tw = Math.cos(p.flip - j * .55);
      const nx = -(y2 - y1), ny = x2 - x1, nl = Math.hypot(nx, ny) || 1;
      const wd = p.w * (.35 + .65 * Math.abs(tw)) * (1 - j / t.length * .5);
      const ox = (nx / nl) * wd / 2, oy = (ny / nl) * wd / 2;
      ctx.beginPath(); ctx.moveTo(x1 + ox, y1 + oy); ctx.lineTo(x2 + ox, y2 + oy); ctx.lineTo(x2 - ox, y2 - oy); ctx.lineTo(x1 - ox, y1 - oy); ctx.closePath();
      ctx.fillStyle = shade(p.c, tw > 0 ? .35 + .65 * tw : .3 + .3 * -tw); ctx.fill();
    }
  }
  function stop() { cancelAnimationFrame(raf); removeEventListener('resize', size); canvas.remove(); running = null; }
  raf = requestAnimationFrame(frame);
  return { add: fire };
}

function showMoment(text, caption, reduce) {
  document.querySelectorAll('.money-moment').forEach((n) => n.remove());
  const el = document.createElement('div');
  el.className = 'money-moment' + (reduce ? ' still' : '');
  el.setAttribute('role', 'status');
  el.innerHTML = '<span class="mm-glow"></span><span class="mm-amt"></span><span class="mm-cap"></span>';
  el.querySelector('.mm-amt').textContent = text;
  el.querySelector('.mm-cap').textContent = caption || '';
  if (!/\d/.test(text)) el.classList.add('word');
  document.body.append(el);
  setTimeout(() => el.remove(), 2800);
}
