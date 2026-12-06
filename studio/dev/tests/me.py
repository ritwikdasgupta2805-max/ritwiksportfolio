import re, json
from playwright.sync_api import sync_playwright, expect
BASE='http://localhost:8787/studio/'
def sheet(pg): return pg.locator('.sheet.on').last
def lab(s, t): return s.locator('label.field').filter(has=s.page.locator('> span', has_text=re.compile('^'+re.escape(t)))).locator('input,textarea,select').first
def toast_wait(pg, t): pg.locator('.toast', has_text=t).first.wait_for(timeout=8000)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True)
    pg=ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('https://api.open-meteo.com/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]','owner@studio.test'); pg.fill('input[type=password]','studio123'); pg.click('button[type=submit]')
    pg.wait_for_selector('.bottom-nav'); assert pg.locator('.bottom-nav a').count()==6
    pg.locator('.bottom-nav a[data-path="me"]').click(); pg.wait_for_selector('.todo-page'); pg.locator('.seg-row .seg button', has_text='Kiln firings').click(); pg.wait_for_selector('.fire-sum')
    pg.screenshot(path='/tmp/me_empty.png')
    # record three firings
    for typ, cone, speed, pre, preu, hold, ft, cost in [('Bisque','Cone 4','Medium','2','hrs','15','8','1850'),('Glaze','Cone 6','Slow','90','min','20','9.5','2500'),('Glaze','Cone 6','Medium slow','','min','','8','2300')]:
        pg.get_by_role('button', name='Record a firing').click(); pg.wait_for_timeout(500); s=sheet(pg)
        lab(s,'Firing no.').fill('F'+cost[:2])
        s.locator('.choice-row .chip', has_text=typ).first.click(); s.locator('.choice-row .chip', has_text=cone).click(); s.locator('.choice-row .chip', has_text=re.compile('^'+speed+'$')).click()
        durs=s.locator('.dur')
        if pre: durs.nth(0).locator('input').fill(pre); durs.nth(0).get_by_role('tab', name=preu).click()
        if hold: durs.nth(1).locator('input').fill(hold)
        durs.nth(2).locator('input').fill(ft); durs.nth(2).get_by_role('tab', name='hrs').click()
        lab(s,'Cost (₹)').fill(cost)
        s.get_by_role('button', name='Save firing').click(); toast_wait(pg,'Firing saved'); pg.wait_for_timeout(900)
    txt=pg.locator('.fire-sum').inner_text()
    assert '3' in txt and '₹6,650' in txt, txt
    assert pg.locator('table.log tbody tr').count()==3
    print('summary:', txt.replace('\n',' | '))
    pg.screenshot(path='/tmp/me_firings.png', full_page=True)
    # scroll the log sideways: date column stays
    pg.locator('.log-wrap').evaluate('e=>e.scrollLeft=400'); pg.wait_for_timeout(200)
    pg.locator('.log-wrap').screenshot(path='/tmp/me_log_scrolled.png')
    # year view
    pg.locator('.period .seg button', has_text='Year').click(); pg.wait_for_timeout(400)
    assert 'Busiest month' in pg.locator('.fire-sum').inner_text()
    pg.locator('.period .seg button', has_text='Month').click(); pg.wait_for_timeout(300)
    # edit a firing via row tap
    pg.locator('table.log tbody tr').first.click(); pg.wait_for_timeout(500); s=sheet(pg)
    assert s.locator('h2', has_text='Edit firing').count()==1; s.get_by_role('button', name='Close').click(); pg.wait_for_timeout(400)
    print('firings OK')
    # invoices: new client
    pg.locator('.seg-row .seg button', has_text='Invoices').click(); pg.wait_for_timeout(400)
    pg.get_by_role('button', name='New invoice').click(); pg.wait_for_timeout(900); s=sheet(pg)
    num=lab(s,'Invoice no.').input_value(); print('auto number', num); assert re.match(r'PS-\d{4}-006', num), num
    lab(s,'Bill to').fill('Bharthi')
    s.locator('.inv-sec .presets .chip', has_text='Bisque, full kiln').click(); pg.wait_for_timeout(200)
    s.locator('.inv-sec .presets .chip', has_text='Glaze, full kiln, slow').click(); pg.wait_for_timeout(200)
    qty=s.locator('.li').nth(1).locator('.li-nums input').first; qty.fill('0.75')
    s.locator('.inv-sec .presets .chip', has_text='Preheat').click(); pg.wait_for_timeout(200)
    s.locator('.li').nth(2).locator('.li-nums input').first.fill('3')
    s.locator('.add-sec .chip', has_text='Open studio').click(); pg.wait_for_timeout(200)
    s.locator('.inv-sec').nth(1).locator('.presets .chip', has_text='Glazing').click(); pg.wait_for_timeout(200)
    # add then delete a line
    s.locator('.inv-sec').nth(0).get_by_role('button', name='Add line').click(); pg.wait_for_timeout(200)
    n_before=s.locator('.li').count(); s.locator('.li').nth(3).get_by_role('button', name='Remove line').click(); pg.wait_for_timeout(200)
    assert s.locator('.li').count()==n_before-1
    tot=s.locator('.inv-total').inner_text(); print('editor total', tot); assert tot=='₹ 4,675', tot
    s.get_by_role('button', name='Create invoice').click(); toast_wait(pg,'Bharthi added to Clients'); pg.wait_for_selector('.inv-status', timeout=8000)
    pg.wait_for_selector('.inv-preview canvas', timeout=15000); pg.wait_for_timeout(500)
    pg.screenshot(path='/tmp/inv_page.png', full_page=True)
    # downloads
    with pg.expect_download() as dl: pg.get_by_role('button', name='PDF').click()
    dl.value.save_as('/tmp/inv_test.pdf'); print('pdf', dl.value.suggested_filename)
    with pg.expect_download() as dl: pg.get_by_role('button', name='JPG').click()
    dl.value.save_as('/tmp/inv_test.jpg'); print('jpg', dl.value.suggested_filename)
    # sent then paid
    pg.locator('.status-track .st', has_text='Sent').click(); pg.wait_for_timeout(400); sheet(pg).get_by_role('button', name='Mark as sent').click(); toast_wait(pg,'marked as sent'); pg.wait_for_timeout(1200)
    pg.locator('.status-track .st', has_text='Payment received').click(); pg.wait_for_timeout(400); s=sheet(pg)
    s.locator('.chip', has_text='Cash').click(); s.get_by_role('button', name='Payment received').click(); toast_wait(pg,'added to Finance'); pg.wait_for_timeout(1500)
    pg.goto(BASE+'#/finance?tab=ledger'); pg.wait_for_timeout(1500)
    assert 'Invoice PS-' in pg.locator('main').inner_text(); assert '4,675' in pg.locator('main').inner_text()
    print('finance OK')
    # same-person check: Bharati ~ Bharthi
    pg.goto(BASE+'#/me?tab=invoices'); pg.wait_for_selector('.inv-top'); pg.get_by_role('button', name='New invoice').click(); pg.wait_for_timeout(900); s=sheet(pg)
    lab(s,'Bill to').fill('Bharati'); s.locator('.inv-sec .presets .chip', has_text='Preheat').click()
    s.get_by_role('button', name='Create invoice').click(); pg.wait_for_timeout(800)
    q=sheet(pg); assert q.locator('h2', has_text='Same person?').count()==1
    pg.screenshot(path='/tmp/same_person.png')
    q.get_by_role('button', name=re.compile('Yes, it’s Bharthi')).click(); pg.wait_for_timeout(1500)
    pg.goto(BASE+'#/clients'); pg.wait_for_timeout(1200)
    assert pg.locator('main').inner_text().count('Bhar')==1, 'no duplicate client'
    print('same person OK')
    pg.goto(BASE+'#/me?tab=invoices'); pg.wait_for_timeout(1200); pg.screenshot(path='/tmp/me_invoices.png')
    print('errors', errs)
