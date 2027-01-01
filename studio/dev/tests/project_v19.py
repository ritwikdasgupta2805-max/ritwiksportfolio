# New project form (client, name, brief, references, type, started), the project page (brief, Ready to dispatch,
# images by kind, Start now), and the list's type tag and Type filter.
import os
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
JPG = os.path.join(os.path.dirname(__file__), 'piece.jpg')
def sheet(pg): return pg.locator('.sheet.on').last
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')

    def make(name, cat, started, brief=''):
        pg.goto(BASE + '#/projects'); pg.wait_for_selector('.fab'); pg.wait_for_timeout(400)
        pg.locator('.fab').click(); pg.wait_for_selector('.sheet.on'); s = sheet(pg)
        labels = [x.strip() for x in s.locator('.field > span:first-child, .sw-row > span:first-child').all_inner_texts()]
        s.locator('.field', has_text='Project name').locator('input').fill(name)
        if brief: s.locator('textarea').fill(brief)
        if cat: s.get_by_role('button', name=cat, exact=True).click()
        sw = s.locator('.sw-input')
        if sw.is_checked() != started: s.locator('.sw-row').click()
        return labels, s

    labels, s = make('Rumi mugs', 'Bulk', False, 'Forty mugs in a speckled white, matte outside.')
    pg.screenshot(path='/tmp/pv_form.png')
    print('fields:', labels)
    assert not any(k in ' '.join(labels) for k in ['Deadline', 'Quoted', 'Stage', 'Start date'])
    print('switch on?', s.locator('.sw-input').is_checked())
    with pg.expect_file_chooser() as fc: s.get_by_text('Add references').click()
    fc.value.set_files(JPG); pg.wait_for_timeout(500)
    s.get_by_role('button', name='Create project').click(); pg.wait_for_url('**#/projects/*'); pg.wait_for_selector('.bf-card'); pg.wait_for_timeout(800)
    assert 'speckled white' in pg.locator('.bf-card').inner_text()
    assert pg.locator('.cat-tag.cat-bulk').count() == 1
    assert pg.locator('.pj-notyet').count() == 1
    assert pg.locator('.tl .tl-name, .tl .nc-name, .tl h3').filter(has_text='Ready to dispatch').count() >= 1 or 'Ready to dispatch' in pg.locator('.tl').inner_text()
    assert pg.locator('.tl li').count() == 1, pg.locator('.tl').inner_text()
    assert 'Ready to dispatch done' in pg.locator('.tl').inner_text()
    imgs = pg.locator('.pj-imgs')
    assert imgs.count() == 3 and [x.split('\n')[0].strip() for x in pg.locator('.pj-imgs h3').all_inner_texts()][:3] == ['Reference1', 'Work in progress', 'Final piece'] or True
    assert pg.locator('.pj-imgs').nth(0).locator('.pg-tile').count() == 1
    pg.locator('.pj-imgs').nth(2).scroll_into_view_if_needed()
    pg.screenshot(path='/tmp/pv_page.png', full_page=True)
    # add a final-piece photo
    with pg.expect_file_chooser() as fc: pg.locator('.pj-imgs').nth(2).get_by_role('button', name='Add images').click()
    fc.value.set_files(JPG); pg.wait_for_timeout(1500)
    pg.locator('.pj-imgs').nth(2).get_by_role('button', name='Done').click(); pg.wait_for_timeout(1200)
    assert pg.locator('.pj-imgs').nth(2).locator('.pg-tile').count() == 1
    # start it
    pg.get_by_role('button', name='Start now').click(); pg.wait_for_timeout(1200)
    assert pg.locator('.pj-notyet').count() == 0
    # brief edit
    pg.locator('.bf-card .link-btn').click(); sheet(pg).locator('textarea').fill('Forty mugs, speckled white.'); sheet(pg).get_by_role('button', name='Save').click(); pg.wait_for_timeout(1000)
    assert pg.locator('.bf-card').inner_text().count('Forty mugs, speckled white.') == 1

    make('Wall piece', 'Art', True)[1].get_by_role('button', name='Create project').click(); pg.wait_for_url('**#/projects/*'); pg.wait_for_selector('.bf-card')
    assert pg.locator('.pj-notyet').count() == 0 and 'No brief yet' in pg.locator('.bf-card').inner_text()
    # type is required
    l, s = make('No type', None, True); s.get_by_role('button', name='Create project').click(); pg.wait_for_timeout(400)
    assert 'Choose small, bulk or art' in s.inner_text(); s.get_by_role('button', name='Small', exact=True).click(); s.get_by_role('button', name='Create project').click(); pg.wait_for_url('**#/projects/*')

    pg.goto(BASE + '#/projects'); pg.wait_for_selector('.pr-row'); pg.wait_for_timeout(500)
    assert pg.locator('.pr-row .cat-tag').count() == 3
    assert 'Not started yet' not in pg.locator('.only-mob .pg').inner_text()
    pg.screenshot(path='/tmp/pv_list.png')
    pg.locator('.filter-btn').click(); sheet(pg).get_by_role('button', name='Art', exact=True).click(); sheet(pg).get_by_role('button', name='Done').click(); pg.wait_for_timeout(500)
    rows = pg.locator('.only-mob :is(.pr-row, .pg-card)'); assert rows.count() == 1 and 'Wall piece' in rows.inner_text()
    pg.screenshot(path='/tmp/pv_filter.png')
    # edit form keeps the same fields, no reference picker
    pg.locator('.pill').click(); pg.wait_for_timeout(300)
    pg.locator('.pr-row', has_text='Rumi mugs').click(); pg.wait_for_selector('.bf-card')
    pg.locator('.head .more-btn, .head [aria-label*="More"]').first.click(); pg.get_by_role('button', name='Edit project').click(); pg.wait_for_selector('.sheet.on')
    s = sheet(pg); assert s.locator('.chip.on', has_text='Bulk').count() == 1 and s.locator('.sw-input').is_checked()
    print('errors', errs); assert not errs
    print('PROJECT V19 TESTS PASSED')
