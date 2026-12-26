import re, sys
from playwright.sync_api import sync_playwright, expect

def srch(pg, text):
    """Type into the page's search: it opens from the round search button by the title."""
    box = pg.locator('.search-drop .search input, .search-row .search input').first
    if not box.is_visible():
        pg.locator('.search-btn').first.click(); pg.wait_for_timeout(250)
    box.fill(text)

BASE='http://localhost:8787/studio/'
IMG='/home/claude/testimg/'
ok=lambda n,msg: print(f'PASS {n}: {msg}')
def login(pg):
    pg.goto(BASE); pg.wait_for_selector('input[type=email]')
    pg.fill('input[type=email]','owner@studio.test'); pg.fill('input[type=password]','studio123'); pg.click('button[type=submit]')
    pg.wait_for_selector('.side nav')
def sheet(pg): return pg.locator('.sheet.on').last
def quick(pg, label):
    pg.goto(BASE+'#/'); pg.wait_for_selector('.new-btn'); pg.click('.new-btn'); pg.wait_for_timeout(450)
    sheet(pg).locator('.quick button').filter(has=pg.locator(f'b:text-is("{label}")')).click(); pg.wait_for_timeout(700)
def toast_wait(pg, text):
    pg.locator('.toast', has_text=text).first.wait_for(timeout=8000)
def lab(s, text): return s.locator('.field', has=s.page.locator(f'span:text-is("{text}")')).locator('input,select,textarea').first

with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1400,'height':900})
    pg=ctx.new_page()
    errs=[]
    pg.on('pageerror', lambda e: errs.append(f'PAGEERROR {e}'))
    pg.on('console', lambda m: errs.append(f'console {m.type}: {m.text}') if m.type=='error' else None)
    login(pg)
    try:
        import atexit
        atexit.register(lambda: None)

        # 1. client + autocomplete
        quick(pg,'Client'); s=sheet(pg)
        lab(s,'Name').fill('Parul Sharma'); lab(s,'Phone').fill('98765 43210'); s.locator('summary', has_text='Email, address').click(); lab(s,'Email').fill('parul@example.com')
        s.get_by_role('button', name='Add client').click(); toast_wait(pg,'Parul Sharma added')
        quick(pg,'Client'); s=sheet(pg); lab(s,'Name').fill('Café Rumi'); lab(s,'Phone').fill('+91 99000 11122'); s.get_by_role('button', name='Add client').click(); toast_wait(pg,'Café Rumi added')
        pg.wait_for_timeout(500)
        quick(pg,'Transaction'); s=sheet(pg)
        frm = s.locator('.ac input'); frm.fill('paru'); pg.wait_for_timeout(300)
        expect(s.locator('.ac-item', has_text='Parul Sharma')).to_be_visible()
        ok(1,'client created and found by autocomplete')
        s.get_by_role('button', name='Close').click(); pg.wait_for_timeout(500)

        # 2-3. project with client and stage deadlines
        quick(pg,'Project'); s=sheet(pg)
        lab(s,'Project name').fill('Café Rumi tableware')
        ci = s.locator('.ac input'); ci.fill('cafe'); pg.wait_for_timeout(300); s.locator('.ac-item', has_text='Café Rumi').first.click()
        s.get_by_role('button', name='Bulk', exact=True).click()
        s.get_by_role('button', name='Create project').click()
        pg.wait_for_url(re.compile(r'#/projects/[\w-]+$')); pg.wait_for_selector('.tl .tl-now')
        assert pg.locator('.tl > li').count()==1 and 'Ready to dispatch' in pg.locator('.tl-now .nc-name').inner_text()
        # the rest of this run uses a project with the eight stages projects had before v19
        pid = pg.url.rsplit('/',1)[1]
        pg.evaluate('''async (pid) => { const {api} = await import('./js/api.js'); await api.rpc('dev_old_stages', {pid});
          const d = await api.rpc('project_detail', {pid}); const dates = ['2026-11-25','2026-11-30','2026-12-10','2026-12-14','2026-12-22','2026-12-29','2027-01-05','2027-01-20'];
          await api.rpc('save_project', {p: {id: pid, start_date: '2026-11-20', deadline: '2027-01-20'}, stages: d.stages.map((x, i) => ({id: x.id, position: x.position, planned_date: dates[i]}))}); }''', pid)
        pg.reload(); pg.wait_for_selector('.tl .tl-now')
        assert pg.locator('.tl > li').count()==8, pg.locator('.tl > li').count()
        assert 'Project Brief' in pg.locator('.tl-now .nc-name').inner_text()
        assert 'Café Rumi' in pg.locator('.head .sub').inner_text()
        ok(2,'project created and linked to client'); ok(3,'stage deadlines saved: '+pg.locator('.tl > li').nth(4).locator('.tl-meta').first.inner_text())
        project_url = pg.url

        # 4. complete stage 1
        pg.get_by_role('button', name='Project Brief done').click(); toast_wait(pg,'Project Brief done · 1 of 8. Next: Reference Images'); pg.wait_for_timeout(900)
        assert 'Reference Images' in pg.locator('.tl-now .nc-name').inner_text()
        pg.locator('.tl-fold', has_text='1 stage done').click()
        meta = pg.locator('.tl-old').first.locator('.tl-meta').inner_text()
        assert meta.startswith('Done '), meta
        ok(4,'stage completed with timestamp and comparison: '+meta.replace('\n',' | '))

        # 5/10/11. two payments recorded against the project
        for amt, meth in [('2000','UPI'),('1500','Cash')]:
            pg.locator('button[aria-label="More actions"]').first.click(); pg.wait_for_timeout(400)
            pg.locator('.sheet.on button', has_text='Add a payment or cost').first.click(); pg.wait_for_timeout(700); s=sheet(pg)
            s.locator('.amount-input input').fill(amt); s.locator('.choice-row button', has_text=meth).first.click()
            if amt=='2000':
                with pg.expect_file_chooser() as fc: s.locator('.add-tile', has_text='Attach').click()
                fc.value.set_files(IMG+'proof.jpg')
            s.get_by_role('button', name='Save', exact=True).click(); toast_wait(pg, f'₹{int(amt):,}'); pg.wait_for_timeout(900)
        figs = pg.locator('.pj-status').inner_text()
        assert '₹3,500 received' in figs, figs
        ok(10,'two payments recorded against the project (₹2,000 UPI with proof, ₹1,500 cash)'); ok(11,'project shows ₹3,500 received')
        # quoted price → still due
        pg.evaluate("async (pid) => { const {api} = await import('./js/api.js'); await api.save('projects', {id: pid, quoted: '5400.00'}); }", pid)
        pg.reload(); pg.wait_for_selector('.pj-status')
        figs = pg.locator('.pj-status').inner_text()
        assert '₹3,500 of ₹5,400 paid' in figs and '₹1,900 due' in figs, figs
        pg.goto(BASE+'#/'); pg.wait_for_selector('.upnext')
        assert '₹1,900 from' not in pg.locator('.upnext').inner_text(), 'money owed stays off Today'
        assert pg.locator('.dp-row', has_text='Café Rumi tableware').count()==1
        pg.goto(project_url); pg.wait_for_selector('.pj-status')
        ok('Q1','quoted ₹5,400 − paid ₹3,500 = ₹1,900 still due, also in Up next')

        # 6. product with images → gallery
        quick(pg,'Piece'); s=sheet(pg)
        lab(s,'Product name').fill('Black Small Planter')
        lab(s,'Type').select_option(label='Planter')
        s.locator('.choice-row .chip', has_text='Small').click()
        lab(s,'Colour').fill('Black')
        s.locator('summary', has_text='More details').click(); lab(s,'Glaze').fill('Tenmoku matte'); lab(s,'Clay type').fill('Stoneware')
        with pg.expect_file_chooser() as fc: s.locator('.add-tile', has_text='Add photos').click()
        fc.value.set_files([IMG+'planter1.jpg', IMG+'planter2.jpg'])
        pg.wait_for_timeout(300)
        s.get_by_role('button', name='Add piece').click()
        pg.wait_for_url(re.compile(r'#/inventory/[\w-]+$'), timeout=15000); pg.wait_for_timeout(1500)
        assert pg.locator('.prod-strip img').count()==2
        # more pieces for search realism
        for name, typ, size, colour, clay, img, h in [('Morning mug','Mug',None,'White','Stoneware','mug1.jpg',None),('Celadon bud vase','Vase',None,'Celadon green','Porcelain','vase1.jpg','32'),('Indigo serving tray','Serving Tray','Large','Cobalt blue','Stoneware','tray1.jpg',None)]:
            quick(pg,'Piece'); s=sheet(pg)
            lab(s,'Product name').fill(name); lab(s,'Type').select_option(label=typ)
            if size: s.locator('.choice-row .chip', has_text=size).click()
            lab(s,'Colour').fill(colour)
            s.locator('summary', has_text='More details').click(); lab(s,'Clay type').fill(clay)
            if h: lab(s,'Height (cm)').fill(h)
            with pg.expect_file_chooser() as fc: s.locator('.add-tile', has_text='Add photos').click()
            fc.value.set_files(IMG+img)
            s.get_by_role('button', name='Add piece').click(); pg.wait_for_url(re.compile(r'#/inventory/[\w-]+$'), timeout=15000); pg.wait_for_timeout(700)
        pg.goto(BASE+'#/pieces?view=photos'); pg.wait_for_selector('.pin'); pg.wait_for_timeout(1500)
        assert pg.locator('.pin').count()==4
        assert pg.locator('.pin', has_text='Black Small Planter').locator('.pin-track figure').count()==2
        pg.locator('.pin', has_text='Black Small Planter').locator('.pin-track figure').first.click(); pg.wait_for_selector('.piece-view.on .pv-track figure'); pg.wait_for_timeout(500); pg.locator('.piece-view .pv-track figure').first.click(); pg.wait_for_selector('.lightbox'); pg.wait_for_timeout(500)
        assert pg.locator('.lightbox .lb-th').count()==2 and pg.locator('.lightbox .lb-th.on').count()==1; pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
        ok(6,'every photo shows in the feed (4 pieces, both photos of the planter, browsable in the viewer)')
        srch(pg, 'black small planter'); pg.wait_for_timeout(400)
        assert pg.locator('.pin').count()==1
        pg.screenshot(path='/home/claude/shots/gallery_search.png')

        # 7. inventory natural-language search
        pg.goto(BASE+'#/pieces?view=list'); pg.wait_for_selector('table.t'); 
        for q, expect_name, n in [('black small planter','Black Small Planter',1),('tall vase','Celadon bud vase',1),('large blue serving tray','Indigo serving tray',1),('white ceramic mugs','Morning mug',1),('stoneware',None,3)]:
            srch(pg, q); pg.wait_for_timeout(350)
            rows = pg.locator('table.t tbody tr')
            assert rows.count()==n, (q, rows.count())
            if expect_name: assert expect_name in rows.first.inner_text()
        ok(7,'natural-language inventory search (5 queries)')
        srch(pg, '')

        # 8 & 12. income service transaction linked to client
        quick(pg,'Transaction'); s=sheet(pg)
        s.locator('.amount-input input').fill('2000')
        s.locator('.ac input').fill('Parul'); pg.wait_for_timeout(300); s.locator('.ac-item', has_text='Parul Sharma').first.click()
        s.locator('.choice-row .chip', has_text='Glaze Firing').click()
        lab(s,'Description').fill('Glaze firing – ¾ kiln')
        s.get_by_role('button', name='Save', exact=True).click(); toast_wait(pg,'₹2,000'); pg.wait_for_timeout(800)
        # a new name on money received becomes a client automatically
        quick(pg,'Transaction'); s=sheet(pg)
        s.locator('.amount-input input').fill('600'); s.locator('.ac input').fill('Walk-in visitor'); s.locator('.choice-row .chip', has_text='Open Studio').click()
        s.get_by_role('button', name='Save', exact=True).click(); toast_wait(pg,'Walk-in visitor added to Clients'); pg.wait_for_timeout(600)
        # another new name, then the same name again in different case: one client, both payments
        for amt, nm in [('400','Meera K'),('50','meera k')]:
            quick(pg,'Transaction'); s=sheet(pg)
            s.locator('.amount-input input').fill(amt); s.locator('.ac input').fill(nm)
            s.get_by_role('button', name='Save', exact=True).click(); toast_wait(pg,f'₹{amt}'); pg.wait_for_timeout(600)
        pg.goto(BASE+'#/clients'); pg.wait_for_selector('table.t'); srch(pg, 'meera'); pg.wait_for_timeout(300)
        assert pg.locator('table.t tbody tr').count()==1
        pg.locator('table.t tbody tr').first.click(); pg.wait_for_selector('.cl-stats')
        assert '₹450' in pg.locator('.cl-stats').inner_text()
        pg.goto(BASE+'#/clients'); pg.wait_for_selector('table.t'); srch(pg, ''); pg.wait_for_timeout(300)
        ok('C2','new name on a payment becomes a client once; same name again links to it')
        # 9. expense
        quick(pg,'Transaction'); s=sheet(pg)
        s.get_by_role('tab', name='Money spent').click()
        s.locator('.amount-input input').fill('850.50'); s.locator('.ac input').fill('Clay supplier')
        s.locator('.choice-row .chip', has_text='Clay').first.click(); s.locator('.choice-row button', has_text='Cash').first.click()
        s.get_by_role('button', name='Save', exact=True).click(); toast_wait(pg,'₹850.50'); pg.wait_for_timeout(800)

        pg.goto(BASE+'#/clients'); pg.wait_for_selector('table.t'); pg.locator('table.t tbody tr', has_text='Parul Sharma').click()
        pg.wait_for_selector('.cl-stats'); pg.wait_for_timeout(500)
        figs = pg.locator('.cl-stats').inner_text()
        assert '₹2,000' in figs, figs
        pg.get_by_role('tab', name=re.compile('Services')).click(); pg.wait_for_timeout(400)
        assert 'Glaze Firing' in pg.locator('.panel.list').last.inner_text()
        ok(8,'income transaction shows on client profile (paid in total ₹2,000)'); ok(12,'service shows in client service history')
        pg.screenshot(path='/home/claude/shots/client_parul.png', full_page=True)

        # 13. client with project payments history
        pg.goto(BASE+'#/clients'); pg.wait_for_selector('table.t'); srch(pg, 'rumi'); pg.wait_for_timeout(300)
        assert pg.locator('table.t tbody tr').count()==1
        pg.locator('table.t tbody tr').first.click(); pg.wait_for_selector('.cl-stats')
        pg.get_by_role('tab', name=re.compile('Payments')).click(); pg.wait_for_timeout(400)
        assert pg.locator('.panel.list .row').count()==2
        ok(13,'client found by search; profile shows the 2 project payments')

        # 14. finance
        pg.goto(BASE+'#/finance'); pg.wait_for_selector('.figures'); pg.wait_for_timeout(800)
        figs = pg.locator('.figures').first.inner_text()
        assert '₹6,550' in figs and '₹850.50' in figs, figs
        pg.screenshot(path='/home/claude/shots/finance_overview.png', full_page=True)
        pg.locator('.view-pick').click(); pg.wait_for_timeout(400); sheet(pg).get_by_role('button', name='Last 12 months').click(); pg.wait_for_timeout(600)
        pg.locator('.view-pick').click(); pg.wait_for_timeout(400); sheet(pg).get_by_role('button', name='Year', exact=True).click(); pg.wait_for_timeout(600)
        assert pg.locator('.fin-head .view-pick').inner_text().strip() == 'Last 12 months' and pg.locator('.toolbar .seg').count()==0, 'picker on the title line, no second tab row'
        if pg.locator('.tx-more:visible', has_text='more').count(): pg.locator('.tx-more:visible').click(); pg.wait_for_timeout(600)
        assert pg.locator('.tx-sec table.t tbody tr').count()==7
        pg.locator('.filter-btn').click(); pg.wait_for_timeout(500); sheet(pg).locator('.chip', has_text='Money spent').click(); sheet(pg).get_by_role('button', name='Done').click(); pg.wait_for_timeout(600)
        assert pg.locator('.tx-sec table.t tbody tr').count()==1
        ok(9,'expense in finance totals (₹850.50 spent)'); ok(14,'monthly/yearly views and ledger filters work; received ₹6,550')
        pg.screenshot(path='/home/claude/shots/finance_ledger.png', full_page=True)

        # 16. persistence: reload + second device
        pg.reload(); pg.wait_for_timeout(1500)
        ctx2=b.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        pg2=ctx2.new_page(); pg2.goto(BASE); pg2.fill('input[type=email]','owner@studio.test'); pg2.fill('input[type=password]','studio123'); pg2.click('button[type=submit]')
        pg2.wait_for_selector('.bottom-nav'); pg2.goto(BASE+'#/clients'); pg2.wait_for_timeout(1200)
        assert pg2.locator('.ct-owe, .ct-row').count()==4
        ok(16,'data present after reload and on a second (phone) login')
        print('\n'.join(errs) or 'no browser errors')
        b.close()

    except Exception as ex:
        pg.screenshot(path='/home/claude/shots/fail.png'); print('\n'.join(errs)); raise
