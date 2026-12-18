"""Run a real static demo and local API in isolated temporary storage."""

import csv
import io
import os
import tempfile
import time
import threading
import zipfile
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
import uvicorn

from recordmatch.api import create_app


def check(browser, url, width, local):
    page = browser.new_page(viewport=dict(width=width, height=900))
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)

    def button(action):
        return page.locator(f'[data-cmd="{action}"]').first

    def click(action):
        button(action).click()

    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    if local:
        click("import")
        page.locator("#file").set_input_files("examples/household.csv")
        click("analyze")
        page.wait_for_selector("text=Local file", state="attached")
    else:
        click("search")
        page.locator("#search").fill("Wong")
        assert page.locator(".pair").count() == 1
        click("search")
        click("help")
        click("sample:1")
    click("pair:1-3")
    assert "household" in page.locator(".hint").inner_text()
    click("defer")
    click("tab:defer")
    click("separate")
    click("tab:pending")
    click("pair:1-2")
    button("preview").press("Enter")
    button("confirm").press("Enter")
    page.wait_for_selector("text=3 of 3 done")
    page.reload()
    page.wait_for_selector("text=3 of 3 done")
    click("export")
    with page.expect_download() as event:
        click("download")
    data = event.value.path().read_bytes()
    if local:
        archive = zipfile.ZipFile(io.BytesIO(data))
        assert len(archive.namelist()) == 4
        data = archive.read("cleaned.csv")
    records = list(csv.reader(io.StringIO(data.decode("utf-8-sig"))))
    assert [r[0] for r in records[1:]] == ["Mina", "Mei"], records
    click("undo")
    page.wait_for_selector("text=1 of 3 done")
    if local:
        click("files")
        page.locator('[data-cmd^="delete:"]').click()
        page.locator('[data-cmd^="remove:"]').click()
        page.wait_for_selector("text=Choose a dataset")
        assert page.locator(".recent").count() == 0
    else:
        click("reset")
        click("restart")
        assert "0 of 3" in page.locator(".counter").inner_text()
    assert not errors, errors
    print("PASS", url, width)
    page.close()


def run():
    with tempfile.TemporaryDirectory() as folder:
        server = ThreadingHTTPServer(
            ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="web")
        )
        threading.Thread(target=server.serve_forever, daemon=True).start()
        app = uvicorn.Server(
            uvicorn.Config(
                create_app(Path(folder) / "test.sqlite"),
                host="127.0.0.1",
                port=0,
                log_level="error",
            )
        )
        threading.Thread(target=app.run, daemon=True).start()
        for _ in range(100):
            if app.started:
                break
            time.sleep(0.05)
        port = app.servers[0].sockets[0].getsockname()[1]
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH"))
            for width in (1360, 390):
                check(browser, f"http://127.0.0.1:{server.server_port}", width, False)
                check(browser, f"http://127.0.0.1:{port}", width, True)
            browser.close()
        server.shutdown()
        app.should_exit = True


if __name__ == "__main__":
    run()
