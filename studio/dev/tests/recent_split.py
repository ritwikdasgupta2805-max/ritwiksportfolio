# Today's Recent shows a split invoice payment as one amount, not one of its parts.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    num = pg.evaluate("""async () => { const {api} = await import('./js/api.js');
      const today = (await api.rpc('dashboard')).today;
      const c = await api.save('clients', {name: 'Yash'});
      const iv = await api.save('invoices', {number: 'PS-2612-011', bill_name: 'Yash', client_id: c.id, issued_on: today, sections: [
        {type: 'glazing', title: 'Glazing by studio', items: [{description: 'Glazing by studio', qty: 1, rate: 450}]},
        {type: 'firings', title: 'Firings', items: [{description: 'Glaze firing – full kiln', qty: 0.25, rate: 1450}]},
        {type: 'glaze', title: 'Glaze usage', items: [{description: 'Glaze usage', qty: 1, rate: 270}]}]});
      await api.rpc('invoice_payment', {iid: iv.id, amount: 1082.5, on_date: today, pay_method: 'upi'});
      return iv.number; }""")
    pg.reload(); pg.wait_for_selector('.grid2', state='attached'); pg.wait_for_timeout(500)
    sec = pg.locator('section', has=pg.locator('h2', has_text='Recent'))
    txt = sec.locator('.row').first.inner_text()
    assert '₹1,082.50' in txt and 'Invoice PS-2612-011' in txt, txt
    sec.locator('.row').first.click(); pg.wait_for_timeout(800)
    assert 'tx=all' in pg.url, pg.url
    assert not errs, errs
    print('recent split OK')
