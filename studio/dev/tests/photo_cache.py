# Photos open fast: signed links are kept on the phone (no signing request on reopen), photos come
# from the app's photo store once seen, and logging out clears both.
import os
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787/studio/'
HERE = os.path.dirname(__file__)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844})
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://framemark.vam.ac.uk/**', lambda r: r.abort())
    pg.goto(BASE); pg.fill('input[type=email]', 'owner@studio.test'); pg.fill('input[type=password]', 'studio123'); pg.click('button[type=submit]'); pg.wait_for_selector('.grid2', state='attached')
    pg.evaluate("navigator.serviceWorker.register('sw.js')"); pg.wait_for_function("navigator.serviceWorker.controller || new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', () => r(true)))", timeout=20000)
    pg.goto(BASE + '#/pieces?tab=studio'); pg.wait_for_selector('.st-zero')
    with pg.expect_file_chooser() as fc: pg.locator('.fab').click()
    fc.value.set_files([os.path.join(HERE, 'piece.jpg')])
    pg.wait_for_selector('.st-tile .st-ph img', timeout=20000); pg.wait_for_timeout(1500)
    assert pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('studio.signed.v1') || '{}')).length") >= 1, 'signed links kept'
    # reopen: no signing request, the photo comes from the photo store
    signs, photos = [], []
    pg.on('request', lambda r: signs.append(r.url) if '/object/sign/studio' in r.url and r.method == 'POST' else None)
    pg.on('response', lambda r: photos.append(r.from_service_worker) if '/object/sign/studio/' in r.url and r.request.method == 'GET' else None)
    pg.reload(); pg.wait_for_selector('.st-tile .st-ph img'); pg.wait_for_function("[...document.querySelectorAll('.st-ph img')].every(i => i.complete && i.naturalWidth)", timeout=10000)
    pg.wait_for_timeout(800)
    assert not signs, ('signed again', signs)
    assert photos and all(photos), ('photo not from the store', photos)
    n = pg.evaluate("caches.open('studio-photos').then(c => c.keys()).then(k => k.length)")
    assert n >= 1, n
    # log out: links and photos forgotten
    pg.evaluate("import('./js/api.js').then(m => m.api.logout())"); pg.wait_for_timeout(800)
    assert pg.evaluate("localStorage.getItem('studio.signed.v1')") is None
    assert pg.evaluate("caches.keys().then(k => k.includes('studio-photos'))") is False
    assert pg.evaluate("localStorage.getItem('studio.ok.v1')") is None
    assert not errs, errs
    print('PHOTO CACHE TESTS PASSED')
