# A client page opens on the tab with the latest activity; refreshing the same client keeps the chosen tab.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    run = lambda js: pg.evaluate("async () => { const {api} = await import('./js/api.js'); " + js + " }")
    cid = run("const c = await api.save('clients', {name: 'Anil'}); const pj = await api.save('projects', {name: 'Anil vases', client_id: c.id}); await api.rpc('dev_old_stages', {pid: pj.id}); return c.id;")
    on = lambda: pg.locator('.tabs-bar button[aria-selected=true], .tabs-bar button.on').first.inner_text()
    def open_client():
        pg.goto(BASE + '#/projects'); pg.wait_for_timeout(500); pg.goto(BASE + '#/clients/' + cid); pg.wait_for_selector('.tabs-bar'); pg.wait_for_timeout(400); return on()
    assert open_client().startswith('Projects'), on()
    pg.wait_for_timeout(1100); run("await api.save('transactions', {direction:'in', amount: 500, method:'upi', client_id: '%s', person_name:'Anil'});" % cid)
    assert open_client().startswith('Payments'), on()
    pg.wait_for_timeout(1100); run("await api.rpc('save_order', {o: {client_id: '%s', name: 'Mugs', kind: 'commission', total_value: '0'}, items: []});" % cid)
    assert open_client().startswith('Orders'), on()
    # choose a tab, then something changes on the same page: the tab stays
    pg.locator('.tabs-bar button', has_text='Projects').click(); pg.wait_for_timeout(300)
    pg.evaluate("import('./js/store.js').then(m => m.store.changed())"); pg.wait_for_timeout(1200)
    assert on().startswith('Projects'), on()
    print('errors', errs); assert not errs
    print('CLIENT TAB TESTS PASSED')
