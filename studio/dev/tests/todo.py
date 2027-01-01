import re
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
def sheet(pg): return pg.locator('.sheet.on').last
def lab(s, t): return s.locator('.field').filter(has=s.page.locator('> span', has_text=re.compile('^' + re.escape(t)))).locator('input,textarea,select').first
def toast_wait(pg, t): pg.locator('.toast', has_text=t).first.wait_for(timeout=8000)
def add_todo(pg, title, link=None):
    pg.locator('.fab').click(); pg.wait_for_timeout(500); s = sheet(pg)
    lab(s, 'To-do').fill(title); pg.wait_for_timeout(200)
    s.get_by_role('button', name='Add to-do').click(); toast_wait(pg, 'Added'); pg.wait_for_timeout(600)
    if link:   # the form no longer links to-dos; older linked ones still work, so link it the way they were stored
        pg.evaluate('''async ([title, rec]) => { const {api} = await import('./js/api.js'); const t = (await api.rpc('todo_list')).find(x => x.title === title);
          await api.save('todos', {id: t.id, ...rec}); }''', [title, link])
        pg.reload(); pg.wait_for_selector('.grid2, .todo-page')
def q(pg, sql): return pg.evaluate("async (a) => { const {api} = await import('./js/api.js'); return api.rpc(a[0], a[1]); }", sql)

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**', 'https://images.unsplash.com/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]')
    pg.wait_for_selector('.grid2', state='attached')
    # seed a client, project (8 default stages) and an invoice through the app's own API
    seed = pg.evaluate("""async () => {
      const {api} = await import('./js/api.js');
      const c = await api.save('clients', {name: 'Meera Shah'});
      const pj = await api.save('projects', {name: 'Lotus vases', client_id: c.id}); await api.rpc('dev_old_stages', {pid: pj.id});
      const inv = await api.save('invoices', {number: 'PS-2612-006', bill_name: 'Meera Shah', client_id: c.id, issued_on: '2026-12-05',
        sections: [{title: 'Products', items: [{description: 'Lotus vase', qty: 2, rate: 3000}]}]});
      return {c: c.id, pj: pj.id, inv: inv.id};
    }""")
    pg.reload(); pg.wait_for_selector('.grid2', state='attached')
    assert pg.locator('.today-todo').count() == 0, 'no section when nothing to do'
    pg.locator('.bottom-nav a[data-path="me"]').click(); pg.wait_for_selector('.todo-page')
    assert pg.locator('.todo-page .todo-add').is_hidden(), 'phones add with the + button'
    add_todo(pg, 'Order more stoneware clay')
    add_todo(pg, 'Collect payment from Meera', {'link_kind': 'invoice_paid', 'invoice_id': seed['inv'], 'client_id': seed['c']})
    assert pg.locator('.td-lnk').count() == 0, 'to-dos no longer show what ticking them finishes'
    pg.goto(BASE + '#/'); pg.wait_for_selector('.today-todo .todo')
    assert pg.locator('.today-todo .todo-add').count() == 0
    # the + menu has To-do
    pg.locator('.fab').click(); pg.wait_for_timeout(400); assert pg.locator('.quick button', has_text='To-do').count() == 1
    pg.locator('.sheet.on').last.get_by_role('button', name='Close').click(); pg.wait_for_timeout(400)

    # full form from the Me tab: just the to-do, when and notes (no "Ticking it also")
    pg.locator('.bottom-nav a[data-path="me"]').click(); pg.wait_for_selector('.todo-page')
    assert pg.locator('.seg-row .seg button.on').inner_text() == 'To do'
    pg.locator('.fab').click(); pg.wait_for_timeout(500); s = sheet(pg)
    assert 'Ticking it also' not in s.inner_text() and s.locator('.todo-sugg').count() == 0
    lab(s, 'To-do').fill('Finish the project brief for Lotus vases'); pg.wait_for_timeout(200)
    s.locator('.choice-row .chip', has_text='Tomorrow').click()
    s.get_by_role('button', name='Add to-do').click(); toast_wait(pg, 'Added'); pg.wait_for_timeout(600)
    assert pg.locator('.todo-group h3', has_text='Upcoming').count() == 1
    pg.screenshot(path='/tmp/todo_me.png', full_page=True)
    pg.evaluate('''async (pid) => { const {api} = await import('./js/api.js'); const l = await api.rpc('todo_list'); const t = l.find(x => x.title.startsWith('Finish the project brief'));
      const d = await api.rpc('project_detail', {pid}); await api.save('todos', {id: t.id, link_kind: 'stage', project_stage_id: d.stages.find(s => s.name === 'Project Brief').id}); }''', seed['pj'])
    pg.reload(); pg.wait_for_selector('.todo-page'); pg.wait_for_timeout(600)

    # tick the stage to-do → project stage completes and the next starts
    row = pg.locator('.todo', has_text='Finish the project brief')
    row.locator('.todo-check').click(); toast_wait(pg, 'Project Brief marked done in Lotus vases; Reference Images started'); pg.wait_for_timeout(700)
    pd = q(pg, ['project_detail', {'pid': seed['pj']}])
    st = {x['name']: x['status'] for x in pd['stages']}
    assert st['Project Brief'] == 'completed' and st['Reference Images'] == 'in_progress', st
    # undo from the toast reverts both
    pg.locator('.toast button', has_text='Undo').first.click(); pg.wait_for_timeout(1200)
    st = {x['name']: x['status'] for x in q(pg, ['project_detail', {'pid': seed['pj']}])['stages']}
    assert st['Project Brief'] != 'completed' and st['Reference Images'] == 'not_started', st
    assert pg.locator('.todo:not(.done)', has_text='Finish the project brief').count() == 1
    print('stage link OK')

    # finishing the stage in Projects ticks the to-do
    pg.evaluate("async (pj) => { const {api} = await import('./js/api.js'); const d = await api.rpc('project_detail', {pid: pj}); await api.save('project_stages', {id: d.stages[0].id, status: 'completed'}); }", seed['pj'])
    pg.reload(); pg.wait_for_selector('.todo-page')
    pg.locator('.todo-done-toggle').click(); pg.wait_for_selector('.todo.done:has-text("Finish the project brief")')
    print('reverse sync OK')

    # tick the payment to-do → asks date + method → invoice paid + money in Finance
    pg.locator('.todo', has_text='Collect payment from Meera').locator('.todo-check').click(); pg.wait_for_timeout(600)
    s = sheet(pg); s.locator('.chip', has_text='UPI').first.click()
    s.locator('.sheet-foot .btn.primary').click(); toast_wait(pg, 'PS-2612-006 paid; added to Finance'); pg.wait_for_timeout(800)
    md = q(pg, ['me_data', {}]); inv = [i for i in md['invoices'] if i['id'] == seed['inv']][0]
    assert inv['status'] == 'paid', inv['status']
    fin = q(pg, ['dashboard', {}])
    assert any('Meera' in (t.get('person_name') or t.get('client_name') or '') for t in fin['recent_transactions']), fin['recent_transactions']
    print('invoice payment link OK')

    # firing to-do opens the firing log prefilled
    add_todo(pg, 'Load the bisque firing', {'link_kind': 'firing', 'firing_type': 'bisque'})
    pg.locator('.todo', has_text='Load the bisque firing').locator('.todo-check').click(); pg.wait_for_timeout(900)
    s = sheet(pg); pg.screenshot(path='/tmp/todo_fire.png'); assert s.locator('.choice-row .chip.on', has_text='Bisque').count() == 1, (pg.locator('.sheet.on').count(), s.inner_text()[:300])
    s.get_by_role('button', name='Close').click(); pg.wait_for_timeout(500)

    # edit + delete with undo
    pg.locator('.todo-body', has_text='Order more stoneware clay').click(); pg.wait_for_timeout(500); s = sheet(pg)
    s.locator('.date-chip input').fill('2026-12-25'); s.locator('.date-chip input').dispatch_event('change'); pg.wait_for_timeout(200)
    assert '25/12/26' in s.locator('.date-chip').inner_text() and 'on' in s.locator('.date-chip').get_attribute('class')
    assert s.locator('.choice-row .chip.on').count() == 1, 'only the date chip is on'
    lab(s, 'Notes').fill('25 kg, from Ashok'); s.get_by_role('button', name='Save changes').click(); toast_wait(pg, 'Saved'); pg.wait_for_timeout(600)
    assert pg.locator('.todo', has_text='Order more stoneware clay').locator('.td-note', has_text='25 kg').count() == 1
    assert pg.evaluate("async () => { const {api} = await import('./js/api.js'); return (await api.rpc('todo_list')).find(t => t.title === 'Order more stoneware clay').due_on; }") == '2026-12-25'
    pg.locator('.todo-body', has_text='Order more stoneware clay').click(); pg.wait_for_timeout(500); s = sheet(pg)
    s.get_by_role('button', name='Delete to-do').click(); pg.wait_for_timeout(500)
    sheet(pg).get_by_role('button', name='Delete').click(); toast_wait(pg, 'To-do deleted'); pg.wait_for_timeout(600)
    assert pg.locator('.todo', has_text='Order more stoneware clay').count() == 0
    pg.locator('.toast', has_text='To-do deleted').locator('button', has_text='Undo').click(); pg.wait_for_timeout(1200)
    assert pg.locator('.todo', has_text='Order more stoneware clay').count() == 1
    print('edit/delete OK')

    pg.goto(BASE + '#/'); pg.wait_for_selector('.upnext .row.task, .today-todo .todo'); pg.wait_for_timeout(800)
    pg.screenshot(path='/tmp/todo_today.png')
    assert not errs, errs
    print('ALL TODO TESTS PASSED')
