# An order marked delivered, or a delivery stage finished, gets the same celebration as money in.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    ids = pg.evaluate("""async () => { const {api} = await import('./js/api.js');
      const c = await api.save('clients', {name: 'Café Rumi'});
      const o = await api.rpc('save_order', {o: {client_id: c.id, name: 'Forty mugs', total_value: '0'}});
      const pj = await api.save('projects', {name: 'Lotus vases'}); await api.rpc('dev_old_stages', {pid: pj.id}); const d = await api.rpc('project_detail', {pid: pj.id});
      for (const s of d.stages.slice(0, 7)) await api.save('project_stages', {id: s.id, status: 'completed'});
      await api.save('project_stages', {id: d.stages[7].id, status: 'in_progress'});
      return {o: o.id, pj: pj.id}; }""")
    pg.goto(BASE + '#/orders/' + ids['o']); pg.wait_for_selector('.seg')
    pg.locator('.seg button', has_text='Delivered').click()
    pg.wait_for_selector('.money-moment'); t = pg.locator('.money-moment').inner_text()
    assert 'Delivered' in t and 'Forty mugs' in t, t
    pg.wait_for_timeout(500); pg.screenshot(path='/tmp/delivered.png')
    pg.wait_for_timeout(6500)
    pg.goto(BASE + '#/projects/' + ids['pj']); pg.wait_for_selector('.tl-now')
    pg.get_by_role('button', name='Order Delivered done').click()
    pg.wait_for_selector('.money-moment', timeout=5000); assert 'Lotus vases' in pg.locator('.money-moment').inner_text()
    print('errors', errs); assert not errs
    print('DELIVERED TESTS PASSED')
