# "Ideas in ChatGPT": the prompt is built from the project, copied, and shared with the reference photos.
import base64
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
IMG = '/home/claude/testimg/'
imgs = [base64.b64encode(open(IMG + n, 'rb').read()).decode() for n in ['mug1.jpg', 'vase1.jpg', 'tray1.jpg']]
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx.add_init_script("""
      window.__shared = null; window.__copied = null;
      navigator.canShare = (d) => true;
      navigator.share = async (d) => { window.__shared = { text: d.text, files: (d.files || []).map(f => [f.name, f.type, f.size]) }; };
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } } });
    """)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]')
    pg.wait_for_selector('.grid2', state='attached')
    pid = pg.evaluate("""async (imgs) => {
      const {api} = await import('./js/api.js'); const {uploadMedia} = await import('./js/images.js');
      const pj = await api.save('projects', {name: 'Celadon dinner set', description: 'Six place settings for a café, pale celadon, simple forms', expected_order: '6 plates, 6 bowls, 6 cups'}); await api.rpc('dev_old_stages', {pid: pj.id});
      let k = 0;
      for (const b of imgs) { const bin = Uint8Array.from(atob(b), c => c.charCodeAt(0)); await uploadMedia(new File([bin], 'r'+k+'.jpg', {type:'image/jpeg'}), 'reference', {project_id: pj.id}, k++); }
      return pj.id;
    }""", imgs)
    pg.goto(BASE + '#/projects/' + pid); pg.wait_for_selector('.tl-now')
    pg.get_by_role('button', name='Ideas in ChatGPT').click(); pg.wait_for_selector('.sheet.on .ideas')
    s = pg.locator('.sheet.on').last
    assert s.locator('.ideas-refs img').count() == 3
    prompt = s.locator('textarea').input_value()
    for t in ['Celadon dinner set', 'Six place settings', '6 plates, 6 bowls, 6 cups', '2×3 grid', 'cone 6', "3 reference images"]: assert t in prompt, t
    btn = s.get_by_role('button', name='Copy prompt and share photos')
    btn.wait_for(); pg.wait_for_function("() => !document.querySelector('.sheet.on .ideas') || !document.querySelector('.sheet.on .btn.primary').disabled", timeout=10000)
    pass
    s.locator('textarea').fill(prompt + '\nKeep it under ₹800 a piece.')
    btn.click(); pg.wait_for_timeout(800)
    shared = pg.evaluate('window.__shared'); copied = pg.evaluate('window.__copied')
    assert shared and len(shared['files']) == 3 and all(f[1] == 'image/jpeg' and f[2] > 1000 for f in shared['files']), shared
    assert copied.endswith('Keep it under ₹800 a piece.') and shared['text'] == copied, 'edited prompt copied and shared'
    assert pg.locator('.sheet.on .ideas').count() == 0, 'sheet closes after sharing'
    print('errors', errs); assert not errs
    print('IDEAS TESTS PASSED')
