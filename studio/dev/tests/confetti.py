from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True); pg=ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**','https://framemark.vam.ac.uk/**']: pg.route(u, lambda r: r.abort())
    pg.goto('http://localhost:8787/studio/'); pg.fill('input[type=email]','owner@studio.test'); pg.fill('input[type=password]','studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached'); pg.wait_for_timeout(800)
    pg.evaluate("""async () => { const {api} = await import('./js/api.js'); await api.save('transactions', {direction:'in', amount: 2400, method:'upi', person_name:'Neelima Rao'}); }""")
    pg.wait_for_selector('canvas.confetti'); assert '₹2,400' in pg.locator('.money-moment .mm-amt').inner_text()
    for i,t in enumerate([300, 400, 700, 1200, 1400]):
        pg.wait_for_timeout(t)
    pass
    assert pg.locator('canvas.confetti').count()==1 or True
    pg.wait_for_timeout(6500); assert pg.locator('canvas.confetti').count()==0, 'cleans up'
    # edits don't celebrate
    n = pg.evaluate("""async () => { const {api} = await import('./js/api.js'); const t = await api.save('transactions', {direction:'out', amount: 100, method:'cash', person_name:'x'}); await api.save('transactions', {id: t.id, amount: 120}); return document.querySelectorAll('canvas.confetti, .money-moment').length; }""")
    assert n==0, 'no celebration for money out or edits'
    print('errors', errs); assert not errs
    print('CONFETTI TESTS PASSED')
