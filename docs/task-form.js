import { openSpatial, closeSpatial, registerSpatial } from "./spatial-focus.js?v=5";
import { createConversationEditor, validPath } from "./conversation-editor.js?v=2";
import { createPromptLibrary } from "./prompt-library.js?v=2";

const REPOSITORY = "Q-1844/zeekeai-public-evaluation";
const HOST = "https://q-1844.github.io";
const ROOT_PATH = "/zeekeai-public-evaluation/";
const WEB = `https://github.com/${REPOSITORY}`;
const API_HOST = "https://api.github.com";
const API = `${API_HOST}/repos/${REPOSITORY}`;
const OWNER_ID = 224496659;
const MODELS = new Map([
  ["gemini-4-argon", "Gemini"], ["glm-5.3", "GLM"], ["kimi-k3.1-pro", "Kimi"],
  ["qwen3.8-max", "Qwen"], ["deepseek-v4.1-flash", "DeepSeek"]
]);
const MODES = new Map([
  ["manual", "仅保存，手动执行"], ["immediate", "提交后立即执行"], ["scheduled", "定时队列"]
]);
const PUBLIC = "我确认提示词、参考文件和模型回复均可公开";
const EMPTY = "_No response_";
const ISSUE_TITLE = "[公开评测] ";
const $ = (id) => document.getElementById(id);
const dialog = $("task-dialog");
const form = $("task-form");
const modeInput = $("task-mode");
const tokenInput = $("task-token");
const auth = $("task-auth");
const clearToken = $("task-clear-token");
const direct = $("direct-submit");
const fallback = $("github-submit");
const canSubmit = window.top === window && location.origin === HOST
  && [ROOT_PATH, ROOT_PATH + "index.html"].includes(location.pathname);
let busy = false;
let listedFiles = null;
let outcomeUnknown = false;
let draftSnapshot = null;
let tabToken = "";
let authRevision = 0;
let reviewedBody = null;
const library = createPromptLibrary();
const editor = createConversationEditor({
  models: MODELS,
  files: repositoryFiles,
  uploadURL: WEB + "/upload/main/evaluation-inputs",
  library,
  onChange: invalidateReview
});

function note(text, error = false, issue = null) {
  const box = $("task-feedback");
  box.hidden = !text;
  box.classList.toggle("error", error);
  box.textContent = text;
  if (issue !== null) {
    const link = document.createElement("a");
    link.textContent = issue === 0 ? "检查 GitHub 任务列表 ↗" : `查看 Issue #${issue} ↗`;
    link.href = issue === 0 ? WEB + "/issues" : `${WEB}/issues/${issue}`;
    link.target = "_blank";
    link.rel = "noreferrer";
    box.append(link);
  }
}

function updateTime() {
  const scheduled = modeInput.value === "scheduled";
  $("task-time-field").hidden = !scheduled;
  if (!scheduled) $("task-time").value = "";
}

function closeAuth() {
  tokenInput.value = "";
  auth.hidden = true;
  direct.textContent = "直接提交";
}

function setTabToken(value) {
  tabToken = value;
  $("task-session").hidden = !value;
}

function forgetTabToken() {
  authRevision += 1;
  setTabToken("");
  tokenInput.value = "";
}

function invalidateReview() {
  if (reviewedBody === null) return;
  reviewedBody = null;
  draftSnapshot = null;
  fallback.href = WEB + "/issues/new";
  fallback.hidden = true;
  direct.hidden = true;
  $("review-task").hidden = false;
  $("task-review").hidden = true;
  $("task-long").hidden = true;
  $("task-long-body").value = "";
  closeAuth();
}

function resetTask() {
  form.reset();
  outcomeUnknown = false;
  invalidateReview();
  editor.reset();
  updateTime();
}

async function openForm(event) {
  if (!dialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const trigger = event.currentTarget;
  if (document.fullscreenElement && document.exitFullscreen) {
    await document.exitFullscreen().catch(() => {});
  }
  const fromBoard = [...document.querySelectorAll("#model-choices [aria-pressed='true']")]
    .map((item) => item.dataset.model);
  editor.seed(fromBoard);
  openSpatial(dialog, $("experiment-station"), trigger);
  $("task-name").focus({ preventScroll: true });
}

function taskData() {
  const name = $("task-name").value.trim();
  const mode = modeInput.value;
  const clock = $("task-time").value;
  if (!name || name.length > 120) {
    $("task-name").focus();
    throw new Error("请填写大任务名称，最多 120 字。");
  }
  const subtasks = editor.read();
  if (!MODES.has(mode)) throw new Error("请选择有效的执行方式。");
  if (mode === "scheduled" && clock && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(clock)) {
    $("task-time").focus();
    throw new Error("请按北京时间填写最早执行时间。");
  }
  if (!$("task-consent").checked) {
    $("task-consent").focus();
    throw new Error("请确认任务和结果均可公开。");
  }
  const title = ISSUE_TITLE + name;
  const when = mode === "scheduled" && clock ? clock.replace("T", " ") : EMPTY;
  const fenced = "### 对话配置\n\n" + "```json\n" + JSON.stringify({ version: 2, subtasks }, null, 2) + "\n```";
  const body = [
    "### 执行方式", MODES.get(mode), "### 公开确认", "- [X] " + PUBLIC,
    "### 最早执行时间", when, fenced
  ].join("\n\n");
  if (body.length > 65_000) throw new Error("任务正文超过 GitHub 可接受的长度，请缩短提示词。");
  if (/(github_pat_[A-Za-z0-9_]{24,}|gh[pousr]_[A-Za-z0-9]{24,})/.test(title + "\n" + body)) {
    throw new Error("任务中疑似包含 GitHub 凭证。请移除凭证后再提交公开任务。");
  }
  return { title, body, name, mode, when, subtasks };
}

function reviewTask() {
  if (busy || outcomeUnknown) return;
  const task = validated();
  if (!task) return;
  function text(tag, content) {
    const item = document.createElement(tag);
    item.textContent = content;
    return item;
  }
  const description = [task.name, MODES.get(task.mode), task.when === EMPTY ? "" : task.when + " 北京时间"];
  const content = $("review-content");
  content.replaceChildren(text("p", description.filter(Boolean).join(" · ")));
  for (const [index, subtask] of task.subtasks.entries()) {
    const details = document.createElement("details");
    details.open = index === 0;
    details.append(text("summary", (index + 1) + ". " + subtask.name + " · " + subtask.repeats + " 次独立对话"));
    for (const [round, turn] of subtask.rounds.entries()) {
      const block = document.createElement("div");
      block.className = "review-round";
      block.append(text("strong", "第 " + (round + 1) + " 轮 · " + turn.model), text("pre", turn.prompt));
      if (turn.paths.length) block.append(text("small", "参考文件 · " + turn.paths.join("、")));
      details.append(block);
    }
    content.append(details);
  }
  reviewedBody = task.title + "\n" + task.body;
  $("task-review").hidden = false;
  $("review-task").hidden = true;
  direct.hidden = !canSubmit;
  fallback.hidden = false;
  $("review-title").focus();
  note("");
}

function approved() {
  if (reviewedBody === null) return null;
  const task = validated();
  if (!task || reviewedBody !== task.title + "\n" + task.body) {
    invalidateReview();
    if (task) note("配置已更新，请重新检查后提交。", true);
    return null;
  }
  return task;
}

function validated() {
  try { return taskData(); }
  catch (error) { note(error.message, true); return null; }
}

function issueURL(task, includeBody) {
  const url = new URL(WEB + "/issues/new");
  url.searchParams.set("title", task.title);
  if (includeBody) url.searchParams.set("body", task.body);
  return url.href;
}

function fetchTimed(url, options, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

async function repositoryFiles() {
  if (listedFiles) return listedFiles;
  const response = await fetchTimed(API + "/git/trees/main?recursive=1", {
    credentials: "omit", referrerPolicy: "no-referrer"
  }, 9000);
  if (!response.ok) throw new Error();
  const payload = await response.json();
  listedFiles = (payload.tree || []).filter((file) => file.type === "blob" && file.size <= 8 * 1024 * 1024
    && typeof file.path === "string" && validPath(file.path) && file.path !== "evaluation-inputs/README.md")
    .slice(0, 50);
  return listedFiles;
}

function prepareFallback(event) {
  if (busy || outcomeUnknown) {
    event.preventDefault();
    return;
  }
  const task = approved();
  if (!task) {
    event.preventDefault();
    return;
  }
  closeAuth();
  const url = issueURL(task, true);
  if (url.length <= 3600) {
    $("task-long").hidden = true;
    $("task-long-body").value = "";
    fallback.href = url;
    note("草稿已准备好。在 GitHub 检查后提交。");
    return;
  }
  event.preventDefault();
  draftSnapshot = task;
  $("task-long-body").value = task.body;
  $("github-long").href = issueURL(task, false);
  $("task-long").hidden = false;
  $("copy-task").focus();
  note("任务正文已生成，可复制完整内容。");
}

function apiRequest(url, token, payload) {
  const headers = { Accept: "application/vnd.github+json", Authorization: "Bearer " + token };
  if (payload) headers["Content-Type"] = "application/json";
  return fetchTimed(url, {
    method: payload ? "POST" : "GET", headers,
    body: payload ? JSON.stringify(payload) : undefined,
    credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", redirect: "error",
  }, 15_000);
}

function setBusy(value) {
  busy = value;
  direct.disabled = value || outcomeUnknown;
  $("task-close").disabled = value;
  clearToken.disabled = value;
  $("batch-settings").inert = value;
  $("conversation-editor").inert = value;
  $("task-consent").disabled = value;
  $("edit-review").disabled = value;
  fallback.setAttribute("aria-disabled", String(value || outcomeUnknown));
  direct.textContent = value ? "提交中…" : auth.hidden ? "直接提交" : "确认提交";
}

function unknown() {
  outcomeUnknown = true;
  closeAuth();
  note("未能确认 GitHub 是否已收到任务。请先检查任务列表，避免重复提交。", true, 0);
  const resume = document.createElement("button");
  resume.type = "button";
  resume.className = "task-text-button";
  resume.textContent = "已核对，继续编辑";
  resume.addEventListener("click", () => {
    outcomeUnknown = false;
    setBusy(false);
    note("已恢复编辑。");
  });
  $("task-feedback").append(" ", resume);
}

async function publish() {
  if (!canSubmit || busy || outcomeUnknown) return;
  const task = approved();
  if (!task) return;
  if (auth.hidden && !tabToken) {
    $("task-long").hidden = true;
    auth.hidden = false;
    direct.textContent = "确认提交";
    note("");
    tokenInput.focus();
    return;
  }
  const remember = !auth.hidden && $("task-remember").checked;
  const revision = authRevision;
  let token = auth.hidden ? tabToken : tokenInput.value.trim();
  tokenInput.value = "";
  if (!/^github_pat_[A-Za-z0-9_]{28,}$/.test(token)) {
    token = "";
    note("请输入 GitHub 细粒度访问令牌。", true);
    tokenInput.focus();
    return;
  }
  setBusy(true);
  note("正在核对仓库所有者身份。");
  let sending = false;
  try {
    const owner = await apiRequest(API_HOST + "/user", token);
    if (!owner.ok) {
      if (owner.status === 401) forgetTabToken();
      note(owner.status === 401 ? "GitHub 未接受该令牌。请重新授权，或去 GitHub 确认。"
        : "暂时无法核对 GitHub 身份。请稍后重试，或去 GitHub 确认。", true);
      return;
    }
    const account = await owner.json();
    if (account.id !== OWNER_ID || account.login?.toLowerCase() !== "q-1844") {
      forgetTabToken();
      note("只有仓库所有者 Q-1844 可以从工作台直接提交。", true);
      return;
    }
    note("正在创建公开任务。");
    sending = true;
    const response = await apiRequest(API + "/issues", token, { title: task.title, body: task.body });
    if (response.status !== 201) {
      if ([401, 403, 404].includes(response.status)) {
        forgetTabToken();
        note("GitHub 拒绝创建。请给当前仓库的令牌添加 Issues 读写权限，或去 GitHub 确认。", true);
      } else if (response.status === 422 || response.status === 429) {
        note("GitHub 暂未接受任务。请检查字段、稍后重试，或去 GitHub 确认。", true);
      } else {
        unknown();
      }
      return;
    }
    const issue = await response.json();
    if (!Number.isSafeInteger(issue.number) || issue.number < 1 || issue.user?.id !== OWNER_ID) {
      unknown();
      return;
    }
    if (remember && revision === authRevision) setTabToken(token);
    resetTask();
    note("任务已提交到公开仓库。", false, issue.number);
    document.dispatchEvent(new Event("zeeke-task-created"));
  } catch {
    if (sending) unknown();
    else note("暂时无法连接 GitHub 核对身份。可使用 GitHub 确认。", true);
  } finally {
    token = "";
    tokenInput.value = "";
    setBusy(false);
  }
}

for (const item of document.querySelectorAll("[data-new-task]")) item.addEventListener("click", openForm);
form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("input", (event) => {
  if (event.target === tokenInput || event.target === $("task-long-body") || event.target === $("task-remember")) return;
  invalidateReview();
});
$("review-task").addEventListener("click", reviewTask);
$("edit-review").addEventListener("click", () => { invalidateReview(); $("task-name").focus(); });
$("prompt-library-main").addEventListener("click", () => library.open());
fallback.addEventListener("click", prepareFallback);
direct.addEventListener("click", publish);
clearToken.addEventListener("click", () => {
  forgetTabToken();
  note("已清除本标签页的令牌。");
  direct.focus();
});
$("task-close").addEventListener("click", () => { if (!busy) closeSpatial(dialog); });
dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
registerSpatial(dialog);
dialog.addEventListener("close", () => {
  closeAuth();
  if (!outcomeUnknown) note("");
});
window.addEventListener("pagehide", forgetTabToken);
modeInput.addEventListener("change", updateTime);
$("copy-task").addEventListener("click", async () => {
  if (!draftSnapshot) return;
  try {
    await navigator.clipboard.writeText(draftSnapshot.body);
    note("完整正文已复制。");
  } catch {
    $("task-long-body").focus();
    $("task-long-body").select();
    note("已选中正文。请使用系统复制，再到 GitHub 粘贴。");
  }
});
if (location.hash === "#new-task" && dialog.showModal) {
  openSpatial(dialog, $("experiment-station"));
}
