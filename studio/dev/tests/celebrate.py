from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True); pg=ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**','https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto('http://localhost:8787/studio/'); pg.fill('input[type=email]','owner@studio.test'); pg.fill('input[type=password]','studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pid=pg.evaluate("""async () => { const {api} = await import('./js/api.js'); const pj = await api.save('projects', {name: 'Lotus vases'}); await api.rpc('dev_old_stages', {pid: pj.id}); const d = await api.rpc('project_detail', {pid: pj.id});
      for (const s of d.stages.slice(0, 6)) await api.save('project_stages', {id: s.id, status: 'completed'}); await api.save('project_stages', {id: d.stages[6].id, status: 'in_progress'}); return pj.id; }""")
    pg.goto('http://localhost:8787/studio/#/projects/'+pid); pg.wait_for_selector('.tl-now'); pg.wait_for_timeout(400)
    pg.get_by_role('button', name='Glaze Firing done').click(); pg.wait_for_timeout(450)
    pg.wait_for_timeout(500)
    pg.wait_for_timeout(1400)
    assert 'Order Delivered' in pg.locator('.tl-now .nc-name').inner_text(); assert '7 of 8' in pg.locator('.toast').first.inner_text(), pg.locator('.toast').first.inner_text()
    pg.get_by_role('button', name='Order Delivered done').click(); pg.wait_for_timeout(2600)
    print('errors', errs)
