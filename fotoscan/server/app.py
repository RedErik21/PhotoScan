"""Applicazione FastAPI: scopre le route in routes_*.py, serve il frontend statico."""
from __future__ import annotations

import asyncio
import hashlib
import importlib
import json
import logging
import os
import pkgutil
import re
import threading
import time
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import HTMLResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import jobs
from ..config import CODE_ROOT
from ..version import __version__

FRONTEND = CODE_ROOT / "frontend"
core = APIRouter(prefix="/api", tags=["core"])
log = logging.getLogger("fotoscan")
VERSIONED = "/_v"  # /_v/<impronta>/js/main.js: stesso file di /js/main.js, in cache per sempre


@core.get("/health")
def health():
    return {"ok": True}


@core.get("/jobs")
def jobs_list():
    return [j.public() for j in jobs.list_jobs()]


@core.get("/jobs/{job_id}")
def job_get(job_id: str):
    j = jobs.get_job(job_id)
    if not j:
        raise HTTPException(404, "job non trovato")
    return j.public()


@core.post("/jobs/{job_id}/cancel")
def job_cancel(job_id: str):
    j = jobs.get_job(job_id)
    if not j:
        raise HTTPException(404, "job non trovato")
    j.cancel_requested = True
    return {"ok": True}


@core.get("/events")
async def events():
    """Server-Sent Events. Eventi: `job` (Job.public()), `index` (stato indicizzazione), `hello`."""
    q = jobs.bus.subscribe()

    async def gen():
        try:
            yield "event: hello\ndata: {}\n\n"
            while True:
                try:
                    type_, data = await asyncio.wait_for(q.get(), timeout=15)
                    yield f"event: {type_}\ndata: {json.dumps(data, default=str)}\n\n"
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
        finally:
            jobs.bus.unsubscribe(q)

    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# ------------------------------------------------------------------ sicurezza: Host e Origin
LOCAL_HOSTS = {"127.0.0.1", "localhost", "[::1]", "testserver"}  # testserver = TestClient
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def _hostname(netloc: str) -> str:
    """Nome host senza porta ('[::1]:8000' -> '[::1]', 'localhost:80' -> 'localhost')."""
    netloc = netloc.strip().lower()
    if netloc.startswith("["):
        end = netloc.find("]")
        return netloc[:end + 1] if end > 0 else netloc
    return netloc.rsplit(":", 1)[0] if netloc.count(":") == 1 else netloc


def _port(netloc: str) -> str:
    netloc = netloc.strip().lower()
    tail = netloc[netloc.find("]") + 1:] if netloc.startswith("[") else netloc
    return tail.rsplit(":", 1)[1] if ":" in tail else ""


class LocalOnlyMiddleware:
    """Difende il server locale da DNS rebinding e da pagine web esterne (CSRF):
    - Host diverso da 127.0.0.1 / localhost / [::1] -> 403;
    - richieste che modificano (non GET/HEAD/OPTIONS) con Origin presente e non della stessa origine -> 403.
    Un Origin assente e' ammesso (client non-browser, pywebview, test)."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return
        headers = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope.get("headers", [])}
        host = headers.get("host", "")
        hname = _hostname(host)
        reason = None
        set_pin_cookie = None
        if hname not in LOCAL_HOSTS:
            # Condivisione Wi-Fi locale opt-in con PIN temporaneo (solo IP privati RFC1918)
            from .routes_network import lan_share_info
            import ipaddress
            info = lan_share_info()
            is_private = False
            try:
                is_private = ipaddress.ip_address(hname.strip("[]")).is_private
            except ValueError:
                is_private = False
            if info.get("enabled") and info.get("pin") and is_private:
                from urllib.parse import parse_qs
                qs = parse_qs(scope.get("query_string", b"").decode("latin-1"))
                q_pin = (qs.get("pin") or [""])[0]
                cookies = dict(
                    p.strip().split("=", 1) for p in headers.get("cookie", "").split(";") if "=" in p
                )
                c_pin = cookies.get("fs_lan_pin", "")
                if q_pin == info["pin"]:
                    set_pin_cookie = info["pin"]
                elif c_pin != info["pin"]:
                    reason = "PIN di accesso Wi-Fi mancante o non valido."
            else:
                reason = "Host non consentito."
        else:
            origin = headers.get("origin")
            if origin is not None and (scope["type"] == "websocket" or scope.get("method", "GET") not in SAFE_METHODS):
                o = urlsplit(origin)
                same = bool(o.scheme in ("http", "https") and o.netloc
                            and (o.netloc.lower() == host.strip().lower()
                                 or (_hostname(o.netloc) in LOCAL_HOSTS and _port(o.netloc) == _port(host))))
                if not same:
                    reason = "Origine non consentita."
        if reason is None:
            if set_pin_cookie and scope["type"] == "http":
                async def send_with_cookie(message):
                    if message["type"] == "http.response.start":
                        hdrs = list(message.get("headers", []))
                        hdrs.append((b"set-cookie", f"fs_lan_pin={set_pin_cookie}; Path=/; HttpOnly; SameSite=Lax".encode("latin-1")))
                        message = {**message, "headers": hdrs}
                    await send(message)
                await self.app(scope, receive, send_with_cookie)
            else:
                await self.app(scope, receive, send)
        elif scope["type"] == "websocket":
            await send({"type": "websocket.close", "code": 1008})
        else:
            await JSONResponse({"detail": reason}, status_code=403)(scope, receive, send)


# Risposte binarie gia' compresse (JPEG, video): gzip spreca solo CPU e toglie Content-Length.
_BINARY_PATH = re.compile(r"^/api/(files/\d+/(thumb|display|media|frames(/\d+)?)|faces/\d+/crop)$")


class SelectiveGZip:
    """GZip per JSON e testo; salta miniature, anteprime, originali, fotogrammi e ritagli volto."""

    def __init__(self, app, minimum_size: int = 1024):
        self.app = app
        self.gzip = GZipMiddleware(app, minimum_size=minimum_size, compresslevel=5)

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and _BINARY_PATH.match(scope.get("path", "")):
            await self.app(scope, receive, send)
        else:
            await self.gzip(scope, receive, send)


class NoCacheStatic(StaticFiles):
    """Percorsi non versionati: sempre rivalidati (vendor/ in cache un giorno)."""

    async def get_response(self, path, scope):
        resp = await super().get_response(path, scope)
        cacheable = path.startswith("vendor/")
        resp.headers["Cache-Control"] = "public, max-age=86400" if cacheable else "no-cache"
        return resp


class VersionedStatic(StaticFiles):
    """/_v/<impronta>/...: l'impronta cambia con qualunque file del frontend, quindi il contenuto di un URL
    non cambia mai e il browser lo tiene in cache senza rivalidare (prima: una richiesta per file a ogni avvio)."""

    async def get_response(self, path, scope):
        _token, _, rest = path.replace("\\", "/").partition("/")
        resp = await super().get_response(rest or "index.html", scope)
        if resp.status_code == 200:
            resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp


_token_lock = threading.Lock()
_token_cache: tuple[float, str] | None = None
TOKEN_TTL_S = 2.0
# href/src relativi di <link> e <script> in index.html (non assoluti, non ancore, non data:)
_ASSET = re.compile(r'(<(?:link|script)\b[^>]*?\b(?:href|src)=")(?![a-z]+:|/|#)([^"]+")', re.IGNORECASE)


def frontend_token() -> str:
    """Impronta di versione + data e dimensione di ogni file del frontend (solo stat, ricalcolata ogni 2 s):
    in sviluppo un file salvato cambia subito l'impronta, nell'app installata resta fissa."""
    global _token_cache
    now = time.monotonic()
    with _token_lock:
        if _token_cache and now - _token_cache[0] < TOKEN_TTL_S:
            return _token_cache[1]
    h = hashlib.sha1(__version__.encode())
    for dirpath, dirs, files in os.walk(FRONTEND):
        dirs.sort()
        for name in sorted(files):
            try:
                st = os.stat(os.path.join(dirpath, name))
            except OSError:
                continue
            h.update(f"{dirpath}/{name}:{st.st_mtime_ns}:{st.st_size};".encode("utf-8", "replace"))
    tok = h.hexdigest()[:12]
    with _token_lock:
        _token_cache = (now, tok)
    return tok


def index_html() -> HTMLResponse:
    """index.html con css e js sul prefisso versionato /_v/<impronta>/: gli import relativi dei moduli e
    import.meta.url ereditano il prefisso, quindi tutto il codice resta in cache finche' il frontend non
    cambia. Niente <base>: i link a hash (#/pagina) devono restare sulla pagina corrente."""
    html = (FRONTEND / "index.html").read_text(encoding="utf-8")
    prefix = f"{VERSIONED}/{frontend_token()}/"
    html = _ASSET.sub(lambda m: m.group(1) + prefix + m.group(2), html)
    return HTMLResponse(html, headers={"Cache-Control": "no-cache"})


def create_app() -> FastAPI:
    app = FastAPI(title="PhotoScan", version=__version__, docs_url="/api/docs", openapi_url="/api/openapi.json")
    app.add_middleware(SelectiveGZip, minimum_size=1024)
    app.add_middleware(LocalOnlyMiddleware)  # ultimo aggiunto = piu' esterno: controlla prima di tutto
    app.include_router(core)

    # scoperta automatica: ogni fotoscan/server/routes_*.py espone `router`
    pkg = importlib.import_module("fotoscan.server")
    for m in pkgutil.iter_modules(pkg.__path__):
        if m.name.startswith("routes_"):
            mod = importlib.import_module(f"fotoscan.server.{m.name}")
            r = getattr(mod, "router", None)
            if r is not None:
                app.include_router(r)

    @app.exception_handler(Exception)
    async def on_error(request, exc: Exception):  # noqa: ANN001
        # il dettaglio (tipo, messaggio, percorsi) va nel registro, non al client
        log.error("errore non gestito su %s %s", request.method, request.url.path, exc_info=exc)
        return JSONResponse({"detail": "Errore interno. I dettagli sono nel registro dell'app."}, status_code=500)

    if FRONTEND.is_dir():
        @app.get("/", include_in_schema=False)
        @app.get("/index.html", include_in_schema=False)
        def _index():
            return index_html()

        app.mount(VERSIONED, VersionedStatic(directory=str(FRONTEND)), name="frontend-v")
        app.mount("/", NoCacheStatic(directory=str(FRONTEND), html=True), name="frontend")
    return app


app = create_app()
