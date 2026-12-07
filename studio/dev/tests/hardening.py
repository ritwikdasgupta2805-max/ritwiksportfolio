# v7 hardening: invoice part payments and reversals in the UI, drafts that survive a reload,
# and the "database update needed" screen. Run on a fresh DB (dev/reset-db.sh) with the dev server up.
import re, subprocess
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
PSQL = ['psql', '-h', '/tmp', '-p', '54322', '-U', 'postgres', '-d', 'studio_test', '-Atc']
def sql(q): return subprocess.run(PSQL + [q], capture_output=True, text=True, check=True).stdout.strip()
def sheet(pg): return pg.locator('.sheet.on').last
def lab(s, t): return s.locator('.field').filter(has=s.page.locator('> span', has_text=re.compile('^' + re.escape(t)))).locator('input,textarea,select').first
def toast_wait(pg, t): pg.locator('.toast', has_text=t).first.wait_for(timeout=8000)

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for u in ['https://api.open-meteo.com/**', 'https://framemark.vam.ac.uk/**', 'https://images.unsplash.com/**']: pg.route(u, lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]')
    pg.wait_for_selector('.fab')

    # ---- 1. new invoice: the database hands out the number
    pg.goto(BASE + '#/me?tab=invoices'); pg.wait_for_timeout(1200); pg.locator('.fab').click(); pg.wait_for_timeout(900); s = sheet(pg)
    assert lab(s, 'Invoice no').input_value() == 'PS-2612-006', lab(s, 'Invoice no').input_value()
    lab(s, 'Bill to').fill('Meera K')
    s.locator('.inv-sec .presets .chip', has_text='Glaze, full kiln').filter(has_not_text='slow').first.click(); pg.wait_for_timeout(200)
    assert '2,300' in s.locator('.li-amt').first.inner_text(), s.locator('.li-amt').first.inner_text()
    s.get_by_role('button', name='Create invoice').click(); pg.wait_for_timeout(900)
    if pg.locator('.sheet.on', has_text='Same person').count(): sheet(pg).get_by_role('button', name=re.compile('new client', re.I)).first.click()
    toast_wait(pg, 'Created PS-2612-006'); pg.wait_for_selector('.inv-status')
    print('number from database OK')

    # ---- 2. part payment, then the balance
    pg.get_by_role('button', name='Record payment').click(); pg.wait_for_timeout(600); s = sheet(pg)
    lab(s, 'Amount').fill('1000'); s.locator('.chip', has_text='Cash').first.click()
    s.get_by_role('button', name='Payment received').click(); toast_wait(pg, '₹1,000 received. ₹1,300 still due'); pg.wait_for_timeout(900)
    assert 'Part paid' in sql("select status from invoices") or sql("select status from invoices") == 'part_paid'
    money = pg.locator('.inv-money').inner_text(); assert '₹1,000' in money and '₹1,300' in money, money
    pg.get_by_role('button', name='Record another payment').click(); pg.wait_for_timeout(600); s = sheet(pg)
    lab(s, 'Amount').fill('5000'); s.get_by_role('button', name='Payment received').click(); pg.wait_for_timeout(300)
    assert 'Only ₹1,300 is due' in s.inner_text(), 'overpayment blocked in the form'
    lab(s, 'Amount').fill('1300'); s.get_by_role('button', name='Payment received').click(); toast_wait(pg, 'Paid in full'); pg.wait_for_timeout(900)
    assert sql("select status from invoices") == 'paid'
    print('part payments OK')

    # ---- 3. back to Sent: payments reversed, not deleted; Finance shows both
    pg.locator('.status-track .st', has_text='Sent').click(); pg.wait_for_timeout(500)
    sheet(pg).get_by_role('button', name='Mark as sent').click(); toast_wait(pg, 'Payments reversed'); pg.wait_for_timeout(900)
    assert sql("select status from invoices") == 'sent'
    assert sql("select count(*) from transactions where deleted_at is not null") == '0', 'nothing deleted'
    assert sql("select count(*) from transactions where reverses_id is not null") == '2'
    assert sql("select sum(amount) from transactions") == '0.00'
    pg.goto(BASE + '#/finance'); pg.wait_for_timeout(1500); pg.get_by_role('tab', name='Ledger').or_(pg.locator('button', has_text='Ledger')).first.click(); pg.wait_for_timeout(1200)
    txt = pg.locator('main').inner_text()
    assert 'Reversal of' in txt and '−₹1,300' in txt, txt[:600]
    print('reversals OK')

    # ---- 4. a half-typed transaction survives a reload; Discard and Save both clear it
    pg.locator('.fab').click(); pg.wait_for_timeout(800); s = sheet(pg)
    s.locator('.amount-input input').fill('777')
    pg.wait_for_timeout(600); pg.reload(); pg.wait_for_selector('.fab'); pg.wait_for_timeout(800)
    pg.locator('.fab').click(); pg.wait_for_timeout(900); s = sheet(pg)
    assert s.locator('.draft-bar').count() == 1, 'draft notice shown'
    assert s.locator('.amount-input input').input_value() == '777', s.locator('.amount-input input').input_value()
    s.locator('.draft-bar .link', has_text='Discard').click(); pg.wait_for_timeout(300)
    assert s.locator('.amount-input input').input_value() in ('', '0'), 'discarded'
    s.locator('.amount-input input').fill('321'); pg.wait_for_timeout(500)
    s.get_by_role('button', name='Save', exact=True).click(); toast_wait(pg, '₹321'); pg.wait_for_timeout(800)
    pg.locator('.fab').click(); pg.wait_for_timeout(900); s = sheet(pg)
    assert s.locator('.draft-bar').count() == 0 and s.locator('.amount-input input').input_value() in ('', '0'), 'saved form leaves no draft'
    s.get_by_role('button', name='Close').click(); pg.wait_for_timeout(500)
    print('drafts OK')

    # ---- 4b. a firing that earned money lands in Finance, from the person who paid
    pg.goto(BASE + '#/me?tab=firings'); pg.wait_for_timeout(1200); pg.locator('.fab').click(); pg.wait_for_timeout(900); s = sheet(pg)
    s.locator('.choice-row .chip', has_text='Glaze').first.click()
    assert s.locator('.firing-money').is_hidden(), 'money details only once an amount is typed'
    lab(s, 'Earned').fill('2300'); pg.wait_for_timeout(200)
    assert s.locator('.firing-money').is_visible() and s.locator('.firing-money input[type=checkbox]').is_checked()
    s.locator('.firing-money .ac input').fill('Kiln Friend'); s.locator('.firing-money .chip', has_text='Cash').first.click()
    s.get_by_role('button', name='Save firing').click(); pg.wait_for_timeout(800)
    if pg.locator('.sheet.on', has_text='Same person').count(): sheet(pg).get_by_role('button', name=re.compile('new', re.I)).first.click()
    toast_wait(pg, '₹2,300 is in Finance'); pg.wait_for_timeout(800)
    row = sql("select t.amount||'|'||t.method||'|'||c.name||'|'||t.description from transactions t join clients c on c.id = t.client_id where t.firing_id is not null")
    assert row == '2300.00|cash|Kiln Friend|Glaze firing', row
    print('firing to finance OK')

    # ---- 5. an older database shows the update screen, and the app still opens with Continue anyway
    sql("update schema_info set version = 7")
    pg.reload(); pg.wait_for_timeout(1500)
    assert pg.locator('h1', has_text='One database update needed').count() == 1
    pg.screenshot(path='/tmp/update_screen.png')
    pg.get_by_role('button', name='Continue anyway').click(); pg.wait_for_selector('.fab')
    sql("update schema_info set version = 8")
    pg.reload(); pg.wait_for_selector('.fab'); assert pg.locator('h1', has_text='update needed').count() == 0
    print('version check OK')

    assert not errs, errs
    print('ALL HARDENING TESTS PASSED')
