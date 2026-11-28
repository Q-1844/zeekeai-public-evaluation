"""Encode the existing evaluation export formats for GitHub Releases."""
import json
import re
from io import BytesIO
from itertools import groupby
from zipfile import ZIP_DEFLATED, ZipFile


def as_json(value):
    return json.dumps(value, ensure_ascii=False, indent=2)


def conversation_report(task):
    subtasks = []
    for number, cases in groupby(task["cases"], key=lambda case: case["subtask"]):
        cases = list(cases)
        first = cases[0]
        experiments = []
        for repetition, turns in groupby(cases, key=lambda case: case["repetition"]):
            rounds = [{key: value for key, value in turn.items()
                       if key not in {"subtask", "subtask_name", "repetition", "repetitions", "rounds"}}
                      for turn in turns]
            experiments.append({"number": repetition, "rounds": rounds})
        subtasks.append({"number": number, "name": first["subtask_name"], "repeats": first["repetitions"],
                         "experiments": experiments})
    return {**{key: value for key, value in task.items() if key != "cases"}, "subtasks": subtasks}


def round_markdown(case, level):
    result = case["result"] or {}
    heading = "#" * level
    prompt = case["prompt"]
    fence = "`" * max(3, 1 + max((len(item) for item in re.findall(r"`+", prompt)), default=0))
    lines = [f"{heading} 第 {case['round']}/{case['rounds']} 轮 · {case['model']}",
             f"- 状态：{case['state']}", f"- 点数：{result.get('cost_points', '未知')}",
             f"- 耗时（秒）：{result.get('duration_seconds', '未知')}"]
    if case["error"]:
        lines.append(f"- 错误：`{case['error']}`")
    if case["reference_files"]:
        lines.append("- 参考文件：" + "、".join(ref["path"] for ref in case["reference_files"]))
    return "\n".join(lines) + f"\n\n**原始提示词**\n\n{fence}\n{prompt}\n{fence}\n\n**原始回复**\n\n" + result.get("reply", "")


def content(tasks, form):
    if form == "json":
        records = [conversation_report(task) if task.get("conversation_schema") == 2 else task for task in tasks]
        return (as_json(records) + "\n").encode("utf-8")
    if form == "md":
        sections = []
        for task in tasks:
            sections.append("# " + " ".join(task["title"].splitlines()) + "\n")
            if task.get("execution_source") == "synthetic-fixture":
                sections.append("此结果由合成浏览器夹具生成。\n")
            if task.get("conversation_schema") == 2:
                sections.append(f"- 任务状态：{task['state']}\n")
                if task.get("error"):
                    sections.append(f"- 任务错误：`{task['error']}`\n")
                for case in task["cases"]:
                    if case["round"] == 1:
                        if case["repetition"] == 1:
                            sections.append(f"## 小任务 {case['subtask']} · {case['subtask_name']}\n")
                        sections.append(f"### 实验 {case['repetition']}/{case['repetitions']}\n")
                    sections.append(round_markdown(case, 4) + "\n")
                continue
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
                        if task.get("conversation_schema") == 2:
                            name = (f"issue-{task['github_issue']}/subtask-{case['subtask']:02d}/"
                                    f"repeat-{case['repetition']:02d}/round-{case['round']:02d}-{case['model']}.md")
                            header = (f"# {task['title']}\n\n## 小任务 {case['subtask']} · {case['subtask_name']}\n\n"
                                      f"### 实验 {case['repetition']}/{case['repetitions']}\n\n")
                            archive.writestr(name, (header + round_markdown(case, 4)).encode("utf-8"))
                            continue
                        iteration = case.get("iteration", 1)
                        name = f"{prefix}{case['model']}-run-{iteration:02d}.md"
                        archive.writestr(name, result["reply"].encode("utf-8"))
        return tmp.getvalue()
