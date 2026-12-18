"""Single-host SQLite jobs, processed by one background worker."""

from contextlib import contextmanager
from dataclasses import asdict
import json
import sqlite3
import time
from uuid import uuid4

from .importer import Dataset
from .scoring import analyze


class Store:
    def __init__(self, path):
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        with self.open() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS jobs(
            id TEXT PRIMARY KEY, owner TEXT, created REAL, name TEXT, payload TEXT,
            status TEXT DEFAULT 'queued', result TEXT, error TEXT,
            revision INTEGER DEFAULT 0, events TEXT DEFAULT '[]', fingerprint TEXT,
            request_id TEXT, UNIQUE(owner,request_id))""")
            db.execute("UPDATE jobs SET status='queued' WHERE status='running'")

    @contextmanager
    def open(self, write=False):
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        try:
            db.execute("PRAGMA secure_delete=ON")
            with db:
                if write:
                    db.execute("BEGIN IMMEDIATE")
                yield db
        finally:
            db.close()

    def create(self, owner, name, dataset, key, fingerprint):
        with self.open(True) as db:
            last = db.execute(
                "SELECT * FROM jobs WHERE owner=? AND request_id=?", (owner, key)
            ).fetchone()
            if last:
                if last["fingerprint"] != fingerprint:
                    raise ValueError("Request ID already used for a different file.")
                return last["id"]
            if db.execute("SELECT COUNT(*) FROM jobs").fetchone()[0] >= 20:
                raise ValueError(
                    "Workspace full. Delete an old file or wait for expiry."
                )
            job = uuid4().hex
            db.execute(
                """INSERT INTO jobs(id,owner,created,name,payload,request_id,fingerprint)
                       VALUES (?,?,?,?,?,?,?)""",
                (
                    job,
                    owner,
                    time.time(),
                    name,
                    json.dumps(asdict(dataset)),
                    key,
                    fingerprint,
                ),
            )
            return job

    def process(self):
        with self.open(True) as db:
            row = db.execute(
                "SELECT * FROM jobs WHERE status='queued' ORDER BY created LIMIT 1"
            ).fetchone()
            if not row:
                return False
            db.execute("UPDATE jobs SET status='running' WHERE id=?", (row["id"],))
        try:
            dataset = Dataset(**json.loads(row["payload"]))
            result = analyze(dataset)
            if len(result["pairs"]) > 10000:
                raise ValueError(
                    "Over 10,000 suggestions. Use smaller files for review."
                )
            values = ("complete", json.dumps(result), None)
        except ValueError as error:
            values = ("failed", None, str(error))
        except Exception:
            values = ("failed", None, "Analysis interrupted. Re-import your file.")
        with self.open(True) as db:
            db.execute(
                "UPDATE jobs SET status=?, result=?, error=? WHERE id=?",
                (*values, row["id"]),
            )
        return True

    def worker(self, stop):
        while not stop.is_set():
            with self.open() as db:
                db.execute("DELETE FROM jobs WHERE created < ?", (time.time() - 86400,))
            if not self.process():
                stop.wait(1)
