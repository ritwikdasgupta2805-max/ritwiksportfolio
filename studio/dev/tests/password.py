# Forgot password by emailed link, and changing it in Settings. Needs a fresh reset-db.sh and the server log in /tmp/dev.log
import re
from playwright.sync_api import sync_playwright
B = 'http://localhost:8787/studio/'; M = 'owner@studio.test'
with sync_playwright() as p:
    c = p.chromium.launch(channel='chromium').new_context(viewport={'width': 393, 'height': 852}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block')
    g = c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e)))
    def login(pw):
        g.fill('input[type=email]', M); g.fill('input[type=password]', pw); g.get_by_role('button', name='Log in', exact=True).click()
    g.goto(B); g.wait_for_selector('input[type=password]'); g.wait_for_timeout(700); g.screenshot(path='/tmp/pw1.png')
    g.fill('input[type=email]', 'x@outside.test'); g.click('text=Forgot password?'); assert g.input_value('input[type=email]') == 'x@outside.test'
    g.click('text=Email me a link'); g.wait_for_selector('text=aren’t set up for this address'); g.screenshot(path='/tmp/pw2.png')
    g.fill('input[type=email]', M); g.click('text=Email me a link'); g.wait_for_selector('text=Check your email'); g.wait_for_timeout(500); g.screenshot(path='/tmp/pw3.png')
    link = re.findall(r'RESET (\S+)', open('/tmp/dev.log').read())[-1]
    g.goto('about:blank'); g.goto(link); g.wait_for_selector('text=Choose a new password'); assert 'access_token' not in g.url, g.url
    g.fill('input[type=password]', 'short'); g.click('text=Save password'); g.wait_for_selector('text=Use at least 8')
    g.fill('input[type=password]', 'studio123'); g.click('text=Save password'); g.wait_for_selector('text=That’s the current password'); g.wait_for_timeout(300); g.screenshot(path='/tmp/pw4.png')
    g.fill('input[type=password]', 'new-clay-pot-1'); g.click('text=Save password'); g.wait_for_selector('.bottom-nav')
    # in Settings, while logged in
    g.goto(B + '#/settings'); g.click('text=Change password'); g.wait_for_selector('.sheet.on'); g.wait_for_timeout(700); g.screenshot(path='/tmp/pw5.png')
    g.fill('.sheet input[type=password]', 'studio-456-x'); g.click('.sheet .pw-show'); assert g.locator('.sheet .pw-field input').get_attribute('type') == 'text'
    g.click('.sheet >> text=Save password'); g.wait_for_selector('.toast'); g.wait_for_timeout(700)
    g.evaluate("scrollTo(0,99999)"); g.wait_for_timeout(500); g.screenshot(path='/tmp/pw6.png'); g.evaluate("scrollTo(0,0)"); g.click('text=Log out'); g.wait_for_selector('input[type=password]')
    login('new-clay-pot-1'); g.wait_for_selector('text=don’t match'); login('studio-456-x'); g.wait_for_selector('.bottom-nav')
    # a used or expired link
    g.goto('about:blank'); g.goto(B + '#error=access_denied&error_code=otp_expired&error_description=x'); g.wait_for_selector('text=has expired or was already used')
    print('errors', errs); assert not errs; print('PASSWORD TESTS PASSED')
