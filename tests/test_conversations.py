import json
import os
import tempfile
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

from evaluation import github_native as native
from evaluation.conversations import ordered_rounds
from evaluation.fixture_site import fake_site
from scripts.common import Stop
from test_github_native import GitHubFixture, issue
from tools.dashboard_index import parse_report

DEEPSEEK = "deepseek-v4.1-flash"
GEMINI = "gemini-4-argon"
GLM = "glm-5.3"
KIMI = "kimi-k3.1-pro"
QWEN = "qwen3.8-max"


def turn(model, prompt, paths=()):
    return {"model": model, "prompt": prompt, "paths": list(paths)}


def form(subtasks):
    config = json.dumps({"version": 2, "subtasks": subtasks}, ensure_ascii=False, indent=2)
    return ("### 执行方式\n\n仅保存，手动执行\n\n"
            f"### 公开确认\n\n- [X] {native.CONSENT}\n\n"
            "### 最早执行时间\n\n_No response_\n\n"
            f"### 对话配置\n\n```json\n{config}\n```")


def experiment():
    return [
        {"name": "A 交叉复核", "repeats": 3, "rounds": [
            turn(DEEPSEEK, "  独立线索-A\r\n```\n尾标-A1  ", [native.FIXTURE]),
            turn(GEMINI, "查看前一轮，尾标-A2"),
            turn(GLM, "回顾前一轮，尾标-A3"),
        ]},
        {"name": "B 独立复核", "repeats": 5, "rounds": [
            turn(KIMI, "独立线索-B，尾标-B1"),
            turn(QWEN, "查看前一轮，尾标-B2"),
        ]},
    ]


class ConversationTests(unittest.TestCase):
    def test_schema_preserves_prompt_and_rejects_bad_orders_and_limits(self):
        tasks = experiment()
        parsed = native.parse_issue(issue(body=form(tasks)), "owner")
        self.assertEqual(parsed["subtasks"], tasks)
        rounds = list(ordered_rounds(tasks))
        self.assertEqual(len(rounds), 19)
        self.assertEqual(sum(turn["round"] == 1 for turn in rounds), 8)
        self.assertEqual([(case["subtask"], case["repetition"], case["round"])
                          for case in rounds if case["round"] == 1],
                         [(1, repeat, 1) for repeat in range(1, 4)] + [(2, repeat, 1) for repeat in range(1, 6)])
        for modify, error in (
            (lambda config: config[0].update(repeats=True), "ISSUE_REPEAT_COUNT_INVALID"),
            (lambda config: config[0].update(repeats=11), "ISSUE_REPEAT_COUNT_INVALID"),
            (lambda config: config[0]["rounds"][1].update(model="unknown"), "ISSUE_MODEL_INVALID"),
            (lambda config: config[0]["rounds"][1].update(paths=["evaluation-inputs/../bad"]), "ISSUE_REFERENCE_PATH_INVALID"),
            (lambda config: config[0]["rounds"][1].update(prompt=" "), "ISSUE_TITLE_OR_PROMPT_INVALID"),
            (lambda config: config[0].update(repeats=10, rounds=config[0]["rounds"] * 2), "ISSUE_MESSAGE_COUNT_INVALID"),
        ):
            config = experiment()
            modify(config)
            with self.subTest(error=error), self.assertRaisesRegex(Stop, error):
                native.parse_issue(issue(body=form(config)), "owner")

    @unittest.skipUnless(os.getenv("ZEEKE_OFFLINE_BROWSER_TESTS") == "1", "opt-in Playwright fixture")
    def test_offline_end_to_end_runs_eight_separate_dialogues_and_exports_19_rounds(self):
        plan = experiment()
        client = GitHubFixture([issue(body=form(plan))])
        task = native.prepare(client, "workflow_dispatch", "issue", "1", "1")[0]
        task["synthetic_fixture"] = True
        events = []

        @contextmanager
        def offline():
            with fake_site() as site:
                yield site
                events.extend(site.page.evaluate("window.fixtureEvents"))

        with tempfile.TemporaryDirectory() as directory, patch("evaluation.worker.time.sleep"):
            root = Path(directory)
            self.assertEqual(native.execute(client, [task], root, offline), 0)
            sends = [entry for entry in events if entry["type"] == "send"]
            starts = [entry for entry in events if entry["type"] == "new"]
            self.assertEqual([entry["chat"] for entry in starts], list(range(1, 9)))
            self.assertEqual([(entry["chat"], entry["round"], entry["model"]) for entry in sends],
                             [(i, r, m) for i in range(1, 9)
                              for r, m in enumerate((DEEPSEEK, GEMINI, GLM) if i <= 3 else (KIMI, QWEN), 1)])
            self.assertTrue(all(entry["offline"] and not entry["busy"] for entry in sends))
            files = root / "results"
            report = json.loads((files / "zeekeai-results-123-1.json").read_bytes())
            subtask = report[0]["subtasks"][0]
            self.assertEqual(len(subtask["experiments"]), 3)
            self.assertEqual(subtask["experiments"][0]["rounds"][0]["prompt"], plan[0]["rounds"][0]["prompt"])
            for subgroup in report[0]["subtasks"]:
                for repetition in subgroup["experiments"]:
                    rounds = repetition["rounds"]
                    first = rounds[0]["result"]
                    self.assertNotIn("上轮用户消息", first["reply"])
                    self.assertIn("独立线索", rounds[1]["result"]["reply"])
                    for result in rounds:
                        self.assertEqual(result["state"], "done")
                        self.assertEqual(result["result"]["reply_format"], "markdown")
                        self.assertTrue(result["result"]["reply"].endswith(result["prompt"].splitlines()[-1]))
            index = parse_report(report)["tasks"][0]
            self.assertEqual(len(index["cases"]), 19)
            self.assertEqual(index["cases"][1]["round"], 2)
            self.assertNotIn("prompt", index["cases"][1])
            md = (files / "zeekeai-results-123-1.md").read_bytes().decode()
            self.assertIn("## 小任务 2 · B 独立复核", md)
            self.assertIn("#### 第 2/3 轮 · gemini-4-argon", md)
            with ZipFile(files / "zeekeai-results-123-1.zip") as archive:
                self.assertEqual(len(archive.namelist()), 19)
                names = ["issue-1/subtask-01/repeat-01/round-02-gemini-4-argon.md",
                         "issue-1/subtask-02/repeat-05/round-02-qwen3.8-max.md"]
                self.assertIn("原始提示词", archive.read(names[0]).decode())
                self.assertIn("尾标-B2", archive.read(names[1]).decode())
            self.assertEqual(native.execute(client, [task], root, offline), 1)
            self.assertEqual(len([entry for entry in events if entry["type"] == "send"]), 19)

    @unittest.skipUnless(os.getenv("ZEEKE_OFFLINE_BROWSER_TESTS") == "1", "opt-in Playwright fixture")
    def test_model_switch_that_drops_history_halts_before_next_send(self):
        plan = [experiment()[0]]
        client = GitHubFixture([issue(body=form(plan))])
        task = native.prepare(client, "workflow_dispatch", "issue", "1", "1")[0]
        task["synthetic_fixture"] = True
        events = []

        @contextmanager
        def broken_switch():
            with fake_site() as site:
                site.page.evaluate("document.body.dataset.breakSwitch = 'reset';")
                try:
                    yield site
                finally:
                    events.extend(site.page.evaluate("window.fixtureEvents"))

        with tempfile.TemporaryDirectory() as directory, patch("evaluation.worker.time.sleep"):
            root = Path(directory)
            self.assertEqual(native.execute(client, [task], root, broken_switch), 1)
            self.assertEqual([entry["type"] for entry in events], ["new", "send"])
            report = json.loads((root / "results/zeekeai-results-123-1.json").read_bytes())[0]
            rounds = report["subtasks"][0]["experiments"][0]["rounds"]
            self.assertEqual([item["state"] for item in rounds], ["done", "failed", "skipped"])
            self.assertEqual(report["error"], "CONVERSATION_HISTORY_CHANGED")
