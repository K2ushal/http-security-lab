"""No real accounts. The ticket exists only in the two local test processes."""

import json, subprocess, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    with subprocess.Popen(
        ["node", Path(__file__).with_name("session_site.mjs")],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    ) as proc:
        try:
            site = json.loads(proc.stdout.readline())
            page = browser.new_page()
            page.goto(f"http://127.0.0.1:{site['port']}/")
            result = page.evaluate(
                """async ticket=>{
              const get=async path=>{const response=await fetch(path);const text=await response.text();return [response.status,text]}
              const enter=()=>fetch('/enter',{method:'POST',headers:{'x-ticket':ticket}}).then(r=>r.status)
              const login=await enter()
              const reused=await enter()
              const publicCopies=[await get('/guide'),await get('/guide')]
              const privateCopies=[await get('/notes'),await get('/notes')]
              await fetch('/advance',{method:'POST'})
              const expired=await get('/notes')
              const counts=await (await fetch('/counts')).json()
              return {login,reused,publicCopies,privateCopies,expired,counts}
            }""",
                site["ticket"],
            )
            assert result["login"] == 204 and result["reused"] == 401
            assert result["publicCopies"] == [[200, "HTTP field guide"]] * 2
            assert result["privateCopies"] == [[200, "Draft notes"]] * 2
            assert result["expired"] == [401, ""]
            assert result["counts"]["publicReads"] == 1
            assert result["counts"]["privateReads"] == 3
            assert (
                page.evaluate("document.cookie") == ""
                and page.context.cookies()[0]["httpOnly"]
            )
            print(browser.version, result)
        finally:
            proc.terminate()
    browser.close()
