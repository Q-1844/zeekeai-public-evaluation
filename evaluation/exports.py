"""Encode the existing evaluation export formats for GitHub Releases."""
import json
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile


def as_json(value):
    return json.dumps(value, ensure_ascii=False, indent=2)


def content(tasks, form):
    if form == "json":
        return (as_json(tasks) + "\n").encode("utf-8")
    if form == "md":
        sections = []
        for task in tasks:
            sections.append("# " + " ".join(task["title"].splitlines()) + "\n")
            if task.get("execution_source") == "synthetic-fixture":
                sections.append("此结果由合成浏览器夹具生成。\n")
            for case in task["cases"]:
                result = case["result"] or {}
                iteration = case.get("iteration", 1)
                total = case.get("iterations", 1)
                label = f" · 第 {iteration}/{total} 次" if total > 1 else ""
                sections.append(f"## {case['model']}{label}\n")
                sections.append(
                    f"- 状态：{case['state']}\n"
                    f"- 点数：{result.get('cost_points', '未知')}\n"
                    f"- 耗时（秒）：{result.get('duration_seconds', '未知')}\n"
                )
                if case["error"]:
                    sections.append(f"- 错误：`{case['error']}`\n")
                sections.append(result.get("reply", "") + "\n")
        return "\n".join(sections).encode("utf-8")
    tmp = BytesIO()
    try:
        with ZipFile(tmp, "w", ZIP_DEFLATED) as archive:
            for task in tasks:
                folder = f"issue-{task['github_issue']}"
                archive.writestr(f"{folder}/prompt.txt", task["prompt"].encode("utf-8"))
                archive.writestr(f"{folder}/task.json", as_json(task).encode("utf-8"))
                for case in task["cases"]:
                    result = case["result"]
                    if result:
                        ext = "md" if result["reply_format"] == "markdown" else "txt"
                        name = case["model"]
                        if case.get("iterations", 1) > 1:
                            name += f"-run-{case['iteration']:02d}"
                        archive.writestr(f"{folder}/{name}.{ext}", result["reply"].encode("utf-8"))
    except BaseException:
        tmp.close()
        raise

    return tmp.getvalue()
