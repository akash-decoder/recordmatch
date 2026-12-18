import tempfile
import time
import unittest
from pathlib import Path
from fastapi.testclient import TestClient
from recordmatch.api import create_app
from recordmatch.store import Store
from recordmatch.importer import parse
from tests.test_csv import SAMPLE
from tests.test_decisions import MERGE


class ApiTests(unittest.TestCase):
    def test_flow(self):
        with tempfile.TemporaryDirectory() as folder:
            app = create_app(Path(folder) / "db")
            with TestClient(app, base_url="http://localhost") as c:
                self.assertEqual(c.get("/api/runs").status_code, 403)
                c.headers.update({"x-recordmatch": "1", "idempotency-key": "A"})

                def upload():
                    return c.post("/api/imports", content=SAMPLE).json()["id"]

                j = upload()
                self.assertEqual(j, upload())
                path = "/api/runs/" + j
                for _ in range(100):
                    if c.get(path).json()["status"] == "complete":
                        break
                    time.sleep(0.03)
                self.assertEqual(c.get(path).json()["status"], "complete")
                d = path + "/decisions"
                action = dict(MERGE, revision=0, request_id="1")
                for _ in range(2):
                    self.assertEqual(c.post(d, json=action).json()["revision"], 1)
                self.assertEqual(
                    c.post(d, json=dict(action, request_id="2")).status_code, 409
                )
                self.assertEqual(c.post(path + "/exports?revision=0").status_code, 409)
                self.assertTrue(
                    c.post(path + "/exports?revision=1").content.startswith(b"PK")
                )
                self.assertEqual(
                    c.post(
                        d, json=dict(action="undo", request_id="3", revision=1)
                    ).status_code,
                    200,
                )
                token = c.cookies.get("rm-session")
                c.cookies.clear()
                self.assertEqual(c.get(path).status_code, 404)
                self.assertEqual(c.post(d, json=action).status_code, 404)
                self.assertEqual(c.post(path + "/exports?revision=2").status_code, 404)
                c.delete("/api/imports/" + j)
                c.cookies.clear()
                c.cookies.set("rm-session", token)
                self.assertEqual(c.get(path).status_code, 200)
                c.delete("/api/imports/" + j)
                self.assertEqual(c.get(path).status_code, 404)

    def test_restart(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "db"
            store = Store(path)
            store.create("a", "file", parse(SAMPLE), "key", "hash")
            with store.open() as db:
                db.execute("UPDATE jobs SET status='running'")
            self.assertTrue(Store(path).process())
            self.assertFalse(store.process())
