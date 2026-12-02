import { createResultViewer } from "./result-detail.js?v=2";

const REPOSITORY = "Q-1844/zeekeai-public-evaluation";
const GITHUB = `https://github.com/${REPOSITORY}`;
const API = `https://api.github.com/repos/${REPOSITORY}`;
const INDEX = API + "/contents/results.json?ref=dashboard-data";
const SNAPSHOT = "./workbench-status.json";
const OWNER = 224496659;
const ACTIONS_BOT = 41898282;
const MODELS = new Map([
  ["gemini-4-argon", "Gemini"], ["glm-5.3", "GLM"], ["kimi-k3.1-pro", "Kimi"],
  ["qwen3.8-max", "Qwen"], ["deepseek-v4.1-flash", "DeepSeek"]
]);
const RUNS_PATH = "/actions/workflows/evaluate.yml/runs?actor=Q-1844&per_page=30";
const RUN_POLL_INTERVAL = 135_000;
const ACTIVE_POLL_INTERVAL = 200_000;
const RUN_RETURN_INTERVAL = 30_000;
const ACTIVE = new Set(["queued", "in_progress", "requested", "waiting", "pending"]);
const RELEASE_TAG = /^evaluation-(\d+)-(\d+)$/;
const PHASES = new Map([
  ["Read owner-authorized public queue", "读取任务"],
  ["Install browser and pinned dependencies", "准备浏览器"],
  ["Run credential-free browser fixture", "执行模拟评测"],
  ["Run selected ZEEKEAI tasks", "执行站点评测"],
  ["Publish verified public result downloads", "发布结果"]
]);
const dates = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", month: "short", day: "numeric", hour: "2-digit",
  minute: "2-digit", hourCycle: "h23"
});
const times = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});
const $ = (id) => document.getElementById(id);
const state = {
  tasks: null, runs: null, releases: null, index: {}, filter: "all", busy: false,
  timer: null, checkingRuns: false, lastRunCheck: 0, retryAt: 0, snapshotAt: null, fallback: new Set()
};
const selected = new Set();
const resultViewer = createResultViewer();

function node(name, text, classes) {
  const result = document.createElement(name);
  if (text !== undefined) result.textContent = text;
  if (classes) result.className = classes;
  return result;
}
function link(text, url, classes) {
  const result = node("a", text, classes);
  result.href = url;
  result.target = "_blank";
  result.rel = "noreferrer";
  return result;
}
function date(value) {
  const valueMs = Date.parse(value);
  return Number.isFinite(valueMs) ? dates.format(valueMs) : "时间未知";
}
function seconds(value) {
  if (!Number.isFinite(value) || value < 0) return "—";
  return value.toLocaleString("zh-CN", { maximumFractionDigits: 2 }) + " 秒";
}
function message(text) { return node("p", text, "data-message"); }
function badge(text, type = "") { return node("span", text, "badge " + type); }

async function json(url, accept = "application/json", cache = "default", timeout = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      credentials: "omit", cache, headers: { Accept: accept }, signal: controller.signal
    });
    if (!response.ok) {
      const error = new Error("HTTP " + response.status);
      error.limited = response.status === 429 || response.headers.get("x-ratelimit-remaining") === "0";
      if (response.status === 403 && !error.limited) {
        const detail = await response.json().catch(() => null);
        error.limited = typeof detail?.message === "string" && /rate limit/i.test(detail.message);
      }
      if (error.limited) {
        const reset = Number(response.headers.get("x-ratelimit-reset")) * 1000;
        const delay = Number(response.headers.get("retry-after")) * 1000;
        const now = Date.now();
        const retry = delay > 0 ? now + delay : reset > now ? reset + 2000 : now + 15 * 60_000;
        state.retryAt = Math.max(state.retryAt, retry);
      }
      throw error;
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function github(path) {
  return json(API + path, "application/vnd.github+json");
}

function getRuns() {
  state.lastRunCheck = Date.now();
  return json(API + RUNS_PATH, "application/vnd.github+json", "no-cache");
}

function isEvaluation(issue) {
  return (Number.isSafeInteger(issue.number) && !issue.pull_request && issue.state === "open"
    && issue.title?.startsWith("[公开评测] ") && [OWNER, ACTIONS_BOT].includes(issue.user?.id));
}

function conversationDimensions(issue) {
  if (issue.structure) return issue.structure;
  const config = /^### 对话配置\r?\n\r?\n```json\r?\n([\s\S]*?)\r?\n```\s*$/m.exec(issue.body || "");
  if (!config) return null;
  try {
    const { version, subtasks } = JSON.parse(config[1]);
    if (version !== 2 || !Array.isArray(subtasks) || subtasks.length < 1 || subtasks.length > 10
        || !subtasks.every((task) => Number.isInteger(task.repeats) && task.repeats >= 1 && task.repeats <= 10
        && Array.isArray(task.rounds) && task.rounds.length >= 1 && task.rounds.length <= 10)) return null;
    const conversations = subtasks.reduce((sum, task) => sum + task.repeats, 0);
    const messages = subtasks.reduce((sum, task) => sum + task.repeats * task.rounds.length, 0);
    return messages <= 40 ? { subtasks: subtasks.length, conversations, messages } : null;
  } catch { return null; }
}

function taskFields(issue) {
  const body = typeof issue.body === "string" ? issue.body.split(/^### (?:原始提示词|对话配置)/m, 1)[0] : "";
  const fields = {};
  for (const match of body.matchAll(/^### (执行方式|模型|最早执行时间)\r?\n\r?\n([^\r\n]+)/gm)) {
    fields[match[1]] = match[2].trim();
  }
  const counts = new Map();
  const repeatField = /^### 重复次数\r?\n\r?\n([\s\S]*?)(?=\r?\n\r?\n### 最早执行时间)/m.exec(body)?.[1] || "";
  for (const line of repeatField.split(/\r?\n/)) {
    const entry = /^([a-z0-9.-]+)\s*=\s*([1-9]|10)$/.exec(line.trim());
    if (entry) counts.set(entry[1], Number(entry[2]));
  }
  const models = [...MODELS].filter(([id]) => fields["模型"]?.includes(id)).map(([id, brand]) => {
    const count = counts.get(id);
    return count > 1 ? `${brand} ×${count}` : brand;
  });
  const dimensions = conversationDimensions(issue);
  const description = dimensions
    ? [`${dimensions.subtasks} 个小任务`, `${dimensions.conversations} 个独立对话`, `${dimensions.messages} 条消息`]
    : models;
  const time = fields["最早执行时间"];
  const review = issue.labels?.some((label) => label.name === "zeeke-eval-review");
  if (review) return { label: "需核对 / 已领取", kind: "review", description: description.join(" · "), review: true };
  if (fields["执行方式"] === "定时队列") {
    const due = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(time) ? time + " 北京时间" : "下次检查";
    return { label: "定时队列", kind: "queued", description: [...description, due].join(" · ") };
  }
  if (fields["执行方式"] === "提交后立即执行") {
    return { label: "等待执行", kind: "running", description: description.join(" · ") };
  }
  return { label: "草稿 / 手动", description: description.join(" · ") };
}

function renderTasks() {
  const container = $("queue-list");
  if (!state.tasks) {
    $("count-pending").textContent = "—";
    container.replaceChildren(message("暂时无法读取任务。仍可打开 GitHub 任务列表。"));
    return;
  }
  const tasks = state.tasks.map((issue) => ({ issue, info: taskFields(issue) }));
  $("count-pending").textContent = String(tasks.filter(({ info }) => !info.review).length);
  if (!tasks.length) {
    const empty = node("div", undefined, "empty-queue");
    const icon = node("span", "✓", "empty-icon");
    icon.setAttribute("aria-hidden", "true");
    const copy = node("div");
    copy.append(node("strong", "队列空闲"), node("p", "新建的草稿和定时任务会显示在这里。"));
    empty.append(icon, copy);
    container.replaceChildren(empty);
    return;
  }
  container.replaceChildren(...tasks.map(({ issue, info }) => {
    const row = node("article", undefined, "queue-item");
    const text = node("div");
    text.append(link(issue.title.slice("[公开评测] ".length), `${GITHUB}/issues/${issue.number}`, "queue-title"),
      node("span", `#${issue.number}${info.description ? " · " + info.description : ""}`, "item-meta"));
    row.append(text, badge(info.label, info.kind));
    return row;
  }));
}

function runStatus(run) {
  if (run.status === "in_progress") return ["运行中", "running"];
  if (ACTIVE.has(run.status)) return ["排队中", "queued"];
  if (run.conclusion === "success") return ["成功", "success"];
  if (run.conclusion === "cancelled") return ["已取消", ""];
  if (run.conclusion === "skipped") return ["已跳过", ""];
  return ["需核对", "failed"];
}

function visibleRuns(payload) {
  return payload.workflow_runs.filter((run) => Number.isSafeInteger(run.id) &&
    run.actor?.id === OWNER && run.conclusion !== "skipped");
}

function renderRuns() {
  const container = $("run-list");
  if (!state.runs) {
    $("count-running").textContent = "—";
    container.replaceChildren(message("暂时无法读取运行记录。仍可打开 Actions。"));
    return;
  }
  const active = state.runs.filter((run) => ACTIVE.has(run.status));
  $("count-running").textContent = state.fallback.has("runs") ? "—" : String(active.length);
  if (!state.runs.length) {
    container.replaceChildren(message("目前没有评测运行记录。"));
    return;
  }
  const ordered = [...active, ...state.runs.filter((run) => !ACTIVE.has(run.status))].slice(0, 4);
  container.replaceChildren(...ordered.map((run) => {
    const row = node("article", undefined, "run-item");
    const text = node("div");
    const title = ({ workflow_dispatch: "手动运行", issues: "提交即运行", schedule: "定时检查" })[run.event] || "评测运行";
    text.append(link(title, `${GITHUB}/actions/runs/${run.id}`, "run-title"),
      node("span", `#${run.id} · ${date(run.run_started_at || run.created_at)}`, "item-meta"));
    row.append(text, state.fallback.has("runs") && ACTIVE.has(run.status)
      ? badge("需刷新状态") : badge(...runStatus(run)));
    return row;
  }));
}

async function roundProgress(run) {
  const issue = state.tasks?.find((item) => item.labels?.some((label) => label.name === "zeeke-eval-review")
    && conversationDimensions(item));
  if (!issue) return null;
  const comments = await github(`/issues/${issue.number}/comments?per_page=100`);
  for (const comment of comments) {
    if (comment.user?.id !== ACTIONS_BOT) continue;
    const [claim, encoded] = (comment.body || "").split("\n", 2);
    if (claim !== `<!-- zeeke-evaluation-claim:${run.id} -->`
        || !encoded?.startsWith("<!-- zeeke-evaluation-progress:") || !encoded.endsWith(" -->")) continue;
    try {
      const data = JSON.parse(encoded.slice("<!-- zeeke-evaluation-progress:".length, -4));
      const counts = [data.completed, data.total, data.subtask, data.repetition, data.repetitions, data.round, data.rounds];
      if (counts.every((value) => Number.isSafeInteger(value) && value >= 0 && value <= 40)
          && data.total > 0 && data.completed <= data.total && MODELS.has(data.model)
          && Array.isArray(data.subtasks) && data.subtasks.length <= 10
          && data.subtasks.every((subtask) => Number.isSafeInteger(subtask.total) && subtask.total > 0 && subtask.total <= 40)) {
        return { issue: issue.number, ...data };
      }
    } catch { return null; }
  }
  return null;
}

async function renderProgress() {
  const container = $("active-run");
  const run = !state.fallback.has("runs") && state.runs?.find((item) => ACTIVE.has(item.status));
  delete container.dataset.activeModel;
  delete container.dataset.completedRounds;
  delete container.dataset.totalRounds;
  container.hidden = !run;
  if (!run) {
    container.replaceChildren();
    return;
  }
  const id = run.id;
  const status = runStatus(run)[0];
  const title = node("div", undefined, "phase-header");
  const current = node("strong", status);
  const meta = node("span", `#${id}`, "phase-label");
  title.append(current, meta);
  container.replaceChildren(title);
  if (run.status !== "in_progress") return;
  try {
    const round = await roundProgress(run).catch(() => null);
    if (!current.isConnected) return;
    if (round) {
      const complete = round.completed === round.total;
      container.dataset.activeModel = round.model;
      container.dataset.completedRounds = String(round.completed);
      container.dataset.totalRounds = String(round.total);
      current.textContent = complete ? `#${round.issue} · 正在发布结果`
        : `#${round.issue} · 小任务 ${round.subtask} · ${MODELS.get(round.model)}`;
      meta.textContent = `${round.completed}/${round.total} 轮已确认`;
      if (!complete) container.append(node("p", `实验 ${round.repetition}/${round.repetitions} · 第 ${round.round}/${round.rounds} 轮 · ${round.model}`, "item-meta"));
      const list = node("div", undefined, "round-progress");
      let previous = 0;
      for (const [index, task] of round.subtasks.entries()) {
        const done = Math.min(task.total, Math.max(0, round.completed - previous));
        list.append(badge(`小任务 ${index + 1} · ${done}/${task.total} 轮`, done === task.total ? "success" : ""));
        previous += task.total;
      }
      container.append(list);
      return;
    }
    if (Date.now() < state.retryAt) return;
    const job = (await github(`/actions/runs/${id}/jobs?per_page=5`)).jobs?.[0];
    if (!current.isConnected || !job?.steps) return;
    const phases = job.steps.filter((step) => PHASES.has(step.name) && step.conclusion !== "skipped");
    if (!phases.length) return;
    const doing = phases.find((step) => step.status === "in_progress");
    current.textContent = doing ? PHASES.get(doing.name) : "等待下一步骤";
    const done = phases.filter((step) => step.status === "completed").length;
    meta.textContent = `${done}/${phases.length} 步完成`;
    const track = node("div", undefined, "phase-track");
    track.setAttribute("aria-hidden", "true");
    for (const step of phases) track.append(node("i", undefined,
      step.status === "completed" ? "complete" : step.status === "in_progress" ? "current" : ""));
    container.append(track);
  } catch {
    if (current.isConnected) current.textContent = "运行中 · 进度见 Actions";
  }
}

function releaseFormat(asset, tag, ext, suffix = "") {
  const parts = RELEASE_TAG.exec(tag);
  const name = parts && `zeekeai-results-${parts[1]}-${parts[2]}${suffix}.${ext}`;
  return name && asset?.name === name && asset.browser_download_url === `${GITHUB}/releases/download/${tag}/${name}`;
}

function summarize(record) {
  const tasks = Array.isArray(record?.tasks) ? record.tasks : [];
  const cases = tasks.flatMap((task) => Array.isArray(task.cases) ? task.cases : []);
  const counts = new Map();
  for (const item of cases) {
    if (!MODELS.has(item.model)) continue;
    const totals = counts.get(item.model) || { planned: 0, completed: 0 };
    totals.planned += 1;
    if (item.state === "done") totals.completed += 1;
    counts.set(item.model, totals);
  }
  const models = [...counts].map(([model, { planned, completed }]) => {
    if (planned === 1) return model;
    return completed === planned ? `${model} ×${planned}` : `${model} ${completed}/${planned} 次`;
  });
  const durations = cases.map((item) => item.seconds).filter((value) => Number.isFinite(value) && value >= 0);
  const points = cases.map((item) => item.points).filter((value) => Number.isSafeInteger(value) && value >= 0);
  return {
    first: tasks[0],
    total: tasks.length,
    models,
    duration: durations.length ? durations.reduce((a, b) => a + b, 0) : null,
    points: points.length ? points.reduce((a, b) => a + b, 0) : null,
    pending: cases.some((item) => item.state === "uncertain")
  };
}

function resultRow(release) {
  const tag = release.tag_name;
  const run = RELEASE_TAG.exec(tag)[1];
  const record = state.index[tag];
  const summary = summarize(record);
  const conversationTasks = record?.tasks?.filter((task) => Array.isArray(task.subtasks)) || [];
  const fixture = record?.source === "synthetic-fixture" || release.name?.startsWith("模拟");
  const title = typeof summary.first?.title === "string"
    ? summary.first.title.replace(new RegExp(" " + run + "$"), "") : fixture ? "模拟浏览器验收" : "公开模型评测";
  const row = node("article", undefined, "result-row");
  const name = node("div", undefined, "result-name");
  name.append(link(title, `${GITHUB}/releases/tag/${tag}`, "result-title"));
  const meta = node("div", undefined, "result-meta");
  meta.append(badge(fixture ? "模拟" : "站点实测", fixture ? "" : "success"),
    node("span", date(release.published_at), "item-meta"));
  if (summary.total > 1) meta.append(node("span", `共 ${summary.total} 项`, "item-meta"));
  if (conversationTasks.length) {
    const subtasks = conversationTasks.flatMap((task) => task.subtasks);
    const cases = conversationTasks.flatMap((task) => task.cases);
    meta.append(node("span", `${subtasks.length} 个小任务 · ${subtasks.reduce((sum, task) => sum + task.repeats, 0)} 个对话 · ${cases.filter((item) => item.state === "done").length}/${cases.length} 轮`, "item-meta"));
  }
  name.append(meta);
  const model = node("div", summary.models.join(" · ") || "—", "result-model");
  const duration = node("div", seconds(summary.duration), "number");
  duration.dataset.label = "响应耗时";
  const points = node("div", summary.points === null ? "—" : `${summary.pending ? "≥ " : ""}${summary.points} 点`, "number");
  points.dataset.label = "点数";
  if (summary.pending) points.title = "实际总点数待核对";
  const buttons = node("div", undefined, "download-links");
  for (const [label, ext] of [["Markdown", "md"], ["JSON", "json"], ["ZIP", "zip"]]) {
    const individualZip = ext === "zip" && release.assets?.find((item) => releaseFormat(item, tag, ext, "-individual-md"));
    const asset = individualZip || release.assets?.find((item) => releaseFormat(item, tag, ext));
    if (asset) {
      if (ext === "json" && conversationTasks.length) {
        const details = node("button", "查看对话", "result-detail-link");
        details.type = "button";
        details.addEventListener("click", () => void resultViewer.open(tag, asset, details));
        buttons.append(details);
      }
      const download = link(label, asset.browser_download_url);
      download.setAttribute("aria-label", `下载 ${title} 的 ${label}`);
      buttons.append(download);
    }
  }
  row.append(name, model, duration, points, buttons);
  return row;
}

function renderHistory() {
  const container = $("history-list");
  if (!state.releases) {
    $("count-results").textContent = "—";
    container.replaceChildren(message("暂时无法读取公开结果。仍可打开 Releases 下载。"));
    return;
  }
  $("count-results").textContent = String(state.releases.length);
  const results = state.releases.filter((release) => {
    const fixture = state.index[release.tag_name]?.source === "synthetic-fixture" || release.name?.startsWith("模拟");
    return state.filter === "all" || (state.filter === "fixture" ? fixture : !fixture);
  });
  if (!results.length) {
    container.replaceChildren(message("当前筛选下没有已发布结果。"));
    return;
  }
  const header = node("div", undefined, "results-head");
  header.setAttribute("aria-hidden", "true");
  for (const label of ["任务", "模型", "响应耗时", "点数", "下载"]) header.append(node("span", label));
  container.replaceChildren(header, ...results.map(resultRow));
}

async function openTasks() {
  const [personal, reviews] = await Promise.allSettled([
    github("/issues?state=open&creator=Q-1844&sort=created&direction=desc&per_page=50"),
    github("/issues?state=open&labels=zeeke-eval-review&per_page=20")
  ]);
  if (personal.status === "rejected") throw personal.reason;
  if (!Array.isArray(personal.value)) throw new Error("Invalid public issue list");
  const reviewList = reviews.status === "fulfilled" && Array.isArray(reviews.value) ? reviews.value : [];
  const both = [...personal.value, ...reviewList];
  return [...new Map(both.filter(isEvaluation).map((issue) => [issue.number, issue])).values()];
}

function watchRuns(delay = state.runs?.some((run) => ACTIVE.has(run.status)) ? ACTIVE_POLL_INTERVAL : RUN_POLL_INTERVAL) {
  clearTimeout(state.timer);
  if (document.hidden) return;
  state.timer = setTimeout(checkRuns, Math.max(delay, state.retryAt - Date.now()));
}

async function checkRuns() {
  if (document.hidden) return;
  if (state.busy || state.checkingRuns) {
    watchRuns();
    return;
  }
  const previous = state.runs;
  state.checkingRuns = true;
  try {
    const runs = visibleRuns(await getRuns());
    // Prefer a newer full sync if the user refreshed while this read was pending.
    if (state.busy || previous !== state.runs) return;
    state.runs = runs;
    state.fallback.delete("runs");
    const completed = previous?.some((run) => ACTIVE.has(run.status)
      && runs.some((current) => current.id === run.id && !ACTIVE.has(current.status)));
    const started = runs.some((run) => ACTIVE.has(run.status)
      && !previous?.some((earlier) => earlier.id === run.id && earlier.status === run.status));
    if (completed || started) {
      void refresh();
      return;
    }
    renderRuns();
    if (Date.now() >= state.retryAt) void renderProgress();
  } catch (error) {
    $("sync-status").textContent = error.limited
      ? "GitHub 读取已限流，可直接使用原生入口" : "运行状态暂未更新，可在 GitHub 查看";
  } finally {
    state.checkingRuns = false;
    if (!state.busy) watchRuns();
  }
}

function renderRecords() {
  renderTasks();
  renderRuns();
  renderHistory();
}

function snapshotNote() {
  return `部分记录来自 ${date(state.snapshotAt)} 的公开快照（北京时间）`;
}

async function loadSnapshot() {
  const snapshot = await json(SNAPSHOT, "application/json", "no-cache", 3500);
  if (snapshot?.schema !== 1 || !Number.isFinite(Date.parse(snapshot.captured_at))) return;
  for (const key of ["tasks", "runs", "releases"]) {
    if ((!state[key] || state.fallback.has(key)) && Array.isArray(snapshot[key])) {
      state[key] = snapshot[key];
      state.fallback.add(key);
    }
  }
  if (snapshot.index && typeof snapshot.index === "object" && !Array.isArray(snapshot.index)) {
    state.index = { ...snapshot.index, ...state.index };
  }
  if (state.fallback.size) {
    state.snapshotAt = snapshot.captured_at;
    $("sync-status").textContent = snapshotNote() + "，正在检查最新状态";
    renderRecords();
  }
}

async function refresh() {
  if (state.busy) return;
  state.busy = true;
  clearTimeout(state.timer);
  $("refresh").disabled = true;
  $("sync-status").textContent = "正在同步 GitHub";
  try {
    const fallback = loadSnapshot().catch(() => {});
    if (Date.now() < state.retryAt) {
      await fallback;
      $("sync-status").textContent = "GitHub 读取已限流" + (state.fallback.size ? "，" + snapshotNote() : "，可在 GitHub 查看");
      watchRuns();
      return;
    }
    const [tasks, runs, releases, index] = await Promise.allSettled([
      openTasks(), getRuns().then(visibleRuns),
      github("/releases?per_page=30").then((items) => items.filter((item) => RELEASE_TAG.test(item.tag_name) && !item.draft)),
      json(INDEX, "application/vnd.github.raw+json"), fallback
    ]);
    for (const [key, result] of Object.entries({ tasks, runs, releases })) {
      if (result.status === "fulfilled") {
        state[key] = result.value;
        state.fallback.delete(key);
      }
    }
    if (index.status === "fulfilled" && index.value?.schema === 1 && index.value.results) {
      state.index = index.value.results;
    }
    renderRecords();
    const failures = [tasks, runs, releases].filter((item) => item.status === "rejected");
    const limited = failures.some((item) => item.reason?.limited);
    const sync = `最近同步 ${times.format(Date.now())} · 北京时间`;
    const needsMetrics = state.releases?.some((item) => !state.index[item.tag_name]);
    $("sync-status").textContent = state.fallback.size ? snapshotNote() + (limited ? " · GitHub 读取已限流" : " · 实时读取暂不可用")
      : limited ? "GitHub 读取已限流，可直接使用原生入口"
      : failures.length ? "部分记录暂未更新，可在 GitHub 查看"
      : needsMetrics ? sync + " · 结果指标待同步" : sync;
    if (!limited && Date.now() >= state.retryAt) void renderProgress();
    watchRuns();
  } finally {
    state.busy = false;
    $("refresh").disabled = false;
  }
}

function updateSelection() {
  $("preset-link").textContent = selected.size ? `编排 ${selected.size} 个模型` : "开始编排";
  $("model-count").textContent = selected.size ? `已选 ${selected.size} 项` : "可多选";
  $("model-note").textContent = selected.size ? "选好的模型会带入任务表单。" : "填写任务时也可以选择。";
}

function markNavigation() {
  const target = ["#queue", "#progress", "#history"].includes(location.hash) ? location.hash : "#overview";
  for (const item of document.querySelectorAll(".nav-item")) {
    const active = item.hash === target;
    item.classList.toggle("active", active);
    if (active) item.setAttribute("aria-current", "location");
    else item.removeAttribute("aria-current");
  }
}

for (const item of document.querySelectorAll("[data-model]")) {
  item.addEventListener("click", () => {
    const id = item.dataset.model;
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    item.setAttribute("aria-pressed", String(selected.has(id)));
    updateSelection();
  });
}
for (const item of document.querySelectorAll("[data-filter]")) {
  item.addEventListener("click", () => {
    state.filter = item.dataset.filter;
    for (const button of document.querySelectorAll("[data-filter]")) {
      button.setAttribute("aria-pressed", String(item === button));
    }
    renderHistory();
  });
}
window.addEventListener("hashchange", markNavigation);
document.addEventListener("visibilitychange", () => {
  watchRuns(Math.max(0, RUN_RETURN_INTERVAL - (Date.now() - state.lastRunCheck)));
});
document.addEventListener("zeeke-task-created", refresh);
$("refresh").addEventListener("click", refresh);
markNavigation();
void refresh();
