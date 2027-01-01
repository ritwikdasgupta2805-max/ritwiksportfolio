# A sold-out website piece can be edited: Edit saves a studio copy marked sold, then Edit opens the piece form.
import subprocess
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
subprocess.run(['psql', '-h', '/tmp', '-p', '54322', '-U', 'postgres', '-d', 'studio_test', '-qc',
  "insert into website_pieces(slug,url,name,product_type,price,availability) values ('kora','https://x/kora','Kora Vase','Vases',2400,'sold_out')"], check=True)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pg.evaluate("async () => { const {loadWebsite} = await import('./js/website.js'); const {openPiece} = await import('./js/piece-view.js'); const l = await loadWebsite(); openPiece({_web: l.find(w => w.name === 'Kora Vase')}); }")
    pg.wait_for_timeout(700); s = pg.locator('.sheet.on').last
    s.get_by_role('button', name='Edit').click(); pg.wait_for_timeout(800); s = pg.locator('.sheet.on').last
    assert s.locator('text=In the studio').count() == 0
    s.locator('input').first.fill('Kora Vase (tall)')
    s.get_by_role('button', name='Save').click(); pg.locator('.toast', has_text='Kora Vase (tall) saved').first.wait_for(timeout=8000)
    r = subprocess.run(['psql', '-h', '/tmp', '-p', '54322', '-U', 'postgres', '-d', 'studio_test', '-tAc',
      "select status||','||in_stock from products where name='Kora Vase (tall)'"], capture_output=True, text=True).stdout.strip()
    assert r == 'sold,0', r
    pg.wait_for_timeout(800)
    pg.evaluate("async () => { const {loadWebsite} = await import('./js/website.js'); const {openPiece} = await import('./js/piece-view.js'); const l = await loadWebsite(); openPiece({_web: l.find(w => w.slug === 'kora')}); }")
    pg.wait_for_timeout(700); s = pg.locator('.sheet.on').last
    s.get_by_role('button', name='Edit').click(); pg.wait_for_timeout(800)
    assert pg.locator('.sheet.on').last.locator('text=Client prices').count() >= 1
    assert not errs, errs
    print('sold edit OK')
