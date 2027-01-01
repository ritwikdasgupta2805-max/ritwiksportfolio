# Heart the inspiration piece on Today; it shows under Me → Saved and can be removed with undo.
import os
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
JPG = open(os.path.join(os.path.dirname(__file__), 'piece.jpg'), 'rb').read()
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('https://framemark.vam.ac.uk/**', lambda r: r.fulfill(body=JPG, content_type='image/jpeg'))
    pg.route('https://images.metmuseum.org/**', lambda r: r.fulfill(body=JPG, content_type='image/jpeg'))
    pg.route('https://ids.si.edu/**', lambda r: r.fulfill(body=JPG, content_type='image/jpeg'))
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pg.wait_for_selector('.daily-piece.shown'); pg.locator('.daily-piece').scroll_into_view_if_needed()
    title = pg.locator('.dp-title').inner_text()
    pg.locator('.daily-piece .dp-heart').click(); pg.wait_for_timeout(800)
    assert pg.locator('.daily-piece .dp-heart.on').count() == 1
    pg.screenshot(path='/tmp/ph_today.png')
    pg.goto(BASE + '#/me?tab=tips'); pg.wait_for_selector('.saved-pieces')
    assert pg.locator('.seg button', has_text='Saved').count() == 1
    assert pg.locator('.sp-tile').count() == 1 and title in pg.locator('.sp-tile').inner_text()
    pg.wait_for_timeout(400); pg.screenshot(path='/tmp/ph_me.png')
    pg.locator('.sp-tile .dp-heart').click(); pg.wait_for_timeout(500)
    assert pg.locator('.sp-tile').count() == 0
    pg.get_by_role('button', name='Undo').click(); pg.wait_for_timeout(800)
    assert pg.locator('.sp-tile').count() == 1
    pg.reload(); pg.wait_for_selector('.saved-pieces'); assert pg.locator('.sp-tile').count() == 1
    # back on Today the heart is still filled
    pg.goto(BASE + '#/'); pg.wait_for_selector('.daily-piece.shown'); pg.wait_for_timeout(600)
    assert pg.locator('.daily-piece .dp-heart.on').count() == 1
    print('errors', errs); assert not errs
    print('PIECE HEART TESTS PASSED')
