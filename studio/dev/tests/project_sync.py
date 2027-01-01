# A small project syncs its stages with a bulk one: picker, banner, trimmed menu, and stop.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
def sheet(pg): return pg.locator('.sheet.on').last
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    ids = pg.evaluate("""async () => { const {api} = await import('./js/api.js');
      const c = await api.save('clients', {name: 'Natalia'});
      const b = await api.save('projects', {name: 'Café Rumi mugs', category: 'bulk', client_id: c.id});
      const sm = await api.save('projects', {name: 'Two plates for Asha', category: 'small'});
      const d = await api.rpc('project_detail', {pid: b.id}); const rtd = d.stages[0];
      await api.save('project_stages', {id: rtd.id, planned_date: '2027-01-05'});
      const t = await api.rpc('stage_add', {after_id: rtd.id, stage_name: 'Throwing', planned: '2026-12-22'}); await api.rpc('stage_move', {sid: t.id, step: -1});
      await api.rpc('stage_add', {after_id: t.id, stage_name: 'Glaze firing', planned: '2026-12-30'});
      return {b: b.id, sm: sm.id, t: t.id}; }""")
    pg.goto(BASE + '#/projects/' + ids['b']); pg.wait_for_selector('.pj-grid'); pg.wait_for_timeout(600)
    assert pg.locator('.sync-cta').count() == 0, 'only small projects offer to sync'
    pg.goto(BASE + '#/projects/' + ids['sm']); pg.wait_for_selector('.sync-cta'); pg.wait_for_timeout(400)
    pg.locator('.sync-cta').click(); pg.wait_for_timeout(600); s = sheet(pg)
    assert s.locator('h3', has_text='Bulk projects').count() == 1
    s.locator('.sync-pick', has_text='Café Rumi mugs').click(); pg.wait_for_timeout(500)
    sheet(pg).get_by_role('button', name='Sync stages').click(); pg.locator('.toast', has_text='Synced with').first.wait_for(timeout=8000); pg.wait_for_timeout(1200)
    assert 'Synced with Café Rumi mugs' in pg.locator('.sync-card.on').inner_text()
    names = pg.evaluate(f"async () => {{ const {{api}} = await import('./js/api.js'); return (await api.rpc('project_detail', {{pid: '{ids['sm']}'}})).stages.map(s => s.name + '@' + s.planned_date); }}")
    assert names == ['Throwing@2026-12-22', 'Glaze firing@2026-12-30', 'Ready to dispatch@2027-01-05'], names
    pg.screenshot(path='/tmp/sync1.png')
    # the stage menu keeps only what is the small project's own
    pg.locator('.tl-more, .icon-btn[aria-label^="Options for"]').first.click(); pg.wait_for_timeout(500)
    txt = sheet(pg).inner_text()
    assert 'Rename' not in txt and 'Add a stage' not in txt and 'Change stages in Café Rumi mugs' in txt, txt
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    # bulk side shows who's synced; a change there flows across
    pg.goto(BASE + '#/projects/' + ids['b']); pg.wait_for_selector('.sync-card'); assert 'Two plates for Asha' in pg.locator('.sync-card').inner_text()
    pg.screenshot(path='/tmp/sync2.png')
    pg.evaluate(f"async () => {{ const {{api}} = await import('./js/api.js'); await api.save('project_stages', {{id: '{ids['t']}', planned_date: '2026-12-24'}}); }}")
    d2 = pg.evaluate(f"async () => {{ const {{api}} = await import('./js/api.js'); return (await api.rpc('project_detail', {{pid: '{ids['sm']}'}})).stages[0].planned_date; }}")
    assert d2 == '2026-12-24', d2
    # stop
    pg.goto(BASE + '#/projects/' + ids['sm']); pg.wait_for_selector('.sync-card.on'); pg.locator('.sync-card.on .link-btn').click(); pg.wait_for_timeout(500)
    sheet(pg).get_by_role('button', name='Stop syncing').click(); pg.locator('.toast', has_text='Stopped syncing').first.wait_for(timeout=8000); pg.wait_for_timeout(1000)
    assert pg.locator('.sync-cta').count() == 1
    assert not errs, errs
    print('project sync OK')
