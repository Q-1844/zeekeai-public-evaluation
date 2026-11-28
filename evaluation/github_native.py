"""GitHub Issues and Releases for public-safe ZEEKEAI software evaluations."""
import hashlib
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from scripts.common import Stop, error_code, write_json
from .conversations import AUTH_PATTERN, MAX_BODY, ordered_rounds, validate_config, validate_paths
from .store import BEIJING, MAX_FILE, MAX_REPEATS, MAX_TOTAL, MODELS, Invalid, Store

ROOT = Path("artifacts/github-native")
REPOSITORY = "Q-1844/zeekeai-public-evaluation"
OWNER = "Q-1844"
OWNER_ID = 224496659
REPOSITORY_ID = 1474567889
TITLE = "[公开评测] "
CONSENT = "我确认提示词、参考文件和模型回复均可公开"
EXECUTION_WINDOW = 320 * 60
OUTPUT_CAP = 32 * 1024 * 1024
RUNNING = "zeeke-eval-review"
CLAIM = "<!-- zeeke-evaluation-claim:"
PROGRESS = "<!-- zeeke-evaluation-progress:"
BOT = "github-actions[bot]"
FIXTURE = "evaluation-inputs/acceptance-fixture.txt"
MODES = {"仅保存，手动执行": "manual", "提交后立即执行": "immediate", "定时队列": "scheduled"}
MODEL_OPTIONS = {f"{brand} · {model}": model for model, brand in {
    "gemini-4-argon": "Gemini", "glm-5.3": "GLM", "kimi-k3.1-pro": "Kimi",
    "qwen3.8-max": "Qwen", "deepseek-v4.1-flash": "DeepSeek",
}.items()}
NL = r"\r?\n"
FORM = re.compile(
    rf"\A### 执行方式{NL}{NL}(?P<mode>[^\r\n]+){NL}{NL}"
    rf"### 公开确认{NL}{NL}- \[x\] {CONSENT}{NL}{NL}"
    rf"### 模型{NL}{NL}(?P<models>[^\r\n]+){NL}{NL}"
    rf"(?:### 重复次数{NL}{NL}(?P<repetitions>.*?){NL}{NL})?"
    rf"### 最早执行时间{NL}{NL}(?P<time>[^\r\n]*){NL}{NL}"
    rf"### 参考文件{NL}{NL}(?P<files>.*?){NL}{NL}"
    rf"### 原始提示词{NL}{NL}(?P<prompt>.*)\Z",
    re.DOTALL | re.IGNORECASE
)
CONVERSATION_FORM = re.compile(
    rf"\A### 执行方式{NL}{NL}(?P<mode>[^\r\n]+){NL}{NL}"
    rf"### 公开确认{NL}{NL}- \[x\] {CONSENT}{NL}{NL}"
    rf"### 最早执行时间{NL}{NL}(?P<time>[^\r\n]*){NL}{NL}"
    rf"### 对话配置{NL}{NL}```json{NL}(?P<config>.*?){NL}```\s*\Z",
    re.DOTALL | re.IGNORECASE
)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class GitHub:
    def __init__(self):
        self.repo = os.environ["GITHUB_REPOSITORY"]
        self.owner = os.environ["GITHUB_REPOSITORY_OWNER"]
        self.token = os.environ["GH_TOKEN"]
        self.sha = os.environ["GITHUB_SHA"]
        self.run = os.environ["GITHUB_RUN_ID"]
        if (self.repo != REPOSITORY or self.owner != OWNER
                or os.environ.get("GITHUB_REPOSITORY_ID") != str(REPOSITORY_ID)
                or os.environ.get("GITHUB_REPOSITORY_OWNER_ID") != str(OWNER_ID)
                or not re.fullmatch(r"[0-9a-f]{40}", self.sha) or not self.run.isdecimal()):
            raise Stop("INVALID_GITHUB_CONTEXT")
        self.opener = build_opener(NoRedirect())
        self.run_url = f"https://github.com/{self.repo}/actions/runs/{self.run}"

    def call(self, path, *, data=None, method=None, raw=False):
        request = Request(f"https://api.github.com/repos/{self.repo}{path}",
                          data=json.dumps(data).encode() if data is not None else None,
                          method=method, headers={
                              "Accept": "application/vnd.github.raw+json" if raw else "application/vnd.github+json",
                              "Content-Type": "application/json",
                              "User-Agent": "zeekeai-public-evaluation",
                          })
        request.add_unredirected_header("Authorization", "Bearer " + self.token)
        try:
            with self.opener.open(request, timeout=20) as response:
                if raw:
                    return response.read(MAX_FILE + 1)
                result = response.read()
                return json.loads(result) if result else None
        except HTTPError as exc:
            raise Stop(f"GITHUB_API_{exc.code}") from None

    def pages(self, path, **params):
        page = 1
        while True:
            query = urlencode(dict(params, per_page=100, page=page))
            rows = self.call(f"{path}?{query}")
            yield from rows
            if len(rows) < 100:
                return
            page += 1

    def issue(self, number):
        return self.call(f"/issues/{number}")

    def comment(self, number, message):
        return self.call(f"/issues/{number}/comments", data={"body": message})

    def claimed(self, number):
        return any(
            row.get("user", {}).get("login") == BOT and (row.get("body") or "").startswith(CLAIM)
            for row in self.pages(f"/issues/{number}/comments")
        )

    def blocked(self):
        return any("pull_request" not in row and (
            row.get("user", {}).get("id") == OWNER_ID or row.get("user", {}).get("login") == BOT
        ) for row in self.pages("/issues", state="open", labels=RUNNING))

    def attach_claim(self, number):
        try:
            self.call(f"/labels/{RUNNING}")
        except Stop as exc:
            if str(exc) != "GITHUB_API_404":
                raise
            self.call("/labels", data={
                "name": RUNNING, "color": "D4A72C", "description": "正在评测或等待核对发送结果"
            })
        self.call(f"/issues/{number}/labels", data={"labels": [RUNNING]})
        return self.comment(number, f"{CLAIM}{self.run} -->\n评测已领取。[查看运行进度]({self.run_url})")["id"]

    def conversation_progress(self, comment_id, plan, ordinal, turn):
        if not isinstance(comment_id, int) or comment_id <= 0:
            return
        data = {"completed": ordinal, "total": sum(item["total"] for item in plan), "subtasks": plan,
                **{key: turn[key] for key in ("subtask", "repetition", "repetitions", "round", "rounds", "model")}}
        status = ("正在准备发布结果。" if ordinal == data["total"] else
                  f"正在处理小任务 {data['subtask']}，第 {data['repetition']}/{data['repetitions']} 次实验、"
                  f"第 {data['round']}/{data['rounds']} 轮（{data['model']}）。")
        body = (f"{CLAIM}{self.run} -->\n{PROGRESS}{json.dumps(data, separators=(',', ':'))} -->\n"
                f"评测进度：{ordinal}/{data['total']} 轮已确认。{status}\n"
                f"[查看运行进度]({self.run_url})")
        try:
            self.call(f"/issues/comments/{comment_id}", method="PATCH", data={"body": body})
        except (Stop, OSError, ValueError):
            print("Public round progress temporarily unavailable.")

    def complete(self, number):
        self.call(f"/issues/{number}", method="PATCH", data={"state": "closed", "state_reason": "completed"})
        self.call(f"/issues/{number}/labels/{RUNNING}", method="DELETE")

    def file(self, path):
        return self.call(f"/contents/{quote(path, safe='/')}?ref={self.sha}", raw=True)

    def upload_release_asset(self, release, file):
        mime = {".md": "text/markdown", ".json": "application/json", ".zip": "application/zip"}[file.suffix]
        query = urlencode({"name": file.name})
        request = Request(f"https://uploads.github.com/repos/{self.repo}/releases/{release}/assets?{query}",
                          data=file.read_bytes(), method="POST", headers={
                              "Accept": "application/vnd.github+json",
                              "Content-Type": mime,
                              "User-Agent": "zeekeai-public-evaluation",
                          })
        request.add_unredirected_header("Authorization", "Bearer " + self.token)
        try:
            with self.opener.open(request, timeout=30) as response:
                asset = json.load(response)
        except HTTPError as exc:
            raise Stop(f"GITHUB_RELEASE_UPLOAD_{exc.code}") from None
        if asset.get("state") != "uploaded" or asset.get("name") != file.name:
            raise Stop("GITHUB_RELEASE_ASSET_NOT_CONFIRMED")


def optional(value):
    value = value.strip()
    return "" if value in ("_No response_", "None") else value


def parse_due(value, mode):
    when = optional(value)
    if not when:
        return None
    if mode != "scheduled" or not re.fullmatch(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}", when):
        raise Stop("ISSUE_BEIJING_TIME_INVALID")
    try:
        return datetime.strptime(when, "%Y-%m-%d %H:%M").replace(tzinfo=BEIJING).astimezone(timezone.utc).isoformat()
    except ValueError:
        raise Stop("ISSUE_BEIJING_TIME_INVALID") from None


def parse_issue(issue, owner):
    title, body = issue.get("title", ""), issue.get("body") or ""
    if ("pull_request" in issue or issue.get("state") != "open"
            or issue.get("user", {}).get("login") != owner or not title.startswith(TITLE)
            or (owner == OWNER and issue.get("user", {}).get("id") != OWNER_ID)):
        raise Stop("ISSUE_NOT_OPEN_OR_NOT_OWNED")
    conversation = CONVERSATION_FORM.fullmatch(body)
    match = conversation or FORM.fullmatch(body)
    if not match:
        raise Stop("ISSUE_FORM_STRUCTURE_INVALID")
    mode = MODES.get(match["mode"].strip())
    if not mode:
        raise Stop("ISSUE_EXECUTION_MODE_INVALID")
    name = title.removeprefix(TITLE).strip()
    if not name or len(name) > 120:
        raise Stop("ISSUE_TITLE_OR_PROMPT_INVALID")
    common = {"number": issue["number"], "actor": owner, "title": name, "mode": mode,
              "due": parse_due(match["time"], mode),
              "fingerprint": hashlib.sha256((title + "\x00" + body).encode()).hexdigest()}
    if conversation:
        if len(body) > MAX_BODY or AUTH_PATTERN.search(title + "\n" + body):
            raise Stop("ISSUE_CONVERSATION_CONTENT_INVALID")
        try:
            subtasks = validate_config(json.loads(match["config"]))
        except (ValueError, RecursionError):
            raise Stop("ISSUE_CONVERSATION_JSON_INVALID") from None
        if AUTH_PATTERN.search(json.dumps(subtasks, ensure_ascii=False)):
            raise Stop("ISSUE_CONVERSATION_CONTENT_INVALID")
        return {**common, "subtasks": subtasks}
    options = [part.strip() for part in match["models"].split(",")]
    if (any(option not in MODEL_OPTIONS for option in options)
            or len(set(options)) != len(options)):
        raise Stop("ISSUE_MODEL_INVALID")
    models = [MODEL_OPTIONS[option] for option in options]
    if not set(models).issubset(MODELS):
        raise Stop("ISSUE_MODEL_INVALID")
    repetitions = {}
    for line in optional(match["repetitions"] or "").splitlines():
        if not line.strip():
            continue
        pair = re.fullmatch(r"([a-z0-9.-]+)[ \t]*=[ \t]*([1-9][0-9]?)", line.strip())
        if not pair:
            raise Stop("ISSUE_REPEAT_COUNT_INVALID")
        model, raw_count = pair.groups()
        count = int(raw_count)
        if model not in models or model in repetitions or not 1 <= count <= MAX_REPEATS:
            raise Stop("ISSUE_REPEAT_COUNT_INVALID")
        repetitions[model] = count
    paths = validate_paths([path.strip() for path in optional(match["files"]).splitlines() if path.strip()])
    prompt = match["prompt"]
    if not prompt.strip() or len(prompt) > 100_000 or "\x00" in prompt:
        raise Stop("ISSUE_TITLE_OR_PROMPT_INVALID")
    return {**common, "prompt": prompt, "models": models, "repetitions": repetitions, "paths": paths}


def check_same(client, task):
    now = parse_issue(client.issue(task["number"]), task["actor"])
    if now["fingerprint"] != task["fingerprint"]:
        raise Stop("ISSUE_CHANGED_AFTER_SELECTION")


def loaded_files(client, task, cache=None):
    attachments = []
    metadata = []
    for path in task["paths"]:
        if cache is not None and path in cache:
            data = cache[path]
        else:
            data = client.file(path)
            if cache is not None:
                if sum(map(len, cache.values())) + len(data) > 4 * MAX_TOTAL:
                    raise Stop("ISSUE_ALL_REFERENCE_FILES_TOO_LARGE")
                cache[path] = data
        if not data or len(data) > MAX_FILE or data.startswith(b"version https://git-lfs.github.com/spec/v1\n"):
            raise Stop("ISSUE_FILE_EMPTY_LARGE_OR_LFS")
        if sum(len(item[1]) for item in attachments) + len(data) > MAX_TOTAL:
            raise Stop("ISSUE_REFERENCE_TOTAL_TOO_LARGE")
        attachments.append((PurePosixPath(path).name, data))
        metadata.append({"path": path, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()})
    return attachments, metadata


def load_rounds(client, subtasks, credentials):
    cache = {}
    rounds = list(ordered_rounds(subtasks))
    for turn in rounds:
        check_credentials(turn["subtask_name"] + "\n" + turn["prompt"], credentials)
        turn["attachments"], turn["reference_files"] = loaded_files(client, turn, cache)
    for name, data in cache.items():
        check_credentials(name + "\n" + data.decode("utf-8", errors="replace"), credentials)
    return rounds


def annotate_rounds(report, rounds):
    report["conversation_schema"] = 2
    del report["prompt"], report["files"]
    for case, turn in zip(report["cases"], rounds, strict=True):
        del case["iteration"], case["iterations"]
        case.update({key: turn[key] for key in ("subtask", "subtask_name", "repetition", "repetitions", "round",
                                               "rounds", "prompt", "reference_files")})


def digest_status(task, report, client):
    state = report["state"]
    actual = [case["result"] for case in report["cases"] if case["result"] is not None]
    result = {"issue": task["number"], "state": state, "reason": report["error"],
              "synthetic_fixture": bool(task.get("synthetic_fixture")),
              "planned_count": len(report["cases"]), "saved_count": len(actual),
              "confirmed_points": sum(item["cost_points"] for item in actual),
              "cost_unknown": any(case["state"] == "uncertain" for case in report["cases"])}
    if task.get("acceptance"):
        marker = client.file(FIXTURE).decode().strip()
        replies = [item["reply"] for item in actual]
        planned = len(report["cases"])
        sent = sum(case["state"] in ("done", "uncertain") for case in report["cases"])
        acceptance = {
            "attachment_marker": bool(replies) and all(marker in reply for reply in replies),
            "end_marker": bool(replies) and all(f"END_{client.run}" in reply for reply in replies),
            "reply_characters": min(map(len, replies), default=0),
            "native_markdown": bool(actual) and all(item["reply_format"] == "markdown" for item in actual),
            "web_search_off": bool(actual) and all(item["web_search_ui"] == "OFF_CONFIRMED_UI" for item in actual),
            "duration_seconds": sum(item["duration_seconds"] for item in actual),
            "planned_count": planned,
            "sent_count": sent,
        }
        result["acceptance"] = acceptance
        if (sent != planned or len(actual) != planned or acceptance["reply_characters"] < 350
                or not all(acceptance[key] for key in ("attachment_marker", "end_marker", "native_markdown",
                                                       "web_search_off"))):
            result.update(state="failed", reason=report["error"] or "SYNTHETIC_REPLY_CHECK_FAILED")
    return result


def acceptance_issue(client, fixture=False):
    repeat_field = "### 重复次数\n\ndeepseek-v4.1-flash=2\n\n" if fixture else ""
    body = ("### 执行方式\n\n仅保存，手动执行\n\n"
            f"### 公开确认\n\n- [X] {CONSENT}\n\n"
            "### 模型\n\nDeepSeek · deepseek-v4.1-flash\n\n"
            f"{repeat_field}"
            "### 最早执行时间\n\n_No response_\n\n"
            f"### 参考文件\n\n{FIXTURE}\n\n"
            "### 原始提示词\n\n"
            "将附件里唯一的标记原样输出在第一行。随后用五个 Markdown 小标题、共约五百字，"
            "说明如何整理个人笔记。最后一行只写以下标识：\n"
            f"END_{client.run}")
    kind = "模拟浏览器验收" if fixture else "ZEEKEAI 合成实测"
    issue = client.call("/issues", data={"title": f"{TITLE}{kind} {client.run}", "body": body})
    task = parse_issue(issue, BOT)
    task["acceptance"] = True
    task["synthetic_fixture"] = fixture
    return task


def prepare(client, event, mode, number, limit):
    if client.blocked():
        raise Stop("QUEUE_PAUSED_OPEN_REVIEW_ISSUE")
    if event == "workflow_dispatch" and mode in ("acceptance", "fixture"):
        return [acceptance_issue(client, fixture=mode == "fixture")]
    if event == "issues" or (event == "workflow_dispatch" and mode == "issue"):
        if not re.fullmatch(r"[1-9][0-9]{0,9}", number):
            raise Stop("ISSUE_NUMBER_REQUIRED")
        task = parse_issue(client.issue(number), client.owner)
        if event == "issues" and task["mode"] != "immediate":
            return []
        if client.claimed(task["number"]):
            raise Stop("ISSUE_ALREADY_CLAIMED")
        return [task]
    if event not in ("workflow_dispatch", "schedule") or (event == "workflow_dispatch" and mode != "due"):
        raise Stop("UNKNOWN_NATIVE_EVENT")
    if limit not in ("1", "2", "3"):
        raise Stop("MAX_TASKS_MUST_BE_1_TO_3")
    tasks = []
    for issue in client.pages("/issues", state="open", creator=client.owner, sort="created", direction="asc"):
        if "pull_request" in issue or not issue.get("title", "").startswith(TITLE):
            continue
        try:
            task = parse_issue(issue, client.owner)
        except Stop as exc:
            print(f"Issue #{issue['number']} skipped: {error_code(exc)}")
            continue
        if task["mode"] != "scheduled":
            continue
        if task["due"] and datetime.fromisoformat(task["due"]) > datetime.now(timezone.utc):
            continue
        if not client.claimed(task["number"]):
            tasks.append(task)
        if len(tasks) == int(limit):
            break
    return tasks


def output_files(root, run):
    attempt = os.getenv("GITHUB_RUN_ATTEMPT", "1")
    if not run.isdecimal() or not attempt.isdecimal():
        raise Stop("INVALID_RUN_IDENTIFIER")
    return [root / f"zeekeai-results-{run}-{attempt}.{form}" for form in ("md", "json", "zip")]


def export_results(root, reports, run):
    from .exports import content

    root.mkdir(parents=True, exist_ok=True)
    files = output_files(root, run)
    data = [content(reports, file.suffix[1:]) for file in files]
    if any(not item or len(item) > OUTPUT_CAP for item in data):
        raise Stop("PUBLIC_EXPORT_SIZE_LIMIT")
    for file, item in zip(files, data):
        scratch = file.with_suffix(file.suffix + ".tmp")
        scratch.write_bytes(item)
        scratch.replace(file)


def check_credentials(text, values):
    if any(value and value in text for value in values):
        raise Stop("PRIVATE_VALUE_DETECTED")


def release_results(client, root, progress):
    files = output_files(root / "results", client.run)
    if not all(file.is_file() and 0 < file.stat().st_size <= OUTPUT_CAP for file in files):
        return []
    attempt = os.getenv("GITHUB_RUN_ATTEMPT", "1")
    tag = f"evaluation-{client.run}-{attempt}"
    simulation = bool(progress) and all(item.get("synthetic_fixture") for item in progress)
    kind = "模拟浏览器验收" if simulation else "公开模型评测"
    release = client.call("/releases", data={
        "tag_name": tag, "target_commitish": client.sha,
        "name": f"{kind} {client.run}", "draft": True, "prerelease": True,
        "body": f"与本仓库相关的公开评测结果。没有登录记录或账号资料。\n\n[运行详情]({client.run_url})",
    })
    release_id = release["id"]
    for file in files:
        client.upload_release_asset(release_id, file)
    published = client.call(f"/releases/{release_id}", method="PATCH", data={"draft": False, "make_latest": "false"})
    if published.get("tag_name") != tag or published.get("draft"):
        raise Stop("GITHUB_RELEASE_NOT_PUBLISHED")
    names = {file.name for file in files}
    urls = {}
    for item in published.get("assets", []):
        name = item.get("name")
        if name not in names:
            continue
        expected = f"https://github.com/{client.repo}/releases/download/{tag}/{name}"
        if item.get("browser_download_url") == expected:
            urls[Path(name).suffix] = expected
    return [f"[{label}]({urls[ext]})" for label, ext in (("Markdown", ".md"), ("JSON", ".json"), ("ZIP", ".zip"))
            if ext in urls]


def execute(client, tasks, root=ROOT, open_site=None):
    from .worker import CASE_TIME_BUFFER, run_task, site_session

    fixture = bool(tasks) and all(task.get("synthetic_fixture") for task in tasks)
    if fixture and open_site is None:
        from .fixture_site import fake_site
        open_site = fake_site
    site = open_site or site_session
    credentials = [] if fixture else [os.getenv("ZEEKEAI_USERNAME", ""), os.getenv("ZEEKEAI_PASSWORD", "")]
    if not fixture and open_site is None and not all(credentials):
        raise Stop("ZEEKEAI_SECRETS_MISSING")
    results = root / "results"
    journal = root / "journal.json"
    progress, reports = [], []
    deadline = time.monotonic() + EXECUTION_WINDOW
    for task in tasks:
        if deadline - time.monotonic() < CASE_TIME_BUFFER:
            print("Execution window ended. Remaining issues were not claimed.")
            return 0
        number = task["number"]
        claimed = False
        try:
            check_same(client, task)
            if client.claimed(number):
                raise Stop("ISSUE_ALREADY_CLAIMED")
            store = Store(root / f"issue-{number}.sqlite3")
            rounds, file_info = None, []
            if "subtasks" in task:
                check_credentials(task["title"], credentials)
                rounds = load_rounds(client, task["subtasks"], credentials)
                ordered_models = [turn["model"] for turn in rounds]
                selected = store.save(dict(task, mode="queued", prompt="", models=list(dict.fromkeys(ordered_models))),
                                      [], ordered_models=ordered_models)
            else:
                attachments, file_info = loaded_files(client, task)
                check_credentials(task["title"] + "\n" + task["prompt"], credentials)
                for filename, data in attachments:
                    check_credentials(filename + "\n" + data.decode("utf-8", errors="replace"), credentials)
                selected = store.save(dict(task, mode="queued"), attachments)
            queued = store.claim(False)
            if not queued or queued["id"] != selected["id"]:
                raise Stop("LOCAL_QUEUE_CLAIM_FAILED")
            claim_comment = client.attach_claim(number)
            claimed = True
            progress_callback = None
            if rounds and claim_comment:
                plan = [{"total": sub["repeats"] * len(sub["rounds"])} for sub in task["subtasks"]]
                progress_callback = lambda ordinal, turn: client.conversation_progress(claim_comment, plan, ordinal, turn)
            run_task(store, queued, site, before_send=lambda: check_same(client, task),
                     deadline=deadline, rounds=rounds, on_progress=progress_callback)
            report = store.get(queued["id"])
            if progress_callback and report["state"] == "done":
                progress_callback(len(rounds), rounds[-1])
            report.update(github_issue=number, github_commit=client.sha, reference_files=file_info,
                          issue_execution_mode=task["mode"], issue_earliest_at_utc=task["due"],
                          execution_source="synthetic-fixture" if fixture else "zeekeai")
            if rounds:
                annotate_rounds(report, rounds)
                del report["reference_files"]
            serialized = json.dumps(report, ensure_ascii=False)
            check_credentials(serialized, credentials)
            if rounds and AUTH_PATTERN.search(serialized):
                raise Stop("PRIVATE_VALUE_DETECTED")
            reports.append(report)
            result = digest_status(task, report, client)
            export_results(results, reports, client.run)
        except (Stop, Invalid) as exc:
            result = {"issue": number, "reason": error_code(exc) if isinstance(exc, Stop) else "TASK_INPUT_INVALID",
                      "state": "failed"}
        except Exception as exc:
            result = {"issue": number, "reason": error_code(exc), "state": "failed"}
        result["claimed"] = claimed
        progress.append(result)
        write_json(journal, progress)
        print(f"Issue #{number}: {result['state']} {result['reason'] or ''}")
        if result["state"] != "done":
            return 1
    return 0


def finalize(client, tasks, root=ROOT):
    journal = root / "journal.json"
    progress = json.loads(journal.read_text()) if journal.is_file() else []
    try:
        downloads = release_results(client, root, progress)
    except Exception as exc:
        print(f"Public release: {error_code(exc)}")
        downloads = []
    download = "下载公开结果 · " + " · ".join(downloads) if downloads else ""
    rows = ["## GitHub 公开评测", "", f"[运行详情]({client.run_url})"]
    artifact_ok = len(downloads) == 3
    if download:
        rows.append(download)
    for item in progress:
        issue, state = item["issue"], item["state"]
        status = "完成" if state == "done" and artifact_ok else "请核对"
        message = [f"评测状态：**{status}**。", f"[运行详情]({client.run_url})"]
        rows.append(f"- #{issue} · {status}")
        if download:
            message.append(download)
        if "confirmed_points" in item:
            points = item["confirmed_points"]
            suffix = "。实际总点数待核对。" if item["cost_unknown"] else "。"
            message.append(f"已保存 {item['saved_count']}/{item['planned_count']} 次测试，确认 {points} 点{suffix}")
        if item.get("reason"):
            message.append(f"状态码：`{item['reason']}`。")
        if item.get("acceptance"):
            safe = json.dumps(item["acceptance"], ensure_ascii=False)
            rows.append(f"  - 合成验收：`{safe}`")
            message.append(f"合成验收：`{safe}`")
        if item["claimed"] and status != "完成":
            message.append("请先核对站点是否发送、扣点。确认后关闭本 Issue，队列即可领取其他任务。")
        client.comment(issue, "\n\n".join(message))
        if status == "完成":
            client.complete(issue)
    recorded = {item["issue"] for item in progress}
    for task in tasks:
        if task["number"] not in recorded:
            rows.append(f"- #{task['number']} · 此次未写入结果，查看运行步骤")
    with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as summary:
        summary.write("\n".join(rows) + "\n")
    if any(item.get("state") == "done" for item in progress) and not artifact_ok:
        raise Stop("PUBLIC_RELEASE_DOWNLOADS_NOT_CONFIRMED")


def main():
    os.umask(0o077)
    if len(sys.argv) != 2 or sys.argv[1] not in ("prepare", "execute", "finalize"):
        return 2
    try:
        client = GitHub()
        phase = sys.argv[1]
        plan = ROOT / "plan.json"
        if phase == "prepare":
            event = os.environ["GITHUB_EVENT_NAME"]
            number = os.getenv("EVENT_ISSUE") if event == "issues" else os.getenv("DISPATCH_ISSUE")
            mode = os.getenv("DISPATCH_MODE", "")
            if mode != "fixture" and os.getenv("LIVE_CONFIGURED", "").lower() != "true":
                raise Stop("ZEEKEAI_SECRETS_MISSING")
            tasks = prepare(client, event, mode, number or "",
                            os.getenv("DISPATCH_LIMIT") or "1")
            if not tasks:
                print("No eligible tasks. Browser and dependencies skipped.")
                return 0
            write_json(plan, tasks)
            with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as out:
                out.write("ready=true\n")
                out.write("fixture=" + str(bool(tasks[0].get("synthetic_fixture"))).lower() + "\n")
            print("Selected issue numbers:", ", ".join(str(task["number"]) for task in tasks))
        else:
            tasks = json.loads(plan.read_text())
            if phase == "execute":
                return execute(client, tasks)
            finalize(client, tasks)
    except Exception as exc:
        print(f"GitHub native evaluation: {error_code(exc)}")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
