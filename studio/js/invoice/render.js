// Draws an invoice on an A4 page, matching the studio's template.
// One layout, two outputs: a vector PDF (jsPDF) or a JPG (canvas), so they always match.
// All positions are in millimetres on a 210 × 297 page.
import { BUSINESS, money, qtyText, invDate, linePaise, subtotalPaise, totalPaise, cleaned } from './model.js';

const BASE = new URL('../../', import.meta.url).href;   // …/studio/
const W = 210, H = 297, L = 14.2, R = 195.7;
const COL = { qty: 123, rate: 163.4, amt: R };
const INK = '#111111', GREY = '#777777', LIGHT = '#B8B8B8', HAIR = '#DDDDDD', BAND = '#F0EEEB';

// ---------- shared assets ----------
const cache = {};
async function bytes(path) {
  cache[path] ||= fetch(BASE + path).then((r) => { if (!r.ok) throw new Error('Could not load ' + path); return r.arrayBuffer(); });
  return cache[path];
}
function b64(buf) {
  let s = ''; const a = new Uint8Array(buf);
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
  return btoa(s);
}
async function img(path) {
  cache['img:' + path] ||= new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = BASE + path; });
  return cache['img:' + path];
}
const FONTS = [['Montserrat-ExtraBold.ttf', 'Montserrat', 'bold'], ['Roboto-Regular.ttf', 'Roboto', 'normal'], ['Roboto-Bold.ttf', 'Roboto', 'bold']];

// ---------- painters ----------
async function pdfPainter() {
  if (!window.jspdf) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = BASE + 'vendor/jspdf.umd.min.js'; s.onload = res; s.onerror = rej; document.head.append(s); });
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
  for (const [file, fam, style] of FONTS) { doc.addFileToVFS(file, b64(await bytes('fonts/' + file))); doc.addFont(file, fam, style); }
  return {
    doc,
    text(str, x, y, { font = 'Roboto', bold = false, size = 9, color = INK, align = 'left' } = {}) {
      doc.setFont(font, bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(color);
      doc.text(String(str), x, y, { align, baseline: 'alphabetic' });
    },
    width(str, { font = 'Roboto', bold = false, size = 9 } = {}) { doc.setFont(font, bold ? 'bold' : 'normal'); doc.setFontSize(size); return doc.getTextWidth(String(str)); },
    line(x1, y1, x2, y2, { color = HAIR, w = 0.2 } = {}) { doc.setDrawColor(color); doc.setLineWidth(w); doc.line(x1, y1, x2, y2); },
    rect(x, y, w, h, color) { doc.setFillColor(color); doc.rect(x, y, w, h, 'F'); },
    image(im, x, y, w, h) { doc.addImage(im, 'PNG', x, y, w, h, undefined, 'FAST'); },
  };
}

async function canvasPainter(scale = 8) {    // 8 px per mm ≈ 200 dpi
  for (const [file, fam, style] of FONTS) {
    const ff = new FontFace(fam, await bytes('fonts/' + file), { weight: style === 'bold' ? '700' : '400' });
    await ff.load(); document.fonts.add(ff);
  }
  const cv = document.createElement('canvas');
  cv.width = W * scale; cv.height = H * scale;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  g.scale(scale, scale);
  const pt = (size) => size * 0.3528;   // points → mm
  const setFont = (font, bold, size) => { g.font = `${bold ? 700 : 400} ${pt(size)}px ${font}`; };
  return {
    canvas: cv,
    text(str, x, y, { font = 'Roboto', bold = false, size = 9, color = INK, align = 'left' } = {}) {
      setFont(font, bold, size); g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(String(str), x, y);
    },
    width(str, { font = 'Roboto', bold = false, size = 9 } = {}) { setFont(font, bold, size); return g.measureText(String(str)).width; },
    line(x1, y1, x2, y2, { color = HAIR, w = 0.2 } = {}) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); },
    rect(x, y, w, h, color) { g.fillStyle = color; g.fillRect(x, y, w, h); },
    image(im, x, y, w, h) { g.drawImage(im, x, y, w, h); },
  };
}

// Wrap text to a width; returns lines.
function wrap(p, str, maxW, opts) {
  const words = String(str).split(/\s+/); const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (p.width(t, opts) > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

// ---------- the layout ----------
async function draw(p, raw) {
  const inv = cleaned(raw);
  const [logo, upi] = await Promise.all([img('img/logo.png'), img('img/upi-apps.png')]);

  // header: INVOICE + logo (top aligned with the word)
  p.text('INVOICE', L, 22.6, { font: 'Montserrat', bold: true, size: 25 });
  const lw = 19.6, lh = lw * logo.height / logo.width;
  p.image(logo, R - lw, 14.9, lw, lh);

  // bill to (left) and number + date (right)
  p.text('BILL TO', L, 41, { size: 6.5, color: GREY, bold: true });
  let y = 47.2;
  p.text(inv.bill_name || '', L, y, { bold: true, size: 12 });
  for (const line of String(inv.bill_lines || '').split('\n').map((s) => s.trim()).filter(Boolean)) {
    y += 4.6; p.text(line, L, y, { size: 8.4 });
  }
  const numW = p.width(inv.number || '', { bold: true, size: 10.5 });
  p.text(inv.number || '', R, 47.2, { bold: true, size: 10.5, align: 'right' });
  p.text('Invoice no.', R - numW - 2, 47.2, { size: 8.4, color: GREY, align: 'right' });
  p.text(invDate(inv.issued_on), R, 53.4, { size: 9.4, align: 'right' });

  // line items
  y = Math.max(y + 9, 66.5);
  const products = inv.kind === 'products';
  for (const sec of inv.sections) {
    if (products) {
      p.text(sec.title || 'Product', L, y, { bold: true, size: 7.6, color: GREY });
    } else {
      p.text(sec.title || '', L, y, { bold: true, size: 9.4 });
    }
    p.text(sec.qty_label || 'Qty', COL.qty, y, { bold: true, size: 7.2, color: GREY, align: 'center' });
    p.text(sec.rate_label || 'Rate', COL.rate, y, { bold: true, size: 7.2, color: GREY, align: 'right' });
    p.text('Amount', COL.amt, y, { bold: true, size: 7.2, color: GREY, align: 'right' });
    y += 2.6; p.line(L, y, R, y, { color: INK, w: 0.25 });
    for (const it of sec.items) {
      const lines = wrap(p, it.description || '', COL.qty - L - 16, { size: 9.4 });
      let ly = y + 5.2;
      lines.forEach((ln, i) => p.text(ln, L, ly + i * 4.2, { size: 9.4 }));
      const hasQty = !(it.amount !== undefined && it.amount !== null && it.amount !== '');
      if (hasQty) {
        p.text(qtyText(it.qty), COL.qty, ly, { size: 9.4, align: 'center' });
        p.text(money(Math.round(parseFloat(String(it.rate).replace(/,/g, '') || 0) * 100)), COL.rate, ly, { size: 9.4, align: 'right' });
      }
      p.text(money(linePaise(it)), COL.amt, ly, { size: 9.4, align: 'right' });
      y = ly + (lines.length - 1) * 4.2 + 2.6;
      p.line(L, y, R, y, { color: HAIR, w: 0.2 });
    }
    y += products ? 3 : 7.4;
  }

  // subtotal and extra charges (only when there are charges)
  if (inv.charges.length) {
    y += 1.6;
    p.text('Subtotal', COL.rate, y, { size: 9, color: GREY, align: 'right' });
    p.text(money(subtotalPaise(inv)), COL.amt, y, { size: 9.4, align: 'right' });
    for (const c of inv.charges) {
      y += 6.4;
      p.text(c.label, COL.rate, y, { size: 9, color: GREY, align: 'right' });
      p.text(money(Math.round(parseFloat(String(c.amount).replace(/,/g, '')) * 100)), COL.amt, y, { size: 9.4, align: 'right' });
    }
    y += 4.6;
  } else y -= products ? 0 : 4.6;

  // total band
  const bandH = 8.6;
  p.rect(L, y, R - L, bandH, BAND);
  p.line(L, y, R, y, { color: INK, w: 0.25 });
  p.line(L, y + bandH, R, y + bandH, { color: INK, w: 0.25 });
  p.text('Total', COL.rate, y + 5.9, { bold: true, size: 10.2, align: 'right' });
  p.text('₹ ' + money(totalPaise(inv)), COL.amt, y + 5.9, { bold: true, size: 12.5, align: 'right' });
  y += bandH;

  if (inv.note && inv.note.trim()) {
    y += 6.5;
    wrap(p, inv.note.trim(), R - L, { size: 8.4 }).forEach((ln, i) => p.text(ln, L, y + i * 4, { size: 8.4, color: GREY }));
  }

  // payment details pinned to the bottom of the page
  const py = 230.3;
  p.line(L, py, R, py, { color: HAIR, w: 0.2 });
  p.text('Payment information:', L, py + 4.2, { bold: true, size: 9.4 });
  const rows = [['Bank:', BUSINESS.bank], ['Name:', BUSINESS.accountName], ['ACC. no. :', BUSINESS.accountNo], ['IFSC:', BUSINESS.ifsc]];
  rows.forEach(([k, v], i) => {
    const ry = py + 12.4 + i * 6.2;
    p.text(k, L, ry, { size: 9.4, color: GREY });
    p.text(v, 35.1, ry, { size: 9.4 });
  });
  p.text('UPI Payment:', 111, py + 12.4, { size: 9.4, color: GREY });
  p.text(BUSINESS.upi, 135.7, py + 12.4, { bold: true, size: 10.2 });
  p.text(BUSINESS.upiName, 135.7, py + 18.6, { size: 8.4, color: GREY });
  const uh = 3.9, uw = uh * upi.width / upi.height;
  p.image(upi, 135.7, py + 21.6, uw, uh);

  // footer
  const fy = 272.5;
  p.line(L, fy, R, fy, { color: HAIR, w: 0.2 });
  p.text(`${BUSINESS.name}   ·   ${BUSINESS.address}`, W / 2, fy + 3.6, { size: 7.6, color: GREY, align: 'center' });
  p.text(`${BUSINESS.email}   ·   Instagram @${BUSINESS.instagram}   ·   ${BUSINESS.phone}`, W / 2, fy + 8.1, { size: 7.6, color: GREY, align: 'center' });
}

export const fileName = (inv, ext) => `Invoice ${inv.number} ${String(inv.bill_name || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim()}.${ext}`.replace(/\s+/g, ' ');

export async function invoicePdf(inv) {
  const p = await pdfPainter();
  await draw(p, inv);
  return new File([p.doc.output('blob')], fileName(inv, 'pdf'), { type: 'application/pdf' });
}

export async function invoiceJpg(inv) {
  const p = await canvasPainter();
  await draw(p, inv);
  const blob = await new Promise((res) => p.canvas.toBlob(res, 'image/jpeg', 0.92));
  return new File([blob], fileName(inv, 'jpg'), { type: 'image/jpeg' });
}

// A small picture of the page for the screen.
export async function invoicePreview(inv) {
  const p = await canvasPainter(6);
  await draw(p, inv);
  return p.canvas;
}

// Share sheet on phones (WhatsApp, Mail…); download otherwise.
export async function shareOrDownload(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: file.name }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  download(file);
  return 'downloaded';
}
export function download(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
