# Client prices on a piece (form and piece page), and final-piece photos on a project going to the Gallery
# with the client's agreed price.
import base64, os
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
JPG = base64.b64encode(open(os.path.join(os.path.dirname(__file__), 'piece.jpg'), 'rb').read()).decode()
def sheet(pg): return pg.locator('.sheet.on').last
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    ids = pg.evaluate("""async () => { const {api} = await import('./js/api.js');
      const a = await api.save('clients', {name: 'Abhay Sharma'}); const n = await api.save('clients', {name: 'Natalia'});
      const pr = await api.save('products', {name: 'Vortex bowl', status: 'for_sale'});
      const pj = await api.save('projects', {name: 'Solit cafe', client_id: a.id, category: 'bulk'});
      await api.save('project_order_items', {project_id: pj.id, piece: '13 cups', quantity: 1, unit_price: 5850});
      return {a: a.id, n: n.id, pr: pr.id, pj: pj.id}; }""")
    pg.reload(); pg.wait_for_selector('.grid2', state='attached')
    # 1. two client prices on a piece, from the form
    pg.goto(BASE + '#/inventory/' + ids['pr']); pg.wait_for_selector('.prod-main-img'); pg.wait_for_timeout(500)
    pg.evaluate("async (pid) => { const {api} = await import('./js/api.js'); const d = await api.rpc('product_detail', {pid}); const m = await import('./js/forms/product.js'); m.openProductForm(d); }", ids['pr'])
    pg.wait_for_selector('.sheet.on .cp-add'); s = sheet(pg)
    for cid, price in [(ids['a'], '1200'), (ids['n'], '1350')]:
        s.locator('.cp-add').click(); row = s.locator('.cp-row').last
        row.locator('select').select_option(cid); row.locator('input').fill(price)
    s.locator('.cp').screenshot(path='/tmp/cp_form.png')
    s.get_by_role('button', name='Save changes').click(); pg.wait_for_timeout(1500)
    t = pg.locator('main').inner_text(); print([l for l in t.split('\n') if 'Abhay' in l or 'Natalia' in l or '₹1,' in l][:6])
    assert 'Client prices' in t and '₹1,200' in t and '₹1,350' in t
    # remove one
    pg.evaluate("async (pid) => { const {api} = await import('./js/api.js'); const d = await api.rpc('product_detail', {pid}); const m = await import('./js/forms/product.js'); m.openProductForm(d); }", ids['pr'])
    pg.wait_for_selector('.sheet.on .cp-row'); s = sheet(pg); assert s.locator('.cp-row').count() == 2
    s.locator('.cp-row').nth(1).locator('.icon-btn').click(); s.get_by_role('button', name='Save changes').click(); pg.wait_for_timeout(1500)
    t = pg.locator('main').inner_text(); assert '₹1,200' in t and '₹1,350' not in t
    # 2. a final-piece photo on the project goes to the Gallery with the client's price
    pg.evaluate("""async ([pid, b64]) => { const {uploadMedia} = await import('./js/images.js'); const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      await uploadMedia(new File([bin], 'f.jpg', {type: 'image/jpeg'}), 'final', {project_id: pid}, 0); }""", [ids['pj'], JPG])
    g = pg.evaluate("async (pj) => { const {api} = await import('./js/api.js'); const l = await api.rpc('product_list'); const x = l.find(p => p.project_id === pj); if (!x) return null; const d = await api.rpc('product_detail', {pid: x.id}); return {name: x.name, status: x.status, photos: d.media.length, prices: d.client_prices}; }", ids['pj'])
    print(g); assert g and g['status'] == 'commission' and g['photos'] == 1 and g['prices'][0]['client_name'] == 'Abhay Sharma' and float(g['prices'][0]['price']) == 5850
    # the order total changes → the Gallery price follows
    pg.evaluate("async (pj) => { const {api} = await import('./js/api.js'); await api.save('project_order_items', {project_id: pj, piece: '2 plates', quantity: 1, unit_price: 1300}); }", ids['pj'])
    g2 = pg.evaluate("async (pj) => { const {api} = await import('./js/api.js'); const l = await api.rpc('product_list'); const x = l.find(p => p.project_id === pj); return (await api.rpc('product_detail', {pid: x.id})).client_prices[0].price; }", ids['pj'])
    assert float(g2) == 7150, g2
    # it shows in the Gallery
    pg.goto(BASE + '#/pieces?tab=gallery'); pg.wait_for_timeout(2000)
    assert 'Solit cafe' in pg.locator('main').inner_text()
    pg.goto(BASE + '#/projects/' + ids['pj']); pg.wait_for_selector('.pj-imgs-hint')
    # 3. a website piece: client prices on its review sheet, saved when it's added to Inventory
    wid = pg.evaluate("async () => { const {api} = await import('./js/api.js'); return null; }")
    import subprocess
    subprocess.run(['psql', '-h', '/tmp', '-p', '54322', '-U', 'postgres', '-d', 'studio_test', '-qc',
      "insert into website_pieces(slug,url,name,product_type,price,availability) values ('akan','https://x/akan','Akan Platter','Plates & Platters',1550,'in_stock')"], check=True)
    pg.evaluate("async () => { const {api} = await import('./js/api.js'); api.forgetReads(); }")
    pg.evaluate("async () => { const {loadWebsite, openReview} = await import('./js/website.js'); const l = await loadWebsite(); openReview(l.find(w => w.name === 'Akan Platter')); }")
    pg.wait_for_selector('.sheet.on .cp-add'); s = sheet(pg)
    s.locator('.cp-add').click(); s.locator('.cp-row select').select_option(ids['n']); s.locator('.cp-row input').fill('1400')
    s.get_by_role('button', name='Add to Inventory').click(); pg.wait_for_timeout(1800)
    cp = pg.evaluate("async () => { const {api} = await import('./js/api.js'); const l = await api.rpc('product_list'); const x = l.find(p => p.name === 'Akan Platter'); return (await api.rpc('product_detail', {pid: x.id})).client_prices; }")
    print(cp); assert cp and cp[0]['client_name'] == 'Natalia' and float(cp[0]['price']) == 1400
    assert not errs, errs
    print('CLIENT PRICES TESTS PASSED')
