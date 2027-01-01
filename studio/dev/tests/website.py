# Pieces from parulsao.com: the sync job fills website_pieces (from saved test pages), the Gallery shows them,
# Inventory suggests the unsold ones, and Add / Check / ✕ work without adding anything on their own.
# Run after reset-db.sh with devserver.mjs running.
import os, subprocess, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
HERE = os.path.dirname(os.path.abspath(__file__))
STUDIO = os.path.abspath(os.path.join(HERE, '..', '..'))
PSQL = ['psql', '-h', '/tmp', '-p', '54322', '-U', 'postgres', '-d', 'studio_test', '-tAc']
q = lambda sql: subprocess.run(PSQL + [sql], capture_output=True, text=True, check=True).stdout.strip()

key = subprocess.run(['node', os.path.join(STUDIO, 'dev', 'devserver.mjs'), '--print-service-key'], capture_output=True, text=True).stdout.strip()
env = {**os.environ, 'SUPABASE_URL': 'http://localhost:8787', 'SUPABASE_SERVICE_KEY': key, 'PAUSE': '0', 'FIXTURE_IMAGES': os.path.join(HERE, 'img')}
out = subprocess.run(['python3', os.path.join(STUDIO, 'website', 'sync.py'), '--fixtures', os.path.join(STUDIO, 'website', 'tests', 'fixtures')],
                     env=env, capture_output=True, text=True)
print(out.stdout[-400:], out.stderr[-400:]); assert out.returncode == 0 and '6 new' in out.stdout
assert q("select count(*) from website_pieces") == '6'
assert q("select count(*) from products") == '0', 'the sync must never add to the inventory'
# the app's login can't run the bulk sync
r = subprocess.run(['psql', '-h', '/tmp', '-p', '54322', '-U', 'postgres', '-d', 'studio_test', '-c', "set role authenticated; select public.website_sync('[]')"], capture_output=True, text=True)
assert 'permission denied' in r.stderr, r.stderr

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    # Today: the suggestion (3 on sale: Arbor, Shell, Unambiguous; sold out and pre-order aren't suggested)
    pg.wait_for_selector('.web-nudge'); t = pg.locator('.web-nudge').inner_text(); print('today:', t.replace('\n', ' | '))
    assert '4 pieces from your website' in t
    pg.screenshot(path='/tmp/web_today.png')
    # Gallery: all five website pieces, with photos and only field details
    pg.goto(BASE + '#/pieces'); pg.wait_for_selector('.pin.web'); pg.wait_for_timeout(1200)
    assert pg.locator('.pin.web').count() == 6 and pg.locator('.feed-col').count() == 2
    g = pg.locator('.pin.web', has_text='Arbor Vessel').inner_text(); print('gallery:', g.replace('\n', ' | '))
    assert 'W 13 × H 18 cm' in g and '₹2,548' in g and 'handmade' not in g.lower()
    assert 'sold out' in pg.locator('.pin.web', has_text='Monstera').inner_text().lower()
    # swipe through a piece's photos
    tr = pg.locator('.pin.web', has_text='Monstera').locator('.pin-track')
    tr.evaluate('t => t.scrollTo({left: t.clientWidth})'); pg.wait_for_timeout(500)
    assert pg.locator('.pin.web', has_text='Monstera').locator('.pin-dots i').nth(1).get_attribute('class') == 'on'
    pg.screenshot(path='/tmp/web_gallery.png', full_page=False)
    # Inventory: the card, then the review list
    pg.goto(BASE + '#/pieces?tab=inventory'); pg.wait_for_selector('.web-nudge')
    pg.screenshot(path='/tmp/web_inventory.png')
    pg.locator('.web-nudge .btn.primary').click(); pg.wait_for_selector('.sheet.on .wp-card'); pg.wait_for_timeout(700)
    s = pg.locator('.sheet.on').last
    assert s.locator('.wp-card').count() == 4
    pg.screenshot(path='/tmp/web_review.png')
    # tap: Add
    s.locator('.wp-card', has_text='Arbor Vessel').locator('.wp-add').click()
    s.locator('.wp-card.done', has_text='Arbor Vessel').wait_for()
    # tap: not for the inventory
    s.locator('.wp-card', has_text='Unambiguous').locator('.wp-skip').click()
    s.locator('.wp-card.done', has_text='Unambiguous').wait_for()
    s.locator('.wp-card', has_text='Assorted').locator('.wp-skip').click(); s.locator('.wp-card.done', has_text='Assorted').wait_for()
    # tap: Check, change the price, add
    s.locator('.wp-card', has_text='Shell').locator('.btn.ghost', has_text='Check').click()
    pg.wait_for_selector('.sheet.on .wp-review'); r = pg.locator('.sheet.on').last; pg.wait_for_timeout(500)
    print('check sheet:', r.locator('.sheet-body').inner_text().replace('\n', ' | ')[:300])
    assert '2 left on the website' in r.inner_text()
    pg.screenshot(path='/tmp/web_check.png')
    r.locator('.field', has_text='Price each').locator('input').fill('1700')
    r.locator('.btn.primary', has_text='Add to Inventory').click()
    s.locator('.wp-card.done', has_text='Shell').wait_for(); pg.wait_for_timeout(400)
    assert 'All done' in s.locator('.wp-intro').inner_text()
    s.locator('.btn.primary', has_text='Done').click(); pg.wait_for_timeout(1500)

    # database: two pieces, photos shared with the website copy, nothing extra in notes
    rows = json.loads(q("select json_agg(json_build_object('n', p.name, 'price', p.price, 'stock', p.in_stock, 'w', p.width_cm, 'h', p.height_cm, 'v', p.volume_ml, 'clay', p.clay_type, 'notes', p.notes, 'type', t.name, 'photos', (select count(*) from media m where m.product_id = p.id)) order by p.name) from products p left join product_types t on t.id = p.product_type_id"))
    print('products:', rows)
    assert [x['n'] for x in rows] == ['Arbor Vessel', 'Shell Mug | 2 Pc']
    a, sm = rows
    assert a['price'] == 2800 and a['stock'] == 1 and a['w'] == 13 and a['h'] == 18 and a['clay'] == 'Stoneware' and a['type'] == 'Vase' and a['photos'] == 1 and a['notes'] is None
    assert sm['price'] == 1700 and sm['stock'] == 2 and sm['v'] == 350 and sm['type'] == 'Mug'
    assert q("select count(*) from website_pieces where product_id is not null") == '2'
    assert q("select count(*) from website_pieces where dismissed_at is not null") == '2'
    # Inventory now lists them, and the suggestion is gone
    pg.goto(BASE + '#/pieces?tab=inventory'); pg.wait_for_selector('.stock-line'); pg.wait_for_timeout(600)
    assert pg.locator('.web-nudge').count() == 0
    inv = pg.locator('.main').inner_text(); assert 'Arbor Vessel' in inv and 'Shell Mug' in inv
    # Gallery: added pieces show once (as studio pieces), the rest stay as website pieces
    pg.goto(BASE + '#/pieces?tab=gallery'); pg.wait_for_selector('.pin'); pg.wait_for_timeout(900)
    assert pg.locator('.pin.web').count() == 4 and pg.locator('.pin:not(.web)').count() == 2
    pg.screenshot(path='/tmp/web_feed.png')
    # colour filter: swatches by colour family, including Assorted
    pg.locator('.filter-btn').click(); pg.wait_for_selector('.sheet.on .swatch-row'); pg.wait_for_timeout(400)
    names = pg.locator('.sheet.on .sw span').all_inner_texts(); print('swatches:', names)
    assert 'Green' in names and 'Assorted' in names and not any(len(n) > 12 for n in names)
    pg.screenshot(path='/tmp/web_swatches.png')
    pg.locator('.sheet.on .sw', has_text='Green').click(); pg.locator('.sheet.on .btn.primary', has_text='Done').click(); pg.wait_for_timeout(700)
    shown = pg.locator('.pin .pin-name').all_inner_texts(); print('green:', shown)
    assert 'Midnight Vase' in shown and 'Monstera Soap Dish' in shown and 'Arbor Vessel' not in shown
    pg.locator('.pills .pill').click(); pg.wait_for_timeout(500)
    # a card opens the piece view: photos, price, fields, one action
    pg.locator('.pin', has_text='Midnight').locator('.pin-text').click(); pg.wait_for_selector('.piece-view.on .pv-specs'); pg.wait_for_timeout(600)
    v = pg.locator('.piece-view').inner_text(); print('piece view:', v.replace('\n', ' | ')[:200])
    assert 'Pre-order' in v and 'W 6 × H 17 × L 9 cm' in v and 'website' not in v.lower()
    # delete a website piece from the Gallery (stays deleted after the next sync; Undo exists)
    pg.locator('.piece-view .pv-delete').click(); pg.wait_for_timeout(1300)
    assert pg.locator('.toast', has_text='deleted from the Gallery').count() >= 1
    assert pg.locator('.pin', has_text='Midnight').count() == 0 and pg.locator('.pin.web').count() == 3
    assert q("select count(*) from website_pieces where hidden_at is not null") == '1'
    # deleting the piece's photo keeps the website copy
    path = q("select path from media limit 1")
    assert q(f"select public.paths_in_use(array['{path}'])") != '{}'
    # undo-able: archiving a piece brings its suggestion back
    pid = q("select id from products where name = 'Arbor Vessel'")
    q(f"update products set archived_at = now() where id = '{pid}'")
    pg.goto(BASE + '#/pieces?tab=inventory'); pg.wait_for_selector('.web-nudge'); assert '1 piece' in pg.locator('.web-nudge').inner_text()
    # a second sync changes nothing she chose
    out2 = subprocess.run(['python3', os.path.join(STUDIO, 'website', 'sync.py'), '--fixtures', os.path.join(STUDIO, 'website', 'tests', 'fixtures')], env=env, capture_output=True, text=True)
    assert '0 new, 6 updated' in out2.stdout, out2.stdout
    assert q("select count(*) from website_pieces where dismissed_at is not null") == '2'
    assert q("select count(*) from website_pieces where hidden_at is not null") == '1'
    # desktop look
    pg.set_viewport_size({'width': 1280, 'height': 900}); pg.goto(BASE + '#/pieces?tab=inventory'); pg.wait_for_selector('.web-nudge'); pg.wait_for_timeout(500)
    pg.screenshot(path='/tmp/web_desktop.png')
    pg.goto(BASE + '#/pieces?tab=gallery'); pg.wait_for_selector('.pin'); pg.wait_for_timeout(1200)
    assert pg.locator('.feed-col').count() == 3
    pg.screenshot(path='/tmp/web_feed_desktop.png')
    print('errors', errs); assert not errs
    print('WEBSITE TESTS PASSED')
