import re
from playwright.sync_api import sync_playwright, expect

def srch(pg, text):
    """Type into the page's search: it opens from the round search button by the title."""
    box = pg.locator('.search-drop .search input, .search-row .search input').first
    if not box.is_visible():
        pg.locator('.search-btn').first.click(); pg.wait_for_timeout(250)
    box.fill(text)

exec(open('e2e.py').read().split("with sync_playwright()")[0])
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1400,'height':900}, accept_downloads=True)
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror', lambda e: errs.append(f'PAGEERROR {e}'))
    pg.on('console', lambda m: errs.append(f'console {m.type}: {m.text}') if m.type=='error' else None)
    try:
        # stranger
        pg.goto(BASE); pg.fill('input[type=email]','stranger@studio.test'); pg.fill('input[type=password]','studio123'); pg.click('button[type=submit]')
        pg.wait_for_selector('text=This login has no studio access'); ok('S1','non-member login is refused')
        pg.click('text=Log out'); pg.wait_for_selector('input[type=email]')
        pg.fill('input[type=email]','owner@studio.test'); pg.fill('input[type=password]','wrong'); pg.click('button[type=submit]')
        pg.wait_for_selector('text=That email and password don’t match'); ok('S2','wrong password message')
        login(pg)
        # ledger: edit amount, delete + undo
        pg.goto(BASE+'#/finance?tx=all'); pg.wait_for_selector('table.t tbody tr')
        pg.locator('table.t tbody tr', has_text='Walk-in visitor').click(); pg.wait_for_timeout(700); s=sheet(pg)
        s.locator('.amount-input input').fill('650'); s.get_by_role('button', name='Save changes').click(); toast_wait(pg,'₹650'); pg.wait_for_timeout(1000)
        assert pg.locator('table.t tbody tr', has_text='Walk-in visitor').locator('.tx-amt.in').inner_text()=='₹650'
        pg.locator('table.t tbody tr', has_text='Walk-in visitor').get_by_role('button', name='Delete').click(); toast_wait(pg,'Transaction deleted'); pg.wait_for_timeout(900)
        assert pg.locator('table.t tbody tr', has_text='Walk-in visitor').count()==0
        pg.locator('.toast button', has_text='Undo').click(); toast_wait(pg,'restored'); pg.wait_for_timeout(1000)
        assert pg.locator('table.t tbody tr', has_text='Walk-in visitor').count()==1
        ok('F1','edit transaction, delete with confirmation-free undo, restore')
        # CSV export
        with pg.expect_download() as dl: pg.locator('.tx-tools button', has_text='Download as CSV').first.click()
        path = dl.value.path(); txt=open(path, encoding='utf-8-sig').read(); assert txt.count('\n')==7, txt
        ok('F2','CSV export of ledger')
        # stage notes and photos, from the stage's menu
        pg.goto(BASE+'#/projects'); pg.wait_for_selector('table.t'); pg.locator('table.t tbody tr').first.click(); pg.wait_for_selector('.tl-now')
        nxt = pg.locator('.tl > li', has_text='Order Details')
        nxt.get_by_role('button', name='Options for Order Details').click(); pg.wait_for_timeout(400)
        pg.locator('.sheet.on button', has_text='Notes and photos').click(); pg.wait_for_timeout(600); s=sheet(pg)
        s.locator('textarea').fill('Client approved mood board on WhatsApp')
        with pg.expect_file_chooser() as fc: s.locator('.add-tile').first.click()
        fc.value.set_files(IMG+'vase1.jpg'); pg.wait_for_timeout(2500)
        s.get_by_role('button', name='Save', exact=True).click(); toast_wait(pg,'Saved'); pg.wait_for_timeout(1000)
        meta = pg.locator('.tl > li', has_text='Order Details').inner_text()
        assert 'Note' in meta and '1 photo' in meta, meta
        # add a stage after it, move it up, skip it, remove it
        pg.locator('.tl > li', has_text='Order Details').get_by_role('button', name='Options for Order Details').click(); pg.wait_for_timeout(400)
        pg.locator('.sheet.on button', has_text='Add a stage after').click(); pg.wait_for_timeout(500); s=sheet(pg)
        lab(s,'Name').fill('Client visit'); s.get_by_role('button', name='Add stage').click(); toast_wait(pg,'Client visit added after Order Details'); pg.wait_for_timeout(900)
        names = [n.strip() for n in pg.locator('.tl > li:not(.hidden) .tl-name, .tl-now .nc-name').all_inner_texts()]
        assert names.index('Client visit') == names.index('Order Details') + 1, names
        pg.locator('.tl > li', has_text='Client visit').get_by_role('button', name='Options for Client visit').click(); pg.wait_for_timeout(400)
        pg.locator('.sheet.on button', has_text='Move up').click(); pg.wait_for_timeout(1200)
        names = [n.strip() for n in pg.locator('.tl > li:not(.hidden) .tl-name, .tl-now .nc-name').all_inner_texts()]
        assert names.index('Client visit') + 1 == names.index('Order Details'), names
        pg.locator('.tl > li', has_text='Client visit').get_by_role('button', name='Options for Client visit').click(); pg.wait_for_timeout(400)
        pg.locator('.sheet.on button', has_text='Skip').click(); toast_wait(pg,'Client visit skipped'); pg.wait_for_timeout(900)
        assert pg.locator('.tl > li.is-skipped', has_text='Client visit').count()==1
        pg.locator('.tl > li', has_text='Client visit').get_by_role('button', name='Options for Client visit').click(); pg.wait_for_timeout(400)
        pg.locator('.sheet.on button', has_text='Remove').click(); toast_wait(pg,'Client visit removed'); pg.wait_for_timeout(900)
        assert pg.locator('.tl > li', has_text='Client visit').count()==0
        ok('P1','stage notes and photo; add, move, skip and remove a stage')
        # product edit: change cover
        pg.goto(BASE+'#/pieces?view=list'); pg.wait_for_selector('table.t'); pg.locator('table.t tbody tr', has_text='Black Small Planter').click(); pg.wait_for_selector('.prod-strip img')
        pg.get_by_role('button', name='Edit', exact=True).click(); pg.wait_for_timeout(700); s=sheet(pg)
        s.locator('.pick .star', has_text='Set cover').first.click(); pg.wait_for_timeout(800)
        if s.locator('details.more:not([open]) > summary', has_text='More details').count(): s.locator('details.more > summary', has_text='More details').click()
        lab(s,'Pieces made').fill('3'); s.get_by_role('button', name='Save changes').click(); toast_wait(pg,'Piece saved'); pg.wait_for_timeout(1000)
        assert '3 pieces' in pg.locator('.head .sub').inner_text()
        ok('I1','edit piece, change cover photo')
        # inventory: mark for sale with stock and price from the Gallery, sell some, then mark sold
        pg.goto(BASE+'#/pieces?tab=gallery&view=photos'); pg.wait_for_selector('.pin'); pg.wait_for_timeout(800)
        srch(pg, 'celadon vase'); pg.wait_for_timeout(400)
        assert pg.locator('.pin').count()==1
        pg.locator('.pin .status-pill').click(); pg.wait_for_timeout(600); s=sheet(pg)
        s.locator('.qty input').fill('5'); lab(s,'Price each (₹)').fill('2400'); s.get_by_role('button', name='Save').click(); toast_wait(pg,'for sale'); pg.wait_for_timeout(900)
        pg.goto(BASE+'#/pieces?tab=inventory'); pg.wait_for_selector('.stock-line'); pg.wait_for_timeout(500)
        assert 'Celadon bud vase' in pg.locator('table.t').inner_text()
        pg.locator('table.t tr', has_text='Celadon bud vase').get_by_role('button', name='Sell').click(); pg.wait_for_timeout(700); s=sheet(pg)
        s.locator('.qty input').fill('2'); s.locator('.ac input').fill('Gallery visitor'); s.get_by_role('button', name='Record sale of ₹4,800').click(); toast_wait(pg,'3 left'); pg.wait_for_timeout(900)
        assert pg.locator('table.t tr', has_text='Celadon bud vase').locator('td').nth(3).inner_text()=='3'
        pg.goto(BASE+'#/finance?tx=all'); pg.wait_for_selector('table.t tbody tr:has-text("2 × Celadon bud vase")', timeout=8000); assert pg.locator('table.t tbody tr', has_text='2 × Celadon bud vase').count()==1
        pg.goto(BASE+'#/pieces?tab=gallery&view=photos'); pg.wait_for_selector('.pin'); srch(pg, 'celadon vase'); pg.wait_for_timeout(400)
        pg.locator('.pin .status-pill').click(); pg.wait_for_timeout(600); sheet(pg).locator('.chip', has_text='Sold').click(); sheet(pg).get_by_role('button', name='Save').click(); toast_wait(pg,'sold'); pg.wait_for_timeout(900)
        pg.goto(BASE+'#/pieces?tab=inventory'); pg.wait_for_timeout(1200)
        assert 'Celadon bud vase' not in pg.locator('main').inner_text()
        pg.goto(BASE+'#/pieces?tab=gallery&view=photos'); pg.wait_for_selector('.pin'); assert pg.locator('.pin', has_text='Celadon bud vase').count()==1
        ok('I2','status changed from the Gallery; sale recorded from Inventory lowers stock and lands in Finance; sold pieces leave Inventory but stay in the Gallery')
        # settings: add custom service, use in transaction
        pg.goto(BASE+'#/settings'); pg.wait_for_selector('.sec-row')
        pg.locator('section', has_text='Services and income sources').locator('input[placeholder="Add new"]').fill('Kiln rental')
        pg.locator('section', has_text='Services and income sources').get_by_role('button', name='Add').click(); toast_wait(pg,'Kiln rental added')
        quick(pg,'Transaction'); s=sheet(pg); expect(s.locator('.chip', has_text='Kiln rental')).to_be_visible(); s.get_by_role('button', name='Close').click()
        ok('X1','custom service category')
        # backup
        pg.wait_for_timeout(500); pg.goto(BASE+'#/settings'); pg.wait_for_selector('text=Download backup')
        with pg.expect_download() as dl: pg.get_by_role('button', name='Download backup').click()
        import json; data=json.load(open(dl.value.path())); assert len(data['transactions'])==8 and len(data['media'])>=6
        ok('X2','backup export with every table')
        # archive client with history; still in finance
        pg.goto(BASE+'#/clients'); pg.wait_for_selector('table.t'); pg.locator('table.t tbody tr', has_text='Parul Sharma').click(); pg.wait_for_selector('.cl-stats')
        pg.get_by_role('button', name='More actions').click(); pg.wait_for_timeout(500); sheet(pg).get_by_role('button', name='Delete client').click(); pg.wait_for_timeout(600); sheet(pg).get_by_role('button', name='Delete', exact=True).click()
        pg.wait_for_url(re.compile('#/clients$')); pg.wait_for_timeout(1000)
        assert pg.locator('table.t tbody tr', has_text='Parul Sharma').count()==0
        pg.goto(BASE+'#/finance?tx=all'); pg.wait_for_selector('table.t'); assert pg.locator('table.t tbody tr', has_text='Parul Sharma').count()==1
        ok('X3','deleting a client keeps their transactions')
        # direct URL without login
        ctx3=b.new_context(); p3=ctx3.new_page(); p3.goto(BASE+'#/finance'); p3.wait_for_selector('input[type=email]'); assert p3.locator('table').count()==0
        ok('S3','direct URL without login shows the login screen only')
    except Exception:
        pg.screenshot(path='/home/claude/shots/fail2.png'); print('\n'.join(errs)); raise
    print('\n'.join(errs) or 'no browser errors')
