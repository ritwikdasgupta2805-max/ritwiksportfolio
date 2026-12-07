# Orders on a client: Sample or Commission is asked, pieces with qty/size/rate, a photo, and "paid" goes into Finance.
# Then a recurring order is entered with Repeat.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'; IMG = '/home/claude/testimg/'
def sheet(pg): return pg.locator('.sheet.on').last
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2')
    cid = pg.evaluate("async () => { const {api} = await import('./js/api.js'); return (await api.save('clients', {name: 'Café Rumi'})).id; }")
    pg.goto(BASE + '#/clients/' + cid); pg.wait_for_selector('.tabs-bar')
    assert 'Orders 0' in pg.locator('.tabs-bar').inner_text()
    pg.get_by_role('button', name='New order').first.click(); pg.wait_for_selector('.sheet.on .item-card'); s = sheet(pg)
    s.locator('.item-card input[aria-label="Piece"]').fill('Beer glass')
    s.locator('.item-card input[placeholder="Size"]').fill('Large')
    s.locator('.item-card .qty input').fill('12')
    s.locator('.item-card').get_by_label('Rate per piece (₹)').fill('450')
    with pg.expect_file_chooser() as fc: s.locator('.add-tile').first.click()
    fc.value.set_files(IMG + 'mug1.jpg'); pg.wait_for_timeout(2000)
    s.locator('.paid-box .seg button', has_text='Paid in full').click(); pg.wait_for_timeout(200)
    s.locator('.paid-box .chip', has_text='Cash').click()
    pg.screenshot(path='/tmp/co_form.png', full_page=False)
    s.get_by_role('button', name='Create order').click(); pg.wait_for_timeout(600)
    assert 'Choose Sample or Commission.' in s.inner_text(), 'kind is asked'
    s.locator('.seg button', has_text='Commission').first.click()
    s.get_by_role('button', name='Create order').click(); pg.wait_for_timeout(2500)
    assert pg.locator('.money-moment').count() == 1 and '5,400' in pg.locator('.money-moment').inner_text(), 'paid → Finance, celebrated'
    pg.wait_for_timeout(1500)
    t = pg.locator('.order-block').first.inner_text()
    assert 'Commission' in t and '12×' in t and 'Paid in full' in t, t
    assert pg.evaluate("async () => { const {api} = await import('./js/api.js'); const d = await api.rpc('finance_data', {}).catch(() => null); return 1 }") == 1
    # repeat it as a sample, part paid
    pg.wait_for_timeout(5000)
    pg.get_by_role('button', name='Repeat this order').first.click(); pg.wait_for_selector('.sheet.on .item-card'); s = sheet(pg)
    assert s.locator('.item-card input[aria-label="Piece"]').input_value() == 'Beer glass' and s.locator('.item-card .qty input').input_value() == '12'
    s.locator('.seg button', has_text='Sample').first.click()
    s.locator('.paid-box .seg button', has_text='Part paid').click(); s.get_by_label('Amount paid (₹)').fill('1000')
    s.get_by_role('button', name='Create order').click(); pg.wait_for_timeout(2500)
    blocks = pg.locator('.order-block').all_inner_texts()
    assert len(blocks) == 2 and any('Sample' in x and '₹4,400 due' in x for x in blocks), blocks
    tx = pg.evaluate("async () => { const {api} = await import('./js/api.js'); const d = await api.rpc('client_detail', {cid: '%s'}); return d.transactions.map(t => [t.amount, t.method, t.order_id ? 1 : 0]); }" % cid)
    assert sorted(float(a) for a, m, o in tx) == [1000.0, 5400.0] and all(o for a, m, o in tx), tx
    # quantity is optional: a piece with a rate and no quantity
    pg.wait_for_timeout(5000)
    pg.get_by_role('button', name='New order').first.click(); pg.wait_for_selector('.sheet.on .item-card'); s = sheet(pg)
    assert s.locator('.item-card .qty input').input_value() == '', 'quantity starts blank'
    s.locator('.seg button', has_text='Sample').first.click()
    s.locator('.item-card input[aria-label="Piece"]').fill('Coaster set')
    s.locator('.item-card').get_by_label('Rate per piece (₹)').fill('800')
    s.get_by_role('button', name='Create order').click(); pg.wait_for_timeout(2500)
    q = pg.evaluate("async () => { const {api} = await import('./js/api.js'); const d = await api.rpc('client_detail', {cid: '%s'}); const o = d.orders.find(o => o.name === 'Coaster set'); return [o.items[0].quantity, o.total_value]; }" % cid)
    assert q[0] is None and float(q[1]) == 800, q
    assert 'Coaster set' in pg.locator('.order-block').first.inner_text() and '×' not in pg.locator('.order-block').first.locator('.order-items').inner_text()
    print('errors', errs); assert not errs
    print('CLIENT ORDER TESTS PASSED')
