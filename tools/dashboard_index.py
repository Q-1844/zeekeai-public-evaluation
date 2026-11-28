"""Publish display-only data from completed public Releases, independently of the evaluator."""
import base64
import hashlib
import json
import math
import os
import re
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

REPO = "Q-1844/zeekeai-public-evaluation"
GITHUB = f"https://github.com/{REPO}"
API = f"https://api.github.com/repos/{REPO}"
BRANCH = "dashboard-data"
TAG = re.compile(r"evaluation-(\d+)-(\d+)")
LIMIT = 32 * 1024 * 1024
MAX_REPEATS = 10
MODELS = set(json.loads(
    (Path(__file__).resolve().parents[1] / "config/models.json").read_text(encoding="utf-8")
)["profiles"]["preferred"])


class APIError(Exception):
    def __init__(self, status):
        self.status = status
        super().__init__(f"GitHub API returned HTTP {status}")


def api(path, *, method=None, data=None):
    request = urllib.request.Request(API + path, method=method,
        data=None if data is None else json.dumps(data).encode(),
        headers={"User-Agent": "zeekeai-pages-index", "Accept": "application/vnd.github+json",
                 "Content-Type": "application/json"})
    request.add_unredirected_header("Authorization", "Bearer " + os.environ["GH_TOKEN"])
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return json.load(response)
    except urllib.error.HTTPError as exc:
        raise APIError(exc.code) from None


def conversation_cases(task):
    subtasks = task.get("subtasks")
    if not isinstance(subtasks, list) or not 1 <= len(subtasks) <= 10:
        raise ValueError("invalid conversation subtasks")
    cases = []
    plan = []
    for number, subtask in enumerate(subtasks, 1):
        name, repeats, experiments = subtask["name"], subtask["repeats"], subtask["experiments"]
        if (subtask["number"] != number or not isinstance(name, str) or not 1 <= len(name) <= 80
                or type(repeats) is not int or not 1 <= repeats <= MAX_REPEATS or len(experiments) != repeats):
            raise ValueError("invalid conversation experiments")
        total = len(experiments[0]["rounds"])
        if not 1 <= total <= 10:
            raise ValueError("invalid conversation rounds")
        plan.append({"name": name, "repeats": repeats, "rounds": total})
        for repetition, experiment in enumerate(experiments, 1):
            if experiment["number"] != repetition or len(experiment["rounds"]) != total:
                raise ValueError("invalid conversation repetition")
            for round_number, turn in enumerate(experiment["rounds"], 1):
                if turn["round"] != round_number:
                    raise ValueError("invalid conversation round position")
                cases.append({**turn, "subtask": number, "repetition": repetition, "round": round_number})
    if len(cases) > 40:
        raise ValueError("invalid conversation message count")
    return cases, plan


def parse_report(tasks):
    if not isinstance(tasks, list) or not 1 <= len(tasks) <= 3:
        raise ValueError("unexpected report size or shape")
    public = []
    sources = set()
    for task in tasks:
        if not isinstance(task, dict):
            raise ValueError("unexpected task shape")
        title, issue, cases = task.get("title"), task.get("github_issue"), task.get("cases")
        is_conversation = task.get("conversation_schema") == 2
        plan = None
        if is_conversation:
            cases, plan = conversation_cases(task)
        source = task.get("execution_source")
        if (not isinstance(title, str) or not 1 <= len(title) <= 120
                or type(issue) is not int or not 1 <= issue < 10**10
                or not isinstance(source, str) or source not in ("zeekeai", "synthetic-fixture")
                or not isinstance(cases, list) or not 1 <= len(cases) <= len(MODELS) * MAX_REPEATS):
            raise ValueError("unexpected public task metadata")
        items = []
        for case in cases:
            model, state, result = case.get("model"), case.get("state"), case.get("result")
            if (not isinstance(model, str) or model not in MODELS
                    or state not in ("pending", "preparing", "sending", "done", "failed", "uncertain", "skipped")):
                raise ValueError("unexpected public case metadata")
            points, seconds = None, None
            if isinstance(result, dict):
                found_points = result.get("cost_points")
                found_time = result.get("duration_seconds")
                if type(found_points) is int and 0 <= found_points < 10**9:
                    points = found_points
                if type(found_time) in (float, int) and 0 <= found_time <= 86400 and math.isfinite(found_time):
                    seconds = round(found_time, 2)
            item = {"model": model, "state": state, "points": points, "seconds": seconds}
            if is_conversation:
                item.update({key: case[key] for key in ("subtask", "repetition", "round")})
            else:
                iteration, iterations = case.get("iteration", 1), case.get("iterations", 1)
                if (type(iteration) is not int or type(iterations) is not int
                        or not 1 <= iteration <= iterations <= MAX_REPEATS):
                    raise ValueError("invalid test iteration")
                item.update(iteration=iteration, iterations=iterations)
            items.append(item)
        sources.add(source)
        display = {"issue": issue, "title": title, "cases": items}
        if plan:
            display["subtasks"] = plan
        public.append(display)
    if len(sources) != 1:
        raise ValueError("unexpected mixture of execution sources")
    return {"source": sources.pop(), "tasks": public}


def report_data(release):
    tag = release.get("tag_name", "")
    if release.get("draft") or not isinstance(tag, str) or not (match := TAG.fullmatch(tag)):
        return None
    name = f"zeekeai-results-{match[1]}-{match[2]}.json"
    expected = f"{GITHUB}/releases/download/{tag}/{name}"
    for item in release.get("assets", []):
        if (item.get("name") != name or item.get("browser_download_url") != expected
                or type(item.get("size")) is not int or not 0 < item["size"] <= LIMIT):
            continue
        request = urllib.request.Request(expected, headers={"User-Agent": "zeekeai-pages-index"})
        with urllib.request.urlopen(request, timeout=20) as response:
            if urlsplit(response.url).hostname not in {"github.com", "release-assets.githubusercontent.com"}:
                raise ValueError("unexpected release asset host")
            data = response.read(LIMIT + 1)
        if len(data) != item["size"]:
            raise ValueError("unexpected release asset size")
        digest = item.get("digest")
        if digest and digest != "sha256:" + hashlib.sha256(data).hexdigest():
            raise ValueError("release asset digest mismatch")
        return data
    return None


def report_for(release):
    data = report_data(release)
    return parse_report(json.loads(data)) if data else None


def published_index():
    try:
        api(f"/git/ref/heads/{BRANCH}")
    except APIError as exc:
        if exc.status != 404:
            raise
        main = api("/git/ref/heads/main")
        api("/git/refs", data={"ref": f"refs/heads/{BRANCH}", "sha": main["object"]["sha"]})
    try:
        existing = api(f"/contents/results.json?ref={BRANCH}")
    except APIError as exc:
        if exc.status != 404:
            raise
        return {}, None
    data = json.loads(base64.b64decode(existing["content"]))
    if data.get("schema") != 1 or not isinstance(data.get("results"), dict):
        raise ValueError("invalid existing display index")
    return data["results"], existing["sha"]


def main():
    run = os.getenv("COMPLETED_RUN")
    attempt = os.getenv("COMPLETED_ATTEMPT")
    if run:
        if not run.isdecimal() or not attempt or not attempt.isdecimal():
            raise ValueError("invalid completion event")
        try:
            releases = [api(f"/releases/tags/evaluation-{run}-{attempt}")]
        except APIError as exc:
            if exc.status != 404:
                raise
            print("This run did not publish a result.")
            return
    else:
        releases = api("/releases?per_page=30")
    new = {}
    for release in releases:
        report = report_for(release)
        if report:
            new[release["tag_name"]] = report
    if not new:
        print("No result files to index.")
        return
    previous, sha = published_index()
    merged = {**previous, **new}
    ordered = sorted(merged, key=lambda tag: tuple(map(int, TAG.fullmatch(tag).groups())), reverse=True)[:80]
    results = {tag: merged[tag] for tag in ordered}
    if results == previous:
        print("Public display metrics are already up to date.")
        return
    text = json.dumps({"schema": 1, "results": results}, ensure_ascii=False, indent=2) + "\n"
    update = {"message": "Update public Pages result metrics", "branch": BRANCH,
              "content": base64.b64encode(text.encode()).decode()}
    if sha:
        update["sha"] = sha
    api("/contents/results.json", method="PUT", data=update)
    print(f"Published display metrics for {len(results)} runs.")


if __name__ == "__main__":
    main()
