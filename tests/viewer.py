"""Optional offline browser smoke test. Requires Playwright and Chromium."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

report = Path(__file__).resolve().parents[1] / 'reports' / 'index.html'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    for width in (1366, 390):
        page = browser.new_page(viewport={'width': width, 'height': 900}, offline=True)
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(report.as_uri())
        assert page.locator('nav button').count() == 12
        assert ':authority' in page.inner_text('#incoming')
        page.click('#protocols button:first-child')
        assert 'host' in page.inner_text('#incoming')
        page.select_option('#filter', label='Access')
        assert page.locator('nav button').count() == 3
        page.click('[data-id="member"]')
        assert '403' in page.inner_text('#flow')
        page.click('summary#count')
        assert 'Response preserved' in page.inner_text('#checks')
        page.select_option('#filter', value='')
        for button in page.locator('nav button').all():
            button.click()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors, errors
        print('PASS', width)
    browser.close()
