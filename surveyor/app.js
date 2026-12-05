/* Survey report portal: routing, form rendering, editing and autosave. */
(function () {
  const T = window.SV_TEMPLATES;
  const LISTS = window.SV_LISTS;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- Letterhead text (shared with the Word export) ---------- */
  const LH = {
    name: 'Chhatrapal Sao',
    pre: {
      left: ['B.E.(Mech.), A.M.I.E.(India), IIISLA (F/E/07508)', 'SLA - 16269, Valid upto 31/03/2027', 'Pan No. : AKBPS4626F'],
      right: ['Chartered Engineer, Valuer', 'Surveyor & Loss Assessor', 'Engg, Motor, Fire, Marine & Misc'],
      footer: ['A-9, Khandelwal Colony, Kamala College Road, Rajnandgaon (C.G.), 491441 e-mail: cp.rashmi@gmail.com | Phone No.: 9406065999, 7000859593'],
    },
    val: {
      left: ['B.E.(Mech.),  A.M.I.E.(India),', 'SLA 16269, Valid upto 31/03/2027', 'Pan No.  :  AKBPS4626F'],
      right: ['Chartered  Engineer,  Valuer', 'Surveyor & Loss Assessor', 'Engineering,  Motor  &  Marine'],
      footer: ['A-9, khandelwal Colony, Kamala College Road, Rajnandgaon (C.G.),491441', 'Tele - 07744 - 355991, Mob No. 94060 65999, 70008 59593'],
    },
  };

  /* ---------- Line-art illustrations for the letterheads ---------- */
  const ART = {
    tractor: `<svg viewBox="0 0 200 80" fill="none" stroke="#777" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="58" cy="52" r="22"/><circle cx="58" cy="52" r="9"/><circle cx="154" cy="62" r="13"/><circle cx="154" cy="62" r="5"/>
      <path d="M44 8h44"/><path d="M48 8v22M84 8v22"/><path d="M40 30h56l6 8h62l6 12v8h-8"/><path d="M96 38v-8"/><path d="M118 38V20h6v18"/>
      <path d="M82 52h58"/><path d="M106 38v14M126 38v14M146 38v10"/>
    </svg>`,
    trolley: `<svg viewBox="0 0 240 80" fill="none" stroke="#777" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="42" cy="54" r="18"/><circle cx="42" cy="54" r="7"/><circle cx="104" cy="62" r="11"/>
      <path d="M30 14h34"/><path d="M33 14v18M61 14v18"/><path d="M26 32h46l5 7h38l4 10v6h-5"/><path d="M92 39V24h5v15"/>
      <path d="M118 52h14"/><path d="M132 26h96v26h-96z"/><path d="M132 34h96M132 42h96"/><circle cx="168" cy="62" r="11"/><circle cx="194" cy="62" r="11"/>
    </svg>`,
    harvester: `<svg viewBox="0 0 220 80" fill="none" stroke="#777" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">
      <path d="M62 18h96v38H62z"/><path d="M118 18V6h28v12"/><path d="M122 10h20"/><path d="M158 26l30-10 6 4-28 14"/>
      <path d="M8 44h46v14H8z"/><path d="M12 48h38M12 54h38"/><path d="M54 50l8-4"/><path d="M62 30h-20"/>
      <circle cx="84" cy="60" r="14"/><circle cx="84" cy="60" r="5"/><circle cx="148" cy="64" r="9"/>
    </svg>`,
    mixer: `<svg viewBox="0 0 220 80" fill="none" stroke="#777" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">
      <path d="M150 26h30l12 14v16h-42z"/><path d="M156 30h20l8 10h-28z"/><path d="M16 56h176"/>
      <path d="M36 50c-14-6-18-22-8-32 12-12 52-14 82-6 20 6 30 18 28 28-2 10-20 14-44 14-24 0-44-2-58-4z"/>
      <path d="M58 14l10 38M84 12l8 40M110 16l6 34"/><path d="M28 22l-12-8"/>
      <circle cx="44" cy="62" r="9"/><circle cx="68" cy="62" r="9"/><circle cx="170" cy="62" r="9"/>
    </svg>`,
    excavator: `<svg viewBox="0 0 220 80" fill="none" stroke="#777" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">
      <rect x="20" y="58" width="100" height="16" rx="8"/><circle cx="32" cy="66" r="4"/><circle cx="108" cy="66" r="4"/><path d="M44 66h52"/>
      <path d="M30 58V40h40l6-14h22v32"/><path d="M80 30h14v12H80z"/><path d="M30 40h-6v10h6"/>
      <path d="M98 34l46-24 28 18"/><path d="M100 42l46-26"/><path d="M172 28l4 20"/><path d="M176 48l-16 4 2 10 22-4z"/>
    </svg>`,
    three: `<svg viewBox="0 0 200 80" fill="none" stroke="#777" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">
      <path d="M40 54V30c0-12 14-20 40-20h40c18 0 30 8 34 20l8 24"/><path d="M40 30h126"/><path d="M96 30v24"/><path d="M128 10l-4 44"/>
      <path d="M40 54h132"/><path d="M150 54l10-22"/><path d="M60 54V38h28v16"/>
      <circle cx="62" cy="62" r="11"/><circle cx="62" cy="62" r="4"/><circle cx="166" cy="62" r="11"/><circle cx="166" cy="62" r="4"/>
    </svg>`,
    commercial: `<svg viewBox="0 0 300 70" fill="none" stroke="#777" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">
      <path d="M8 18h56v34H8z"/><path d="M12 22h48M12 30h48M12 38h48M12 46h48"/><path d="M64 26h18l10 12v14H64"/><path d="M68 30h11l7 9H68z"/>
      <path d="M8 52h86"/><circle cx="24" cy="56" r="7"/><circle cx="24" cy="56" r="2.5"/><circle cx="80" cy="56" r="7"/><circle cx="80" cy="56" r="2.5"/>
      <path d="M150 14h132a10 10 0 0 1 10 10v28H150z"/><path d="M150 14l-6 20v18h6"/><path d="M144 34h6"/>
      <path d="M160 20h18v14h-18zM182 20h18v14h-18zM204 20h18v14h-18zM226 20h18v14h-18zM248 20h18v14h-18zM270 20h14v14h-14z"/>
      <path d="M150 40h142"/><circle cx="168" cy="56" r="7"/><circle cx="168" cy="56" r="2.5"/><circle cx="262" cy="56" r="7"/><circle cx="262" cy="56" r="2.5"/><circle cx="278" cy="56" r="7"/>
    </svg>`,
    bike: `<svg viewBox="0 0 200 80" fill="none" stroke="#777" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="42" cy="58" r="16"/><circle cx="42" cy="58" r="8"/><circle cx="160" cy="58" r="16"/><circle cx="160" cy="58" r="8"/>
      <path d="M42 58l46-8"/><path d="M160 58l-14-34"/>
      <path d="M26 30l36-4 30 4"/><path d="M26 30c4 6 10 10 18 12"/>
      <path d="M92 30c8-12 32-14 44-8l12-8 8 6c8 10 12 20 8 26l-26 6c-10 2-24 2-34-2z"/>
      <path d="M104 50l32 2"/><path d="M118 34h20"/><path d="M64 50l34-6"/><path d="M58 52h10"/>
    </svg>`,
    car: `<svg viewBox="0 0 240 80" fill="none" stroke="#777" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">
      <path d="M10 54c0-8 8-11 20-13l36-5c18-12 44-18 70-18 22 0 40 8 56 18l28 4c8 2 12 7 12 14z"/>
      <path d="M82 36c16-9 34-14 52-14 16 0 28 5 38 14z"/><path d="M128 22l-3 14"/>
      <circle cx="58" cy="56" r="13"/><circle cx="58" cy="56" r="6"/><circle cx="190" cy="56" r="13"/><circle cx="190" cy="56" r="6"/>
      <path d="M14 47h16M214 45h12M96 46h30M136 46h22"/>
    </svg>`,
  };

  /* ---------- Indian number formatting ---------- */
  function parseMoney(s) {
    const n = parseFloat(String(s || '').replace(/[^0-9.]/g, ''));
    return isFinite(n) ? n : null;
  }
  function inr(n) {
    const [i, d] = n.toFixed(2).split('.');
    const last3 = i.slice(-3), rest = i.slice(0, -3);
    return (rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' : '') + last3 + '.' + d;
  }
  const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''));
  const three = (n) => (n >= 100 ? ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + two(n % 100) : '') : two(n));
  function words(num) {
    let n = Math.floor(num);
    const paise = Math.round((num - n) * 100);
    if (n === 0 && !paise) return 'Zero';
    const out = [];
    const crore = Math.floor(n / 1e7); n %= 1e7;
    const lakh = Math.floor(n / 1e5); n %= 1e5;
    const thou = Math.floor(n / 1e3); n %= 1e3;
    if (crore) out.push((crore > 999 ? words(crore) : three(crore)) + (crore > 1 ? ' Crores' : ' Crore'));
    if (lakh) out.push(two(lakh) + (lakh > 1 ? ' Lakhs' : ' Lakh'));
    if (thou) out.push(two(thou) + ' Thousand');
    if (n) out.push(three(n));
    let s = out.join(' ');
    if (paise) s += (s ? ' and ' : '') + two(paise) + ' Paise';
    return s;
  }

  /* ---------- State ---------- */
  const STORE = 'sv:v1:';
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(STORE + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(STORE + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(STORE + k); } catch (e) {} },
  };
  let tpl = null;
  let state = null; // { data:{}, auto:{}, wordsManual:false }
  let stamp = store.get('stamp');

  function freshState(t) { return { data: { ...t.defaults }, auto: {}, wordsManual: false }; }
  function loadState(t) {
    return freshState(t); // nothing is kept: every visit starts with an empty form
  }
  let saveTimer;
  function save() {
    clearTimeout(saveTimer);
    // form data lives only while the page is open
  }
  // remove drafts saved by earlier versions
  try { Object.keys(localStorage).filter((k) => k.startsWith(STORE + 'form:')).forEach((k) => localStorage.removeItem(k)); } catch (e) {}
  const hasDraft = () => false;

  /* ---------- Rendering ---------- */
  function isCell(x) { return x && typeof x === 'object' && !Array.isArray(x) && 'c' in x; }
  function hasArea(parts) { return Array.isArray(parts) ? parts.some((p) => p && p.area) : !!(parts && parts.area); }

  function partHTML(p, m) {
    if (p == null || p === '') return '';
    if (typeof p === 'string') return `<span class="st">${esc(p)}</span>`;
    const d = state.data;
    if (p.b != null) return `<b class="st">${esc(p.b)}</b>`;
    if (p.f) {
      const v = d[p.f] ?? '';
      const style = p.w ? `style="width:${p.w}px;flex:none"` : p.fit ? (m === 'print' ? 'style="flex:none"' : `style="width:${fitW(v, p.fit)}px;flex:none"`) : '';
      const cls = `${p.bold ? ' bold' : ''}${p.line ? ' line' : ''}`;
      if (p.area) {
        if (m === 'print') return `<div class="pv area${cls}" style="min-height:${(p.rows || 2) * 15}px">${esc(v).replace(/\n/g, '<br>')}</div>`;
        return `<textarea class="fi area${cls}${state.auto[p.f] ? ' auto' : ''}" data-k="${p.f}" rows="${p.rows || 2}">${esc(v)}</textarea>`;
      }
      // fields without a fixed width wrap onto more lines when the value is long
      const wraps = !p.w && !p.fit && !p.list && !p.money;
      if (m === 'print') return `<span class="pv${cls}${wraps ? ' wrap' : ''}" ${style}>${esc(v)}</span>`;
      if (wraps) return `<textarea class="fi line${cls}${state.auto[p.f] ? ' auto' : ''}" data-k="${p.f}" rows="1" autocomplete="off" spellcheck="false">${esc(v)}</textarea>`;
      return `<input class="fi${cls}${state.auto[p.f] ? ' auto' : ''}" data-k="${p.f}" value="${esc(v)}" ${style} autocomplete="off" spellcheck="false"${p.list ? ` list="dl-${p.list}"` : ''}${p.money ? ' inputmode="decimal"' : ''}${p.fit ? ` data-fit="${p.fit}"` : ''}>`;
    }
    if (p.o && window.SV_IS_PICK(renderTpl, p)) {
      // new-format forms: one answer, picked from a list
      const v = d[p.o] ?? '';
      if (m === 'print') return `<span class="pv one-ans">${esc(v)}</span>`;
      const opts = p.opts.includes(v) || !v ? p.opts : [v, ...p.opts];
      return `<span class="ans${state.auto[p.o] ? ' auto' : ''}"><select class="ans-sel" data-k="${p.o}" aria-label="Choose">
        <option value=""${v ? '' : ' selected'}></option>${opts.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></span>`;
    }
    if (p.o) {
      const v = d[p.o] ?? '';
      const items = p.opts.map((o) => m === 'print'
        ? `<span class="op${o === v ? ' on' : ''}">${esc(o)}</span>`
        : `<button type="button" class="op${o === v ? ' on' : ''}" data-v="${esc(o)}">${esc(o)}</button>`);
      return `<span class="opts${state.auto[p.o] ? ' auto' : ''}" data-k="${p.o}">${items.join(`<span class="sl">${esc(p.sep || '/')}</span>`)}</span>`;
    }
    if (p.k) {
      const v = d[p.k] ?? '';
      return m === 'print' ? `<span class="tkv">${esc(v)}</span>` : `<button type="button" class="tk" data-k="${p.k}" aria-label="Tick">${esc(v) || '&nbsp;'}</button>`;
    }
    if (p.p) {
      const v = d[p.p] ?? '';
      return m === 'print' ? `<span class="pv" style="flex:none">${esc(v)}</span>`
        : `<button type="button" class="pk" data-k="${p.p}" data-opts="${esc(p.opts.join('|'))}">${v ? esc(v) : `<span class="ph">${esc(p.opts.join('/'))}</span>`}</button>`;
    }
    return '';
  }
  let measureCtx;
  function fitW(v, min) {
    measureCtx = measureCtx || document.createElement('canvas').getContext('2d');
    measureCtx.font = 'bold 13.5px Arial';
    return Math.max(min, Math.ceil(measureCtx.measureText(v || '').width) + 10);
  }
  function partsHTML(parts, m) {
    if (Array.isArray(parts)) {
      if (hasArea(parts)) {
        const inl = parts.filter((p) => !(p && p.area)).map((p) => partHTML(p, m)).join('');
        const ar = parts.filter((p) => p && p.area).map((p) => partHTML(p, m)).join('');
        return `<div class="ln">${inl}</div>${ar}`;
      }
      return `<div class="ln">${parts.map((p) => partHTML(p, m)).join('')}</div>`;
    }
    if (typeof parts === 'string') return esc(parts);
    if (parts && (parts.f || parts.o || parts.k || parts.p)) return `<div class="ln one">${partHTML(parts, m)}</div>`;
    return partHTML(parts, m);
  }

  function tableHTML(b, m) {
    const cols = `<colgroup>${b.cols.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>`;
    const rows = b.rows.map((r) => `<tr>${r.map((cell) => {
      const c = isCell(cell) ? cell : { c: cell };
      const attrs = `${c.span ? ` colspan="${c.span}"` : ''}${c.rowspan ? ` rowspan="${c.rowspan}"` : ''}`;
      return `<td class="${c.cls || ''}"${attrs}>${partsHTML(c.c, m)}</td>`;
    }).join('')}</tr>`).join('');
    return `<table class="tb ${b.border === 'none' ? 'nob' : ''} ${b.cls || ''}">${cols}${rows}</table>`;
  }

  function stampHTML(m) {
    if (stamp) return `<div class="stamp">${m === 'print' ? '' : '<button type="button" class="stamp-x" aria-label="Remove stamp">×</button>'}<img src="${stamp}" alt=""></div>`;
    return m === 'print' ? '<div class="stamp empty"></div>' : '<button type="button" class="stamp stamp-add">+ Add stamp &amp; signature</button>';
  }

  function letterheadHTML(t) {
    const L = LH[t.style];
    if (t.style === 'val') {
      return `<div class="lh val"><div class="lh-l"><div class="lh-name">${LH.name}</div>${L.left.map((x) => `<div>${esc(x)}</div>`).join('')}</div>
        <div class="lh-r">${L.right.map((x) => `<div>${esc(x)}</div>`).join('')}</div></div><div class="lh-rule"></div>`;
    }
    return `<div class="lh pre${t.art ? '' : ' noart'}"><div class="lh-l"><div class="lh-name">${LH.name}</div>${L.left.map((x) => `<div>${esc(x)}</div>`).join('')}</div>
      ${t.art ? `<div class="lh-art">${ART[t.art]}</div>` : ''}
      <div class="lh-r">${L.right.map((x) => `<div>${esc(x)}</div>`).join('')}</div></div>`;
  }

  function blockHTML(b, t, m) {
    switch (b.t) {
      case 'letterhead': return letterheadHTML(t);
      case 'table': return tableHTML(b, m);
      case 'text': return `<div class="tx ${b.cls || ''}">${typeof b.parts === 'string' ? esc(b.parts) : partsHTML(b.parts, m)}</div>`;
      case 'sign': return `<div class="sign"><div class="sg-l">${esc(b.left)}</div><div class="sg-r">${stampHTML(m)}<div class="sg-t">${esc(b.right)}</div></div></div>`;
      case 'vsign': return `<div class="vsign">${stampHTML(m)}<div class="vs-n">Chhatrapal Sao</div><div class="vs-t">Valuer/Surveyor</div></div>`;
      case 'footer': return '';
      default: return '';
    }
  }

  let renderTpl = null;
  function sheetHTML(t, m) {
    renderTpl = t;
    const body = t.blocks.map((b) => blockHTML(b, t, m)).join('');
    const ft = LH[t.style].footer;
    return `<div class="sheet theme-${t.theme} style-${t.style}${m === 'print' ? ' print' : ''}">
      <div class="sheet-body">${body}</div>
      <div class="sheet-foot ${t.style}">${ft.map((x, i) => `<div${t.style === 'val' && i === 0 ? ' class="b"' : ''}>${esc(x)}</div>`).join('')}</div>
    </div>`;
  }

  /* ---------- Views ---------- */
  const app = $('#app');
  function setViewport() {
    $('meta[name=viewport]').setAttribute('content', 'width=device-width, initial-scale=1');
    document.body.classList.remove('zoomed');
  }

  /* The A4 sheet is laid out at 794px and shrunk (phones) or enlarged (big screens) with a
     plain CSS transform, which every browser, including iPhone Safari, handles the same way.
     The frame around it takes the scaled size so the page scrolls correctly. */
  let sheetObserver;
  function fitSheet() {
    const wrap = $('#sheetWrap'), frame = $('#sheetFrame');
    if (!wrap || !frame) return;
    const vw = document.documentElement.clientWidth;
    const s = vw < 700 ? (vw - 16) / 794 : vw >= 900 ? Math.min(1.3, (vw - 96) / 794) : Math.min(1, (vw - 32) / 794);
    wrap.style.transform = s === 1 ? '' : `scale(${s})`;
    const size = () => { frame.style.width = Math.round(794 * s) + 'px'; frame.style.height = Math.ceil(wrap.offsetHeight * s) + 'px'; };
    size();
    if (!sheetObserver && window.ResizeObserver) sheetObserver = new ResizeObserver(() => fitSheet.size && fitSheet.size());
    fitSheet.size = size;
    if (sheetObserver) { sheetObserver.disconnect(); sheetObserver.observe(wrap); }
  }
  window.addEventListener('resize', () => fitSheet());

  const ICON = {
    val: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/><path d="M9.5 13.5h6M9.5 17h4"/><path d="M9.5 10h2.5"/></svg>',
    pre: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3.5h6v3H9z"/><path d="M15 5h3v16H6V5h3"/><path d="M9 12.5l2 2 4-4"/><path d="M9 17.5h6"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15.5v-11"/><path d="M7.5 8.5 12 4l4.5 4.5"/><path d="M5 20h14"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5v11"/><path d="M7.5 10.5 12 15l4.5-4.5"/><path d="M5 20h14"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7h15"/><path d="M9.5 7V4.8c0-.4.3-.8.8-.8h3.4c.5 0 .8.4.8.8V7"/><path d="M6.5 7l.8 12.2c0 .5.5.8 1 .8h7.4c.5 0 1-.3 1-.8L17.5 7"/><path d="M10 11v5.5M14 11v5.5"/></svg>',
    zoom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8M10.5 7.5v6M7.5 10.5h6"/></svg>',
    fit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  };
  const MARK = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="12" fill="#1d3a8f"/><path d="M15 10h12l6 6v22H15z" fill="#fff"/><path d="M27 10v6h6z" fill="#c9d4f2"/><rect x="18.5" y="19" width="9" height="2" rx="1" fill="#1d3a8f"/><rect x="18.5" y="24" width="11" height="2" rx="1" fill="#1d3a8f" opacity=".35"/><rect x="18.5" y="29" width="8" height="2" rx="1" fill="#1d3a8f" opacity=".35"/><circle cx="32" cy="33" r="6.5" fill="#f2b531" stroke="#1d3a8f" stroke-width="1.6"/><path d="M29.3 33l1.9 1.9 3.6-3.6" fill="none" stroke="#1d3a8f" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function ago(t) {
    if (!t) return '';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} hour${h > 1 ? 's' : ''} ago`;
    const d = Math.round(h / 24);
    if (d < 7) return d === 1 ? 'yesterday' : `${d} days ago`;
    return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  function brandHTML(back) {
    return `<div class="brand">${back ? `<a class="back" href="${back}" aria-label="Back">‹</a>` : ''}<span class="mark">${MARK}</span><span class="brand-t"><b>Survey Reports</b><small>Chhatrapal Sao · Surveyor &amp; Loss Assessor</small></span></div>`;
  }

  function viewHome() {
    setViewport();
    document.title = 'Survey Reports · Chhatrapal Sao';
    app.innerHTML = `<main class="home">
      ${brandHTML()}
      <h1>Start a report</h1>
      <div class="choices">
        <a class="choice" href="#/form/valuation"><span class="ci">${ICON.val}</span><span class="ct"><b>Valuation report</b><small>Market value for financing and the insurer's IDV</small></span><span class="chev">›</span></a>
        <a class="choice" href="#/pre"><span class="ci pre">${ICON.pre}</span><span class="ct"><b>Pre-inspection report</b><small>Commercial vehicle, two wheeler or motor car</small></span><span class="chev">›</span></a>
      </div>
      <div class="how">
        <div class="how-i"><span>1</span><p><b>Pick a report</b>The form opens exactly like the paper one.</p></div>
        <div class="how-i"><span>2</span><p><b>Upload a file</b>RC photo, PDF, Excel or Word. The form fills itself.</p></div>
        <div class="how-i"><span>3</span><p><b>Check and download</b>Save it as PDF or Word.</p></div>
      </div>
      <p class="h-note">Nothing is saved on this device. When you leave a form, it is cleared, so download the report first.</p>
    </main>`;
  }

  const card = (id, title, sub, href) => `<a class="choice v" href="${href || '#/form/' + id}"><span class="ci art">${ART[(T[id] && (T[id].icon || T[id].art)) || id]}</span><span class="ct"><b>${title}</b><small>${sub}</small></span><span class="chev">›</span></a>`;

  function viewPre() {
    setViewport();
    app.innerHTML = `<main class="home">
      ${brandHTML('#/')}
      <h1>Pre-inspection report</h1>
      <p class="h-sub">Pick the vehicle type</p>
      <div class="choices">
        ${card('twowheeler', 'Two wheeler', 'Motorcycle or scooter')}
        ${card('threewheeler', 'Three wheeler', 'Passenger or goods')}
        ${card('car', 'Motor car', 'Private car')}
        ${card('commercial', 'Commercial vehicle', 'Truck, bus, tractor, harvester, mixer, excavator…', '#/pre/commercial')}
      </div>
    </main>`;
  }

  function viewCommercial() {
    setViewport();
    app.innerHTML = `<main class="home">
      ${brandHTML('#/pre')}
      <h1>Commercial vehicle</h1>
      <p class="h-sub">Pick the form</p>
      <div class="choices">
        ${card('commercial', 'Truck / Tanker / Tipper / Bus', 'Goods carrier, tanker, tipper or bus')}
        ${card('tractor', 'Tractor', 'Tractor only')}
        ${card('trolley', 'Tractor + Trolley', 'Tractor and trolley on one report')}
        ${card('harvester', 'Harvester', 'Combine harvester')}
        ${card('mixer', 'Concrete mixer', 'Mixer machine (Ajax)')}
        ${card('excavator', 'Excavator / Crane / Loader', 'Hydraulic excavator, crane or loader')}
      </div>
    </main>`;
  }

  function viewForm(id) {
    tpl = T[id];
    if (!tpl) { location.hash = '#/'; return; }
    state = loadState(tpl);
    setViewport();
    document.title = `${tpl.name} · Survey Reports`;
    const back = tpl.style === 'val' ? '#/' : tpl.parent === 'commercial' ? '#/pre/commercial' : '#/pre';
    app.innerHTML = `<div class="formview">
      <header class="bar">
        <a class="bar-back" href="${back}" aria-label="Back">‹</a>
        <div class="bar-t"><small>${esc(tpl.kind)}</small><b><span class="t-long">${esc(tpl.style === 'val' ? 'Valuation report' : tpl.name)}</span><span class="t-short">${esc({ valuation: 'Valuation', commercial: 'Truck / Bus', twowheeler: 'Two wheeler', car: 'Motor car', threewheeler: 'Three wheeler', tractor: 'Tractor', trolley: 'Tractor + Trolley', harvester: 'Harvester', mixer: 'Mixer', excavator: 'Excavator' }[tpl.id] || tpl.name)}</span></b></div>
        <button type="button" class="chip ai-btn" id="aiBtn"></button>
        <span class="bar-sep"></span>
        <button type="button" class="btn ghost icon-btn" id="clear" title="Clear the form">${ICON.trash}<span>Clear</span></button>
        <button type="button" class="btn dark dl-btn" id="dlBtn">${ICON.download}<span>Download</span></button>
      </header>
      <div class="stage"><div id="sheetFrame"><div id="sheetWrap">${sheetHTML(tpl, 'edit')}</div></div></div>
      <button type="button" class="fab" id="fab">${ICON.upload}<span class="fab-t"><b>Upload file</b><small>Photo, PDF, Excel or Word</small></span></button>
      <input type="file" id="pdfIn" accept="image/*,.heic,.heif,application/pdf,.pdf,.xlsx,.xls,.xlsm,.ods,.csv,.tsv,.docx,.doc,.txt,text/plain" hidden>
      <input type="file" id="stampIn" accept="image/*" hidden>
      ${Object.entries(LISTS).map(([k, arr]) => `<datalist id="dl-${k}">${arr.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`).join('')}
    </div>`;
    bindForm();
    fitSheet();
    autosizeAll();
  }

  function rerenderSheet() {
    const y = window.scrollY;
    $('#sheetWrap').innerHTML = sheetHTML(tpl, 'edit');
    fitSheet();
    autosizeAll();
    window.scrollTo(0, y);
  }

  function autosize(ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }
  function autosizeAll() { document.querySelectorAll('textarea.fi').forEach(autosize); }

  function setSaved() {
    const el = $('#saved');
    if (el) { el.classList.add('pulse'); clearTimeout(setSaved.t); setSaved.t = setTimeout(() => el.classList.remove('pulse'), 900); }
  }

  function setField(k, v) {
    state.data[k] = v;
    delete state.auto[k];
  }

  function updateWords() {
    if (!tpl.blocks.some((b) => b.t === 'text' && Array.isArray(b.parts) && b.parts.some((p) => p && p.f === 'marketWords'))) return;
    if (state.wordsManual) return;
    const n = parseMoney(state.data.marketValue);
    state.data.marketWords = n ? words(n) : '';
    const el = document.querySelector('[data-k="marketWords"]');
    if (el) { el.value = state.data.marketWords; el.style.width = fitW(el.value, +el.dataset.fit || 140) + 'px'; }
  }

  function bindForm() {
    const wrap = $('#sheetWrap');
    wrap.addEventListener('input', (e) => {
      const el = e.target.closest('.fi');
      if (!el) return;
      setField(el.dataset.k, el.value);
      el.classList.remove('auto');
      if (el.tagName === 'TEXTAREA') autosize(el);
      if (el.dataset.fit) el.style.width = fitW(el.value, +el.dataset.fit) + 'px';
      if (el.dataset.k === 'marketValue') updateWords();
      if (el.dataset.k === 'marketWords') state.wordsManual = !!el.value.trim();
      save();
    });
    wrap.addEventListener('change', (e) => {
      const sel = e.target.closest('.ans-sel');
      if (!sel) return;
      setField(sel.dataset.k, sel.value);
      sel.parentElement.classList.remove('auto');
      save();
    });
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('line')) e.preventDefault();
    });
    wrap.addEventListener('focusout', (e) => {
      const el = e.target.closest('.fi');
      if (el && el.dataset.k === 'marketValue') {
        const n = parseMoney(el.value);
        if (n != null) { el.value = inr(n); el.style.width = fitW(el.value, 90) + 'px'; setField('marketValue', el.value); updateWords(); save(); }
      }
    });
    wrap.addEventListener('click', (e) => {
      const op = e.target.closest('.op');
      if (op && op.tagName === 'BUTTON') {
        const g = op.closest('.opts');
        const k = g.dataset.k;
        const v = state.data[k] === op.dataset.v ? '' : op.dataset.v;
        setField(k, v);
        g.classList.remove('auto');
        g.querySelectorAll('.op').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
        save();
        return;
      }
      const tk = e.target.closest('.tk');
      if (tk) {
        const seq = ['', '✓', '—'];
        const v = seq[(seq.indexOf(state.data[tk.dataset.k] || '') + 1) % seq.length];
        setField(tk.dataset.k, v);
        tk.innerHTML = v || '&nbsp;';
        save();
        return;
      }
      const pk = e.target.closest('.pk');
      if (pk) {
        const seq = ['', ...pk.dataset.opts.split('|')];
        const v = seq[(seq.indexOf(state.data[pk.dataset.k] || '') + 1) % seq.length];
        setField(pk.dataset.k, v);
        pk.innerHTML = v ? esc(v) : `<span class="ph">${esc(seq.slice(1).join('/'))}</span>`;
        save();
        return;
      }
      if (e.target.closest('.stamp-x')) { stamp = null; store.del('stamp'); rerenderSheet(); return; }
      if (e.target.closest('.stamp-add')) { $('#stampIn').click(); }
    });

    $('#stampIn').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      stamp = await shrinkImage(f, 520);
      if (!store.set('stamp', stamp)) toast('Stamp added for now, but this browser could not keep it for next time.');
      rerenderSheet();
    });

    const clear = $('#clear');
    clear.addEventListener('click', () => {
      if (!clear.classList.contains('confirm')) {
        clear.classList.add('confirm'); clear.lastElementChild.textContent = 'Tap again to clear';
        clearTimeout(clear.t); clear.t = setTimeout(() => { clear.classList.remove('confirm'); clear.lastElementChild.textContent = 'Clear'; }, 3000);
        return;
      }
      clear.classList.remove('confirm'); clear.lastElementChild.textContent = 'Clear';
      state = freshState(tpl); rerenderSheet(); toast('Form cleared');
    });

    $('#fab').addEventListener('click', () => $('#pdfIn').click());
    $('#pdfIn').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      busy(true, 'Reading ' + f.name + '…');
      try {
        const found = await window.SV_EXTRACT.fromFile(f, (msg) => busy(true, msg), { formFields: formCatalog(tpl) });
        const n = applyExtracted(found);
        busy(false);
        const details = { label: 'See what was read', fn: showRead };
        const by = found._how === 'ai' ? ' with the AI reader' : '';
        const aiNote = found._aiError ? `${found._aiError}, so the offline reader was used. ` : '';
        const setup = !window.SV_AI.getKey() && found._how === 'ocr' ? { label: 'Get better reading', fn: openAiSettings } : details;
        if (n) toast(`${aiNote}Filled ${n} field${n > 1 ? 's' : ''}${by}. Yellow fields came from the file. Please check them.`, 8000, setup);
        else toast(aiNote + (found._how === 'ocr' && !(window.SV_LAST_EXTRACT.text || '').trim()
          ? "Couldn't make out any text in this file."
          : "Read the file, but couldn't match any vehicle details to this form."), 8000, setup);
      } catch (err) {
        console.error(err);
        busy(false);
        toast("Couldn't read this file. " + (err && err.message ? err.message : String(err)), 8000);
      }
    });

    $('#aiBtn').addEventListener('click', openAiSettings);
    paintAiBtn();
    $('#dlBtn').addEventListener('click', openDownload);
    $('.bar-back').addEventListener('click', async (e) => {
      if (!isDirty()) return;
      e.preventDefault();
      const href = e.currentTarget.getAttribute('href');
      if ((await confirmLeave()) !== 'leave') return;
      allowNext = true;
      location.hash = href;
    });
  }

  /* ---------- Download sheet: pick a format, see the file name, confirm it was saved ---------- */
  const FORMATS = {
    pdf: { ext: 'pdf', badge: 'PDF', title: 'PDF', sub: 'Looks exactly like the form. Best for printing or sending on WhatsApp.' },
    docx: { ext: 'docx', badge: 'DOC', title: 'Word document', sub: 'Same layout, and you can still edit it in Microsoft Word.' },
  };
  let lastFormat = store.get('format') || 'pdf';

  function openDownload() {
    if (toastEl) toastEl.classList.remove('on');
    let fmt = lastFormat;
    const baseName = window.SV_EXPORT.fileName(tpl, state, 'x').replace(/\.x$/, '');
    const d = state.data;
    const missing = [!(d.vehicleNo || d.regNo) && 'vehicle no.', !(d.chassisNo) && 'chassis no.'].filter(Boolean);
    const m = document.createElement('div');
    m.className = 'modal sheet-modal';
    const paint = () => {
      m.querySelectorAll('.fmt').forEach((b) => b.classList.toggle('on', b.dataset.f === fmt));
      m.querySelector('.fn-ext').textContent = '.' + FORMATS[fmt].ext;
      m.querySelector('.go-t').textContent = `Download ${fmt === 'pdf' ? 'PDF' : 'Word file'}`;
    };
    m.innerHTML = `<div class="modal-card dl-card" role="dialog" aria-label="Download report">
      <div class="modal-h"><b>Download report</b><button type="button" class="modal-x" aria-label="Close">×</button></div>
      <p class="modal-s">Choose a format. The file is saved to this device's Downloads.</p>
      <div class="fmts">${Object.entries(FORMATS).map(([k, f]) => `<button type="button" class="fmt" data-f="${k}">
        <span class="badge b-${k}">${f.badge}</span><span class="fmt-t"><b>${f.title}</b><small>${f.sub}</small></span><span class="radio"></span></button>`).join('')}</div>
      <label class="fn"><span>File name</span><span class="fn-box"><input class="fn-in" value="${esc(baseName)}" spellcheck="false" autocomplete="off"><span class="fn-ext"></span></span></label>
      ${missing.length ? `<p class="dl-warn">The ${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} still empty. You can download anyway.</p>` : ''}
      <button type="button" class="btn dark big go">${ICON.download}<span class="go-t"></span></button>
    </div>`;
    m.addEventListener('click', async (e) => {
      if (e.target === m || e.target.closest('.modal-x') || e.target.closest('.done')) return m.remove();
      const f = e.target.closest('.fmt');
      if (f) { fmt = f.dataset.f; paint(); return; }
      if (e.target.closest('.go')) {
        const name = (m.querySelector('.fn-in').value.trim().replace(/[\\/:*?"<>|]+/g, '-') || baseName) + '.' + FORMATS[fmt].ext;
        lastFormat = fmt; store.set('format', fmt);
        const card = m.querySelector('.dl-card');
        card.classList.add('working');
        card.innerHTML = `<div class="dl-progress"><span class="spin"></span><b>Making your ${fmt === 'pdf' ? 'PDF' : 'Word file'}…</b><small>${esc(name)}</small></div>`;
        try {
          const blob = fmt === 'pdf' ? await window.SV_EXPORT.pdf(tpl, state, api) : await window.SV_EXPORT.docx(tpl, state, api);
          window.SV_EXPORT.download(blob, name);
          downloadedSnapshot = JSON.stringify(state.data);
          showDone(card, blob, name, fmt);
        } catch (err) {
          console.error(err);
          card.innerHTML = `<div class="dl-progress err"><b>Couldn't make the file</b><small>${esc(err && err.message ? err.message : 'Unknown error')}</small><button type="button" class="btn done">Close</button></div>`;
        }
      }
    });
    document.body.appendChild(m);
    paint();
  }

  function showDone(card, blob, name, fmt) {
    const file = new File([blob], name, { type: blob.type || (fmt === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') });
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const kb = Math.max(1, Math.round(blob.size / 1024));
    card.classList.remove('working');
    card.innerHTML = `<div class="dl-done">
      <span class="ok">${ICON.check}</span>
      <b>Downloaded</b>
      <p>Saved to <b>Downloads</b> as</p>
      <div class="file-chip"><span class="badge b-${fmt}">${FORMATS[fmt].badge}</span><span class="fc-t"><b>${esc(name)}</b><small>${kb} KB</small></span></div>
      <div class="dl-actions">
        <button type="button" class="btn open">Open file</button>
        ${canShare ? '<button type="button" class="btn share">Share…</button>' : ''}
        <button type="button" class="btn dark done">Done</button>
      </div>
      <p class="modal-s small">Don't see it? Check your browser's downloads.</p>
    </div>`;
    card.querySelector('.open').onclick = () => { const u = URL.createObjectURL(blob); window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 60000); };
    const sh = card.querySelector('.share');
    if (sh) sh.onclick = () => navigator.share({ files: [file], title: name }).catch(() => {});
  }

  /* Every field of this form, with a readable label, for the AI reader (vehicle details are handled separately). */
  const VEHICLE_KEYS = new Set(['vehicleNo', 'regNo', 'chassisNo', 'engineNo', 'makeModel', 'manufacturer', 'model', 'bodyType', 'vehicleClass',
    'mfgYear', 'regDate', 'colour', 'fuel', 'odometer', 'ownerSerial', 'permitUpto', 'fitnessUpto', 'hypothecation', 'insuranceDetails',
    'owner', 'regOwner', 'propOwner', 'proposer', 'address', 'insurer', 'reqBy', 'reportNo', 'reportDate', 'marketWords']);
  function formCatalog(t) {
    const out = [], seen = new Set();
    const txt = (p) => (typeof p === 'string' ? p : p && p.b != null ? p.b : '');
    const push = (p, label, section) => {
      const key = p.f || p.o || p.k || p.p;
      if (!key || VEHICLE_KEYS.has(key) || seen.has(key)) return;
      seen.add(key);
      const opts = p.opts || (p.k ? ['✓', '—'] : null);
      out.push({ key, label: [section, label.replace(/[:\s]+$/, '').trim()].filter(Boolean).join(' › '), opts });
    };
    let section = '';
    const walkParts = (parts, label) => {
      const list = Array.isArray(parts) ? parts : [parts];
      let pre = '';
      list.forEach((p) => { if (typeof p === 'string' || (p && p.b != null)) pre += txt(p); else if (p) push(p, /[a-z]/i.test(pre) ? pre : label, section); });
    };
    t.blocks.forEach((b) => {
      // section headings apply to the columns under them (two-column layouts have two sets)
      const secByCol = [];
      const held = []; // columns still covered by a rowspan from an earlier row
      if (b.rows) b.rows.forEach((r) => {
        let last = '', col = 0;
        r.forEach((cell) => {
          while (held[col] > 0) col++;
          const c = cell && typeof cell === 'object' && !Array.isArray(cell) && 'c' in cell ? cell : { c: cell };
          const span = c.span || 1;
          if (c.rowspan) for (let i = col; i < col + span; i++) held[i] = c.rowspan;
          section = secByCol[col] || '';
          if (typeof c.c === 'string' || (c.c && c.c.b != null)) {
            const s = txt(c.c).trim();
            if ((c.cls || '').includes('band')) for (let i = col; i < col + span; i++) secByCol[i] = s;
            else if (/[a-z0-9]/i.test(s)) last = s;
          } else if (c.c) walkParts(c.c, last);
          col += span;
        });
        held.forEach((v, i) => { if (v > 0) held[i] = v - 1; });
      });
      section = '';
      if (b.t === 'text' && Array.isArray(b.parts)) walkParts(b.parts, '');
    });
    return out;
  }

  /* Map extracted values onto the fields this template has. */
  function applyExtracted(x) {
    const keys = new Set();
    const walk = (p) => {
      if (!p) return;
      if (Array.isArray(p)) return p.forEach(walk);
      if (typeof p === 'object') { if (p.f) keys.add(p.f); if (p.c !== undefined) walk(p.c); }
    };
    tpl.blocks.forEach((b) => { if (b.rows) b.rows.forEach((r) => r.forEach(walk)); if (b.parts) walk(b.parts); });

    const withMr = (name) => !name ? '' : /^(mr|mrs|ms|miss|smt|shri|sri|m\/s|dr)\b\.?/i.test(name) ? name : 'MR. ' + name;
    const ownerFull = [withMr(x.ownerName), x.address].filter(Boolean).join(' , ');
    const makeModel = x.makeModel || [x.maker, x.model].filter(Boolean).join(' / ');
    const ins = [x.insurer, x.policyNo ? 'Policy No. ' + x.policyNo : '', x.insUpto ? 'valid upto ' + x.insUpto : ''].filter(Boolean).join(', ');
    const map = {
      vehicleNo: x.regNo, regNo: x.regNo, chassisNo: x.chassisNo, engineNo: x.engineNo,
      makeModel, manufacturer: x.maker || (x.makeModel ? x.makeModel.split('/')[0].trim() : ''), model: x.model,
      bodyType: x.bodyType, vehicleClass: x.vehicleClass, mfgYear: x.mfgYear, regDate: x.regDate,
      colour: x.colour, fuel: x.fuel, odometer: x.odometer, ownerSerial: x.ownerSerial,
      permitUpto: x.permitUpto, fitnessUpto: x.fitnessUpto, hypothecation: x.hypothecation,
      insuranceDetails: ins,
      owner: ownerFull, regOwner: ownerFull, propOwner: ownerFull,
      proposer: withMr(x.ownerName), address: x.address,
    };
    let n = 0;
    for (const [k, v] of Object.entries(map)) {
      if (!v || !keys.has(k)) continue;
      const cur = (state.data[k] || '').trim();
      const def = (tpl.defaults[k] || '').trim();
      if (cur && cur !== def && !state.auto[k]) continue; // never overwrite what the user typed
      state.data[k] = v;
      state.auto[k] = true;
      n++;
    }
    // Values the AI read off a filled-in form (conditions, remarks, inspection date...)
    const cat = new Map(formCatalog(tpl).map((f) => [f.key, f]));
    Object.entries(x._form || {}).forEach(([k, v]) => {
      const f = cat.get(k);
      if (!f || (f.opts && !f.opts.includes(v))) return;
      const cur = (state.data[k] || '').trim(), def = (tpl.defaults[k] || '').trim();
      if (cur && cur !== def && !state.auto[k]) return;
      state.data[k] = v; state.auto[k] = true; n++;
    });
    rerenderSheet();
    return n;
  }

  /* ---------- Small helpers ---------- */
  function shrinkImage(file, max) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        res(c.toDataURL('image/png'));
      };
      img.onerror = () => rej(new Error('That image could not be opened.'));
      img.src = URL.createObjectURL(file);
    });
  }

  let toastEl;
  function toast(msg, ms = 2600, action) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; document.body.appendChild(toastEl); }
    toastEl.innerHTML = `<span>${esc(msg)}</span>`;
    if (action) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'toast-a'; b.textContent = action.label;
      b.onclick = () => { toastEl.classList.remove('on'); action.fn(); };
      toastEl.appendChild(b);
    }
    toastEl.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('on'), ms);
  }
  const NAMES = { regNo: 'Registration no.', chassisNo: 'Chassis no.', engineNo: 'Engine no.', ownerName: 'Owner', address: 'Address',
    makeModel: 'Make/Model', maker: 'Maker', model: 'Model', vehicleClass: 'Vehicle class', bodyType: 'Body type', mfgYear: 'Manufactured',
    regDate: 'Registered on', fuel: 'Fuel', colour: 'Colour', odometer: 'Odometer', ownerSerial: 'Owner serial no.', hypothecation: 'Financier',
    fitnessUpto: 'Fitness upto', permitUpto: 'Permit upto', insUpto: 'Insurance upto', policyNo: 'Policy no.', insurer: 'Insurer' };
  function showRead() {
    const info = window.SV_LAST_EXTRACT;
    if (!info) return;
    const rows = Object.entries(info.x).filter(([k]) => !k.startsWith('_') && NAMES[k]).map(([k, v]) => `<tr><th>${NAMES[k]}</th><td>${esc(v)}</td></tr>`).join('');
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = `<div class="modal-card"><div class="modal-h"><b>What was read from ${esc(info.file)}</b><button type="button" class="modal-x" aria-label="Close">×</button></div>
      <p class="modal-s">${info.how === 'ai' ? `Read by the AI reader (Google ${esc(info.model || 'Gemini')}).` : info.how === 'ocr' ? 'Read with the offline reader.' + (info.aiError ? ' ' + esc(info.aiError) + '.' : '') : 'Read from the PDF text.'}</p>
      ${rows ? `<table class="modal-t">${rows}</table>` : '<p class="modal-s">No vehicle details found.</p>'}
      <details><summary>All text found in the file</summary><pre>${esc(info.text || '(none)')}</pre></details></div>`;
    m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('.modal-x')) m.remove(); });
    document.body.appendChild(m);
  }

  function paintAiBtn() {
    const b = $('#aiBtn');
    if (!b) return;
    const on = !!window.SV_AI.getKey();
    b.classList.toggle('on', on);
    b.innerHTML = `<span class="dot"></span><span class="ai-long">AI reader${on ? ' on' : ''}</span><span class="ai-short">AI</span>`;
  }

  function openAiSettings() {
    const has = window.SV_AI.getKey();
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = `<div class="modal-card"><div class="modal-h"><b>AI reader</b><button type="button" class="modal-x" aria-label="Close">×</button></div>
      <p class="modal-s">Reads blurry WhatsApp photos, scans and handwritten forms much better than the offline reader. It uses Google Gemini's free tier and needs internet. Without internet, the offline reader is used automatically.</p>
      ${has ? '<p class="ai-ok">✓ AI reader is set up on this device.</p>' : `<ol class="ai-steps">
        <li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> and sign in with any Google account.</li>
        <li>Tap <b>Create API key</b> and copy it.</li>
        <li>Paste it below. No card or payment is needed.</li></ol>`}
      <label class="ai-l">Google AI key<input class="ai-in" type="password" autocomplete="off" spellcheck="false" placeholder="Paste key here" value="${has ? esc(has) : ''}"></label>
      <p class="ai-msg"></p>
      <div class="ai-row">${has ? '<button type="button" class="btn ghost ai-del">Remove key</button>' : ''}<button type="button" class="btn dark ai-save">Save</button></div>
      <p class="modal-s small">The key is saved only in this browser. On the free tier Google may use what is sent to improve its products.</p></div>`;
    const close = () => m.remove();
    m.addEventListener('click', async (e) => {
      if (e.target === m || e.target.closest('.modal-x')) return close();
      if (e.target.closest('.ai-del')) { window.SV_AI.setKey(''); paintAiBtn(); close(); toast('AI key removed. The offline reader will be used.'); return; }
      if (e.target.closest('.ai-save')) {
        const v = m.querySelector('.ai-in').value.trim();
        const msg = m.querySelector('.ai-msg');
        if (!v) { msg.textContent = 'Paste the key first.'; return; }
        msg.textContent = 'Checking the key…';
        try { await window.SV_AI.testKey(v); paintAiBtn(); close(); toast('AI reader is on. Upload a photo to try it.'); }
        catch (err) { msg.textContent = err.kind === 'network' ? 'No internet. Connect and try again.' : "This key didn't work. Copy it again from AI Studio. (" + err.message + ')'; }
      }
    });
    document.body.appendChild(m);
  }

  let busyEl;
  function busy(on, msg) {
    if (!busyEl) { busyEl = document.createElement('div'); busyEl.className = 'busy'; busyEl.innerHTML = '<div class="busy-card"><span class="spin"></span><span class="busy-t"></span></div>'; document.body.appendChild(busyEl); }
    busyEl.classList.toggle('on', on);
    if (msg) busyEl.querySelector('.busy-t').textContent = msg;
  }

  /* ---------- Leaving a filled-in form ---------- */
  // true when the form has something the user would lose (changes since the last download)
  let downloadedSnapshot = null;
  function isDirty() {
    if (!tpl || !state) return false;
    const snap = JSON.stringify(state.data);
    if (downloadedSnapshot === snap) return false;
    return Object.keys(state.data).some((k) => (state.data[k] || '').trim() !== (tpl.defaults[k] || '').trim());
  }

  function confirmLeave() {
    return new Promise((resolve) => {
      const m = document.createElement('div');
      m.className = 'modal sheet-modal';
      m.innerHTML = `<div class="modal-card leave-card" role="alertdialog" aria-label="Leave this form?">
        <b class="leave-t">Leave and clear this form?</b>
        <p class="modal-s">Everything you've entered will be cleared. Nothing is saved on this device, so download the report first if you need it.</p>
        <div class="leave-actions">
          <button type="button" class="btn danger leave-go">Leave and clear</button>
          <button type="button" class="btn leave-dl">${ICON.download}<span>Download first</span></button>
          <button type="button" class="btn dark leave-stay">Stay on this form</button>
        </div></div>`;
      const done = (v) => { m.remove(); resolve(v); };
      m.addEventListener('click', (e) => {
        if (e.target === m || e.target.closest('.leave-stay')) return done('stay');
        if (e.target.closest('.leave-go')) return done('leave');
        if (e.target.closest('.leave-dl')) { done('stay'); openDownload(); }
      });
      document.body.appendChild(m);
      m.querySelector('.leave-stay').focus();
    });
  }

  // closing the tab or reloading: the browser shows its own "Leave site?" message
  window.addEventListener('beforeunload', (e) => {
    if (location.hash.startsWith('#/form/') && isDirty()) { e.preventDefault(); e.returnValue = ''; }
  });

  /* ---------- Router ---------- */
  let currentHash = location.hash;
  let allowNext = false;
  function render() {
    const h = location.hash.replace(/^#/, '') || '/';
    const m = h.match(/^\/form\/(\w+)/);
    window.scrollTo(0, 0);
    if (m) viewForm(m[1]);
    else { tpl = null; state = null; if (h.startsWith('/pre/commercial')) viewCommercial(); else if (h.startsWith('/pre')) viewPre(); else viewHome(); }
    currentHash = location.hash;
    downloadedSnapshot = null;
  }
  async function route() {
    if (location.hash === currentHash) return;
    const wasForm = /^#\/form\//.test(currentHash);
    if (wasForm && !allowNext && isDirty()) {
      // browser/phone back: put the form back on top of the history while asking
      history.pushState(null, '', currentHash);
      const ans = await confirmLeave();
      if (ans !== 'leave') return;
      allowNext = true;
      history.back();
      return;
    }
    allowNext = false;
    render();
  }
  window.addEventListener('hashchange', route);

  const api = { sheetHTML: (t, s) => { const keep = state; state = s; const h = sheetHTML(t, 'print'); state = keep; return h; }, LH, ART, getStamp: () => stamp, words, inr };
  window.SV = api;
  render();
})();
