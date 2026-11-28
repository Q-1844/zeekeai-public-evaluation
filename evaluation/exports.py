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
    single_task = len(tasks) == 1
    with BytesIO() as tmp:
        with ZipFile(tmp, "w", ZIP_DEFLATED) as archive:
            for task in tasks:
                prefix = "" if single_task else f"issue-{task['github_issue']}/"
                for case in task["cases"]:
                    result = case["result"]
                    if result:
                        iteration = case.get("iteration", 1)
                        name = f"{prefix}{case['model']}-run-{iteration:02d}.md"
                        archive.writestr(name, result["reply"].encode("utf-8"))
        return tmp.getvalue()
