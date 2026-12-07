# References: one grid. "Add or remove images" puts ✕ on the photos and an "Add images" link below.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'; IMG = '/home/claude/testimg/'
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2')
    pid = pg.evaluate("async () => { const {api} = await import('./js/api.js'); return (await api.save('projects', {name: 'Mugs'})).id; }")
    pg.goto(BASE + '#/projects/' + pid); pg.wait_for_selector('.pgrid-bar')
    refs = pg.locator('section', has=pg.locator('h2', has_text='References'))
    with pg.expect_file_chooser() as fc: refs.get_by_role('button', name='Add images').click()
    fc.value.set_files([IMG + 'mug1.jpg', IMG + 'vase1.jpg', IMG + 'tray1.jpg']); pg.wait_for_timeout(3500)
    assert refs.locator('.pg-tile').count() == 3 and refs.locator('.pg-x').count() == 3, 'adding opens editing with ✕ on each'
    pg.screenshot(path='/tmp/refs_edit.png', full_page=True)
    refs.locator('.pg-x').first.click(); pg.wait_for_timeout(1200); assert refs.locator('.pg-tile').count() == 2
    refs.get_by_role('button', name='Done').click(); pg.wait_for_timeout(1500)
    refs = pg.locator('section', has=pg.locator('h2', has_text='References'))
    assert refs.locator('.pg-tile').count() == 2 and refs.locator('.pg-x').count() == 0 and refs.locator('.picker').count() == 0, 'one grid only'
    assert refs.get_by_role('button', name='Add or remove images').count() == 1
    refs.get_by_role('button', name='Add or remove images').click(); assert refs.locator('.pg-x').count() == 2
    print('errors', errs); assert not errs
    print('REFS TESTS PASSED')
