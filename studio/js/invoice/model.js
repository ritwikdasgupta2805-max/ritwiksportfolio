// Invoices: studio details, numbering, presets and money maths shared by the
// editor, the on-screen preview and the PDF.

export const BUSINESS = {
  name: 'Parul Sao Ceramics',
  bank: 'Axis Bank',
  accountName: 'Parul Sao',
  accountNo: '916010030476401',
  ifsc: 'UTIB0000300',
  upi: '8893969921',
  upiName: 'Parul Sao',
  address: '#20, 2nd floor, Vivekananda Nagar, Bommanahhali, Bengaluru-560068',
  email: 'parulsao.ceramics@gmail.com',
  instagram: 'parul_sao',
  phone: '9900960993',
};

export const NOTES = {
  products: 'Shipping & installation charged separately.',
  productsShipped: 'Installation charged separately.',
  services: '',
};

// Invoices made before this app (PS-2610-001 … PS-2611-005) count towards the
// 2026–27 numbering, so the first invoice here continues from 005.
const ISSUED_BEFORE_APP = { 2026: 5 };

const fyOf = (yy, mm) => (mm >= 4 ? 2000 + yy : 2000 + yy - 1);

// PS-YYMM-NNN: YYMM from the invoice date; NNN counts through the financial year
// (April–March) across all invoices and starts again at 001 each April.
export function nextNumber(numbers, isoDate) {
  const [y, m] = isoDate.split('-').map(Number);
  const yy = y % 100;
  const fy = fyOf(yy, m);
  let max = ISSUED_BEFORE_APP[fy] || 0;
  for (const n of numbers || []) {
    const mt = /^PS-(\d{2})(\d{2})-(\d{3,})$/i.exec(String(n).trim());
    if (mt && fyOf(+mt[1], +mt[2]) === fy) max = Math.max(max, +mt[3]);
  }
  return `PS-${String(yy).padStart(2, '0')}${String(m).padStart(2, '0')}-${String(max + 1).padStart(3, '0')}`;
}

// ---- money (in paise, so 0.75 × 2,500 is exactly 1,875) ----
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
export const linePaise = (it) => (it.amount !== undefined && it.amount !== null && it.amount !== ''
  ? Math.round(num(it.amount) * 100)
  : Math.round(num(it.qty) * num(it.rate) * 100));
export const sectionPaise = (sec) => (sec.items || []).reduce((a, it) => a + linePaise(it), 0);
export const subtotalPaise = (inv) => (inv.sections || []).reduce((a, s) => a + sectionPaise(s), 0);
export const chargesPaise = (inv) => (inv.charges || []).reduce((a, c) => a + Math.round(num(c.amount) * 100), 0);
export const totalPaise = (inv) => subtotalPaise(inv) + chargesPaise(inv);

// "1,875" or "181.25" – Indian grouping, paise only when there are some
export function money(p) {
  const neg = p < 0; p = Math.abs(p);
  const r = Math.floor(p / 100), ps = p % 100;
  const s = r.toLocaleString('en-IN');
  return (neg ? '-' : '') + s + (ps ? '.' + String(ps).padStart(2, '0') : '');
}
// quantities: 1, 0.75, 2.5
export const qtyText = (v) => { const n = num(v); return Number.isInteger(n) ? String(n) : String(+n.toFixed(3)); };

// "1 NOV 2026"
export function invDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][m - 1]} ${y}`;
}

// ---- section templates and studio rates (parulsao.com/open-studio-firing-services) ----
export const SECTION_TYPES = {
  open_studio: { title: 'Open studio', qty_label: 'Days', rate_label: 'Rate per day' },
  firings: { title: 'Firings', qty_label: 'Kiln / Hours', rate_label: 'Rate' },
  glaze: { title: 'Glaze usage', qty_label: 'Pieces', rate_label: 'Rate per piece' },
  glazing: { title: 'Glazing by studio', qty_label: 'Pieces', rate_label: 'Rate per piece' },
  clay: { title: 'Clay purchase', qty_label: 'Kg', rate_label: 'Rate per kg' },
  other: { title: 'Other', qty_label: 'Qty', rate_label: 'Rate' },
  products: { title: 'Product', qty_label: 'Qty', rate_label: 'Price' },
};

export const PRESETS = {
  open_studio: [
    ['Open studio - Full day', 650], ['Open studio - Half day', 350], ['Open studio - Glazing', 650],
  ],
  firings: [
    ['Bisque firing – full kiln', 1850], ['Bisque firing – full shelf', 600], ['Bisque firing – half shelf', 300],
    ['Glaze firing – full kiln', 2300], ['Glaze firing – full kiln, slow firing', 2500],
    ['Glaze firing – full shelf', 725], ['Glaze firing – half shelf', 375], ['Preheat (per hour)', 100],
  ],
  glaze: [
    ['Glaze usage – up to 4"', 40], ['Glaze usage – 4" to 6"', 60], ['Glaze usage – 6" to 7"', 75],
    ['Glaze usage – 7" to 8"', 80], ['Glaze usage – 8" to 9"', 90], ['Glaze usage – larger than 9"', 110],
  ],
  glazing: [['Glazing by studio', 75]],
  clay: [['White clay', 65], ['Sandalwood clay', 75]],
  other: [],
  products: [],
};
export const CHARGE_PRESETS = ['Shipping', 'Transport', 'Packing', 'Porter', 'Installation'];

export const newSection = (type) => ({ type, ...SECTION_TYPES[type], items: [{ description: '', qty: 1, rate: '' }] });
export const blankInvoice = (kind) => ({
  kind,
  sections: kind === 'products' ? [newSection('products')] : [newSection('firings')],
  charges: [],
  note: kind === 'products' ? NOTES.products : NOTES.services,
});

// Drop empty lines and empty sections before saving or printing.
export function cleaned(inv) {
  const sections = (inv.sections || [])
    .map((s) => ({ ...s, items: (s.items || []).filter((it) => String(it.description || '').trim() || num(it.rate) || num(it.amount)) }))
    .filter((s) => s.items.length);
  const charges = (inv.charges || []).filter((c) => String(c.label || '').trim() && num(c.amount));
  return { ...inv, sections, charges };
}

export const STATUS = { created: 'Created', sent: 'Sent', part_paid: 'Part paid', paid: 'Payment received' };
