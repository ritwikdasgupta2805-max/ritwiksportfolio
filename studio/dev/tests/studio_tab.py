# Pieces → Studio: upload studio photos, see project work-in-progress photos appear by themselves,
# open the viewer (with Download), filter, and remove a studio photo.
import subprocess
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
PSQL = ['psql', '-h', '/tmp', '-p', '54322', '-U', 'postgres', '-d', 'studio_test', '-tAc']
def sql(q): return subprocess.run(PSQL + [q], capture_output=True, text=True, check=True).stdout.strip()
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pg.goto(BASE + '#/pieces?tab=studio'); pg.wait_for_selector('.st-zero')
    tabs = [x.strip() for x in pg.locator('.pieces-tabs .seg button').all_inner_texts()]
    assert tabs == ['Gallery', 'Inventory', 'Studio'], tabs
    pg.screenshot(path='/tmp/studio_zero.png')
    # upload two photos with the +
    with pg.expect_file_chooser() as fc: pg.locator('.fab').click()
    fc.value.set_files(['/tmp/n0.jpg', '/tmp/n1.jpg'])
    pg.wait_for_selector('.st-tile .st-ph img', timeout=20000); pg.wait_for_timeout(1200)
    assert pg.locator('.st-tile:not(.busy)').count() == 2, pg.locator('.st-tile').count()
    # a project with a work-in-progress photo and a stage photo shows up by itself
    path, thumb = sql("select path || '|' || thumb_path from media where kind = 'studio' limit 1").split('|')
    pid = sql("insert into projects (name) values ('Teal mugs for Café Rumi') returning id").splitlines()[0]
    sid = sql(f"insert into project_stages (project_id, name, position) values ('{pid}', 'Trimming', 50) returning id").splitlines()[0]
    sql(f"insert into media (kind, path, thumb_path, mime, width, height, project_id) values ('wip', '{path}', '{thumb}', 'image/jpeg', 800, 1000, '{pid}')")
    sql(f"insert into media (kind, path, thumb_path, mime, width, height, project_id, stage_id) values ('stage', '{path}', '{thumb}', 'image/jpeg', 800, 600, '{pid}', '{sid}')")
    sql(f"insert into media (kind, path, thumb_path, mime, width, height, project_id) values ('final', '{path}', '{thumb}', 'image/jpeg', 800, 600, '{pid}')")
    pg.evaluate("Object.keys(localStorage).filter((k) => k.startsWith('studio.reads')).forEach((k) => localStorage.removeItem(k))")
    pg.reload(); pg.wait_for_function("document.querySelectorAll('.st-tile').length === 4", timeout=15000); pg.wait_for_timeout(1200)
    assert pg.locator('.st-tile').count() == 4, pg.locator('.st-tile').count()   # 2 studio + wip + stage (not the final piece)
    assert pg.locator('.st-tile figcaption').count() == 0, 'photos only, no names under them'
    pg.screenshot(path='/tmp/studio_grid.png')
    # filter
    pg.locator('.chips-seg button', has_text='From projects').click(); pg.wait_for_timeout(300)
    assert pg.locator('.st-tile').count() == 2
    pg.locator('.chips-seg button', has_text='All').click(); pg.wait_for_timeout(300)
    # viewer with a download button
    pg.locator('.st-ph').first.click(); pg.wait_for_selector('.lightbox')
    assert pg.locator('.lightbox .lb-save').is_visible()
    pg.wait_for_timeout(800); pg.screenshot(path='/tmp/studio_viewer.png')
    assert pg.locator('.lb-hcount').inner_text() == '1 of 4'
    pg.get_by_role('button', name='Close').last.click(); pg.wait_for_timeout(500)
    # remove a studio photo
    pg.get_by_role('button', name='Edit').click(); pg.wait_for_timeout(200)
    assert pg.locator('.st-x').count() == 2, 'only studio photos can be removed here'
    pg.locator('.st-x').first.click(); pg.wait_for_timeout(1500)
    assert pg.locator('.st-tile').count() == 3, pg.locator('.st-tile').count()
    assert sql("select count(*) from media where kind = 'studio'") == '1'
    # Gallery and Inventory still work, and their + adds a piece
    pg.locator('.pieces-tabs .seg button', has_text='Gallery').click(); pg.wait_for_timeout(800)
    pg.locator('.fab').click(); pg.wait_for_timeout(700)
    assert pg.locator('.sheet.on').count() == 1, 'the + on Gallery opens the new piece form'
    print('errors', errs); assert not errs
    print('studio tab OK')
