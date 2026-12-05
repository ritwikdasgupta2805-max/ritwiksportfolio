import re, sys
from playwright.sync_api import sync_playwright, expect
BASE='http://localhost:8787/studio/'
import os; IMG=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'img/')
ok=lambda n,msg: print(f'PASS {n}: {msg}')
def login(pg):
    pg.goto(BASE); pg.wait_for_selector('input[type=email]')
    pg.fill('input[type=email]','owner@studio.test'); pg.fill('input[type=password]','studio123'); pg.click('button[type=submit]')
    pg.wait_for_selector('.side nav')
def sheet(pg): return pg.locator('.sheet.on').last
def quick(pg, label):
    pg.goto(BASE+'#/'); pg.wait_for_selector('.shortcuts'); pg.click('.shortcut:has-text("More")'); pg.wait_for_timeout(450)
    sheet(pg).locator('.quick button').filter(has=pg.locator(f'b:text-is("{label}")')).click(); pg.wait_for_timeout(700)
def toast_wait(pg, text):
    pg.locator('.toast', has_text=text).first.wait_for(timeout=8000)
def lab(s, text): return s.locator('label.field', has=s.page.locator(f'span:text-is("{text}")')).locator('input,select,textarea').first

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
        s.locator('label.field:has(span:text-is("Deadline")) input').fill('2027-01-20')
        s.locator('summary', has_text='More details').click()
        s.locator('label.field:has(span:text-is("Start date")) input').fill('2026-11-20')
        s.locator('summary', has_text='Stage deadlines').click()
        s.get_by_role('button', name='Plan for me').click(); pg.wait_for_timeout(200)
        s.locator('label.field:has(span:text-is("1. Project Brief")) input').fill('2026-11-25')
        s.get_by_role('button', name='Create project').click()
        pg.wait_for_url(re.compile(r'#/projects/[\w-]+$')); pg.wait_for_selector('.stage-list .stage')
        assert pg.locator('.stage').count()==8
        assert 'Café Rumi' in pg.locator('.head .sub').inner_text()
        ok(2,'project created and linked to client'); ok(3,'stage deadlines saved: '+pg.locator('.stage').nth(4).locator('.meta').inner_text())
        project_url = pg.url

        # 4. complete stage 1
        pg.locator('.stage').first.locator('.dot').click(); toast_wait(pg,'Project Brief completed'); pg.wait_for_timeout(900)
        meta = pg.locator('.stage').first.locator('.meta').inner_text()
        assert 'Completed' in meta and ('late' in meta or 'early' in meta or 'On time' in meta), meta
        ok(4,'stage completed with timestamp and comparison: '+meta.replace('\n',' | '))

        # 5. order details with multiple products
        pg.get_by_role('button', name='Add order details').click(); pg.wait_for_timeout(700); s=sheet(pg)
        s.locator('summary', has_text='More details').last.click(); lab(s,'Order name').fill('12 ceramic mugs')
        cards = s.locator('.item-card')
        cards.nth(0).locator('.top input').first.fill('Mug')
        cards.nth(0).locator('label.field:has(span:text-is("Size")) input').fill('Small')
        cards.nth(0).locator('.qty input').fill('4')
        cards.nth(0).locator('label.field:has(span:text-is("Price per piece (₹)")) input').fill('400')
        s.get_by_role('button', name='Duplicate for another size').first.click(); pg.wait_for_timeout(200)
        s.locator('.item-card').nth(1).locator('label.field:has(span:text-is("Size")) input').fill('Medium')
        s.locator('.item-card').nth(1).locator('label.field:has(span:text-is("Price per piece (₹)")) input').fill('450')
        s.get_by_role('button', name='Duplicate for another size').nth(1).click(); pg.wait_for_timeout(200)
        s.locator('.item-card').nth(2).locator('label.field:has(span:text-is("Size")) input').fill('Large')
        s.locator('.item-card').nth(2).locator('label.field:has(span:text-is("Price per piece (₹)")) input').fill('500')
        pg.wait_for_timeout(200)
        total = lab(s,'Order value (₹)').input_value()
        assert total=='5400', total
        s.get_by_role('button', name='Create order').click(); toast_wait(pg,'created'); pg.wait_for_timeout(1200)
        txt = pg.locator('.order-block').first.inner_text()
        assert '4×' in txt and 'Small' in txt and 'Large' in txt, txt
        ok(5,'order with 3 product lines (4 small, 4 medium, 4 large), total ₹5,400 auto-summed')

        # 10-11. two payments against the order
        for amt, meth in [('2000','UPI'),('1500','Cash')]:
            pg.locator('.order-block').first.get_by_role('button', name='Record payment').click(); pg.wait_for_timeout(700); s=sheet(pg)
            s.locator('.amount-input input').fill(amt); s.locator('.choice-row button', has_text=meth).first.click()
            if amt=='2000':
                with pg.expect_file_chooser() as fc: s.locator('.add-tile', has_text='Attach').click()
                fc.value.set_files(IMG+'proof.jpg')
            s.get_by_role('button', name='Save', exact=True).click(); toast_wait(pg, f'₹{int(amt):,}'.replace(',', ',')); pg.wait_for_timeout(900)
        blk = pg.locator('.order-block').first.inner_text()
        assert '₹1,900 due' in blk, blk
        ok(10,'two payments recorded against one order'); ok(11,'outstanding = ₹5,400 − ₹2,000 − ₹1,500 = ₹1,900')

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
        pg.goto(BASE+'#/pieces?view=photos'); pg.wait_for_selector('.exhibit'); pg.wait_for_timeout(1500)
        assert pg.locator('.exhibit').count()==4
        assert pg.locator('.exhibit', has_text='Black Small Planter').locator('.ex-more figure').count()==1
        pg.locator('.exhibit', has_text='Black Small Planter').locator('.ex-main').click(); pg.wait_for_selector('.lightbox'); pg.wait_for_timeout(500)
        assert '1 of 2' in pg.locator('.lightbox').inner_text(); pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
        ok(6,'every photo shows in the exhibition (4 pieces, both photos of the planter, browsable in the viewer)')
        pg.locator('.search input').fill('black small planter'); pg.wait_for_timeout(400)
        assert pg.locator('.exhibit').count()==1
        pg.screenshot(path='/tmp/gallery_search.png')

        # 7. inventory natural-language search
        pg.goto(BASE+'#/pieces?view=list'); pg.wait_for_selector('table.t'); 
        for q, expect_name, n in [('black small planter','Black Small Planter',1),('tall vase','Celadon bud vase',1),('large blue serving tray','Indigo serving tray',1),('white ceramic mugs','Morning mug',1),('stoneware',None,3)]:
            pg.locator('.search input').fill(q); pg.wait_for_timeout(350)
            rows = pg.locator('table.t tbody tr')
            assert rows.count()==n, (q, rows.count())
            if expect_name: assert expect_name in rows.first.inner_text()
        ok(7,'natural-language inventory search (5 queries)')
        pg.locator('.search input').fill('')

        # 8 & 12. income service transaction linked to client
        quick(pg,'Transaction'); s=sheet(pg)
        s.locator('.amount-input input').fill('2000')
        s.locator('.ac input').fill('Parul'); pg.wait_for_timeout(300); s.locator('.ac-item', has_text='Parul Sharma').first.click()
        s.locator('.choice-row .chip', has_text='Glaze Firing').click()
        s.locator('summary', has_text='More details').click(); lab(s,'Description').fill('Glaze firing – ¾ kiln')
        s.get_by_role('button', name='Save', exact=True).click(); toast_wait(pg,'₹2,000'); pg.wait_for_timeout(800)
        # free-text person (not a client)
        quick(pg,'Transaction'); s=sheet(pg)
        s.locator('.amount-input input').fill('600'); s.locator('.ac input').fill('Walk-in visitor'); s.locator('.choice-row .chip', has_text='Open Studio').click()
        s.get_by_role('button', name='Save', exact=True).click(); toast_wait(pg,'₹600'); pg.wait_for_timeout(600)
        # 9. expense
        quick(pg,'Transaction'); s=sheet(pg)
        s.get_by_role('tab', name='Money sent').click()
        s.locator('.amount-input input').fill('850.50'); s.locator('.ac input').fill('Clay supplier')
        s.locator('.choice-row .chip', has_text='Clay').first.click(); s.locator('.choice-row button', has_text='Cash').first.click()
        s.get_by_role('button', name='Save', exact=True).click(); toast_wait(pg,'₹850.50'); pg.wait_for_timeout(800)

        pg.goto(BASE+'#/clients'); pg.wait_for_selector('table.t'); pg.locator('table.t tbody tr', has_text='Parul Sharma').click()
        pg.wait_for_selector('.figures'); pg.wait_for_timeout(500)
        figs = pg.locator('.figures').inner_text()
        assert '₹2,000' in figs, figs
        pg.get_by_role('tab', name=re.compile('Services')).click(); pg.wait_for_timeout(400)
        assert 'Glaze Firing' in pg.locator('.panel.list').last.inner_text()
        ok(8,'income transaction shows on client profile (paid in total ₹2,000)'); ok(12,'service shows in client service history')
        pg.screenshot(path='/tmp/client_parul.png', full_page=True)

        # 13. client with order + payments history
        pg.goto(BASE+'#/clients'); pg.wait_for_selector('table.t'); pg.locator('.search input').fill('OR-0001'); pg.wait_for_timeout(300)
        assert pg.locator('table.t tbody tr').count()==1
        pg.locator('table.t tbody tr').first.click(); pg.wait_for_selector('.order-block')
        assert '₹1,900 due' in pg.locator('.order-block').inner_text()
        pg.get_by_role('tab', name=re.compile('Payments')).click(); pg.wait_for_timeout(400)
        assert pg.locator('.panel.list .row').count()==2
        ok(13,'client found by order ID; profile shows order, balance and 2 payments')

        # 14. finance
        pg.goto(BASE+'#/finance'); pg.wait_for_selector('.figures'); pg.wait_for_timeout(800)
        figs = pg.locator('.figures').first.inner_text()
        assert '₹6,100' in figs and '₹850.50' in figs and '₹1,900' in figs, figs
        pg.screenshot(path='/tmp/finance_overview.png', full_page=True)
        pg.get_by_role('tab', name='Yearly').click(); pg.wait_for_timeout(500)
        pg.get_by_role('tab', name='Ledger').click(); pg.wait_for_timeout(600)
        assert pg.locator('table.t tbody tr').count()==5
        pg.locator('.filter-btn').click(); pg.wait_for_timeout(500); sheet(pg).locator('.chip', has_text='Money sent').click(); sheet(pg).get_by_role('button', name='Done').click(); pg.wait_for_timeout(600)
        assert pg.locator('table.t tbody tr').count()==1
        ok(9,'expense in finance totals (₹850.50 spent)'); ok(14,'monthly/yearly views and ledger filters work; received ₹6,100')
        pg.screenshot(path='/tmp/finance_ledger.png', full_page=True)

        # 16. persistence: reload + second device
        pg.reload(); pg.wait_for_timeout(1500)
        ctx2=b.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        pg2=ctx2.new_page(); pg2.goto(BASE); pg2.fill('input[type=email]','owner@studio.test'); pg2.fill('input[type=password]','studio123'); pg2.click('button[type=submit]')
        pg2.wait_for_selector('.bottom-nav'); pg2.goto(BASE+'#/clients'); pg2.wait_for_timeout(1200)
        assert pg2.locator('.panel.list.only-mob .row').count()==2
        ok(16,'data present after reload and on a second (phone) login')
        print('\n'.join(errs) or 'no browser errors')
        b.close()

    except Exception as ex:
        pg.screenshot(path='/tmp/fail.png'); print('\n'.join(errs)); raise
