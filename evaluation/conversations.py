"""Validate and order the independent conversations in a public evaluation."""
import re
from pathlib import PurePosixPath

from scripts.common import Stop
from .store import MAX_REPEATS, MODELS

MAX_SUBTASKS = 10
MAX_ROUNDS = 10
MAX_MESSAGES = 40
MAX_BODY = 65_000
AUTH_PATTERN = re.compile(r"github_pat_[A-Za-z0-9_]{24,}|gh[pousr]_[A-Za-z0-9]{24,}")


def validate_paths(paths):
    if (not isinstance(paths, list) or len(paths) > 3
            or any(not isinstance(path, str) or not path.startswith("evaluation-inputs/")
                   or any(part in ("", ".", "..") for part in path.split("/"))
                   or len(path.encode()) > 512
                   or len(PurePosixPath(path).name.encode()) > 180
                   or any(ord(c) < 32 or c == "\\" or ord(c) == 127 for c in path)
                   for path in paths)
            or len({PurePosixPath(path).name for path in paths}) != len(paths)):
        raise Stop("ISSUE_REFERENCE_PATH_INVALID")
    return paths


def validate_config(config):
    if not isinstance(config, dict) or config.keys() != {"version", "subtasks"} or type(config["version"]) is not int or config["version"] != 2:
        raise Stop("ISSUE_CONVERSATION_VERSION_INVALID")
    subtasks = config["subtasks"]
    if not isinstance(subtasks, list) or not 1 <= len(subtasks) <= MAX_SUBTASKS:
        raise Stop("ISSUE_SUBTASK_COUNT_INVALID")
    total = 0
    for subtask in subtasks:
        if not isinstance(subtask, dict) or subtask.keys() != {"name", "repeats", "rounds"}:
            raise Stop("ISSUE_SUBTASK_STRUCTURE_INVALID")
        name, repeats, rounds = subtask["name"], subtask["repeats"], subtask["rounds"]
        if not isinstance(name, str) or not name.strip() or len(name) > 80 or any(ord(c) < 32 for c in name):
            raise Stop("ISSUE_SUBTASK_NAME_INVALID")
        if type(repeats) is not int or not 1 <= repeats <= MAX_REPEATS:
            raise Stop("ISSUE_REPEAT_COUNT_INVALID")
        if not isinstance(rounds, list) or not 1 <= len(rounds) <= MAX_ROUNDS:
            raise Stop("ISSUE_ROUND_COUNT_INVALID")
        for item in rounds:
            if not isinstance(item, dict) or item.keys() != {"model", "prompt", "paths"}:
                raise Stop("ISSUE_ROUND_STRUCTURE_INVALID")
            model, prompt = item["model"], item["prompt"]
            if not isinstance(model, str) or model not in MODELS:
                raise Stop("ISSUE_MODEL_INVALID")
            if not isinstance(prompt, str) or not prompt.strip() or "\x00" in prompt:
                raise Stop("ISSUE_TITLE_OR_PROMPT_INVALID")
            # Enforce valid Unicode for hand-edited Issue configurations.
            prompt.encode("utf-8")
            validate_paths(item["paths"])
        total += repeats * len(rounds)
    if total > MAX_MESSAGES:
        raise Stop("ISSUE_MESSAGE_COUNT_INVALID")
    return subtasks


def ordered_rounds(subtasks):
    """Yield turns in send order with one-based experiment coordinates."""
    for subtask_number, subtask in enumerate(subtasks, 1):
        for repetition in range(1, subtask["repeats"] + 1):
            for round_number, turn in enumerate(subtask["rounds"], 1):
                yield {**turn, "subtask": subtask_number, "subtask_name": subtask["name"],
                       "repetition": repetition, "repetitions": subtask["repeats"],
                       "round": round_number, "rounds": len(subtask["rounds"])}
