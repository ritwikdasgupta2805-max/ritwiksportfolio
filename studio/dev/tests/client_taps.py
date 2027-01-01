# Client page: the note opens for editing; Paid in total and Still due open breakdowns; Projects jumps to its tab.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    cid = pg.evaluate("""async () => { const {api} = await import('./js/api.js');
      const c = await api.save('clients', {name: 'Café Rumi', phone: '9876543210', notes: 'Ships via Kushal'});
      const o = await api.rpc('save_order', {o: {client_id: c.id, name: 'Mugs', kind: 'commission', total_value: '5400'}, items: [{name: 'Mug', quantity: 12, unit_price: '450'}]});
      await api.save('transactions', {direction: 'in', amount: 2000, method: 'upi', client_id: c.id, order_id: o.id, person_name: 'Café Rumi'});
      await api.save('transactions', {direction: 'in', amount: 500, method: 'cash', client_id: c.id, person_name: 'Café Rumi'});
      const pj = await api.save('projects', {name: 'Rumi tiles', client_id: c.id}); await api.rpc('dev_old_stages', {pid: pj.id});
      return c.id; }""")
    pg.wait_for_timeout(5500)
    pg.goto(BASE + '#/clients/' + cid); pg.wait_for_selector('.cl-stats'); pg.wait_for_timeout(500)
    pg.locator('.cl-stats button', has_text='Paid in total').click(); pg.wait_for_selector('.sheet.on .cb'); s = pg.locator('.sheet.on').last
    t = s.inner_text(); assert '₹2,500' in t and 'Mugs' in t and 'Other payments' in t and 'UPI' in t and 'Cash' in t, t
    pg.screenshot(path='/tmp/cb_paid.png'); pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    pg.locator('.cl-stats button', has_text='Still due').click(); pg.wait_for_selector('.sheet.on .due-sum'); s = pg.locator('.sheet.on').last
    t = s.inner_text(); assert 'Mugs' in t and '₹5,400' in t and '₹2,500' in t and 'Still due: ₹2,900' in t, t   # every payment from them counts
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    pg.locator('.cl-stats button', has_text='Projects').click(); pg.wait_for_timeout(600)
    assert 'Rumi tiles' in pg.locator('.dp-row').first.inner_text()
    pg.locator('.cl-notes').click(); pg.wait_for_selector('.sheet.on textarea'); s = pg.locator('.sheet.on').last
    s.locator('textarea').fill('Ships via Kushal, 81971 68796'); s.get_by_role('button', name='Save').click(); pg.wait_for_timeout(1500)
    assert '81971 68796' in pg.locator('.cl-notes').inner_text()
    print('errors', errs); assert not errs
    print('CLIENT TAP TESTS PASSED')
