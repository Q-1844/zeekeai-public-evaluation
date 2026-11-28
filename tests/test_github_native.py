import json
import tempfile
import unittest
from contextlib import contextmanager
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

from evaluation import github_native as native
from evaluation.exports import content
from evaluation.store import Invalid, Store
from evaluation.worker import run_task
from scripts.common import Stop
from tools.dashboard_index import parse_report


def form(mode="仅保存，手动执行", time="_No response_", paths=native.FIXTURE,
         prompt="第一行\n\n### 原始提示词\n\n保留此段\n ", repeats=None):
    repeat_field = f"### 重复次数\n\n{repeats}\n\n" if repeats is not None else ""
    return (f"### 执行方式\n\n{mode}\n\n### 公开确认\n\n- [x] {native.CONSENT}\n\n"
            "### 模型\n\nDeepSeek · deepseek-v4.1-flash, Gemini · gemini-4-argon\n\n"
            f"{repeat_field}"
            f"### 最早执行时间\n\n{time}\n\n"
            f"### 参考文件\n\n{paths}\n\n"
            f"### 原始提示词\n\n{prompt}")


def issue(number=1, body=None, actor="owner"):
    return {"number": number, "state": "open", "title": native.TITLE + "例子",
            "body": form() if body is None else body, "user": {"login": actor}}


class GitHubFixture:
    owner = "owner"
    repo = "owner/private"
    run = "123"
    sha = "a" * 40
    run_url = "https://github.com/owner/private/actions/runs/123"

    def __init__(self, items=()):
        self.items = {item["number"]: item for item in items}
        self.comments = {}
        self.claims = set()
        self.review = set()
        self.release = None
        self.uploads = []

    def call(self, path, *, data, method=None):
        if path == "/releases":
            assert data["draft"] and data["target_commitish"] == self.sha
            self.release = dict(data, id=77)
            return self.release
        if path == "/releases/77":
            assert method == "PATCH" and len(self.uploads) == 3 and not data["draft"]
            self.release.update(data)
            self.release["assets"] = [{
                "name": name,
                "browser_download_url":
                    f"https://github.com/{self.repo}/releases/download/{self.release['tag_name']}/{name}"
            } for name in self.uploads]
            return self.release
        assert path == "/issues"
        item = issue(len(self.items) + 1, data["body"], native.BOT)
        item["title"] = data["title"]
        self.items[item["number"]] = item
        return item

    def upload_release_asset(self, release_id, path):
        assert release_id == 77 and path.stat().st_size > 0
        self.uploads.append(path.name)

    def issue(self, number):
        return self.items[int(number)]

    def pages(self, path, **params):
        assert path == "/issues"
        return iter(self.items.values())

    def comment(self, number, text):
        self.comments.setdefault(number, []).append(text)

    def claimed(self, number):
        return int(number) in self.claims

    def blocked(self):
        return any(self.issue(number)["state"] == "open" for number in self.review)

    def file(self, path):
        assert path == native.FIXTURE
        return b"FIXTURE_TOKEN\n"

    def attach_claim(self, number):
        self.claims.add(number)
        self.review.add(number)

    def complete(self, number):
        self.items[number]["state"] = "closed"
        self.review.remove(number)


class NativeTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)

    def test_original_prompt_boundaries_multiple_models_and_beijing_time(self):
        prompt = "  首行\r\n\r\n### 参考文件\n\n示例\n  "
        body = form("定时队列", "2026-11-28 00:17", prompt=prompt)
        task = native.parse_issue(issue(body=body), "owner")
        self.assertEqual(task["prompt"], prompt)
        self.assertEqual(task["models"], ["deepseek-v4.1-flash", "gemini-4-argon"])
        self.assertEqual(task["due"], "2026-11-27T16:17:00+00:00")
        self.assertEqual(task["paths"], [native.FIXTURE])

    def test_unauthorized_paths_and_invalid_due_are_rejected(self):
        with self.assertRaisesRegex(Stop, "NOT_OPEN_OR_NOT_OWNED"):
            native.parse_issue(issue(actor="collaborator"), "owner")
        for path in ["evaluation-inputs/../.github/settings", "https://example.invalid/reference"]:
            with self.assertRaisesRegex(Stop, "PATH_INVALID"):
                native.parse_issue(issue(body=form(paths=path)), "owner")
        with self.assertRaisesRegex(Stop, "TIME_INVALID"):
            native.parse_issue(issue(body=form(time="2026-11-28 00:17")), "owner")
        with self.assertRaisesRegex(Stop, "FORM_STRUCTURE_INVALID"):
            native.parse_issue(issue(body=form().replace("- [x]", "- [ ]", 1)), "owner")
        with self.assertRaisesRegex(Stop, "NOT_OPEN_OR_NOT_OWNED"):
            native.parse_issue(issue(actor=native.OWNER), native.OWNER)
        with self.assertRaisesRegex(Stop, "PRIVATE_VALUE_DETECTED"):
            native.check_credentials("公开正文 sample-secret", ["sample-secret", ""])

    def test_queue_selects_only_due_and_open_or_explicit_issue(self):
        rows = [
            issue(1),
            issue(2, form("定时队列", "2999-12-01 12:35")),
            issue(3, form("定时队列", "2021-12-01 12:35")),
            issue(4, form("定时队列")),
            dict(issue(5, form("定时队列")), state="closed"),
            issue(6, form("提交后立即执行")),
        ]
        client = GitHubFixture(rows)
        due = native.prepare(client, "workflow_dispatch", "due", "", "3")
        self.assertEqual([task["number"] for task in due], [3, 4])
        self.assertEqual(native.prepare(client, "workflow_dispatch", "issue", "1", "1")[0]["number"], 1)
        self.assertEqual(native.prepare(client, "issues", "", "6", "1")[0]["number"], 6)
        self.assertEqual(native.prepare(client, "issues", "", "1", "1"), [])
        client.attach_claim(6)
        with self.assertRaisesRegex(Stop, "QUEUE_PAUSED"):
            native.prepare(client, "workflow_dispatch", "due", "", "1")

    def test_synthetic_task_exports_results_and_prevents_repeat(self):
        client = GitHubFixture()
        task = native.prepare(client, "workflow_dispatch", "acceptance", "", "1")[0]
        send_count = []

        @contextmanager
        def fake_site():
            class Site:
                def run(self, model, prompt, attachments, record_send):
                    self_test.assertIn(task["number"], client.claims)
                    self_test.assertEqual(attachments, [("acceptance-fixture.txt", b"FIXTURE_TOKEN\n")])
                    record_send()
                    send_count.append(model)
                    reply = "FIXTURE_TOKEN\n" + "## 一节\n正文。\n" * 50 + "\n" + prompt.splitlines()[-1]
                    return {"reply": reply, "reply_format": "markdown", "model_ui_after": model,
                            "web_search_ui": "OFF_CONFIRMED_UI", "cost_points": 1, "duration_seconds": 2.2}
            yield Site()

        self_test = self
        self.assertEqual(native.execute(client, [task], self.root, fake_site), 0)
        self.assertEqual(send_count, ["deepseek-v4.1-flash"])
        summary = self.root / "summary"
        with patch.dict("os.environ", {"GITHUB_STEP_SUMMARY": str(summary)}):
            native.finalize(client, [task], self.root)
        self.assertEqual(client.issue(task["number"])["state"], "closed")
        self.assertIn("下载公开结果", summary.read_text())
        folder = self.root / "results"
        result = json.loads((folder / "zeekeai-results-123-1.json").read_text())[0]
        self.assertEqual(result["prompt"], task["prompt"])
        self.assertEqual(result["github_commit"], client.sha)
        self.assertIn("FIXTURE_TOKEN", (folder / "zeekeai-results-123-1.md").read_text())
        with ZipFile(folder / "zeekeai-results-123-1.zip") as archive:
            name = "deepseek-v4.1-flash-run-01.md"
            self.assertEqual(archive.namelist(), [name])
            self.assertEqual(archive.read(name).decode(), result["cases"][0]["result"]["reply"])
        client.items[1]["state"] = "open"
        self.assertEqual(native.execute(client, [task], self.root, fake_site), 1)
        self.assertEqual(len(send_count), 1)

    def test_repetitions_run_independently_and_keep_every_export(self):
        body = form(repeats="deepseek-v4.1-flash=10\ngemini-4-argon = 2")
        client = GitHubFixture([issue(body=body)])
        task = native.prepare(client, "workflow_dispatch", "issue", "1", "1")[0]
        sent = []

        @contextmanager
        def fake_site():
            class Site:
                def run(self, model, prompt, attachments, record_send):
                    record_send()
                    sent.append((model, prompt, attachments))
                    return {"reply": f"回复 {len(sent)}", "reply_format": "markdown",
                            "model_ui_after": model, "cost_points": 1, "duration_seconds": len(sent)}
            yield Site()

        with patch("evaluation.worker.time.sleep"):
            self.assertEqual(native.execute(client, [task], self.root, fake_site), 0)
        self.assertEqual([item[0] for item in sent], ["deepseek-v4.1-flash"] * 10 + ["gemini-4-argon"] * 2)
        self.assertTrue(all(prompt == task["prompt"] and files == [("acceptance-fixture.txt", b"FIXTURE_TOKEN\n")]
                            for _, prompt, files in sent))
        downloads = self.root / "results"
        raw = json.loads((downloads / "zeekeai-results-123-1.json").read_text())
        cases = raw[0]["cases"]
        self.assertEqual([(case["iteration"], case["iterations"]) for case in cases],
                         [(i, 10) for i in range(1, 11)] + [(1, 2), (2, 2)])
        self.assertEqual([case["result"]["duration_seconds"] for case in cases], list(range(1, 13)))
        self.assertEqual(sum(case["result"]["cost_points"] for case in cases), 12)
        text = (downloads / "zeekeai-results-123-1.md").read_text()
        self.assertIn("## deepseek-v4.1-flash · 第 10/10 次", text)
        with ZipFile(downloads / "zeekeai-results-123-1.zip") as archive:
            names = [f"deepseek-v4.1-flash-run-{i:02d}.md" for i in range(1, 11)]
            names += ["gemini-4-argon-run-01.md", "gemini-4-argon-run-02.md"]
            self.assertEqual(archive.namelist(), names)
            self.assertEqual([archive.read(name).decode() for name in names],
                             [f"回复 {i}" for i in range(1, 13)])
        self.assertEqual(len(parse_report(raw)["tasks"][0]["cases"]), 12)

    def test_zip_uses_issue_folders_for_multiple_tasks_and_keeps_plain_reply_bytes(self):
        reply = "原始回复\r\n\n  "
        case = {"model": "deepseek-v4.1-flash", "result": {"reply": reply, "reply_format": "text"}}
        skipped = {**case, "iteration": 2, "result": None}
        tasks = [{"github_issue": number, "cases": [case, skipped]} for number in (1, 2)]
        with ZipFile(BytesIO(content(tasks, "zip"))) as archive:
            names = [f"issue-{number}/deepseek-v4.1-flash-run-01.md" for number in (1, 2)]
            self.assertEqual(archive.namelist(), names)
            for name in names:
                self.assertEqual(archive.read(name), reply.encode("utf-8"))

    def test_repeat_validation_legacy_default_and_execution_window(self):
        for repeats in ("deepseek-v4.1-flash=0", "deepseek-v4.1-flash=11", "deepseek-v4.1-flash=1.5",
                        "unknown=2", "deepseek-v4.1-flash=2\ndeepseek-v4.1-flash=3"):
            with self.subTest(repeats=repeats), self.assertRaisesRegex(Stop, "ISSUE_REPEAT_COUNT_INVALID"):
                native.parse_issue(issue(body=form(repeats=repeats)), "owner")
        for repeats in (None, "_No response_"):
            self.assertEqual(native.parse_issue(issue(body=form(repeats=repeats)), "owner")["repetitions"], {})
        task = native.parse_issue(issue(body=form(repeats="deepseek-v4.1-flash=2")), "owner")
        store = Store(self.root / "window.sqlite3")
        with self.assertRaises(Invalid):
            store.save(dict(task, mode="queued", repetitions={"deepseek-v4.1-flash": True}), [])
        store.save(dict(task, mode="queued"), [])
        queued = store.claim(False)
        sent = []

        @contextmanager
        def fake_site():
            class Site:
                def run(self, model, prompt, attachments, record_send):
                    record_send()
                    sent.append(model)
                    return {"reply": "已保存的回复", "model_ui_after": model}
            yield Site()

        with patch("evaluation.worker.time.monotonic", side_effect=[0, 150]):
            run_task(store, queued, fake_site, deadline=1000)
        result = store.get(queued["id"])
        self.assertEqual(sent, ["deepseek-v4.1-flash"])
        self.assertEqual([case["state"] for case in result["cases"]], ["done", "skipped", "skipped"])
        self.assertEqual(result["cases"][0]["result"]["reply"], "已保存的回复")
        self.assertEqual(result["error"], "RUN_TIME_BUDGET_EXHAUSTED")

    def test_edit_during_preparation_stops_before_send(self):
        client = GitHubFixture([issue()])
        task = native.prepare(client, "workflow_dispatch", "issue", "1", "1")[0]
        send_count = []

        @contextmanager
        def fake_site():
            class Site:
                def run(self, model, prompt, attachments, record_send):
                    client.items[1]["body"] += "\n已调整"
                    record_send()
                    send_count.append(model)
            yield Site()

        self.assertEqual(native.execute(client, [task], self.root, fake_site), 1)
        self.assertEqual(send_count, [])
        self.assertTrue(client.blocked())
        result = json.loads((self.root / "journal.json").read_text())[0]
        self.assertEqual(result["reason"], "ISSUE_CHANGED_AFTER_SELECTION")
        self.assertFalse(result["cost_unknown"])


if __name__ == "__main__":
    unittest.main()
