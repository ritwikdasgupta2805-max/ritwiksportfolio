import re, json
from playwright.sync_api import sync_playwright, expect
BASE='http://localhost:8787/studio/'
def sheet(pg): return pg.locator('.sheet.on').last
def lab(s, t): return s.locator('.field').filter(has=s.page.locator('> span', has_text=re.compile('^'+re.escape(t)))).locator('input,textarea,select').first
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
    for typ, cone, speed, pre, preu, hold, ft, cost in [('Bisque','Cone 04','Medium','2','hrs','15','8','1850'),('Glaze','Cone 06','Slow','90','min','20','9.5','2500'),('Glaze','Cone 06','Medium slow','','min','','8','2300')]:
        pg.locator('.fab').click(); pg.wait_for_timeout(500); s=sheet(pg)
        lab(s,'Firing no.').fill('F'+cost[:2])
        s.locator('.choice-row .chip', has_text=typ).first.click(); s.locator('.choice-row .chip', has_text=cone).click(); s.locator('.choice-row .chip', has_text=re.compile('^'+speed+'$')).click()
        def setdur(i, minutes):
            s.locator('.dur-btn').nth(i).click(); pg.wait_for_timeout(500); w=sheet(pg)
            for j, v in enumerate([minutes // 60, minutes % 60]):
                lst=w.locator('.wheel-list').nth(j)
                lst.evaluate('(e, v) => { const it=[...e.querySelectorAll(".wheel-item")].findIndex(x => +x.dataset.v === v); e.scrollTop = it * 44; }', v)
            pg.wait_for_timeout(300); w.get_by_role('button', name='Done').click(); pg.wait_for_timeout(450)
        if pre: setdur(0, int(float(pre)*60) if preu=='hrs' else int(pre))
        if hold: setdur(1, int(hold))
        setdur(2, int(float(ft)*60))
        lab(s,'Cost of firing (₹)').fill(cost)
        s.get_by_role('button', name='Save firing').click(); toast_wait(pg,'Firing saved'); pg.wait_for_timeout(900)
    import subprocess
    got=subprocess.run(['psql','-h','/tmp','-p','54322','-U','postgres','-d','studio_test','-Atc',"select string_agg(concat_ws('/',preheat_min,hold_min,firing_min), ' ' order by created_at) from firings"],capture_output=True,text=True).stdout.strip()
    assert got=='120/15/480 90/20/570 480', got
    txt=pg.locator('.fire-sum').inner_text()
    assert '3' in txt and '₹6,650' in txt, txt
    assert pg.locator('table.log tbody tr').count()==3
    print('summary:', txt.replace('\n',' | '))
    pg.screenshot(path='/tmp/me_firings.png', full_page=True)
    # scroll the log sideways: date column stays
    pg.locator('.log-wrap').evaluate('e=>e.scrollLeft=400'); pg.wait_for_timeout(200)
    pg.locator('.log-wrap').screenshot(path='/tmp/me_log_scrolled.png')
    # year view
    pg.locator('.period .view-pick').click(); pg.wait_for_timeout(400); pg.locator('.sheet.on').last.get_by_role('button', name='Whole year').click(); pg.wait_for_timeout(500)
    assert 'Busiest month' in pg.locator('.fire-sum').inner_text()
    pg.locator('.period .view-pick').click(); pg.wait_for_timeout(400); pg.locator('.sheet.on').last.get_by_role('button', name='One month').click(); pg.wait_for_timeout(400)
    # edit a firing via row tap
    pg.locator('table.log tbody tr').first.click(); pg.wait_for_timeout(500); s=sheet(pg)
    assert s.locator('h2', has_text='Edit firing').count()==1; s.get_by_role('button', name='Close').click(); pg.wait_for_timeout(400)
    print('firings OK')
    # invoices: new client
    pg.goto(BASE+'#/finance?view=invoices'); pg.wait_for_selector('.me-invoices'); pg.wait_for_timeout(300); pg.locator('.fab').click(); pg.wait_for_timeout(900); s=sheet(pg)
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
    # glazing by studio and clay are services of their own, with quick-add pills
    s.locator('.add-sec .chip', has_text='Glazing by studio').click(); pg.wait_for_timeout(200)
    s.locator('.inv-sec').nth(2).locator('.presets .chip', has_text='Glazing by studio').click(); pg.wait_for_timeout(200)
    s.locator('.add-sec .chip', has_text='Clay purchase').click(); pg.wait_for_timeout(200)
    clay=s.locator('.inv-sec').nth(3); assert clay.locator('.presets .chip', has_text='White clay').count()==1 and clay.locator('.presets .chip', has_text='Sandalwood clay').count()==1
    clay.locator('.presets .chip', has_text='White clay').click(); pg.wait_for_timeout(200)
    clay.locator('.li').first.locator('.li-nums input').first.fill('2')
    assert s.locator('.inv-sec').nth(0).locator('.presets .chip', has_text='Glazing by studio').count()==0
    tot=s.locator('.inv-total').inner_text(); assert tot=='₹ 4,880', tot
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
    pg.goto(BASE+'#/finance?tx=all'); pg.wait_for_timeout(1500)
    assert 'PS-' in pg.locator('main').inner_text()
    # the payment is split by what was billed: firings, open studio, glazing, clay
    rows = pg.evaluate('''async () => { const {api} = await import('./js/api.js'); const r = await api.rpc('transaction_list', {include_deleted: false});
      return (Array.isArray(r) ? r : (r.transactions || r.rows || [])).filter(t => (t.description||'').startsWith('Invoice PS-')).map(t => [t.category_name, +t.amount]); }''')
    print('split', rows)
    got = {}; [got.__setitem__(c, got.get(c, 0) + a) for c, a in rows]
    assert abs(sum(got.values()) - 4880) < 0.01, got
    assert abs(got.get('Bisque Firing', 0) - 1850) < .01 and abs(got.get('Glaze Firing', 0) - 2175) < .01, got
    assert abs(got.get('Open Studio', 0) - 650) < .01 and abs(got.get('Glazing', 0) - 75) < .01 and abs(got.get('Clay sale', 0) - 130) < .01, got
    print('finance OK')
    # same-person check: Bharati ~ Bharthi
    pg.goto(BASE+'#/finance?view=invoices'); pg.wait_for_selector('.me-invoices'); pg.wait_for_timeout(300); pg.locator('.fab').click(); pg.wait_for_timeout(900); s=sheet(pg)
    lab(s,'Bill to').fill('Bha'); pg.wait_for_timeout(300); assert s.locator('.ac-item', has_text='Bharthi').is_visible(), 'bill to suggests clients'
    lab(s,'Bill to').fill('Bharati'); s.locator('.inv-sec .presets .chip', has_text='Preheat').click()
    s.get_by_role('button', name='Create invoice').click(); pg.wait_for_timeout(800)
    q=sheet(pg); assert q.locator('h2', has_text='Same person?').count()==1
    pg.screenshot(path='/tmp/same_person.png')
    q.get_by_role('button', name=re.compile('Yes, it’s Bharthi')).click(); pg.wait_for_timeout(1500)
    pg.goto(BASE+'#/clients'); pg.wait_for_timeout(1200)
    assert pg.locator('main').inner_text().count('Bhar')==1, 'no duplicate client'
    print('same person OK')
    pg.goto(BASE+'#/finance?view=invoices'); pg.wait_for_selector('.inv-card'); pg.wait_for_timeout(600); pg.screenshot(path='/tmp/me_invoices.png')
    print('errors', errs)
    # invoice log
    assert pg.locator('.inv-card').count() == 2
    assert pg.locator('.me-invoices .cl-head').count() == 0, 'one list, no Paid/Unpaid sections'
    dues = pg.locator('.inv-card .inv-c-amt').evaluate_all("els => els.map(e => e.classList.contains('paid'))")
    assert dues == sorted(dues), f'unpaid invoices rank above paid ones: {dues}'
    # delete everything that can be added, from its edit form
    def delete_from_form(btn, confirm_title, toast_txt):
        s = sheet(pg); s.get_by_role('button', name=btn).click(); pg.wait_for_timeout(500)
        c = sheet(pg); assert c.locator('h2', has_text=confirm_title).count() == 1, c.inner_text()[:200]
        c.get_by_role('button', name='Delete').click(); toast_wait(pg, toast_txt); pg.wait_for_timeout(900)
    # invoice: open from the log, Edit, delete
    pg.locator('.inv-card').last.click(); pg.wait_for_selector('.inv-status'); pg.wait_for_timeout(600)
    pg.get_by_role('button', name='More actions').click(); pg.wait_for_timeout(400); pg.locator('.sheet.on').last.get_by_role('button', name='Edit invoice').click(); pg.wait_for_timeout(900)
    delete_from_form('Delete invoice', 'Delete PS-', 'deleted'); pg.wait_for_timeout(800)
    assert 'view=invoices' in pg.url, pg.url
    pg.wait_for_selector('.inv-card'); assert pg.locator('.inv-card').count() == 1
    # firing
    pg.goto(BASE+'#/me?tab=firings'); pg.wait_for_selector('.fire-sum'); pg.wait_for_timeout(500)
    pg.locator('table.log tbody tr').first.click(); pg.wait_for_timeout(500)
    delete_from_form('Delete firing', 'Delete this firing?', 'Firing deleted'); assert pg.locator('table.log tbody tr').count() == 2
    # project: create, edit, delete
    pg.evaluate("async () => { const {api} = await import('./js/api.js'); const p = await api.save('projects', {name: 'Delete me project'}); location.hash = '#/projects/' + p.id; }")
    pg.wait_for_selector('h1:has-text("Delete me project")'); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='More actions').first.click(); pg.wait_for_timeout(400); pg.locator('.sheet.on').last.get_by_role('button', name='Edit project').click(); pg.wait_for_timeout(700)
    delete_from_form('Delete project', 'Delete Delete me project?', 'Project deleted'); pg.wait_for_timeout(600)
    assert pg.url.endswith('#/projects'), pg.url; assert 'Delete me project' not in pg.locator('main').inner_text()
    # client: from the page menu
    pg.goto(BASE + '#/clients'); pg.wait_for_timeout(1000); pg.locator('main .ct-row, main .ct-owe, main a.row', has_text='Bharthi').first.click(); pg.wait_for_timeout(1000)
    pg.get_by_role('button', name='More actions').first.click(); pg.wait_for_timeout(400); pg.locator('.sheet.on').last.get_by_role('button', name='Delete client').click(); pg.wait_for_timeout(500)
    sheet(pg).get_by_role('button', name='Delete').click(); toast_wait(pg, 'Bharthi deleted'); pg.wait_for_timeout(900)
    assert pg.url.endswith('#/clients'); assert 'Bharthi' not in pg.locator('main').inner_text()
    print('deletes OK')
    print('errors', errs); assert not errs
