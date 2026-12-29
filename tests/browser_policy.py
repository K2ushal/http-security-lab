"""Verify what browser JavaScript can read, alongside the server's HTTP status."""
import json
from pathlib import Path
import shutil
import subprocess
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    print("Chromium", browser.version)
    fixture = Path(__file__).with_name("sites.mjs")
    with subprocess.Popen(["node", fixture], text=True, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE) as server:
        try:
            urls = json.loads(server.stdout.readline())
            for role, expected in [('allowed', 'HTTP field guide'), ('other', 'TypeError')]:
                page = browser.new_page()
                page.goto(urls[role])
                result = page.evaluate("""async url => {
                    try { return await (await fetch(url)).text() }
                    catch (error) { return error.name }
                }""", urls['docs'] + '/guide')
                observed = json.loads(server.stdout.readline())
                assert observed == {'origin': urls[role], 'status': 200}, observed
                assert result == expected, result
                print(role, observed['status'], result)
                page.close()
        finally:
            server.terminate()
    browser.close()
