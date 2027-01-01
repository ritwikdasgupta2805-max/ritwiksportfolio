# "Add a stage before" on the only stage puts the new one first and makes it the stage in hand.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pid = pg.evaluate("async () => { const {api} = await import('./js/api.js'); const pj = await api.save('projects', {name: 'Tiles', category: 'art'}); const d = await api.rpc('project_detail', {pid: pj.id}); await api.save('project_stages', {id: d.stages[0].id, status: 'in_progress'}); return pj.id; }")
    pg.goto(BASE + '#/projects/' + pid); pg.wait_for_selector('.tl-now')
    pg.locator('.tl-now [aria-label^="Options for"]').click(); pg.get_by_role('button', name='Add a stage before').click()
    s = pg.locator('.sheet.on').last; assert 'Goes before Ready to dispatch' in s.inner_text()
    s.locator('input').first.fill('Sample'); s.get_by_role('button', name='Add stage').click(); pg.wait_for_timeout(1500)
    names = pg.evaluate("async (pid) => { const {api} = await import('./js/api.js'); const d = await api.rpc('project_detail', {pid}); return d.stages.map(s => s.name + ':' + s.status); }", pid)
    print(names); assert names == ['Sample:in_progress', 'Ready to dispatch:not_started'], names
    assert 'Sample' in pg.locator('.tl-now .nc-name').inner_text()
    assert not errs, errs
    print('STAGE BEFORE TESTS PASSED')
