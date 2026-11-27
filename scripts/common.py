import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://zeekeai.com/"
CHAT = SITE + "?nav=chat"
HOSTS = {"zeekeai.com", "www.zeekeai.com"}
CATALOG = json.loads((ROOT / "config/models.json").read_text(encoding="utf-8"))

class Stop(Exception):
    """Only raise with fixed, non-sensitive diagnostic codes."""

def allowed(url):
    try:
        p = urlparse(url)
        return (p.scheme == "https" and p.hostname in HOSTS
                and p.port in (None, 443) and not p.username and not p.password)
    except (ValueError, TypeError):
        return False

def origin(url):
    p = urlparse(url)
    return f"{p.scheme}://{p.hostname}" if p.hostname else "unknown"

def now():
    return datetime.now(timezone.utc).isoformat()

def write_json(path, obj):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    tmp.replace(path)

def error_code(exc):
    if isinstance(exc, Stop):
        return str(exc)
    return type(exc).__name__.upper()

def access_code(code, title="", preview=""):
    if code in (401,403,429):
        return f"HTTP_{code}_RESTRICTED"
    if not isinstance(code,int) or not 200 <= code < 400:
        return "HTTP_NOT_SUCCESS"
    text = (title+" "+preview).lower()
    if any(x in text for x in ("just a moment", "checking your browser", "verify you are human",
                               "access denied","attention required","请完成安全验证","访问受限")):
        return "POSSIBLE_ACCESS_CHALLENGE"
    return "REACHABLE"

def choose_models(mode, model=""):
    if mode in ("login","login_debug"):
        return []
    if mode == "single":
        if model not in CATALOG["models"]:
            raise Stop("MODEL_NOT_WHITELISTED")
        return [model]
    if mode not in CATALOG["profiles"]:
        raise Stop("INVALID_MODE")
    return list(CATALOG["profiles"][mode])

def cost_points(text):
    m = re.search(r"本次消耗\s*([0-9][0-9,]*)\s*点", text)
    return int(m.group(1).replace(",","")) if m else None

def exact_model_pattern(model):
    return re.compile(r"^"+re.escape(model)+r"(?![\w.-])")

def wait_until(page, predicate, seconds, code):
    end = time.monotonic()+seconds
    while time.monotonic()<end:
        result = predicate()
        if result:
            return result
        page.wait_for_timeout(350)
    raise Stop(code)

def visible(loc):
    return any(loc.nth(i).is_visible() for i in range(min(loc.count(),30)))

def unique_visible(loc, code="SELECTOR_NOT_UNIQUE", seconds=15):
    # Only act if precisely one visible element matches.
    end = time.monotonic()+seconds
    while time.monotonic()<end:
        matches = [loc.nth(i) for i in range(min(loc.count(),60)) if loc.nth(i).is_visible()]
        if len(matches)==1:
            return matches[0]
        if len(matches)>1:
            raise Stop(code)
        time.sleep(.25)
    raise Stop(code)
