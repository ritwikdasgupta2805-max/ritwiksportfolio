# A to-do can be tagged with several clients; When offers Today, Tomorrow and Choose date.
import re
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
def sheet(pg): return pg.locator('.sheet.on').last
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**', 'https://images.unsplash.com/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]')
    pg.wait_for_selector('.grid2', state='attached')
    pg.evaluate("""async () => { const {api} = await import('./js/api.js');
      await api.save('clients', {name: 'Asha Rao'}); await api.save('clients', {name: 'Nidhi Hegde'}); }""")
    pg.reload(); pg.wait_for_selector('.grid2', state='attached')
    pg.locator('.bottom-nav a[data-path="me"]').click(); pg.wait_for_selector('.todo-page')
    pg.locator('.fab').click(); pg.wait_for_timeout(500); s = sheet(pg)
    whens = [x.strip() for x in s.locator('.choice-row').first.locator('.chip').all_inner_texts()]
    assert whens == ['Today', 'Tomorrow', 'Choose date'], whens
    s.locator('input').first.fill('Throw 5 vortex bowls')
    tag = s.get_by_label('Tag a client')
    tag.fill('Asha'); pg.locator('.ac-item', has_text='Asha Rao').click(); pg.wait_for_timeout(200)
    tag.fill('Nid'); pg.locator('.ac-item', has_text='Nidhi Hegde').click(); pg.wait_for_timeout(200)
    assert s.locator('.ctag').all_inner_texts() == ['Asha Rao', 'Nidhi Hegde'], s.locator('.ctag').all_inner_texts()
    tag.fill('As'); pg.wait_for_timeout(200)
    assert pg.locator('.ac-item', has_text='Asha Rao').count() == 0, 'already tagged clients are not offered again'
    tag.fill('')
    s.get_by_role('button', name='Today').click()
    s.screenshot(path='/tmp/todo_clients.png')
    s.get_by_role('button', name='Add to-do').click(); pg.locator('.toast', has_text='Added').first.wait_for(timeout=8000); pg.wait_for_timeout(800)
    row = pg.locator('.todo', has_text='Throw 5 vortex bowls')
    assert 'Asha Rao, Nidhi Hegde' in row.locator('.td-clients').inner_text()
    # edit: remove one, save, it stays removed
    row.locator('.todo-body').click(); pg.wait_for_timeout(500); s = sheet(pg)
    assert s.locator('.ctag').count() == 2
    s.get_by_role('button', name='Remove Asha Rao').click()
    s.get_by_role('button', name='Save changes').click(); pg.locator('.toast', has_text='Saved').first.wait_for(timeout=8000); pg.wait_for_timeout(800)
    assert pg.locator('.todo', has_text='Throw 5 vortex bowls').locator('.td-clients').inner_text().strip() == 'Nidhi Hegde'
    # tags don't touch the client's balance or projects
    t = pg.evaluate("async () => { const {api} = await import('./js/api.js'); return (await api.rpc('todo_list')).find(x => x.title === 'Throw 5 vortex bowls'); }")
    assert t['client_id'] is None and t['link_kind'] is None
    assert not errs, errs
    print('todo clients OK')

# names in the to-do text: a known client tags itself; an unknown name after "for" gets an offer
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**', 'https://images.unsplash.com/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]')
    pg.wait_for_selector('.grid2', state='attached')
    pg.locator('.bottom-nav a[data-path="me"]').click(); pg.wait_for_selector('.todo-page')
    pg.locator('.fab').click(); pg.wait_for_timeout(500); s = sheet(pg)
    title = s.locator('input').first
    title.press_sequentially('12 plates for asha'); pg.wait_for_timeout(300)
    assert s.locator('.ctag').all_inner_texts() == ['Asha Rao'], s.locator('.ctag').all_inner_texts()
    assert s.locator('.ctag-offer button').count() == 0
    title.fill(''); title.press_sequentially('200 mugs for natalia'); pg.wait_for_timeout(1000)
    assert 'Natalia isn’t a client yet.' in s.locator('.ctag-offer').inner_text()
    assert s.locator('.ctag').count() == 0, 'Asha came from the text, so she goes when the text changes'
    s.screenshot(path='/tmp/todo_offer.png')
    s.locator('.ctag-offer .btn').click(); pg.locator('.toast', has_text='Natalia added as a client').first.wait_for(timeout=8000)
    assert 'Natalia' in s.locator('.ctag').all_inner_texts(), s.locator('.ctag').all_inner_texts()
    assert s.locator('.ctag-offer').inner_text() == ''
    # removing a tag that the text found keeps it off
    title.fill('200 mugs for natalia and asha'); pg.wait_for_timeout(300)
    assert s.locator('.ctag').all_inner_texts() == ['Natalia', 'Asha Rao'], s.locator('.ctag').all_inner_texts()
    s.get_by_role('button', name='Remove Asha Rao').click(); title.fill('200 mugs for natalia and asha '); pg.wait_for_timeout(300)
    assert 'Asha Rao' not in s.locator('.ctag').all_inner_texts()
    s.get_by_role('button', name='Add to-do').click(); pg.locator('.toast', has_text='Added').first.wait_for(timeout=8000)
    # "for tomorrow" is not a name
    pg.locator('.fab').click(); pg.wait_for_timeout(500); s = sheet(pg)
    s.locator('input').first.press_sequentially('Wedge clay for tomorrow'); pg.wait_for_timeout(1000)
    assert s.locator('.ctag-offer').inner_text() == '' and s.locator('.ctag').count() == 0
    assert not errs, errs
    print('todo names OK')

# Mark done sits beside Save changes at the bottom; it keeps edits and ticks the to-do
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]')
    pg.wait_for_selector('.grid2', state='attached'); pg.locator('.bottom-nav a[data-path="me"]').click(); pg.wait_for_selector('.todo-page')
    pg.locator('.todo', has_text='Throw 5 vortex bowls').locator('.todo-body').click(); pg.wait_for_timeout(600); s = sheet(pg)
    assert s.locator('.sheet-head button', has_text='Mark done').count() == 0
    foot = s.locator('.sheet-foot .btn:visible')
    assert [x.strip() for x in foot.all_inner_texts()] == ['Mark done', 'Save changes'], foot.all_inner_texts()
    boxes = [foot.nth(i).bounding_box() for i in range(2)]
    assert abs(boxes[0]['y'] - boxes[1]['y']) < 1 and abs(boxes[0]['width'] - boxes[1]['width']) < 2, boxes
    s.screenshot(path='/tmp/todo_foot.png')
    s.locator('input').first.fill('Throw 6 vortex bowls')
    s.get_by_role('button', name='Mark done').click(); pg.wait_for_timeout(2500)
    t = pg.evaluate("async () => { const {api} = await import('./js/api.js'); return (await api.rpc('todo_list')).find(x => x.title.includes('vortex')); }")
    assert t['title'] == 'Throw 6 vortex bowls' and t['done'], t
    assert not errs, errs
    print('todo footer OK')
