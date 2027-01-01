import base64
from playwright.sync_api import sync_playwright
imgs=[base64.b64encode(open('/home/claude/testimg/'+n,'rb').read()).decode() for n in ['mug1.jpg','vase1.jpg','tray1.jpg','planter1.jpg']]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True); pg=ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**','https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto('http://localhost:8787/studio/'); pg.fill('input[type=email]','owner@studio.test'); pg.fill('input[type=password]','studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pid=pg.evaluate("""async (imgs) => {
      const {api} = await import('./js/api.js'); const {uploadMedia} = await import('./js/images.js');
      const pj = await api.save('projects', {name: 'Permanent objects'}); await api.rpc('dev_old_stages', {pid: pj.id});
      let k=0; for (const b of imgs) { const bin = Uint8Array.from(atob(b), c => c.charCodeAt(0)); await uploadMedia(new File([bin], 'r'+k+'.jpg', {type:'image/jpeg'}), 'reference', {project_id: pj.id}, k++); }
      return pj.id; }""", imgs)
    pg.goto('http://localhost:8787/studio/#/projects/'+pid); pg.wait_for_selector('.pg-tile img'); pg.wait_for_timeout(500)
    pg.locator('.pg-tile').nth(1).click(); pg.wait_for_timeout(1500)
    assert pg.locator('.lb-th.on').count()==1 and pg.locator('.lb-th').nth(1).get_attribute('class').endswith('on')
    pass
    pg.evaluate("document.querySelector('.lb-track').scrollTo({left: 2*390})"); pg.wait_for_timeout(1200)
    assert 'on' in pg.locator('.lb-th').nth(2).get_attribute('class'), 'swiping moves the active thumb'
    pass
    pg.locator('.lb-th').nth(0).click(); pg.wait_for_timeout(1200)
    assert 'on' in pg.locator('.lb-th').nth(0).get_attribute('class')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500); assert pg.locator('.lightbox').count()==0
    print('errors', errs)
