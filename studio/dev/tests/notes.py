# Me → Notes: write a note with photos, see it in the grid, edit, pin, delete with undo.
import re
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
def sheet(pg): return pg.locator('.sheet.on').last
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pg.goto(BASE + '#/me?tab=notes'); pg.wait_for_selector('.notes-zero')
    tabs = [x.strip() for x in pg.locator('.seg-row .seg button').all_inner_texts()]
    assert tabs == ['To do', 'Ideas', 'Kiln firings', 'Saved'], tabs
    # a photo note
    pg.locator('.fab').click(); pg.wait_for_timeout(600); s = sheet(pg)
    s.get_by_label('Title', exact=True).fill('Celadon test tiles')
    s.get_by_label('Idea', exact=True).fill('Iron wash under celadon.\\nFired cone 6, slow cool.')
    with pg.expect_file_chooser() as fc: s.locator('.add-tile').first.click()
    fc.value.set_files(['/tmp/n0.jpg', '/tmp/n1.jpg'])
    pg.wait_for_timeout(400)
    s.get_by_role('button', name='Add idea').click(); pg.wait_for_selector('.note-card.has-photo', timeout=20000); pg.wait_for_timeout(800)
    # a text note, pinned
    pg.locator('.fab').click(); pg.wait_for_timeout(600); s = sheet(pg)
    s.get_by_label('Idea', exact=True).fill('Order 25 kg sandalwood clay before Friday')
    s.get_by_role('button', name='Pin idea').click()
    s.get_by_role('button', name='Add idea').click(); pg.wait_for_timeout(1500)
    cards = pg.locator('.note-card')
    assert cards.count() == 2, cards.count()
    assert 'Order 25 kg' in cards.first.inner_text(), 'pinned note first'
    assert pg.locator('.note-card.has-photo .nc-more').inner_text() == '+1'
    pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/notes.png')
    # an empty note is not saved
    pg.locator('.fab').click(); pg.wait_for_timeout(600); sheet(pg).get_by_role('button', name='Add idea').click(); pg.wait_for_timeout(800)
    assert pg.locator('.note-card').count() == 2
    # edit
    pg.locator('.note-card', has_text='Celadon').click(); pg.wait_for_timeout(700); s = sheet(pg)
    assert s.locator('.pick img').count() == 2
    s.get_by_label('Title', exact=True).fill('Celadon test tiles, round 2'); s.get_by_role('button', name='Save').click(); pg.wait_for_timeout(1500)
    assert pg.locator('.note-card', has_text='round 2').count() == 1
    # delete with undo
    pg.locator('.note-card', has_text='round 2').click(); pg.wait_for_timeout(700)
    sheet(pg).get_by_role('button', name='Delete idea').click(); pg.wait_for_timeout(400); sheet(pg).get_by_role('button', name='Delete').click()
    pg.locator('.toast', has_text='Idea deleted').first.wait_for(timeout=8000); pg.wait_for_timeout(1200)
    assert pg.locator('.note-card').count() == 1
    pg.locator('.toast button', has_text='Undo').click(); pg.wait_for_timeout(1500)
    assert pg.locator('.note-card').count() == 2
    assert not errs, errs
    print('notes OK')
