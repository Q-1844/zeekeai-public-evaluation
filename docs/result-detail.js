import { openSpatial, closeSpatial, registerSpatial } from "./spatial-focus.js?v=5";
const $ = (id) => document.getElementById(id);
const MAX_BYTES = 32 * 1024 * 1024;
const STATES = new Map([
  ["done", "已完成"], ["failed", "失败"], ["uncertain", "发送状态待核对"],
  ["skipped", "未执行"], ["pending", "待执行"], ["sending", "已发送"], ["preparing", "准备中"]
]);

function node(tag, text, classes) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (classes) el.className = classes;
  return el;
}

function renderTurn(turn, position, prompt) {
  const disclosure = node("details", undefined, "result-turn");
  const result = turn.result ?? {};
  const metrics = [
    STATES.get(turn.state) || "状态未知",
    Number.isFinite(result.duration_seconds) ? `${result.duration_seconds} 秒` : "耗时未知",
    Number.isFinite(result.cost_points) ? `${result.cost_points} 点` : "点数未知"
  ];
  disclosure.append(node("summary", `第 ${position} 轮 · ${turn.model} · ${metrics.join(" · ")}`));
  disclosure.addEventListener("toggle", () => {
    if (!disclosure.open || disclosure.children.length > 1) return;
    if (turn.error) disclosure.append(node("p", `状态码 · ${turn.error}`));
    const refs = turn.reference_files?.map((item) => item.path) || [];
    if (refs.length) disclosure.append(node("p", "参考文件 · " + refs.join("、")));
    disclosure.append(node("h4", "原始提示词"), node("pre", typeof prompt === "string" ? prompt : "无记录"),
      node("h4", "原始回复"), node("pre", typeof result.reply === "string" ? result.reply : "暂无已确认回复"));
  });
  return disclosure;
}

function renderReport(tasks) {
  if (!Array.isArray(tasks) || !tasks.length || tasks.length > 3) throw new Error("无效的评测报告");
  return tasks.map((task) => {
    if (typeof task?.title !== "string") throw new Error("无效的评测报告");
    const group = node("section", undefined, "result-group");
    group.append(node("h3", task.title));
    if (task.error) group.append(node("p", `任务状态码 · ${task.error}`));
    if (task.conversation_schema !== 2) {
      if (!Array.isArray(task.cases) || task.cases.length > 50) throw new Error("无效的评测报告");
      task.cases.forEach((turn, index) => group.append(renderTurn(turn, index + 1, task.prompt)));
      return group;
    }
    if (!Array.isArray(task.subtasks) || task.subtasks.length > 10) throw new Error("无效的对话结构");
    for (const subtask of task.subtasks) {
      const section = node("section");
      const experiments = subtask.experiments;
      if (!Array.isArray(experiments) || experiments.length > 10) throw new Error("无效的实验结构");
      const total = experiments.reduce((count, item) => count + item.rounds.length, 0);
      const saved = experiments.reduce((count, item) => count + item.rounds.filter((turn) => turn.state === "done").length, 0);
      section.append(node("h3", `小任务 ${subtask.number} · ${subtask.name}`),
        node("p", `${experiments.length} 次独立实验 · 已确认 ${saved}/${total} 轮`));
      for (const experiment of experiments) {
        if (!Array.isArray(experiment.rounds) || experiment.rounds.length > 10) throw new Error("无效的轮次结构");
        const disclosure = node("details", undefined, "result-experiment");
        const done = experiment.rounds.filter((turn) => turn.state === "done").length;
        disclosure.append(node("summary", `实验 ${experiment.number} · 已确认 ${done}/${experiment.rounds.length} 轮`));
        experiment.rounds.forEach((turn) => disclosure.append(renderTurn(turn, turn.round, turn.prompt)));
        section.append(disclosure);
      }
      group.append(section);
    }
    return group;
  });
}

export function createResultViewer() {
  const dialog = $("result-detail");
  const body = $("detail-content");
  const status = $("detail-status");
  const input = $("detail-file");
  let request = null;

  function showReport(data, note) {
    body.replaceChildren(...renderReport(data));
    status.textContent = note;
  }

  async function open(tag, asset, trigger) {
    request?.abort();
    const controller = new AbortController();
    request = controller;
    body.replaceChildren();
    $("detail-download").href = asset.browser_download_url;
    status.textContent = "正在读取原始回复…";
    const source = trigger?.closest(".result-row");
    openSpatial(dialog, trigger?.closest("dialog") ? null : source, trigger);
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(`./run-details/${tag}.json`, { signal: controller.signal, credentials: "omit" });
      if (!response.ok || Number(response.headers.get("content-length")) > MAX_BYTES) throw new Error();
      const data = await response.json();
      if (request === controller) showReport(data, "展开实验与轮次，可查看完整提示词和回复。");
    } catch {
      if (request === controller) status.textContent = "在线副本暂不可用。下载原始 JSON 后可在这里打开。";
    } finally { clearTimeout(timeout); }
  }

  registerSpatial(dialog);
  $("detail-close").addEventListener("click", () => closeSpatial(dialog));
  dialog.addEventListener("close", () => { request?.abort(); request = null; body.replaceChildren(); });
  $("detail-import").addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    request?.abort();
    const load = new AbortController();
    request = load;
    try {
      if (file.size > MAX_BYTES) throw new Error();
      const content = JSON.parse(await file.text());
      if (load === request) showReport(content, "已打开本地 JSON 结果。");
    } catch {
      if (load === request) status.textContent = "文件无效，请选择从评测结果下载的 JSON。";
    }
  });
  return { open };
}
