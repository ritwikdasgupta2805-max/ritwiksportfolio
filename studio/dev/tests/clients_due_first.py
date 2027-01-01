# Clients who owe money are listed first (largest first), then everyone else by name.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pg.evaluate("""async () => { const {api} = await import('./js/api.js');
      for (const n of ['Aarti', 'Bela', 'Zoya', 'Yash']) await api.save('clients', {name: n});
      const l = await api.rpc('lookups'); const id = (n) => l.clients.find(c => c.name === n).id;
      await api.save('invoices', {number: 'PS-2612-001', bill_name: 'Zoya', client_id: id('Zoya'), issued_on: '2026-12-01', sections: [{type: 'firings', title: 'Firings', items: [{description: 'Glaze firing – full kiln', qty: 1, rate: 2300}]}]});
      await api.save('invoices', {number: 'PS-2612-002', bill_name: 'Yash', client_id: id('Yash'), issued_on: '2026-12-02', sections: [{type: 'firings', title: 'Firings', items: [{description: 'Bisque firing – full kiln', qty: 1, rate: 1850}]}]}); }""")
    pg.goto(BASE + '#/clients'); pg.wait_for_timeout(1200)
    # phones: whoever owes comes first (largest amount on top) as rose cards, then everyone else A to Z
    names = pg.locator('.ct-owe .ct-owe-name, .ct-row .ct-name').all_inner_texts()[:4]
    assert names == ['Zoya', 'Yash', 'Aarti', 'Bela'], names
    assert pg.locator('.ct-owe').count() == 2 and '₹4,150' in pg.locator('.ct-head').first.inner_text()
    assert pg.locator('.ct-av, .avatar').count() == 0 or pg.locator('.only-mob .ct-av').count() == 0, 'no initials circles on phones'
    assert not errs, errs
    print('clients due first OK')
