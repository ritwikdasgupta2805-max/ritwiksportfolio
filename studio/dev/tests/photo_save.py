# The Download button in the photo viewer saves the photo you're looking at (a normal download off iPhone).
import base64, os
from playwright.sync_api import sync_playwright
JPG = base64.b64encode(open(os.path.join(os.path.dirname(__file__), 'piece.jpg'), 'rb').read()).decode()
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto('http://localhost:8787/studio/'); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pid = pg.evaluate("""async (b64) => { const {api} = await import('./js/api.js'); const {uploadMedia} = await import('./js/images.js');
      const pr = await api.save('products', {name: 'Arbor Vessel', status: 'for_sale'});
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      await uploadMedia(new File([bin], 'a.jpg', {type: 'image/jpeg'}), 'product', {product_id: pr.id}, 0); return pr.id; }""", JPG)
    pg.goto('http://localhost:8787/studio/#/inventory/' + pid); pg.wait_for_selector('.prod-main-img img'); pg.wait_for_timeout(600)
    pg.locator('.prod-main-img').click(); pg.wait_for_selector('.lb-save'); pg.wait_for_timeout(1200)
    with pg.expect_download() as dl: pg.locator('.lb-save').click()
    d = dl.value; print('saved as', d.suggested_filename, os.path.getsize(d.path()))
    assert d.suggested_filename.startswith('Arbor Vessel') and os.path.getsize(d.path()) > 1000
    pg.screenshot(path='/tmp/lb_save.png')
    assert not errs, errs
    print('PHOTO SAVE TESTS PASSED')
