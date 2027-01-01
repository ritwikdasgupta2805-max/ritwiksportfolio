# Finance can show one month: picked from the "Show" sheet; totals cover only that month.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pg.evaluate("""async () => { const {api} = await import('./js/api.js');
      await api.save('transactions', {direction:'in', amount: 1000, method:'upi', person_name:'A', occurred_on: '2026-11-10'});
      await api.save('transactions', {direction:'in', amount: 2500, method:'upi', person_name:'B', occurred_on: '2026-12-02'});
      await api.save('transactions', {direction:'out', amount: 400, method:'cash', person_name:'C', occurred_on: '2026-12-03'}); }""")
    pg.goto(BASE + '#/finance'); pg.wait_for_selector('.figures'); pg.wait_for_timeout(5000)
    t = pg.locator('.figures').inner_text(); assert '₹2,500' in t and 'In December 2026' in t, t   # opens on this month
    assert pg.locator('.view-pick').inner_text().strip() == 'Dec 2026'
    pg.locator('.view-pick').click(); pg.wait_for_timeout(500); s = pg.locator('.sheet.on').last
    pg.screenshot(path='/tmp/fm_sheet.png')
    s.locator('.vp-chips .chip', has_text='November 2026').click(); pg.wait_for_timeout(800)
    t = pg.locator('.figures').inner_text(); assert '₹1,000' in t and 'In November 2026' in t, t
    assert pg.locator('.view-pick').inner_text().strip() == 'Nov 2026'
    assert pg.locator('h2', has_text='Month by month').count() == 0
    pg.locator('.view-pick').click(); pg.wait_for_timeout(500); pg.locator('.sheet.on').last.get_by_role('button', name='Last 12 months').click(); pg.wait_for_timeout(800)
    assert '₹3,500' in pg.locator('.figures').inner_text()
    print('errors', errs); assert not errs
    print('FINANCE MONTH TESTS PASSED')
