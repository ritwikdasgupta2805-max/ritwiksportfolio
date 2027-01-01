# On a phone, opening a form from + doesn't pop the keyboard; on a desktop the first field is still ready to type in.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
with sync_playwright() as p:
    b = p.chromium.launch()
    for touch in (True, False):
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=touch, is_mobile=touch)
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
        pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
        for route in ('projects', 'clients', 'finance'):
            pg.goto(BASE + '#/' + route); pg.wait_for_selector('.fab'); pg.wait_for_timeout(600)
            pg.locator('.fab').click(); pg.wait_for_selector('.sheet.on'); pg.wait_for_timeout(700)
            tag = pg.evaluate("document.activeElement.tagName")
            print(route, 'touch' if touch else 'desktop', tag)
            if touch: assert tag not in ('INPUT', 'TEXTAREA'), (route, tag)
            else: assert tag in ('INPUT', 'TEXTAREA'), (route, tag)
            pg.keyboard.press('Escape') if not touch else pg.locator('.sheet.on .icon-btn[aria-label=Close]').last.click()
            pg.wait_for_timeout(500)
        assert not errs, errs
        ctx.close()
    print('NO KEYBOARD TESTS PASSED')
