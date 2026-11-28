"""Write a public, display-only snapshot for the GitHub Pages workbench."""
import base64
import json
import re
from datetime import datetime, timezone
from pathlib import Path

from dashboard_index import APIError, BRANCH, GITHUB, MODELS, TAG, api, report_data

OWNER = 224496659
ACTIONS_BOT = 41898282
TITLE_PREFIX = "[公开评测] "
AUTH_PATTERN = re.compile(r"github_pat_[A-Za-z0-9_]{24,}|gh[pousr]_[A-Za-z0-9]{24,}")
LABEL = "zeeke-eval-review"
MODES = {"仅保存，手动执行", "提交后立即执行", "定时队列"}
DETAIL_BUDGET = 24 * 1024 * 1024


def conversation_dimensions(body):
    config = re.search(r"^### 对话配置\r?\n\r?\n```json\r?\n([\s\S]*?)\r?\n```\s*\Z", body, re.M)
    if not config:
        return None
    try:
        data = json.loads(config[1])
        subtasks = data["subtasks"]
        if data["version"] != 2 or not isinstance(subtasks, list) or not 1 <= len(subtasks) <= 10:
            return None
        if any(type(task["repeats"]) is not int or not 1 <= task["repeats"] <= 10
               or not isinstance(task["rounds"], list) or not 1 <= len(task["rounds"]) <= 10 for task in subtasks):
            return None
        messages = sum(task["repeats"] * len(task["rounds"]) for task in subtasks)
        if 1 <= messages <= 40:
            return {"subtasks": len(subtasks), "conversations": sum(task["repeats"] for task in subtasks),
                    "messages": messages}
    except (ValueError, KeyError, TypeError, RecursionError):
        return None
    return None


def public_tasks():
    personal = api("/issues?state=open&creator=Q-1844&sort=created&direction=desc&per_page=50")
    reviews = api(f"/issues?state=open&labels={LABEL}&per_page=20")
    tasks = {}
    for issue in [*personal, *reviews]:
        title = issue["title"]
        if ("pull_request" in issue or issue["state"] != "open" or not title.startswith(TITLE_PREFIX)
                or (issue.get("user") or {}).get("id") not in {OWNER, ACTIONS_BOT}):
            continue
        if AUTH_PATTERN.search(title):
            title = TITLE_PREFIX + "任务 #" + str(issue["number"])
        # Reconstruct the fields needed by the workbench from allow-listed values.
        # Prompts, comments and attachment paths never enter the data file.
        original = issue.get("body") or ""
        body = re.split(r"^### (?:原始提示词|对话配置)\s*$", original, maxsplit=1, flags=re.M)[0]
        fields = dict(re.findall(r"^### (执行方式|模型|最早执行时间)\r?\n\r?\n([^\r\n]+)", body, re.M))
        models = sorted(model for model in MODELS if model in fields.get("模型", ""))
        mode = fields.get("执行方式", "").strip()
        due = fields.get("最早执行时间", "").strip()
        repeats = []
        repeat_block = re.search(r"^### 重复次数\r?\n\r?\n([\s\S]*?)(?=\r?\n\r?\n### |\Z)", body, re.M)
        if repeat_block:
            for model, count in re.findall(r"^([a-z0-9.-]+)\s*=\s*([1-9]|10)[^\S\r\n]*\r?$",
                                           repeat_block[1], re.M):
                if model in models:
                    repeats.append(f"{model}={count}")
        metadata = [
            ("执行方式", mode if mode in MODES else ""),
            ("模型", ", ".join(models)),
            ("重复次数", "\n".join(repeats)),
            ("最早执行时间", due if re.fullmatch(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}", due) else ""),
        ]
        labels = [{"name": LABEL}] if any(label.get("name") == LABEL for label in issue.get("labels", [])) else []
        tasks[issue["number"]] = {"number": issue["number"], "title": title, "labels": labels,
                                  "body": "\n\n".join(f"### {key}\n\n{value}" for key, value in metadata)}
        structure = conversation_dimensions(original)
        if structure:
            tasks[issue["number"]]["structure"] = structure
    return list(tasks.values())


def public_runs():
    payload = api("/actions/workflows/evaluate.yml/runs?actor=Q-1844&per_page=30")
    fields = ("id", "event", "status", "conclusion", "run_started_at", "created_at")
    return [{key: run.get(key) for key in fields} for run in payload["workflow_runs"]
            if type(run.get("id")) is int and (run.get("actor") or {}).get("id") == OWNER
            and run.get("conclusion") != "skipped"]


def public_releases():
    releases = []
    for release in api("/releases?per_page=30"):
        tag = release.get("tag_name", "")
        match = TAG.fullmatch(tag)
        if not match or release.get("draft"):
            continue
        base = f"zeekeai-results-{match[1]}-{match[2]}"
        names = {base + suffix for suffix in (".md", ".json", ".zip", "-individual-md.zip")}
        assets = [{key: asset.get(key) for key in ("name", "browser_download_url", "size", "digest")}
                  for asset in release.get("assets", []) if asset.get("name") in names
                  and asset.get("browser_download_url") == f"{GITHUB}/releases/download/{tag}/{asset['name']}"]
        releases.append({"tag_name": tag, "published_at": release.get("published_at"), "assets": assets,
                         "name": "模拟" if (release.get("name") or "").startswith("模拟") else ""})
    return releases


def result_index():
    try:
        data = api(f"/contents/results.json?ref={BRANCH}")
    except APIError as error:
        if error.status == 404:
            return {}
        raise
    index = json.loads(base64.b64decode(data["content"]))
    if index.get("schema") != 1 or not isinstance(index.get("results"), dict):
        raise ValueError("invalid public result index")
    for record in index["results"].values():
        for task in record["tasks"]:
            if AUTH_PATTERN.search(task["title"]):
                task["title"] = "任务 #" + str(task["issue"])
            for subtask in task.get("subtasks", []):
                if AUTH_PATTERN.search(subtask["name"]):
                    subtask["name"] = "小任务"
    return index["results"]


def publish_details(releases, index):
    directory = Path("docs/run-details")
    budget = DETAIL_BUDGET
    candidates = [release for release in releases
                  if any(task.get("subtasks") for task in index.get(release["tag_name"], {}).get("tasks", []))]
    for release in candidates[:8]:
        size = next((asset["size"] for asset in release["assets"] if asset["name"].endswith(".json")), 0)
        if type(size) is not int or not 0 < size <= budget:
            continue
        try:
            data = report_data(release)
            if data and not AUTH_PATTERN.search(data.decode("utf-8")):
                directory.mkdir(exist_ok=True)
                (directory / (release["tag_name"] + ".json")).write_bytes(data)
                budget -= len(data)
        except (OSError, ValueError):
            print("A public result preview could not be mirrored.")


def main():
    tasks, runs, releases = public_tasks(), public_runs(), public_releases()
    index = result_index()
    status = {"schema": 1, "captured_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
              "tasks": tasks, "runs": runs, "releases": releases,
              "index": {item["tag_name"]: index[item["tag_name"]] for item in releases
                        if item["tag_name"] in index}}
    Path("docs/workbench-status.json").write_text(
        json.dumps(status, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    publish_details(releases, index)
    print(f"Prepared {len(tasks)} tasks, {len(runs)} runs and {len(releases)} releases.")


if __name__ == "__main__":
    main()
