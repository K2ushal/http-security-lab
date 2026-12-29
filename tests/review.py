"""Offline end-to-end case review, including corrections and local export."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import shutil

report = Path(__file__).resolve().parents[1] / "reports" / "review.html"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1366, 390):
        page = browser.new_page(viewport={"width": width, "height": 920}, offline=True)
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.goto(report.as_uri())
        cards = page.evaluate("JSON.parse(document.querySelector('#dataset').textContent)")
        assert page.locator("#feedback").is_hidden()
        page.fill("#notes", "An observation with a limit.")
        page.click("#cases button:nth-child(2)")
        page.click("#cases button:first-child")
        assert page.input_value("#notes") == "An observation with a limit."
        for i, card in enumerate(cards):
            answer = card["answer"]
            page.select_option("#decision", "Clear" if i == 0 else answer["decision"])
            page.select_option("#field", answer["field"])
            page.fill("#notes", "Evidence <b>remains text</b>.")
            page.click("#submit")
            assert page.locator("#feedback").is_visible()
            assert answer["reason"] in page.inner_text("#feedback")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            if i < len(cards) - 1:
                page.click("#next")
        assert "7 fully correct" in page.inner_text("#summary")
        assert page.locator("#next").is_hidden()
        with page.expect_download() as result:
            page.click("#export")
        assert result.value.path().read_text().count("Evidence <b>remains text</b>.") == 8
        assert not errors, errors
        print("PASS review", width)
    browser.close()
