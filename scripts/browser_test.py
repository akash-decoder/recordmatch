"""Run a real static demo and local API in isolated temporary storage."""

import csv
import io
import json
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
    click("explain")
    assert page.locator(".factors > div").count() == 7
    page.locator(".notes summary").click()
    assert "log-odds" in page.locator(".notes").inner_text()
    page.locator('#modal [data-cmd="metrics"]').click()
    assert "99.24%" in page.locator(".bench-table").inner_text()
    page.locator("#dataset").select_option("Restaurants")
    assert "778 false alerts" in page.locator(".outcomes").inner_text()
    page.locator("#cutoff").select_option("0.9")
    assert "778 false alerts" not in page.locator(".outcomes").inner_text()
    click("close")
    click("diff")
    assert page.locator(".flabel").count() == 1
    page.keyboard.press("d")
    assert page.locator(".flabel").count() == 6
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


def private_import(browser, url, width):
    page = browser.new_page(viewport=dict(width=width, height=900))
    page.set_default_timeout(6500)
    page.on("dialog", lambda dialog: dialog.accept())
    page.goto(url)
    requests = []
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: requests.append((r.url, r.method)))

    def click(action):
        page.locator(f'[data-cmd="{action}"]').first.click()

    def download(action):
        with page.expect_download() as event:
            click(action)
        return event.value.path().read_bytes()

    def load(data):
        click("import")
        page.locator("#file").set_input_files(
            dict(name="secret.csv", mimeType="text/csv", buffer=data)
        )
        click("analyze")
        page.locator("#modal").wait_for(state="hidden")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")

    sample = Path("examples/household.csv").read_bytes()
    load(sample)
    click("pair:1-3")
    click("separate")
    click("preview")
    click("confirm")
    click("export")
    checkpoint = download("checkpoint")
    assert b"Mina" not in checkpoint
    mapping = download("extra:mapping").decode("utf-8-sig")
    assert len(mapping.splitlines()) == 4
    csvdata = download("download")
    assert len(csvdata.decode("utf-8-sig").splitlines()) == 3
    load(sample.replace(b"Mei", b"May"))
    click("history")
    page.locator("#restore").set_input_files(
        dict(name="wrong.json", mimeType="application/json", buffer=checkpoint)
    )
    page.locator("#problem").get_by_text("original CSV", exact=False).wait_for()
    click("close")
    load(sample)
    click("history")
    invalid = json.loads(checkpoint)
    invalid["events"][-1]["confirm"] = [1, 2, 3]
    page.locator("#restore").set_input_files(
        dict(
            name="invalid.json",
            mimeType="application/json",
            buffer=json.dumps(invalid).encode(),
        )
    )
    page.locator("#problem").get_by_text("Invalid group", exact=False).wait_for()
    assert "0 of 3" in page.locator(".counter").inner_text()
    page.locator("#restore").set_input_files(
        dict(name="review.json", mimeType="application/json", buffer=checkpoint)
    )
    page.wait_for_selector("text=3 of 3 done")
    click("undo")
    page.wait_for_selector("text=1 of 3 done")
    load(b'Code,Value\n001,"=1+1"\n001,"=1+1"\n002,"a,b"\n')
    click("preview")
    click("confirm")
    click("export")
    out = download("download").decode("utf-8-sig")
    assert list(csv.reader(io.StringIO(out)))[1:] == [["001", "'=1+1"], ["002", "a,b"]]
    click("import")
    page.locator("#file").set_input_files(
        dict(name="bad.csv", mimeType="text/csv", buffer=b"A,A\n1,2\n")
    )
    page.locator("#problem").get_by_text("unique header", exact=False).wait_for()
    click("close")
    assert all(
        method == "GET"
        and path.split("/")[-1] in {"mark.svg", "worker.js", "engine.js", "weights.js"}
        for path, method in requests
    ), requests
    assert not page.evaluate('JSON.stringify(sessionStorage).includes("secret.csv")')
    assert not errors, errors
    print("PASS private scoring, checkpoint, exact mode and transport", width)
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
                private_import(browser, f"http://127.0.0.1:{server.server_port}", width)
                check(browser, f"http://127.0.0.1:{server.server_port}", width, False)
                check(browser, f"http://127.0.0.1:{port}", width, True)
            browser.close()
        server.shutdown()
        app.should_exit = True


if __name__ == "__main__":
    run()
