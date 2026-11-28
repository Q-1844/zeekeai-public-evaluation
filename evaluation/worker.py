"""One account, one worker. Persist the send boundary before browser input."""
import argparse
import fcntl
import mimetypes
import os
import signal
import time
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import sync_playwright

from scripts import adapter
from scripts.common import Stop, allowed, error_code, unique_visible, visible
from .store import Store

CASE_TIME_BUFFER = 15 * 60
DB_PATH = "data/evaluations.sqlite3"


def browser_executable():
    return os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE") or None


class Site:
    def __init__(self, page, username, password):
        self.page = page
        self.blocked = None
        self.authenticated = False
        self.history = ()
        self.chat_location = None
        self.previous_files = ()
        self.page.on("response", self._response)
        adapter.login(page, username, password)
        self.authenticated = True
        adapter.chat_ready(page)
        self.check_access()

    def _response(self, response):
        code = response.status
        if (allowed(response.url) and response.request.resource_type in ("document", "xhr", "fetch")
                and (code == 429 or (self.authenticated and code in (401, 403)))):
            self.blocked = code

    def check_access(self):
        if self.blocked:
            raise Stop(f"HTTP_{self.blocked}_RESTRICTED")
        adapter.guard(self.page)

    def run(self, model, prompt, attachments, record_send):
        self.start_conversation()
        return self.run_round(model, prompt, attachments, record_send)

    def start_conversation(self):
        self.check_access()
        adapter.new_chat(self.page)
        self.history = ()
        self.chat_location = None
        self.previous_files = ()

    def check_continuation(self):
        page = self.page
        if self.history and page.url != self.chat_location:
            raise Stop("CONVERSATION_LOCATION_CHANGED")
        adapter.check_history(page, self.history)

    def run_round(self, model, prompt, attachments, record_send):
        page = self.page
        self.check_access()
        self.check_continuation()
        selected = adapter.select_model(page, model)
        self.check_continuation()
        fallback = adapter.check_fallback_ui(page)
        if fallback == "ON_UNAVAILABLE":
            raise Stop("FALLBACK_ENABLED")
        if any(visible(adapter.composer_text(page, name, exact=True)) for name in self.previous_files):
            raise Stop("PREVIOUS_ATTACHMENT_STILL_IN_COMPOSER")
        if attachments:
            files = [
                {"name": name, "mimeType": mimetypes.guess_type(name)[0] or "application/octet-stream",
                 "buffer": buffer}
                for name, buffer in attachments
            ]
            adapter.upload_files(page, files)
        offline = adapter.ensure_plain_offline_ui(page, model)
        if offline != "OFF_CONFIRMED_UI":
            raise Stop("WEB_SEARCH_OFF_NOT_CONFIRMED")
        if adapter.current_model(page) != model:
            raise Stop("MODEL_CHANGED_BEFORE_SEND")
        composer = unique_visible(page.locator("textarea"), "COMPOSER_NOT_UNIQUE")
        composer.fill(prompt)
        expected = prompt.replace("\r\n", "\n").replace("\r", "\n")
        if composer.input_value() != expected:
            raise Stop("PROMPT_NOT_PRESERVED")
        send = unique_visible(page.locator(adapter.SEND), "SEND_BUTTON_NOT_UNIQUE")
        self.check_access()
        self.check_continuation()
        if (not send.is_enabled() or page.locator(adapter.MESSAGES).count() != len(self.history)
                or visible(page.locator(adapter.STOP))):
            raise Stop("CHAT_NOT_READY_TO_SEND")
        record_send()
        self.check_access()
        self.check_continuation()
        if (adapter.current_model(page) != model or composer.input_value() != expected
                or page.locator(adapter.MESSAGES).count() != len(self.history) or visible(page.locator(adapter.STOP))):
            raise Stop("CHAT_CHANGED_AT_SEND_BOUNDARY")
        started = time.monotonic()
        # The tested composer submits with Enter; never retry an ambiguous press.
        composer.press("Enter")
        previous = self.history
        result = adapter.wait_completed(page, expected, check_access=self.check_access, previous=previous)
        self.check_continuation()
        history = adapter.message_history(page)
        if len(history) != len(previous) + 2 or history[:-2] != previous:
            raise Stop("CONVERSATION_HISTORY_CHANGED")
        self.history = history
        self.chat_location = page.url
        self.previous_files = tuple(name for name, _ in attachments)
        result["duration_seconds"] = round(time.monotonic() - started, 2)
        result.update(model_ui_selected=selected, model_ui_after=adapter.current_model(page),
                      reply_format="text", web_search_ui=offline, fallback_status=fallback,
                      backend_identity="UNVERIFIED")
        if previous:
            result["conversation_context"] = "PREVIOUS_MESSAGES_CONFIRMED_UI"
        try:
            markdown = adapter.response_markdown(page, len(history) - 1)
            if not markdown.strip():
                raise Stop("MD_EMPTY")
            result.update(reply=markdown, reply_format="markdown")
        except Exception as exc:
            result["export_warning"] = error_code(exc)
        return result


@contextmanager
def site_session():
    username = os.getenv("ZEEKEAI_USERNAME")
    password = os.getenv("ZEEKEAI_PASSWORD")
    if not username or not password:
        raise Stop("SECRETS_MISSING")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path=browser_executable())
        try:
            context = browser.new_context(viewport={"width": 1440, "height": 900}, locale="zh-CN",
                                          accept_downloads=True)
            page = context.new_page()
            page.set_default_timeout(15000)
            yield Site(page, username, password)
        finally:
            browser.close()


def run_task(store, task, open_site=site_session, before_send=None, deadline=None, *, rounds=None, on_progress=None):
    task_id = task["id"]
    try:
        with open_site() as site:
            for case in task["cases"]:
                number, model = case["ordinal"], case["model"]
                if deadline is not None and deadline - time.monotonic() < CASE_TIME_BUFFER:
                    raise Stop("RUN_TIME_BUDGET_EXHAUSTED")
                if number:
                    time.sleep(5)
                store.case_step(task_id, number, "pending", "preparing")

                def record_send():
                    if rounds is not None and deadline is not None and deadline - time.monotonic() < CASE_TIME_BUFFER - 120:
                        raise Stop("RUN_TIME_BUDGET_EXHAUSTED")
                    if before_send is not None:
                        before_send()
                    store.case_step(task_id, number, "preparing", "sending")

                if rounds is None:
                    result = site.run(model, task["prompt"], task["attachments"], record_send)
                else:
                    turn = rounds[number]
                    if on_progress is not None:
                        on_progress(number, turn)
                    if turn["round"] == 1:
                        site.start_conversation()
                    result = site.run_round(model, turn["prompt"], turn["attachments"], record_send)
                store.case_step(task_id, number, "sending", "done", result)
                if result.get("model_ui_after") != model:
                    raise Stop("MODEL_UI_CHANGED")
        store.finish(task_id)
    except Exception as exc:
        store.fail(task_id, error_code(exc))


def worker(store, schedule_enabled=False, once=False, open_site=site_session):
    # Advisory lock is scoped to the durable volume. Process exit releases it.
    with store.path.with_suffix(".worker.lock").open("a+") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            if once:
                raise Stop("WORKER_ALREADY_ACTIVE") from None
            return 0
        store.recover()
        while True:
            task = store.claim(schedule_enabled)
            if task:
                run_task(store, task, open_site)
            if once:
                return 1 if task and store.get(task["id"])["state"] == "failed" else 0
            time.sleep(5 if task else 3)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--once", action="store_true")
    args = parser.parse_args()

    def shutdown(*_):
        # Leave the durable journal for restart recovery.
        raise SystemExit(0)

    signal.signal(signal.SIGTERM, shutdown)
    os.umask(0o077)
    return worker(Store(Path(os.getenv("EVAL_DB", DB_PATH))),
                  os.getenv("EVAL_ENABLE_SCHEDULE", "false").lower() == "true", args.once)


if __name__ == "__main__":
    raise SystemExit(main())
