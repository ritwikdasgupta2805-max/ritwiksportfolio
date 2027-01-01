# Sample photos become Commission pieces in the Gallery (not Inventory), linked both ways; delivery offers the same.
import base64
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
imgs = [base64.b64encode(open('/home/claude/testimg/' + n, 'rb').read()).decode() for n in ['mug1.jpg', 'vase1.jpg', 'tray1.jpg']]
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pid = pg.evaluate("""async (imgs) => { const {api} = await import('./js/api.js'); const {uploadMedia} = await import('./js/images.js');
      const pj = await api.save('projects', {name: 'Permanent objects'}); await api.rpc('dev_old_stages', {pid: pj.id}); const d = await api.rpc('project_detail', {pid: pj.id});
      for (const s of d.stages.slice(0, 2)) await api.save('project_stages', {id: s.id, status: 'completed'});
      await api.save('project_stages', {id: d.stages[2].id, status: 'in_progress'});
      let k = 0; for (const b of imgs) { const bin = Uint8Array.from(atob(b), c => c.charCodeAt(0)); await uploadMedia(new File([bin], 's'+k+'.jpg', {type:'image/jpeg'}), 'stage', {stage_id: d.stages[2].id, project_id: pj.id}, k++); }
      return pj.id; }""", imgs)
    pg.goto(BASE + '#/projects/' + pid); pg.wait_for_selector('.tl-now .gal-btn')
    pg.locator('.tl-now .gal-btn').click(); pg.wait_for_selector('.sheet.on .tg-grid'); s = pg.locator('.sheet.on').last
    assert s.locator('.tg-tile.on').count() == 3 and 'Add 3 pieces' in s.locator('.btn.primary').inner_text()
    s.locator('.tg-tile').nth(2).click(); assert 'Add 2 pieces' in s.locator('.btn.primary').inner_text()
    pg.wait_for_timeout(300); pg.screenshot(path='/tmp/tg_sheet.png')
    s.locator('.btn.primary').click(); pg.wait_for_timeout(1800)
    print('toasts:', pg.locator('.toast').all_inner_texts(), 'errs', errs)
    assert pg.locator('.toast', has_text='2 pieces added to the Gallery').count() >= 1
    assert pg.locator('section', has_text='In the Gallery').locator('.pg-tile').count() == 2
    # opening again: the two added are marked and unticked
    pg.locator('.tl-now .gal-btn').click(); pg.wait_for_selector('.sheet.on .tg-grid'); s = pg.locator('.sheet.on').last
    assert s.locator('.tg-in').count() == 2 and s.locator('.tg-tile.on').count() == 1
    pg.keyboard.press('Escape'); pg.wait_for_timeout(600)
    # the piece links back to the project; Gallery has it, Inventory doesn't
    pg.locator('section', has_text='In the Gallery').locator('.pg-tile').first.click(); pg.wait_for_url('**/inventory/**'); pg.wait_for_selector('h1:has-text("sample")')
    print('piece header:', pg.locator('.head').first.inner_text().replace('\n', ' | '))
    assert 'Permanent objects – sample 1' in pg.locator('h1').inner_text() and 'For Permanent objects' in pg.locator('.head .sub').inner_text()
    pg.screenshot(path='/tmp/tg_piece.png')
    print('errors', errs); assert not errs
    print('TO GALLERY TESTS PASSED')
