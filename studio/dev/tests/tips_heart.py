# Heart a tip on Today → it shows under Me → Tips; un-heart there removes it (with undo).
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.tip')
    pg.wait_for_timeout(1500); first = pg.locator('.tip').first; text = first.locator('p').inner_text()
    first.scroll_into_view_if_needed(); first.locator('.tip-heart').click(); pg.wait_for_timeout(900)
    assert 'Saved to Me' in pg.locator('.toast').first.inner_text()
    assert first.locator('.tip-heart.on').count() == 1
    pg.locator('.daily-tips').screenshot(path='/tmp/tip_heart.png')
    pg.reload(); pg.wait_for_selector('.tip'); pg.wait_for_timeout(1200)
    assert pg.locator('.tip').first.locator('.tip-heart.on').count() == 1, 'stays hearted after reload'
    pg.goto(BASE + '#/me?tab=tips'); pg.wait_for_selector('.saved-tips .tip'); pg.wait_for_timeout(400)
    assert text in pg.locator('.saved-tips').inner_text() and not pg.locator('.fab').is_visible()
    pg.screenshot(path='/tmp/me_tips.png')
    pg.locator('.saved-tips .tip-heart').first.click(); pg.wait_for_timeout(800)
    assert pg.locator('.saved-tips .tip').count() == 0
    pg.get_by_role('button', name='Undo').click(); pg.wait_for_timeout(1000)
    assert pg.locator('.saved-tips .tip').count() == 1, 'undo brings it back'
    pg.locator('.seg button', has_text='To do').click(); pg.wait_for_timeout(500); assert pg.locator('.fab').is_visible()
    print('errors', errs); assert not errs
    print('TIP HEART TESTS PASSED')
