"""ZEEKEAI page adapter based on the supplied 2026-11-27 DOM evidence.
No direct/private API calls, tokens, auth exports, or alternate network routing.
Password form and upload completion are hypotheses to test, not verified facts.
"""
import hashlib
import re
import secrets
import time
import tempfile
from pathlib import Path
if __package__:
    from .common import (SITE, CHAT, CATALOG, Stop, allowed, access_code, cost_points,
                         exact_model_pattern, unique_visible, visible, wait_until)
else:
    from common import (SITE, CHAT, CATALOG, Stop, allowed, access_code, cost_points,
                        exact_model_pattern, unique_visible, visible, wait_until)

MODEL='button[title*="每 1M token 消耗"]'
STOP='button[title="停止生成"]'
MESSAGES='[data-msg-index]'
USER='[data-msg-index].justify-end'
ASSISTANT='[data-msg-index]:not(.justify-end)'
BODY='.space-y-4'
SEND='button:has(svg.lucide-send)'
ERRORS=re.compile("等待超时，已自动取消|运行已停止|连接已断开|额度不足|余额不足|频率限制|"
                  "请求过于频繁|请重新登录|不支持附件识别|附件将被忽略|文件上传失败|文件解析失败")
CHALLENGE=re.compile("请完成安全验证|请完成验证码验证|验证您是人类|验证码验证失败")

def guard(page):
    if not allowed(page.url):
        raise Stop("UNEXPECTED_ORIGIN")
    if access_code(200,page.title())!="REACHABLE":
        raise Stop("ACCESS_CHALLENGE")
    if visible(page.get_by_text(CHALLENGE)):
        raise Stop("VERIFICATION_REQUIRED")

def button(page,name):
    return page.get_by_role("button",name=name,exact=True)

def dismiss_notice(page):
    # Screenshot evidence: system announcement, 今日关闭. Not a security prompt.
    loc=button(page,"今日关闭")
    if visible(loc):
        unique_visible(loc).click()

def navigate(page,url):
    if not allowed(url):
        raise Stop("INVALID_TARGET")
    response=page.goto(url,wait_until="domcontentloaded",timeout=60000)
    guard(page)
    if not response or access_code(response.status,page.title())!="REACHABLE":
        raise Stop("NAVIGATION_RESTRICTED_OR_FAILED")

def logged_in(page):
    return visible(page.get_by_text("当前套餐",exact=True)) and visible(page.get_by_text("点数余额",exact=True))

def login(page,username,password):
    navigate(page,SITE)
    dismiss_notice(page)
    unique_visible(button(page,"登录"),"LOGIN_ENTRY_NOT_UNIQUE").click()
    unique_visible(button(page,"账号密码"),"PASSWORD_TAB_NOT_FOUND").click()
    user=unique_visible(page.get_by_placeholder("输入邮箱或手机号",exact=True),"ACCOUNT_FIELD_NOT_FOUND")
    pw=unique_visible(page.get_by_placeholder("输入密码",exact=True),"PASSWORD_FIELD_NOT_FOUND")
    if pw.get_attribute("type")!="password":
        raise Stop("PASSWORD_FIELD_TYPE_INVALID")
    # Scope the submit to the closest common ancestor of BOTH fields and login button.
    # The placeholders are from the provided password-login screenshot, not a verified login.
    form=pw.locator("xpath=ancestor::*[.//input[@placeholder='输入邮箱或手机号'] "
                    "and .//button[normalize-space(.)='登录']][1]")
    submit=unique_visible(form.get_by_role("button",name="登录",exact=True),"LOGIN_SUBMIT_NOT_UNIQUE")
    guard(page)
    user.fill(username)
    guard(page)
    pw.fill(password)
    guard(page)
    submit.click(timeout=15000)  # exactly one submit; no guessing or retry
    def ready():
        guard(page)
        if visible(page.get_by_placeholder("请输入短信验证码")) or visible(page.get_by_text(CHALLENGE)):
            raise Stop("OTP_OR_CHALLENGE_REQUIRED")
        dismiss_notice(page)
        return logged_in(page) and not visible(page.get_by_placeholder("输入密码",exact=True))
    wait_until(page,ready,45,"PASSWORD_LOGIN_NOT_CONFIRMED")
    return {"status":"PASS","evidence":"Signed-in plan and balance labels visible; password form dismissed"}

def chat_ready(page):
    navigate(page,CHAT)
    dismiss_notice(page)
    unique_visible(button(page,"新对话"),"CHAT_ENTRY_NOT_CONFIRMED",seconds=25)
    unique_visible(page.locator("textarea"),"COMPOSER_NOT_CONFIRMED")
    # The account panel (当前套餐/点数余额) may hydrate later than the composer.
    # Wait for the same exact markers before authorizing the first action.
    wait_until(page,lambda:logged_in(page),30,"SIGNED_IN_MARKER_MISSING")

def chat_debug(page):
    """Evidence-only probe of login-marker visibility on the chat page.
    Records counts, never page text content, to avoid leaking history titles."""
    navigate(page,CHAT)
    dismiss_notice(page)
    out={"url":page.url,"title":page.title()[:120]}
    # Wait for SPA hydration the same way chat_ready does before probing.
    out["chat_entry"]={"new_chat_button_found":bool(visible(button(page,"新对话")))}
    unique_visible(button(page,"新对话"),"CHAT_ENTRY_NOT_CONFIRMED",seconds=25)
    out["chat_entry"]["new_chat_button_found"]=True
    page.wait_for_timeout(2000)
    out["composer_found"]=bool(unique_visible(page.locator("textarea"),"COMPOSER_NOT_CONFIRMED",seconds=10))
    candidates=["当前套餐","点数余额","套餐","点数","余额","新对话","登录","退出登录","会员","余额不足"]
    exact={}; contains={}
    for t in candidates:
        e=page.get_by_text(t,exact=True)
        c=page.get_by_text(t)
        exact[t]={"count":e.count(),
                  "visible":sum(1 for i in range(min(e.count(),30)) if e.nth(i).is_visible())}
        contains[t]={"count":c.count(),
                     "visible":sum(1 for i in range(min(c.count(),30)) if c.nth(i).is_visible())}
    out["text_exact"]=exact
    out["text_contains"]=contains
    acc=page.locator("button[title*='用户'],button[title*='账户'],button[title*='会员'],"
                     "button[title*='余额'],button[title*='点数'],button[aria-label*='用户'],"
                     "button[aria-label*='账户'],button[aria-label*='会员'],button[aria-label*='余额']")
    out["account_buttons"]={"count":acc.count(),
                            "visible":sum(1 for i in range(min(acc.count(),30)) if acc.nth(i).is_visible())}
    return out

def new_chat(page):
    guard(page)
    if visible(page.locator(STOP)):
        raise Stop("PREVIOUS_GENERATION_ACTIVE")
    unique_visible(button(page,"新对话"),"NEW_CHAT_NOT_UNIQUE").click()
    def empty():
        guard(page)
        return page.locator(MESSAGES).count()==0 and not visible(page.locator(STOP))
    wait_until(page,empty,15,"NEW_CHAT_NOT_EMPTY")
    composer=unique_visible(page.locator("textarea"),"COMPOSER_NOT_UNIQUE")
    if composer.input_value().strip():
        raise Stop("COMPOSER_NOT_EMPTY")

def current_model(page):
    return unique_visible(page.locator(MODEL),"MODEL_TRIGGER_NOT_UNIQUE").inner_text().strip()

def select_model(page,model):
    if model not in CATALOG["models"]:
        raise Stop("MODEL_NOT_WHITELISTED")
    guard(page)
    trigger=unique_visible(page.locator(MODEL),"MODEL_TRIGGER_NOT_UNIQUE")
    if current_model(page)!=model:
        trigger.click()
        search=unique_visible(page.get_by_placeholder("搜索模型...",exact=True),"MODEL_PANEL_NOT_FOUND")
        search.fill(model)
        panel=page.locator("[data-chat-input-sheet]").filter(has=page.get_by_placeholder("搜索模型...",exact=True))
        option=unique_visible(panel.get_by_role("button",name=exact_model_pattern(model)),
                              "WHITELISTED_MODEL_NOT_UNIQUE")
        option.click()
        wait_until(page,lambda:current_model(page)==model,10,"MODEL_SELECTION_MISMATCH")
        if visible(page.get_by_placeholder("搜索模型...",exact=True)):
            unique_visible(page.locator(MODEL)).click()
        wait_until(page,lambda:not visible(page.get_by_placeholder("搜索模型...",exact=True)),
                   5,"MODEL_PANEL_NOT_CLOSED")
    if current_model(page)!=model:
        raise Stop("MODEL_SELECTION_MISMATCH")
    return model

def ensure_plain_offline_ui(page,model):
    composer=unique_visible(page.locator("textarea"),"COMPOSER_NOT_UNIQUE")
    if "描述要完成的任务" in (composer.get_attribute("placeholder") or ""):
        raise Stop("AGENT_MODE_ACTIVE")
    toggle=page.locator('button[title="点击开启联网"],button[title="点击关闭联网"]')
    if not visible(toggle):
        if CATALOG["models"][model]["web_search"]:
            raise Stop("WEB_SEARCH_STATE_UNKNOWN")
        return "NOT_OFFERED_IN_UI"
    t=unique_visible(toggle,"SEARCH_TOGGLE_NOT_UNIQUE")
    title=t.get_attribute("title")
    if title=="点击关闭联网":
        t.click()
    wait_until(page,lambda:visible(page.locator('button[title="点击开启联网"]')),
               5,"WEB_SEARCH_OFF_NOT_CONFIRMED")
    return "OFF_CONFIRMED_UI"

def check_fallback_ui(page):
    # Not verified for the ordinary chat view. Only report a visible, explicit control.
    loc=page.get_by_role("switch",name="失败自动换模型",exact=True)
    if not visible(loc):
        return "UNVERIFIED"
    t=unique_visible(loc,"FALLBACK_SWITCH_AMBIGUOUS")
    state=t.get_attribute("aria-checked")
    if state=="true" and t.is_enabled():
        t.click()
        wait_until(page,lambda:t.get_attribute("aria-checked")=="false",5,"FALLBACK_OFF_NOT_CONFIRMED")
    state=t.get_attribute("aria-checked")
    if state=="true":
        return "ON_UNAVAILABLE"
    return "OFF_CONFIRMED_UI" if state=="false" else "UNVERIFIED"

def message_history(page, limit=None):
    """Capture the message positions, roles and rendered content without exporting them."""
    rows = page.locator(MESSAGES).evaluate_all("""(messages, limit) =>
        messages.slice(0, limit === null ? messages.length : limit).map(message => {
            const user = message.classList.contains("justify-end");
            const body = message.querySelector(user ? ".whitespace-pre-wrap" : ".space-y-4");
            return [message.dataset.msgIndex, user, body?.textContent ?? null];
        })""", limit)
    return tuple(tuple(row) for row in rows)


def check_history(page, previous):
    if previous and message_history(page, len(previous)) != previous:
        raise Stop("CONVERSATION_HISTORY_CHANGED")


def wait_completed(page, expected_prompt, timeout_seconds=600, check_access=lambda: None, *, previous=()):
    """Only the new user message and its following new assistant node count."""
    deadline=time.monotonic()+timeout_seconds
    started=time.monotonic()
    saw_busy=False
    stable_text=None
    stable_at=None
    user_seen=False
    index = len(previous)
    while time.monotonic()<deadline:
        check_access()
        guard(page)
        check_history(page, previous)
        # An answer or prompt can quote an error message. Only site UI outside
        # the message bodies should cause an error.
        if visible(page.get_by_text(ERRORS).and_(
                page.locator(f":not({BODY}, {BODY} *, {USER}, {USER} *)"))):
            raise Stop("SITE_REPORTED_ERROR")
        busy=visible(page.locator(STOP))
        saw_busy |= busy
        user=page.locator(USER+f'[data-msg-index="{index}"]')
        if user.count()==1:
            bubble=user.locator(".whitespace-pre-wrap")
            if bubble.count()==1 and expected_prompt.strip() in bubble.inner_text(timeout=3000).strip():
                user_seen=True
        msg=page.locator(ASSISTANT+f'[data-msg-index="{index + 1}"]')
        if page.locator(MESSAGES).count()>index+2:
            raise Stop("UNEXPECTED_MESSAGE_COUNT")
        if user_seen and msg.count()==1:
            body=msg.locator(BODY)
            if body.count()==1:
                text=body.inner_text(timeout=3000)
                bill=msg.get_by_text(re.compile(r"^\s*本次消耗\s*[0-9][0-9,]*\s*点\s*$")).and_(
                    msg.locator(f":not({BODY} *)"))
                points=cost_points(bill.first.inner_text(timeout=3000)) if bill.count()==1 and bill.first.is_visible() else None
                toolbar=visible(msg.locator('button[title="复制"]')) or visible(msg.locator('button[title="下载 MD"]'))
                if text!=stable_text:
                    stable_text,stable_at=text,time.monotonic()
                if (text.strip() and not busy and points is not None and toolbar
                        and stable_at is not None and time.monotonic()-stable_at>=2):
                    return {"reply":text,"cost_points":points,
                            "user_message_confirmed":True,"saw_busy":saw_busy,
                            "completion_signals":["stop_absent","billing_line","toolbar","stable_body"],
                            "duration_seconds":round(time.monotonic()-started,2)}
        page.wait_for_timeout(500)
    # Zero-cost output may omit billing line; do not classify as proven completion.
    raise Stop("NO_CONFIRMED_COMPLETE_REPLY")

def wait_reply(page, expected_prompt, nonce, timeout_seconds=600):
    result=wait_completed(page, expected_prompt, timeout_seconds)
    text=result["reply"].strip()
    matched=text==nonce
    result.update(status="PASS" if matched else "FAIL",
                  reason="EXACT_NONCE_MATCH" if matched else "UNEXPECTED_REPLY",
                  expected=nonce,reply=nonce if matched else None,
                  reply_sha256=hashlib.sha256(text.encode()).hexdigest(),reply_length=len(text))
    return result

def composer_text(page, text, *, exact=False):
    return page.get_by_text(text, exact=exact).and_(page.locator(f":not({MESSAGES}, {MESSAGES} *)"))


def upload_files(page, files):
    guard(page)
    upload=page.locator('input[type="file"][multiple]')
    if upload.count()!=1:
        raise Stop("UPLOAD_INPUT_NOT_UNIQUE")
    upload.set_input_files(files)

    def ready():
        guard(page)
        if visible(composer_text(page, ERRORS)):
            raise Stop("UPLOAD_REPORTED_ERROR")
        return all(visible(composer_text(page, file["name"], exact=True)) for file in files) and not visible(
            composer_text(page, re.compile("上传中|解析中")))

    wait_until(page,ready,90,"UPLOAD_CHIP_NOT_CONFIRMED")
    return "FILENAME_CHIP_CONFIRMED"

def upload_fixture(page,nonce):
    """Only a generated benign TXT. Filename chip rule inferred from source, not live-tested."""
    guard(page)
    upload=page.locator('input[type="file"][multiple]')
    if upload.count()!=1:
        raise Stop("UPLOAD_INPUT_NOT_UNIQUE")
    filename="zeekeai-smoke-fixture.txt"
    upload.set_input_files({"name":filename,"mimeType":"text/plain","buffer":nonce.encode("utf-8")})
    def ready():
        guard(page)
        if visible(page.get_by_text(ERRORS)):
            raise Stop("UPLOAD_REPORTED_ERROR")
        return visible(page.get_by_text(filename,exact=True)) and not visible(page.get_by_text(re.compile("上传中|解析中")))
    wait_until(page,ready,60,"UPLOAD_CHIP_NOT_CONFIRMED")
    return "FILENAME_CHIP_CONFIRMED"

def response_markdown(page, index=1):
    """Read the native Markdown for the already confirmed assistant message."""
    msg=page.locator(ASSISTANT+f'[data-msg-index="{index}"]')
    loc=msg.locator('button[title="下载 MD"]')
    if loc.count()!=1:
        raise Stop("MD_BUTTON_NOT_UNIQUE")
    with tempfile.TemporaryDirectory() as directory:
        with page.expect_download(timeout=15000) as event:
            loc.click(timeout=5000)
        target=Path(directory)/"reply.md"
        event.value.save_as(str(target))
        if not 0 < target.stat().st_size <= 16 * 1024 * 1024:
            raise Stop("MD_SIZE_OUT_OF_RANGE")
        # Decode without universal-newline conversion.
        return target.read_bytes().decode("utf-8")

def check_md_download(page,nonce):
    """Optional native export test; no arbitrary original downloads retained."""
    msg=page.locator(ASSISTANT+'[data-msg-index="1"]')
    loc=msg.locator('button[title="下载 MD"]')
    if loc.count()!=1:
        return {"status":"NOT_VERIFIED","reason":"MD_BUTTON_NOT_UNIQUE"}
    try:
        with tempfile.TemporaryDirectory() as td:
            with page.expect_download(timeout=15000) as event:
                loc.click(timeout=5000)
            target=Path(td)/"probe.md"
            event.value.save_as(str(target))
            size=target.stat().st_size
            if size>100_000:
                return {"status":"FAIL","reason":"UNEXPECTED_SIZE","size":size}
            text=target.read_text(encoding="utf-8",errors="replace")
            return {"status":"PASS" if nonce in text else "FAIL","size":size,
                    "contains_expected_nonce":nonce in text}
    except Exception as exc:
        return {"status":"NOT_VERIFIED","reason":type(exc).__name__}

def run_case(page,model,upload=False,export=False):
    result={"model_requested":model,"model_ui_selected":None,"backend_identity":"UNVERIFIED",
            "fallback_status":"UNVERIFIED","status":"NOT_RUN","upload":upload}
    try:
        new_chat(page)
        result["model_ui_selected"]=select_model(page,model)
        result["web_search_ui"]=ensure_plain_offline_ui(page,model)
        result["fallback_status"]=check_fallback_ui(page)
        nonce="ZEEKEAI_PROBE_"+secrets.token_hex(8).upper()
        if upload:
            result["upload_ui"]=upload_fixture(page,nonce)
            prompt="读取我刚刚上传的 TXT 文件。只输出文件的全部文字，不要解释，不要 Markdown。"
        else:
            prompt="请只输出以下字符串，不要解释，不要 Markdown：\n"+nonce
        if current_model(page)!=model:
            raise Stop("MODEL_CHANGED_BEFORE_SEND")
        guard(page)
        composer=unique_visible(page.locator("textarea"),"COMPOSER_NOT_UNIQUE")
        composer.fill(prompt)
        unique_visible(page.locator(SEND),"SEND_BUTTON_NOT_UNIQUE")
        if page.locator(MESSAGES).count()!=0 or visible(page.locator(STOP)):
            raise Stop("CHAT_NOT_READY_TO_SEND")
        composer.press("Enter")
        result["sent_once"]=True
        result.update(wait_reply(page,prompt,nonce))
        result["model_ui_after"]=current_model(page)
        if result["model_ui_after"]!=model:
            result.update(status="FAIL",reason="MODEL_UI_CHANGED")
        if upload:
            result["file_content_verified"]=result["status"]=="PASS"
        if export and result["status"]=="PASS":
            result["native_md_download"]=check_md_download(page,nonce)
    except Stop as exc:
        result.update(status="STOP",reason=str(exc))
    except Exception as exc:
        result.update(status="FAIL",reason=type(exc).__name__)
    return result
