"""Local-only review API. Do not expose the local service to the internet."""

import json
import secrets
import time
from contextlib import asynccontextmanager
from dataclasses import asdict
from hashlib import sha256
from pathlib import Path
from threading import Event, Thread

from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .decisions import restore
from .export import snapshot
from .importer import Dataset, MAX_BYTES, parse
from .store import Store

ROOT = Path(__file__).resolve().parents[1]


async def body(request, limit):
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > limit:
            raise HTTPException(413, "File or request too large.")
        content.extend(chunk)
    return bytes(content)


def fetch(db, job, owner):
    record = db.execute(
        "SELECT * FROM jobs WHERE id=? AND owner=? AND created>?",
        (job, owner, time.time() - 86400),
    ).fetchone()
    if not record:
        raise HTTPException(
            404, "This review expired or belongs to a different browser."
        )
    return record


def review(row):
    if row["status"] != "complete":
        raise HTTPException(409, "Review is not ready.")
    return (
        Dataset(**json.loads(row["payload"])),
        json.loads(row["result"]),
        json.loads(row["events"]),
    )


def create_app(path=None):
    @asynccontextmanager
    async def lifecycle(app):
        store = Store(path or Path.home() / ".recordmatch" / "reviews.sqlite3")
        app.state.store = store
        stop = Event()
        worker = Thread(target=store.worker, args=(stop,), daemon=True)
        worker.start()
        try:
            yield
        finally:
            stop.set()
            worker.join(timeout=20)

    app = FastAPI(lifespan=lifecycle, docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])

    @app.middleware("http")
    async def session(request: Request, call_next):
        if request.url.path.startswith("/api/"):
            if request.headers.get("x-recordmatch") != "1":
                return JSONResponse({"detail": "Use the local app."}, 403)
            if request.headers.get("origin") not in (
                None,
                str(request.base_url).rstrip("/"),
            ):
                return JSONResponse({"detail": "Wrong origin."}, 403)
        token = request.cookies.get("rm-session") or secrets.token_urlsafe(32)
        request.state.owner = sha256(token.encode()).hexdigest()
        response = await call_next(request)
        if not request.cookies.get("rm-session"):
            response.set_cookie(
                "rm-session", token, max_age=86400 * 7, httponly=True, samesite="strict"
            )
        response.headers.update(
            {
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
                "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
            }
        )
        return response

    @app.exception_handler(ValueError)
    async def validation(request, exc):
        message = (
            "Invalid JSON request."
            if isinstance(exc, json.JSONDecodeError)
            else str(exc)
        )
        return JSONResponse({"detail": message}, 422)

    @app.post("/api/imports")
    async def upload(request: Request):
        raw = await body(request, MAX_BYTES)
        key = request.headers.get("idempotency-key", "")
        if not 1 <= len(key) <= 80:
            raise HTTPException(400, "Provide a request ID.")
        try:
            columns = json.loads(request.headers.get("x-columns", "null"))
        except ValueError as exc:
            raise ValueError("Invalid column mapping.") from exc
        dataset = parse(raw, columns)
        from urllib.parse import unquote

        name = unquote(request.headers.get("x-filename", "data.csv"))[:128]
        fingerprint = sha256(raw + json.dumps(columns).encode()).hexdigest()
        job = app.state.store.create(
            request.state.owner, name, dataset, key, fingerprint
        )
        return dict(id=job)

    @app.get("/api/runs")
    def history(request: Request):
        with app.state.store.open() as db:
            return [
                dict(r)
                for r in db.execute(
                    """SELECT id,name,status,created FROM jobs
                    WHERE owner=? AND created>? ORDER BY created DESC""",
                    (request.state.owner, time.time() - 86400),
                )
            ]

    @app.get("/api/runs/{job}")
    def get_run(request: Request, job: str):
        with app.state.store.open() as db:
            row = fetch(db, job, request.state.owner)
        info = {k: row[k] for k in ("id", "status", "error", "name", "revision")}
        if row["status"] == "complete":
            data, result, events = review(row)
            info.update(data=asdict(data), result=result, events=events)
        return info

    @app.post("/api/runs/{job}/decisions")
    async def decide(request: Request, job: str):
        payload = json.loads(await body(request, 65536))
        if not isinstance(payload, dict):
            raise ValueError("Expected an action.")
        key = payload.get("request_id")
        if not isinstance(key, str) or not 1 <= len(key) <= 80:
            raise ValueError("Missing request ID.")
        action = {
            k: payload[k]
            for k in (
                "a",
                "b",
                "action",
                "keep",
                "choices",
                "confirm",
                "revision",
                "request_id",
            )
            if k in payload
        }
        with app.state.store.open(True) as db:
            row = fetch(db, job, request.state.owner)
            dataset, result, events = review(row)
            for previous in events:
                if previous["request_id"] == key:
                    if {
                        k: v
                        for k, v in previous.items()
                        if k not in ("timestamp", "actor")
                    } != action:
                        raise HTTPException(409, "Request ID reused.")
                    return {"revision": len(events)}
            if action.get("revision") != len(events):
                raise HTTPException(
                    409, "Review changed in another tab. Reload before deciding."
                )
            if action.get("action") != "undo" and not isinstance(
                action.get("action"), str
            ):
                raise ValueError("Expected an action.")
            action.update(timestamp=time.time(), actor=request.state.owner[:10])
            events.append(action)
            restore(dataset, result["pairs"], events)
            db.execute(
                "UPDATE jobs SET events=?, revision=? WHERE id=?",
                (json.dumps(events), len(events), job),
            )
        return {"revision": len(events)}

    @app.post("/api/runs/{job}/exports")
    def export(request: Request, job: str, revision: int):
        with app.state.store.open() as db:
            row = fetch(db, job, request.state.owner)
        if revision != row["revision"]:
            raise HTTPException(409, "Review changed. Reload before export.")
        return Response(
            snapshot(*review(row)),
            media_type="application/zip",
            headers={"Content-Disposition": 'attachment; filename="recordmatch.zip"'},
        )

    @app.delete("/api/imports/{job}")
    def delete(request: Request, job: str):
        with app.state.store.open(True) as db:
            db.execute(
                "DELETE FROM jobs WHERE id=? AND owner=?", (job, request.state.owner)
            )
        return Response(status_code=204)

    @app.get("/config.js")
    def config():
        return Response("const LOCAL = true;", media_type="text/javascript")

    app.mount("/", StaticFiles(directory=ROOT / "web", html=True))
    return app


app = create_app()
