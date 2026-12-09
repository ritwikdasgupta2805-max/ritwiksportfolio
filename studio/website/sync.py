#!/usr/bin/env python3
"""Reads Parul's shop (parulsao.com) and keeps the Studio Portal's list of website pieces up to date.

Run by .github/workflows/studio-website-sync.yml once a day; also safe to run by hand.
Nothing is added to the inventory here: the app suggests the unsold pieces, and Parul adds them with a tap.

For every product page it saves only what the app's piece fields hold: name, type, size, clay, colour,
price, stock and photos (no descriptions or other page text).
Photos are copied once into the private "studio" bucket (website/<slug>/…) so the app shows them like
any other photo; pages that haven't changed their photos aren't downloaded again.

Env:
  SUPABASE_URL          e.g. https://abcd.supabase.co
  SUPABASE_SERVICE_KEY  the project's service key (same GitHub secret as the backup job)
  SITE                  optional, default https://www.parulsao.com
Without SUPABASE_URL it only reads the website and prints what it found (a dry run).

  python3 sync.py                 # dry run: print what the website says
  python3 sync.py --fixtures DIR  # read saved pages from DIR instead of the internet (tests)
Exits non-zero if the website couldn't be read at all, so GitHub emails the repo owner.
"""
import hashlib
import html as htmllib
import json
import os
import re
import struct
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

SITE = os.environ.get('SITE', 'https://www.parulsao.com').rstrip('/')
UA = 'Mozilla/5.0 (compatible; ParulSaoStudioSync/1.0; +https://ritwiksportfolio.com)'
PAUSE = float(os.environ.get('PAUSE', '3'))     # seconds between pages: the shop turns away fast readers (HTTP 429)
MAX_PHOTOS = 8
FIXTURES = None


# ------------------------------------------------------------------ fetching
def fetch(url, binary=False, tries=4):
    if FIXTURES:
        return fixture(url, binary)
    for n in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Language': 'en-IN,en;q=0.9'})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            return data if binary else data.decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if n == tries - 1 or e.code not in (408, 425, 429, 500, 502, 503, 504):
                raise
            wait = e.headers.get('Retry-After') if e.headers else None
            time.sleep(min(int(wait), 120) if wait and wait.isdigit() else (20 if e.code == 429 else 3) * (n + 1))
            continue
        except (urllib.error.URLError, TimeoutError):
            if n == tries - 1:
                raise
        time.sleep(3 * (n + 1) ** 2)


def fixture(url, binary):
    u = urllib.parse.urlparse(url)
    if u.netloc.endswith('wixstatic.com'):
        name = 'image.jpg'
        pics = os.environ.get('FIXTURE_IMAGES')   # tests: a different sample photo for each website photo
        if pics:
            files = sorted(f for f in os.listdir(pics) if f.endswith('.jpg'))
            mid = u.path.split('/')[2]
            with open(os.path.join(pics, files[int(hashlib.sha1(mid.encode()).hexdigest(), 16) % len(files)]), 'rb') as f:
                return f.read()
    elif u.path.endswith('.xml'):
        name = os.path.basename(u.path)
    else:
        name = u.path.rstrip('/').rsplit('/', 1)[-1] + '.html'
    path = os.path.join(FIXTURES, name)
    if not os.path.exists(path):
        return None
    with open(path, 'rb') as f:
        data = f.read()
    return data if binary else data.decode('utf-8', 'replace')


def product_urls():
    """Every product page the shop lists in its sitemap."""
    xml = fetch(f'{SITE}/store-products-sitemap.xml')
    if not xml:
        sys.exit('Could not read the shop sitemap.')
    urls = re.findall(r'<loc>\s*([^<\s]+/product-page/[^<\s]+)\s*</loc>', xml)
    return list(dict.fromkeys(htmllib.unescape(u) for u in urls))


# ------------------------------------------------------------------ reading a product page
BLOCK = re.compile(r'</?(?:p|div|li|ul|ol|h[1-6]|br|tr|td|section|article|header|footer|button|span|label|a|figure|nav|main)\b[^>]*>', re.I)
RELATED = re.compile(r'^(explore more|you might also like|related products)\b', re.I)
LABELS = {'type': 'product_type', 'pack content': 'pack', 'size': 'size', 'dimensions': 'size',
          'material': 'material', 'colour': 'colour', 'color': 'colour'}
MONEY = re.compile(r'₹\s*([\d,]+(?:\.\d+)?)')


def text_lines(html):
    html = re.sub(r'<(script|style|noscript|svg|template)\b.*?</\1>', ' ', html, flags=re.S | re.I)
    html = BLOCK.sub('\n', html)
    html = re.sub(r'<[^>]+>', ' ', html)
    lines = []
    for raw in htmllib.unescape(html).replace('\xa0', ' ').split('\n'):
        line = re.sub(r'\s+', ' ', raw).strip()
        if line:
            lines.append(line)
    return lines


def meta(html, prop):
    m = re.search(r'<meta[^>]+(?:property|name)=["\']%s["\'][^>]*content=["\']([^"\']*)["\']' % re.escape(prop), html, re.I) \
        or re.search(r'<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']%s["\']' % re.escape(prop), html, re.I)
    return htmllib.unescape(m.group(1)).strip() if m else ''


def money(s):
    return float(s.replace(',', ''))


def parse_size(text):
    """'13cm Dia x 18cm Height' → width 13, height 18. Only the first part of a set ('Platter …; Bowl …')."""
    out = {}
    if not text:
        return out
    first = re.split(r'[;|]|\band\b', text)[0]
    for num, unit in re.findall(r'(\d+(?:\.\d+)?)\s*(?:cm|cms)?\s*(dia(?:meter)?|ø|l(?:ength)?|w(?:idth)?|h(?:eight)?|d(?:epth)?)\b', first, re.I):
        key = {'d': 'length_cm', 'l': 'length_cm', 'w': 'width_cm', 'h': 'height_cm'}.get(unit[0].lower(), 'width_cm')
        if unit.lower().startswith('dia') or unit == 'ø':
            key = 'width_cm'
        out.setdefault(key, float(num))
    ml = re.search(r'(\d+(?:\.\d+)?)\s*ml\b', text, re.I)
    if ml:
        out['volume_ml'] = float(ml.group(1))
    return out


def clay_of(material):
    """'Ceramic Stoneware, wood fired to cone 10' → 'Stoneware' (the app's Clay field)."""
    clay = re.sub(r'^\s*ceramic\s+', '', (material or '').split(',')[0], flags=re.I).strip()
    return clay[:1].upper() + clay[1:] if clay else None


def count_pieces(pack, name):
    for s in (pack or '', name or ''):
        m = re.search(r'set of\s*(\d+)|(\d+)\s*(?:pc|pcs|pieces?)\b|^\s*(\d+)', s, re.I)
        if m:
            return max(1, int(next(g for g in m.groups() if g)))
    return 1


def media_ids(html):
    return list(dict.fromkeys(re.findall(r'static\.wixstatic\.com/media/([0-9a-z]+_[0-9a-f]{20,}~mv2\.(?:jpe?g|png|webp))', html, re.I)))


def parse_product(url, html):
    slug = urllib.parse.urlparse(url).path.rstrip('/').rsplit('/', 1)[-1]
    h1 = re.search(r'<h1\b[^>]*>(.*?)</h1>', html, re.S | re.I)
    name = re.sub(r'\s+', ' ', htmllib.unescape(re.sub(r'<[^>]+>', ' ', h1.group(1)))).strip() if h1 else ''
    if not name:
        name = re.split(r'\s+[|–-]\s+', meta(html, 'og:title'))[0].strip()
    lines = text_lines(html)
    # the product itself: from its title down to the related-products strip
    start = next((i for i, l in enumerate(lines) if l == name), 0)
    end = next((i for i, l in enumerate(lines) if i > start and RELATED.match(l)), len(lines))
    seg = lines[start:end]
    # buying area: title → first info tab/label (prices, stock message, the buy button)
    buy_end = next((i for i, l in enumerate(seg) if i > 0 and (re.match(r'^(product details|product info|care information)\b', l, re.I)
                                                               or re.match(r'^(type|size|material|colour|color)\s*:', l, re.I))), len(seg))
    buy = seg[:buy_end]
    buy_text = ' '.join(buy)

    amounts = [money(a) for l in buy for a in MONEY.findall(l)]
    price = sale = None
    if amounts:
        if re.search(r'sale price', buy_text, re.I) and len(amounts) >= 2:
            price, sale = max(amounts[:2]), min(amounts[:2])
            if price == sale:
                sale = None
        else:
            price = amounts[0]

    if re.search(r'\bpre-?order\b', buy_text, re.I):
        availability = 'pre_order'
    elif re.search(r'\b(out of stock|sold out)\b', buy_text, re.I):
        availability = 'sold_out'
    else:
        availability = 'in_stock'
    left = re.search(r'only\s+(\d+)\s+left', buy_text, re.I)
    stock_qty = 0 if availability == 'sold_out' else (int(left.group(1)) if left else None)

    info = {}
    for i, l in enumerate(seg):
        m = re.match(r'^(type|pack content|size|dimensions|material|colour|color)\s*:\s*(.*)$', l, re.I)
        if not m:
            continue
        key = LABELS[m.group(1).lower()]
        val = m.group(2).strip() or (seg[i + 1] if i + 1 < len(seg) and not re.match(r'^\w[\w ]{0,20}:', seg[i + 1]) else '')
        if val and key not in info:
            info[key] = val.rstrip('.').strip()

    # only what fits the app's piece fields: no descriptions, collections or other page text
    item = {'slug': slug, 'url': url, 'name': name, 'price': price, 'sale_price': sale, 'availability': availability,
            'stock_qty': stock_qty, 'product_type': info.get('product_type'), 'clay_type': clay_of(info.get('material')), 'colour': info.get('colour'),
            'pieces': count_pieces(info.get('pack'), name), **parse_size(info.get('size'))}
    # photos: the product's own, before the related-products strip; the share image first
    cut = re.search(r'>\s*(explore more|you might also like|related products)\s*<', html, re.I)
    ids = media_ids(html[:cut.start()] if cut else html)
    og = media_ids(meta(html, 'og:image'))
    item['_photos'] = list(dict.fromkeys(og + ids))
    return item


# ------------------------------------------------------------------ photos
def image_size(data):
    try:
        if data[:8] == b'\x89PNG\r\n\x1a\n':
            return struct.unpack('>II', data[16:24]), 'image/png'
        if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
            if data[12:16] == b'VP8X':
                return (int.from_bytes(data[24:27], 'little') + 1, int.from_bytes(data[27:30], 'little') + 1), 'image/webp'
            if data[12:16] == b'VP8 ':
                w, h = struct.unpack('<HH', data[26:30])
                return (w & 0x3fff, h & 0x3fff), 'image/webp'
            if data[12:16] == b'VP8L':
                b = data[21:25]
                return (1 + (((b[1] & 0x3F) << 8) | b[0]), 1 + (((b[3] & 0xF) << 10) | (b[2] << 2) | ((b[1] & 0xC0) >> 6))), 'image/webp'
            return (None, None), 'image/webp'
        if data[:2] == b'\xff\xd8':
            i = 2
            while i < len(data) - 9:
                if data[i] != 0xFF:
                    i += 1
                    continue
                marker = data[i + 1]
                if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                    h, w = struct.unpack('>HH', data[i + 5:i + 9])
                    return (w, h), 'image/jpeg'
                i += 2 + struct.unpack('>H', data[i + 2:i + 4])[0]
            return (None, None), 'image/jpeg'
    except Exception:
        pass
    return (None, None), None


def wix_url(media_id, size):
    return f'https://static.wixstatic.com/media/{media_id}/v1/fit/w_{size},h_{size},q_85/file.jpg'


class Store:
    def __init__(self, url, key):
        self.url, self.key = url.rstrip('/'), key

    def headers(self, extra=None):
        h = {'apikey': self.key, **(extra or {})}
        if self.key.count('.') == 2:
            h['Authorization'] = f'Bearer {self.key}'
        return h

    def rpc(self, fn, args):
        req = urllib.request.Request(f'{self.url}/rest/v1/rpc/{fn}', method='POST', data=json.dumps(args).encode(),
                                     headers=self.headers({'Content-Type': 'application/json'}))
        with urllib.request.urlopen(req, timeout=120) as r:
            body = r.read()
        return json.loads(body) if body else None

    def upload(self, path, data, mime):
        req = urllib.request.Request(f'{self.url}/storage/v1/object/studio/{urllib.parse.quote(path)}', method='POST', data=data,
                                     headers=self.headers({'Content-Type': mime, 'x-upsert': 'true', 'cache-control': 'max-age=31536000'}))
        with urllib.request.urlopen(req, timeout=120) as r:
            r.read()


def copy_photos(store, item, known):
    """Copies the piece's photos into the studio bucket, reusing ones already copied."""
    have = {p.get('src'): p for p in known.get(item['slug'], []) if p.get('src')}
    out = []
    for mid in item['_photos'][:MAX_PHOTOS]:
        if mid in have:
            out.append(have[mid])
            continue
        full = fetch(wix_url(mid, 1600), binary=True)
        thumb = fetch(wix_url(mid, 560), binary=True)
        if not full:
            continue
        (w, h), mime = image_size(full)
        if mime not in ('image/jpeg', 'image/png', 'image/webp'):
            continue
        ext = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'}[mime]
        stem = f"website/{item['slug']}/{hashlib.sha1(mid.encode()).hexdigest()[:12]}"
        store.upload(f'{stem}.{ext}', full, mime)
        rec = {'src': mid, 'path': f'{stem}.{ext}', 'width': w, 'height': h, 'mime': mime}
        if thumb:
            _, tmime = image_size(thumb)
            if tmime in ('image/jpeg', 'image/png', 'image/webp'):
                text = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'}[tmime]
                store.upload(f'{stem}_t.{text}', thumb, tmime)
                rec['thumb_path'] = f'{stem}_t.{text}'
        out.append(rec)
        time.sleep(PAUSE / 3)
    return out


# ------------------------------------------------------------------ main
def main():
    global FIXTURES
    if '--fixtures' in sys.argv:
        FIXTURES = sys.argv[sys.argv.index('--fixtures') + 1]
    urls = product_urls()
    print(f'{len(urls)} product pages on the website')
    items, failed = [], []

    def read(batch):
        missed = []
        for n, url in enumerate(batch):
            try:
                html = fetch(url)
                item = parse_product(url, html) if html else None
                if item and item['name']:
                    items.append(item)
                else:
                    missed.append(url)
            except Exception as e:  # one bad page shouldn't stop the rest
                print(f'  could not read {url}: {e}', flush=True)
                missed.append(url)
            if not FIXTURES and n < len(batch) - 1:
                time.sleep(PAUSE)
        return missed

    failed = read(urls)
    if failed and not FIXTURES:   # the shop sometimes turns readers away for a while: one more slow try
        print(f'{len(failed)} pages missed; trying them again in a minute', flush=True)
        time.sleep(60)
        failed = read(failed)
    if not items:
        sys.exit('No product pages could be read.')

    # logos, icons and banners appear on most pages: those aren't photos of the piece
    seen = {}
    for it in items:
        for mid in set(it['_photos']):
            seen[mid] = seen.get(mid, 0) + 1
    common = {mid for mid, c in seen.items() if len(items) >= 4 and c > max(2, len(items) * 0.3)}
    for it in items:
        it['_photos'] = [m for m in it['_photos'] if m not in common]

    for it in items:
        qty = it['stock_qty']
        state = {'sold_out': 'sold out', 'pre_order': 'pre-order'}.get(it['availability'], f'{qty} left' if qty else 'in stock')
        size = ' × '.join(str(it[k]).rstrip('0').rstrip('.') for k in ('width_cm', 'length_cm', 'height_cm') if it.get(k))
        print(f"  {it['name']}: ₹{it.get('sale_price') or it.get('price')}, {state}, {size + ' cm' if size else 'no size'}, {len(it['_photos'])} photo(s)")
    full_run = len(failed) <= max(2, len(urls) * 0.1)
    print(f'{len(items)} read, {len(failed)} failed' + ('' if full_run else ' (too many failures: nothing will be marked as removed)'))

    url, key = os.environ.get('SUPABASE_URL', '').strip(), os.environ.get('SUPABASE_SERVICE_KEY', '').strip()
    if not url or not key:
        if '--json' in sys.argv:
            print(json.dumps(items, ensure_ascii=False, indent=1))
        print('Dry run: SUPABASE_URL / SUPABASE_SERVICE_KEY not set, nothing saved.')
        return
    store = Store(url, key)
    known = store.rpc('website_known', {}) or {}
    for it in items:
        try:
            it['images'] = copy_photos(store, it, known)
        except Exception as e:
            print(f"  photos of {it['name']} not copied: {e}")
            it['images'] = []
        it.pop('_photos', None)
    result = store.rpc('website_sync', {'items': items, 'full_run': full_run})
    print(f"Saved: {result.get('new', 0)} new, {result.get('updated', 0)} updated, {result.get('removed', 0)} taken off the website.")
    if failed:
        print('Pages that could not be read:\n  ' + '\n  '.join(failed))


if __name__ == '__main__':
    main()
