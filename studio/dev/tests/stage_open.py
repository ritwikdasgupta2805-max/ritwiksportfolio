# Tapping a finished (or upcoming) stage opens it in place, with its date, note and photos editable.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pid = pg.evaluate("""async () => { const {api} = await import('./js/api.js');
      const pj = await api.save('projects', {name: 'Lotus vases'}); await api.rpc('dev_old_stages', {pid: pj.id}); const d = await api.rpc('project_detail', {pid: pj.id});
      await api.save('project_stages', {id: d.stages[0].id, status: 'completed', notes: 'Client wants six vases', planned_date: '2026-12-01'});
      await api.save('project_stages', {id: d.stages[1].id, status: 'in_progress'}); return pj.id; }""")
    pg.goto(BASE + '#/projects/' + pid); pg.wait_for_selector('.tl-now')
    pg.locator('.tl-fold').click()
    pg.locator('li.tl-old .tl-body', has_text='Project Brief').click()
    card = pg.locator('li.tl-open', has_text='Project Brief'); card.wait_for()
    t = card.inner_text(); assert 'Done' in t and 'Client wants six vases' in t and 'was due 01/12/26' in t, t
    pg.wait_for_timeout(400); pg.screenshot(path='/tmp/stage_open.png')
    # edit the note
    card.locator('.nc-note').click(); pg.wait_for_timeout(500); s = pg.locator('.sheet.on').last
    s.locator('textarea').fill('Client wants six vases, two sizes'); s.get_by_role('button', name='Save', exact=True).click(); pg.wait_for_timeout(1500)
    card = pg.locator('li.tl-open', has_text='Project Brief'); assert 'two sizes' in card.inner_text(), 'stays open after saving'
    # change when it was done
    card.locator('.nc-due').click(); pg.wait_for_timeout(500); s = pg.locator('.sheet.on').last
    s.locator('input[type=date]').fill('2026-12-03'); s.get_by_role('button', name='Save').click(); pg.wait_for_timeout(1500)
    assert 'Done 03/12/26' in pg.locator('li.tl-open', has_text='Project Brief').inner_text()
    # open an upcoming stage; the first one closes
    pg.locator('li .tl-body', has_text='Sample').click(); pg.wait_for_timeout(300)
    assert pg.locator('li.tl-open').count() == 1 and 'Sample' in pg.locator('li.tl-open').inner_text()
    pg.locator('li.tl-open .oc-close').click(); pg.wait_for_timeout(300); assert pg.locator('li.tl-open').count() == 0
    # take a finished step back
    pg.locator('.tl-fold').click() if pg.locator('li.tl-old.hidden').count() else None
    pg.locator('li .tl-body', has_text='Project Brief').click(); pg.wait_for_timeout(300)
    pg.locator('li.tl-open').get_by_role('button', name='Not done yet').click(); pg.wait_for_timeout(1500)
    assert 'Project Brief' in pg.locator('.tl-now .nc-name').inner_text(), 'reopened stage is the current one again'
    print('errors', errs); assert not errs
    print('STAGE OPEN TESTS PASSED')
