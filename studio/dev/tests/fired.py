# Sample stage with photos offers "See it fired, in ChatGPT": prompt about this exact piece after firing, photos shared.
import base64
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
imgs = [base64.b64encode(open('/home/claude/testimg/' + n, 'rb').read()).decode() for n in ['mug1.jpg', 'vase1.jpg']]
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx.add_init_script("""window.__shared = null; window.__copied = null; navigator.canShare = () => true;
      navigator.share = async (d) => { window.__shared = { text: d.text, files: (d.files || []).map(f => [f.name, f.type]) }; };
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } } });""")
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pid = pg.evaluate("""async (imgs) => { const {api} = await import('./js/api.js'); const {uploadMedia} = await import('./js/images.js');
      const pj = await api.save('projects', {name: 'Celadon dinner set', description: 'Pale celadon, simple forms'}); await api.rpc('dev_old_stages', {pid: pj.id});
      const d = await api.rpc('project_detail', {pid: pj.id});
      await api.save('project_stages', {id: d.stages[0].id, status: 'completed'}); await api.save('project_stages', {id: d.stages[1].id, status: 'completed'});
      await api.save('project_stages', {id: d.stages[2].id, status: 'in_progress', notes: 'Thrown cup, fluted walls, bisque done'});
      return pj.id; }""", imgs)
    pg.goto(BASE + '#/projects/' + pid); pg.wait_for_selector('.tl-now')
    assert pg.locator('.fired-btn').count() == 0, 'no button until the sample has photos'
    pg.evaluate("""async ([imgs, pid]) => { const {api} = await import('./js/api.js'); const {uploadMedia} = await import('./js/images.js');
      const d = await api.rpc('project_detail', {pid}); let k = 0;
      for (const b of imgs) { const bin = Uint8Array.from(atob(b), c => c.charCodeAt(0)); await uploadMedia(new File([bin], 's'+k+'.jpg', {type:'image/jpeg'}), 'stage', {stage_id: d.stages[2].id, project_id: pid}, k++); } }""", [imgs, pid])
    pg.reload(); pg.wait_for_selector('.tl-now .fired-btn'); pg.wait_for_timeout(400)
    pg.screenshot(path='/tmp/fired_card.png')
    pg.locator('.fired-btn').click(); pg.wait_for_selector('.sheet.on .ideas'); s = pg.locator('.sheet.on').last
    prompt = s.locator('textarea').input_value()
    for t in ['2 attached photos show samples', 'every panel uses a different glaze', 'Use every sample', 'cone 6', 'Thrown cup, fluted walls', 'Pale celadon', '2×3 grid']: assert t in prompt, t
    pg.wait_for_function("() => !document.querySelector('.sheet.on .ideas .btn.primary') || !document.querySelector('.sheet.on .btn.primary').disabled", timeout=10000)
    s.get_by_role('button', name='Copy prompt and share photos').click(); pg.wait_for_timeout(800)
    sh = pg.evaluate('window.__shared'); assert sh and len(sh['files']) == 2 and sh['text'] == pg.evaluate('window.__copied'), sh
    print('errors', errs); assert not errs
    print('FIRED TESTS PASSED')
