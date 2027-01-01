import base64
from playwright.sync_api import sync_playwright
imgs=[base64.b64encode(open('/home/claude/testimg/'+n,'rb').read()).decode() for n in ['mug1.jpg','vase1.jpg','tray1.jpg']]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True); pg=ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**','https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto('http://localhost:8787/studio/'); pg.fill('input[type=email]','owner@studio.test'); pg.fill('input[type=password]','studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pid=pg.evaluate("""async (imgs) => {
      const {api} = await import('./js/api.js'); const {uploadMedia} = await import('./js/images.js');
      const pj = await api.save('projects', {name: 'Mugs for Café Rumi', description: 'Forty stoneware mugs for the new café. Earthy, carved texture like the references, a pale inside glaze, comfortable handle for a big hand. They want the logo stamped on the base and delivery before the opening on 20 January.', expected_order: '40 mugs, 300 ml'}); await api.rpc('dev_old_stages', {pid: pj.id});
      const d = await api.rpc('project_detail', {pid: pj.id});
      await api.save('project_stages', {id: d.stages[0].id, notes: 'Owner loved the fluted one. No glossy outside.'});
      let k=0; for (const b of imgs) { const bin = Uint8Array.from(atob(b), c => c.charCodeAt(0)); await uploadMedia(new File([bin], 'b'+k+'.jpg', {type:'image/jpeg'}), 'stage', {stage_id: d.stages[0].id, project_id: pj.id}, k++); }
      return pj.id; }""", imgs)
    pg.goto('http://localhost:8787/studio/#/projects/'+pid); pg.wait_for_selector('.tl-now')
    assert pg.locator('.bf-card').count()==1 and pg.locator('.bf-photos img').count()==0, 'brief stage photos stay in its own card while it is the current stage'
    pg.get_by_role('button', name='Project Brief done').click(); pg.wait_for_timeout(1500)
    assert pg.locator('.bf-photos img').count()==3
    t=pg.locator('.bf-card').inner_text(); assert 'Forty stoneware mugs' in t and 'fluted' in t, t
    pass
    assert pg.locator('.bf-more').count() == 0 and 'No glossy outside' in pg.locator('.bf-card').inner_text(), 'the whole brief always shows'
    print('errors', errs); print('BRIEF OK')
