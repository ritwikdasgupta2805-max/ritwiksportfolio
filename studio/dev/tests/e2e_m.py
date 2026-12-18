from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True, device_scale_factor=2).new_page()
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8787/studio/'); pg.fill('input[type=email]','owner@studio.test'); pg.fill('input[type=password]','studio123'); pg.click('button[type=submit]')
    pg.wait_for_selector('.fab'); pg.tap('.fab'); pg.wait_for_timeout(500)
    pg.locator('.quick button', has_text='Transaction').tap(); pg.wait_for_selector('.sheet.on .add-tile', timeout=8000); pg.wait_for_timeout(300)
    s=pg.locator('.sheet.on').last
    assert s.locator('.add-tile', has_text='Camera').count()==1
    s.locator('.amount-input input').fill('1200'); s.locator('.ac input').fill('Café'); pg.wait_for_timeout(300); s.locator('.ac-item').first.tap()
    s.locator('.chip', has_text='Bisque Firing').tap(); s.get_by_role('button', name='Save', exact=True).tap()
    pg.locator('.toast', has_text='₹1,200').wait_for(); pg.wait_for_timeout(800)
    pg.locator('.bottom-nav a', has_text='Finance').tap(); pg.wait_for_timeout(1200)
    if pg.locator('.tx-more:visible', has_text='more').count(): pg.locator('.tx-more:visible').tap(); pg.wait_for_timeout(800)
    assert pg.locator('.tx-card', has_text='Café Rumi').count()>=1
    w = pg.evaluate('document.documentElement.scrollWidth')
    for r in ['', 'projects', 'finance', 'inventory', 'gallery', 'clients', 'me']:
        pg.goto('http://localhost:8787/studio/#/'+r); pg.wait_for_timeout(900)
        sw = pg.evaluate('document.documentElement.scrollWidth'); assert sw<=390, (r, sw)
    pg.goto('http://localhost:8787/studio/#/projects'); pg.wait_for_timeout(900); pg.tap('.fab'); pg.wait_for_timeout(800)
    assert pg.locator('.sheet.on .sheet-head h2').inner_text()=='New project'
    pg.locator('.sheet.on .icon-btn[aria-label=Close]').tap(); pg.wait_for_timeout(600)
    assert pg.locator('.desk-only:visible').count()==0
    pg.locator('.panel.list .row').first.tap(); pg.wait_for_timeout(1200)
    assert not pg.locator('.fab').is_visible()
    print('PASS M2: + adds the page’s own item, hidden on detail pages; desktop-only buttons hidden')
    print('PASS M1: phone quick-add transaction with camera option; no horizontal scrolling on any page', errs or '')
    b.close()
