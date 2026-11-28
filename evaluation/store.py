"""SQLite queue and per-model send journal."""
import json
import sqlite3
from collections import Counter
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from scripts.common import CATALOG

MODELS = {key: CATALOG["models"][key]["brand"] for key in CATALOG["profiles"]["preferred"]}
MAX_REPEATS = 10
BEIJING = ZoneInfo("Asia/Shanghai")
HOURS = (0, 8, 16)
MINUTE = 17
MAX_FILE = 8 * 1024 * 1024
MAX_TOTAL = 16 * 1024 * 1024
MAX_REQUEST = MAX_TOTAL + 1024 * 1024
EDITABLE = ("draft", "scheduled", "queued")
SCHEMA = """
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, prompt TEXT NOT NULL,
  state TEXT NOT NULL, due TEXT, created TEXT NOT NULL, updated TEXT NOT NULL,
  error TEXT, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS queue ON tasks(state, due, created);
CREATE TABLE IF NOT EXISTS cases (
  task_id TEXT NOT NULL REFERENCES tasks(id), ordinal INTEGER NOT NULL,
  model TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending',
  result TEXT, error TEXT, started TEXT, finished TEXT,
  PRIMARY KEY(task_id, ordinal)
);
CREATE TABLE IF NOT EXISTS files (
  task_id TEXT NOT NULL REFERENCES tasks(id), name TEXT NOT NULL, data BLOB NOT NULL,
  PRIMARY KEY(task_id, name)
);
CREATE TABLE IF NOT EXISTS control (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""


class Invalid(ValueError):
    pass


class Conflict(ValueError):
    pass


class Missing(ValueError):
    pass


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec="microseconds")


def next_check(after=None):
    local = (after or datetime.now(timezone.utc)).astimezone(BEIJING)
    for hour in HOURS:
        slot = local.replace(hour=hour, minute=MINUTE, second=0, microsecond=0)
        if slot > local:
            return slot.astimezone(timezone.utc).isoformat(timespec="microseconds")
    return (local + timedelta(days=1)).replace(
        hour=HOURS[0], minute=MINUTE, second=0, microsecond=0
    ).astimezone(timezone.utc).isoformat(timespec="microseconds")


class Store:
    def __init__(self, path):
        self.path = Path(path).resolve()
        self.path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        with self.connect(write=None) as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.executescript(SCHEMA)

    @contextmanager
    def connect(self, write=False):
        db = sqlite3.connect(self.path, timeout=15)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("PRAGMA synchronous=FULL")
        try:
            if write:
                db.execute("BEGIN IMMEDIATE")
            elif write is not None:
                db.execute("BEGIN")
            yield db
            db.commit()
        except BaseException:
            db.rollback()
            raise
        finally:
            db.close()

    def _get(self, db, task_id):
        row = db.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
        if not row:
            raise Missing("任务不存在。")
        task = dict(row)
        task["cases"] = []
        for case in db.execute("SELECT * FROM cases WHERE task_id=? ORDER BY ordinal", (task_id,)):
            item = dict(case)
            item.pop("task_id")
            item["result"] = json.loads(item["result"]) if item["result"] is not None else None
            task["cases"].append(item)
        totals = Counter(case["model"] for case in task["cases"])
        occurrences = Counter()
        for case in task["cases"]:
            model = case["model"]
            occurrences[model] += 1
            case.update(iteration=occurrences[model], iterations=totals[model])
        task["files"] = [dict(f) for f in db.execute(
            "SELECT name, length(data) AS size FROM files WHERE task_id=? ORDER BY rowid", (task_id,)
        )]
        return task

    def get(self, task_id):
        with self.connect() as db:
            return self._get(db, task_id)

    def get_many(self, task_ids):
        with self.connect() as db:
            return [self._get(db, task_id) for task_id in task_ids]

    def list(self, offset=0):
        with self.connect() as db:
            tasks = db.execute(
                """SELECT * FROM tasks ORDER BY
                CASE WHEN state='running' THEN 0 WHEN state IN ('queued','scheduled','draft') THEN 1 ELSE 2 END,
                created DESC, id LIMIT 51 OFFSET ?""", (offset,)
            ).fetchall()
            items = []
            for row in tasks[:50]:
                item = dict(row)
                item.pop("prompt")
                cases = db.execute(
                    "SELECT model, state FROM cases WHERE task_id=? ORDER BY ordinal", (row["id"],)
                )
                item["cases"] = [dict(case) for case in cases]
                items.append(item)
            return items, len(tasks) > 50

    def save(self, payload, attachments, task_id=None, *, ordered_models=None):
        title, prompt = payload.get("title"), payload.get("prompt")
        models, mode = payload.get("models"), payload.get("mode")
        keep = payload.get("keep", [])
        if not isinstance(title, str) or not title.strip() or len(title) > 120:
            raise Invalid("请填写 1 至 120 字的任务名称。")
        if (not isinstance(prompt, str) or len(prompt) > 100_000 or "\x00" in prompt
                or (ordered_models is None and not prompt.strip())):
            raise Invalid("请填写有效的提示词，最多 100,000 字。")
        if (not isinstance(models, list) or not models or len(models) > len(MODELS)
                or any(not isinstance(model, str) or model not in MODELS for model in models)
                or len(set(models)) != len(models)):
            raise Invalid("请选择一至五个列表内的模型。")
        repetitions = payload.get("repetitions", {})
        if (not isinstance(repetitions, dict) or any(
                model not in models or type(count) is not int or not 1 <= count <= MAX_REPEATS
                for model, count in repetitions.items())):
            raise Invalid(f"所选模型的重复次数必须是 1 至 {MAX_REPEATS}。")
        if ordered_models is None:
            planned = [model for model in models for _ in range(repetitions.get(model, 1))]
        else:
            planned = list(ordered_models)
            if not planned or set(planned) != set(models):
                raise Invalid("对话配置与模型清单不一致。")
        if mode not in ("draft", "scheduled", "queued"):
            raise Invalid("无效的执行方式。")
        if not isinstance(keep, list) or len(keep) > 3 or any(not isinstance(n, str) for n in keep):
            raise Invalid("无效的附件列表。")
        create_key = payload.get("create_key")
        if create_key is not None:
            try:
                if not isinstance(create_key, str) or UUID(hex=create_key).hex != create_key:
                    raise ValueError
            except ValueError:
                raise Invalid("任务请求标识无效。") from None
        time = timestamp()
        due = next_check() if mode == "scheduled" else None
        with self.connect(write=True) as db:
            if not task_id and create_key and db.execute(
                "SELECT 1 FROM tasks WHERE id=?", (create_key,)
            ).fetchone():
                return self._get(db, create_key)
            if task_id:
                self._editable(db, task_id, payload.get("version"))
                existing = {row["name"]: row["data"] for row in db.execute(
                    "SELECT name,data FROM files WHERE task_id=?", (task_id,)
                )}
                if any(name not in existing for name in keep):
                    raise Invalid("保留的附件不存在，请刷新后重试。")
                attachments = [(name, existing[name]) for name in keep] + attachments
            names = [name for name, _ in attachments]
            if len(names) > 3 or len(set(names)) != len(names):
                raise Invalid("最多上传三个附件，且文件名须互不相同。")
            for name, data in attachments:
                if (not name or len(name.encode("utf-8")) > 180 or name in (".", "..")
                        or any(ord(c) < 32 or c in "\\/\u007f" for c in name)
                        or not data or len(data) > MAX_FILE):
                    raise Invalid("附件文件名无效、文件为空，或单个附件超过 8 MiB。")
            if sum(len(data) for _, data in attachments) > MAX_TOTAL:
                raise Invalid("附件合计不能超过 16 MiB。")
            if task_id:
                db.execute(
                    """UPDATE tasks SET title=?,prompt=?,state=?,due=?,updated=?,version=version+1
                       WHERE id=?""", (title.strip(), prompt, mode, due, time, task_id)
                )
                db.execute("DELETE FROM cases WHERE task_id=?", (task_id,))
                db.execute("DELETE FROM files WHERE task_id=?", (task_id,))
            else:
                task_id = create_key or uuid4().hex
                db.execute(
                    "INSERT INTO tasks(id,title,prompt,state,due,created,updated) VALUES(?,?,?,?,?,?,?)",
                    (task_id, title.strip(), prompt, mode, due, time, time)
                )
            db.executemany(
                "INSERT INTO cases(task_id,ordinal,model) VALUES(?,?,?)",
                ((task_id, i, model) for i, model in enumerate(planned))
            )
            db.executemany("INSERT INTO files VALUES(?,?,?)", ((task_id, n, d) for n, d in attachments))
            return self._get(db, task_id)

    def _editable(self, db, task_id, version):
        row = db.execute("SELECT state,version FROM tasks WHERE id=?", (task_id,)).fetchone()
        if not row:
            raise Missing("任务不存在。")
        if type(version) is not int or row["state"] not in EDITABLE or row["version"] != version:
            raise Conflict("任务状态已改变，请刷新后重试。")
        return row["state"]

    def change(self, task_id, version, new_state):
        with self.connect(write=True) as db:
            old_state = self._editable(db, task_id, version)
            if old_state == new_state:
                return self._get(db, task_id)
            db.execute(
                "UPDATE tasks SET state=?,due=NULL,updated=?,version=version+1 WHERE id=?",
                (new_state, timestamp(), task_id)
            )
            if new_state == "canceled":
                db.execute("UPDATE cases SET state='skipped' WHERE task_id=?", (task_id,))
            return self._get(db, task_id)

    def paused(self):
        with self.connect() as db:
            row = db.execute("SELECT value FROM control WHERE key='paused'").fetchone()
            return row[0] if row else None

    def resume(self):
        with self.connect(write=True) as db:
            db.execute("DELETE FROM control WHERE key='paused'")

    def claim(self, schedule_enabled):
        with self.connect(write=True) as db:
            if db.execute("SELECT 1 FROM control WHERE key='paused'").fetchone():
                return None
            row = db.execute(
                """SELECT id FROM tasks WHERE state='queued' OR (? AND state='scheduled' AND due<=?)
                   ORDER BY CASE WHEN state='queued' THEN 0 ELSE 1 END, created,id LIMIT 1""",
                (bool(schedule_enabled), timestamp())
            ).fetchone()
            if not row:
                return None
            task_id = row["id"]
            db.execute("UPDATE tasks SET state='running',updated=?,version=version+1 WHERE id=?",
                       (timestamp(), task_id))
            task = self._get(db, task_id)
            task["attachments"] = [(f["name"], f["data"]) for f in db.execute(
                "SELECT name,data FROM files WHERE task_id=? ORDER BY rowid", (task_id,)
            )]
            return task

    def case_step(self, task_id, number, before, after, result=None):
        time = timestamp()
        result_json = None if result is None else json.dumps(result, ensure_ascii=False)
        with self.connect(write=True) as db:
            changed = db.execute(
                """UPDATE cases SET state=?,result=?,started=COALESCE(started,?),
                   finished=CASE WHEN ?='done' THEN ? END
                   WHERE task_id=? AND ordinal=? AND state=?""",
                (after, result_json, time, after, time, task_id, number, before)
            ).rowcount
            if not changed:
                raise RuntimeError("CASE_TRANSITION_REJECTED")
            db.execute("UPDATE tasks SET updated=? WHERE id=?", (time, task_id))

    def _fail(self, db, task_id, reason):
        time = timestamp()
        db.execute(
            """UPDATE cases SET state=CASE state WHEN 'sending' THEN 'uncertain'
                         WHEN 'preparing' THEN 'failed' ELSE 'skipped' END,
               error=?,finished=? WHERE task_id=? AND state IN ('pending','preparing','sending')""",
            (reason, time, task_id)
        )
        db.execute("UPDATE tasks SET state='failed',error=?,updated=? WHERE id=? AND state='running'",
                   (reason, time, task_id))
        db.execute("INSERT OR REPLACE INTO control VALUES('paused',?)", (reason,))

    def fail(self, task_id, reason):
        with self.connect(write=True) as db:
            self._fail(db, task_id, reason)

    def recover(self):
        with self.connect(write=True) as db:
            for row in db.execute("SELECT id FROM tasks WHERE state='running'").fetchall():
                task_id = row["id"]
                incomplete = db.execute(
                    "SELECT 1 FROM cases WHERE task_id=? AND state<>'done'", (task_id,)
                ).fetchone()
                if incomplete:
                    self._fail(db, task_id, "WORKER_INTERRUPTED")
                else:
                    db.execute("UPDATE tasks SET state='done',updated=? WHERE id=?",
                               (timestamp(), task_id))

    def finish(self, task_id):
        with self.connect(write=True) as db:
            db.execute("UPDATE tasks SET state='done',updated=? WHERE id=? AND state='running'",
                       (timestamp(), task_id))
