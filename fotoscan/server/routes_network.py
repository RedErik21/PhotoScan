"""Impostazioni > Rete: stato del blocco di rete, connessioni previste e registro dei tentativi verso internet."""
from __future__ import annotations

import os
import socket

from fastapi import APIRouter, HTTPException, Query, Request

from .. import netguard
from . import deps

router = APIRouter(prefix="/api", tags=["network"])


def _expected_updates(cfg) -> dict:
    from ..version import update_repo

    repo = update_repo()
    if not repo:
        state = "Aggiornamenti non configurati: nessuna connessione"
    elif cfg.update_check_on_start:
        state = "Controllo a ogni avvio attivo (si spegne in Impostazioni > Aggiornamenti)"
    else:
        state = "Controllo all'avvio spento: solo quando premi «Cerca aggiornamenti»"
    return {
        "id": "github-updates", "name": "GitHub (aggiornamenti)", "hosts": ["api.github.com", "codeload.github.com"],
        "purpose": "Sapere se c'è una versione nuova di PhotoScan e scaricarla",
        "when": "All'avvio (se attivo) o quando cerchi gli aggiornamenti",
        "sends": f"Richiesta delle versioni pubblicate{f' di {repo}' if repo else ''}. Nessuna foto.",
        "state": state,
        "ok": not repo or not cfg.update_check_on_start, "managed": True,
    }


def _expected(cfg) -> list[dict]:
    """Le uniche destinazioni esterne note, con quando e cosa viene inviato."""
    from .. import faces

    model_ok = netguard.model_in_cache(cfg.model_name)
    try:
        faces_ok = faces.models_present(cfg)
    except Exception:  # noqa: BLE001
        faces_ok = False
    return [
        {
            "id": "huggingface", "name": "Hugging Face", "hosts": ["huggingface.co", "*.hf.co"],
            "purpose": "Scaricare il modello di riconoscimento delle immagini",
            "when": "Solo se il modello scelto non è ancora sul computer",
            "sends": "Nome del modello e richiesta dei file. Nessuna foto.",
            "state": "Modello già sul computer: nessuna connessione" if model_ok
                     else "Modello da scaricare: servirà internet una volta",
            "ok": model_ok, "managed": True,
        },
        {
            "id": "github", "name": "GitHub", "hosts": ["github.com", "*.githubusercontent.com"],
            "purpose": "Scaricare i modelli per il riconoscimento dei volti (buffalo_l)",
            "when": "Una volta sola, se manca e lo chiedi dalla sezione Persone",
            "sends": "Richiesta del file buffalo_l.zip. Nessuna foto.",
            "state": "Modelli volti già sul computer: nessuna connessione" if faces_ok
                     else "Modelli volti non scaricati",
            "ok": faces_ok, "managed": True,
        },
        _expected_updates(cfg),
        {
            "id": "osm", "name": "OpenStreetMap", "hosts": ["www.openstreetmap.org"],
            "purpose": "Aprire la mappa di un luogo",
            "when": "Solo quando clicchi il link della mappa (si apre nel browser)",
            "sends": "Coordinate GPS della foto nell'indirizzo della pagina",
            "state": "Fuori dal blocco: lo apre il browser, non PhotoScan",
            "ok": None, "managed": False,
        },
        {
            "id": "microsoft", "name": "Microsoft (Edge / WebView2, Windows)", "hosts": ["vari"],
            "purpose": "Servizi del browser e di Windows (aggiornamenti, SmartScreen, telemetria di sistema)",
            "when": "Indipendente da PhotoScan",
            "sends": "Dati del browser o del sistema, non le tue foto",
            "state": "Fuori dal blocco: si controlla dalle impostazioni di Windows o con il firewall",
            "ok": None, "managed": False,
        },
    ]


@router.get("/network")
def network_status(request: Request, limit: int = Query(200, ge=1, le=1000)):
    cfg = deps.get_cfg()
    all_events = netguard.read_log(100000)
    events = all_events[:limit]
    host = os.environ.get("FOTOSCAN_HOST") or ""
    return {
        "guard": netguard.status(),
        "server": {
            "host": host or None,
            "port": request.url.port,
            "local_only": netguard.is_loopback(host) if host else None,
        },
        "expected": _expected(cfg),
        "summary": {
            "blocked": sum(1 for e in all_events if e.get("outcome") == "bloccato"),
            "allowed": sum(1 for e in all_events if e.get("outcome") == "consentito"),
            "last": events[0]["ts"] if events else None,
        },
        "events": events,
    }


@router.delete("/network/log")
def network_clear_log():
    if not netguard.clear_log():
        raise HTTPException(500, "Non riesco a svuotare il registro: un altro processo lo sta usando. Riprova tra poco.")
    return {"ok": True}


@router.post("/network/test")
def network_test():
    """Prova il blocco: tenta di raggiungere example.com e verifica che venga rifiutato."""
    try:
        with socket.create_connection(("example.com", 443), timeout=5):
            pass
    except netguard.NetworkBlocked:
        return {"blocked": True, "message": "Bloccato: PhotoScan non può uscire su internet."}
    except OSError as e:
        return {"blocked": False, "message": f"Connessione non riuscita ma NON fermata dal blocco: {e}"}
    return {"blocked": False, "message": "Attenzione: la connessione è riuscita, il blocco non è attivo."}


# ------------------------------------------------------------ Condivisione Wi-Fi locale (opt-in, PIN temporaneo + listener on-demand)
import secrets as _secrets
import threading as _threading

_lan_lock = _threading.Lock()
_lan_state = {"enabled": False, "pin": "", "port": 0, "server": None, "thread": None}


def _local_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(("10.255.255.255", 1))
            ip = s.getsockname()[0]
        finally:
            s.close()
        if ip and not ip.startswith("127."):
            return ip
    except OSError:
        pass
    try:
        ip = socket.gethostbyname(socket.gethostname())
        if ip and not ip.startswith("127."):
            return ip
    except OSError:
        pass
    return "127.0.0.1"


def _pick_lan_port(start: int = 8766) -> int:
    for port in range(start, start + 30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("0.0.0.0", port))
                return port
            except OSError:
                continue
    raise HTTPException(500, "Nessuna porta di rete libera per la condivisione Wi-Fi.")


def _stop_lan_server_locked() -> None:
    srv = _lan_state.get("server")
    if srv is not None:
        try:
            srv.should_exit = True
        except Exception:
            pass
    _lan_state["server"] = None
    _lan_state["thread"] = None
    _lan_state["port"] = 0
    _lan_state["enabled"] = False
    _lan_state["pin"] = ""


def _start_lan_server_locked(base_port: int) -> None:
    import asyncio
    import uvicorn
    from .app import app as fastapi_app

    _stop_lan_server_locked()
    port = _pick_lan_port(base_port + 1 if base_port else 8766)
    pin = f"{_secrets.randbelow(1000000):06d}"
    cfg = uvicorn.Config(fastapi_app, host="0.0.0.0", port=port, log_level="warning", access_log=False)
    srv = uvicorn.Server(cfg)
    srv.install_signal_handlers = lambda: None  # gira in thread secondario

    def _run() -> None:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        try:
            loop.run_until_complete(srv.serve())
        except Exception:
            pass
        finally:
            loop.close()

    t = _threading.Thread(target=_run, daemon=True, name="fotoscan-lan-share")
    _lan_state.update(enabled=True, pin=pin, port=port, server=srv, thread=t)
    t.start()


def lan_share_info() -> dict:
    with _lan_lock:
        return {"enabled": _lan_state["enabled"], "pin": _lan_state["pin"], "port": _lan_state["port"]}


@router.get("/network/lan-share")
def get_lan_share(request: Request):
    from ..qr import qr_svg

    with _lan_lock:
        enabled = bool(_lan_state["enabled"])
        pin = _lan_state["pin"] if enabled else ""
        port = _lan_state["port"] or (request.url.port or 8765)
    ip = _local_lan_ip()
    url = f"http://{ip}:{port}/?pin={pin}" if enabled else ""
    qr = ""
    if url:
        try:
            qr = qr_svg(url, module_px=6, border=3)
        except Exception:
            qr = ""
    return {
        "enabled": enabled,
        "pin": pin,
        "ip": ip,
        "port": port,
        "url": url,
        "qr_svg": qr,
    }


@router.post("/network/lan-share")
def set_lan_share(body: dict, request: Request):
    enabled = bool(body.get("enabled", False))
    with _lan_lock:
        if enabled:
            _start_lan_server_locked(request.url.port or 8765)
        else:
            _stop_lan_server_locked()
    return get_lan_share(request)
