# Generate invoice from a project's final order (prefilled, add a service, create); the client's Still due
# follows billed minus received, however the payment was recorded.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
def sheet(pg): return pg.locator('.sheet.on').last
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    ids = pg.evaluate("""async () => { const {api} = await import('./js/api.js');
      const c = await api.save('clients', {name: 'Abhay Sharma', phone: '9876543210'});
      const pj = await api.save('projects', {name: 'Solit cafe', client_id: c.id, category: 'bulk'});
      await api.save('project_order_items', {project_id: pj.id, piece: 'Black 180 ml cup', quantity: 13, unit_price: 325, position: 1});
      await api.save('project_order_items', {project_id: pj.id, piece: 'Saucer', quantity: 13, unit_price: 150, position: 2});
      return {c: c.id, pj: pj.id}; }""")
    pg.reload(); pg.wait_for_selector('.grid2', state='attached')
    pg.goto(BASE + '#/projects/' + ids['pj']); pg.wait_for_selector('.fo-gen')
    pg.locator('.fo-gen').click(); pg.wait_for_selector('.sheet.on .inv-total'); s = sheet(pg); pg.wait_for_timeout(500)
    assert s.locator('input').first.input_value() == 'Abhay Sharma'
    assert s.locator('.inv-total').inner_text() == '₹ 6,175', s.locator('.inv-total').inner_text()   # 13×325 + 13×150
    # add a glaze firing on top
    s.locator('.add-sec .chip', has_text='Firings').click(); pg.wait_for_timeout(300)
    s.locator('.inv-sec').nth(1).locator('.presets .chip').first.click(); pg.wait_for_timeout(300)
    tot = s.locator('.inv-total').inner_text(); print('total', tot)
    s.screenshot(path='/tmp/pi_form.png')
    s.get_by_role('button', name='Create invoice').click(); pg.wait_for_url('**#/me/invoices/*'); pg.wait_for_timeout(1500)
    pg.screenshot(path='/tmp/pi_invoice.png')
    pg.goto(BASE + '#/projects/' + ids['pj']); pg.wait_for_selector('.fo-inv')
    assert pg.locator('.fo-inv .row').count() == 1 and 'Invoice PS-' in pg.locator('.fo-inv').inner_text()
    assert 'Generate another invoice' in pg.locator('.fo-gen').inner_text()
    pg.locator('.fo-inv').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/pi_page.png')
    inv_total = pg.evaluate("async (pid) => { const {api} = await import('./js/api.js'); const d = await api.rpc('project_detail', {pid}); return d.invoices[0].total; }", ids['pj'])
    due = lambda: float(pg.evaluate("async (cid) => { const {api} = await import('./js/api.js'); const d = await api.rpc('client_detail', {cid}); return d.totals.outstanding; }", ids['c']))
    print('invoice total', inv_total, 'due', due()); assert abs(due() - float(inv_total)) < .01, 'billed once: the invoice, not the project too'
    # money from the client recorded in Finance, not tied to the invoice: Still due goes down
    pg.evaluate("async (cid) => { const {api} = await import('./js/api.js'); await api.save('transactions', {direction: 'in', amount: 2000, method: 'upi', client_id: cid}); }", ids['c'])
    assert abs(due() - (float(inv_total) - 2000)) < .01, due()
    # the client page shows the running balance
    pg.goto(BASE + '#/clients/' + ids['c']); pg.wait_for_selector('.cl-stats'); pg.wait_for_timeout(500)
    pg.locator('.cl-stats button', has_text='due').first.click(); pg.wait_for_selector('.sheet.on .due-sum')
    t = sheet(pg).inner_text(); print(t.replace('\n', ' | ')); assert 'Billed' in t and 'Received' in t and 'Still due' in t
    sheet(pg).screenshot(path='/tmp/pi_due.png')
    assert not errs, errs
    print('PROJECT INVOICE TESTS PASSED')
