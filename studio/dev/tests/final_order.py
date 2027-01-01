# The Final order widget on a project: add pieces with quantity and price, edit, remove; total becomes the
# project's value; the Projects list shows the order at a glance.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
def sheet(pg): return pg.locator('.sheet.on').last
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pid = pg.evaluate("async () => { const {api} = await import('./js/api.js'); const c = await api.save('clients', {name: 'Abhay Sharma'}); const pj = await api.save('projects', {name: 'Solit cafe', client_id: c.id, category: 'bulk'}); return pj.id; }")
    pg.goto(BASE + '#/projects/' + pid); pg.wait_for_selector('.fo')
    assert pg.locator('h2', has_text='Payments and costs').count() == 0
    pg.get_by_role('button', name='Add a piece').click(); s = sheet(pg)
    assert 'Quantity' in s.inner_text() and 'Price per piece' in s.inner_text(); s.locator('input').nth(0).fill('Cups'); s.locator('input').nth(1).fill('13'); s.locator('input').nth(2).fill('450')
    s.get_by_role('button', name='Add another').click(); pg.wait_for_timeout(900)
    assert s.locator('input').nth(0).input_value() == ''
    s.locator('input').nth(0).fill('Plates'); s.locator('input').nth(1).fill('4'); s.locator('input').nth(2).fill('650')
    s.get_by_role('button', name='Add', exact=True).click(); pg.wait_for_timeout(1500)
    rows = pg.locator('.fo-row'); assert rows.count() == 2, rows.count()
    t = pg.locator('.fo').inner_text(); print(t.replace('\n', ' | '))
    assert '₹5,850' in t and '₹2,600' in t and '₹8,450' in t and 'Total' in t and '13 × ₹450 each' in t, t
    assert '₹8,450' in pg.locator('.pj-status').inner_text(), pg.locator('.pj-status').inner_text()   # becomes the project's value
    pg.locator('.fo').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/fo_page.png')
    # edit, then remove
    rows.nth(1).click(); s = sheet(pg); s.locator('input').nth(1).fill('6'); s.get_by_role('button', name='Save').click(); pg.wait_for_timeout(1200)
    assert '₹9,750' in pg.locator('.fo-total').inner_text()
    pg.locator('.fo-row').nth(1).click(); sheet(pg).get_by_role('button', name='Remove from the order').click(); pg.wait_for_timeout(1200)
    assert pg.locator('.fo-row').count() == 1 and '₹5,850' in pg.locator('.fo-total').inner_text()
    # removing the last piece clears what's owed
    pid2 = pg.evaluate("async () => { const {api} = await import('./js/api.js'); const pj = await api.save('projects', {name: 'Empty', category: 'small'}); const i = await api.save('project_order_items', {project_id: pj.id, piece: '1 mug', quantity: 1, unit_price: 350}); await api.remove('project_order_items', i.id); const d = await api.rpc('project_detail', {pid: pj.id}); return d.project.quoted; }")
    assert pid2 is None, pid2
    # the Projects list keeps to name, client and when: no pieces or amounts
    pg.goto(BASE + '#/projects'); pg.wait_for_selector('.only-mob :is(.pr-row, .pg-card)')
    o = pg.locator('.only-mob :is(.pr-row, .pg-card)', has_text='Solit cafe').inner_text(); print(o); assert 'Abhay Sharma' in o and 'Cups' not in o and '₹' not in o
    pg.screenshot(path='/tmp/fo_list.png')
    assert not errs, errs
    print('FINAL ORDER TESTS PASSED')
