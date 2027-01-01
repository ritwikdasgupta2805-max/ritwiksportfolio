# Money spent never offers to add the payee as a client; a typed name stays a plain name.
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pg.evaluate("async () => { const m = await import('./js/forms/transaction.js'); m.openTransactionForm({direction: 'out'}); }"); pg.wait_for_timeout(700)
    s = pg.locator('.sheet.on').last
    s.get_by_role('button', name='Money spent').click() if s.get_by_role('button', name='Money spent').count() else None
    who = s.locator('input[placeholder="Type a name"]').first
    who.fill('Razorpay'); pg.wait_for_timeout(300)
    assert pg.locator('.ac-item.new').count() == 0, 'no offer to add a client'
    who.press('Enter'); pg.wait_for_timeout(300)
    assert who.input_value() == 'Razorpay'
    s.locator('input[inputmode="decimal"]').first.fill('52')
    s.locator('button[type=submit], .sheet-foot .btn.primary').last.click(); pg.wait_for_timeout(1500)
    cl = pg.evaluate("async () => { const {api} = await import('./js/api.js'); return (await api.rpc('lookups')).clients.map(c => c.name); }")
    assert 'Razorpay' not in cl, cl
    tx = pg.evaluate("async () => { const {api} = await import('./js/api.js'); return (await api.rpc('transaction_list', {include_deleted: false})).map(t => [t.person_name, t.client_id]); }")
    assert ['Razorpay', None] in tx, tx
    assert not errs, errs
    print('payee not client OK')
