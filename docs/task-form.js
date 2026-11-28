const REPOSITORY = "Q-1844/zeekeai-public-evaluation";
const HOST = "https://q-1844.github.io";
const ROOT_PATH = "/zeekeai-public-evaluation/";
const WEB = `https://github.com/${REPOSITORY}`;
const API_HOST = "https://api.github.com";
const API = `${API_HOST}/repos/${REPOSITORY}`;
const OWNER_ID = 224496659;
const MAX_REPEATS = 10;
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
const fileInput = $("task-files");
const modeInput = $("task-mode");
const tokenInput = $("task-token");
const auth = $("task-auth");
const clearToken = $("task-clear-token");
const direct = $("direct-submit");
const fallback = $("github-submit");
const selectable = [...$("task-models").querySelectorAll("input")];
const repeatList = $("task-repeat-list");
const repeatFields = new Map();
for (const [model, brand] of MODELS) {
  const row = document.createElement("label");
  row.hidden = true;
  const text = document.createElement("span");
  text.textContent = `${brand} 次数`;
  const input = document.createElement("input");
  input.type = "number";
  input.min = "1";
  input.max = String(MAX_REPEATS);
  input.step = "1";
  input.defaultValue = "1";
  input.inputMode = "numeric";
  row.append(text, input);
  repeatList.append(row);
  repeatFields.set(model, { row, input });
}
const canSubmit = window.top === window && location.origin === HOST
  && [ROOT_PATH, ROOT_PATH + "index.html"].includes(location.pathname);
let busy = false;
let browsing = false;
let listedFiles = null;
let outcomeUnknown = false;
let formWasOpened = false;
let draftSnapshot = null;
let tabToken = "";
let authRevision = 0;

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

function chosenModels() {
  return selectable.filter((button) => button.checked).map((button) => button.value);
}

function updateModels() {
  const models = new Set(chosenModels());
  repeatList.hidden = models.size === 0;
  let total = 0;
  let valid = true;
  for (const [model, { row, input }] of repeatFields) {
    row.hidden = !models.has(model);
    if (row.hidden) continue;
    const count = input.valueAsNumber;
    valid &&= Number.isInteger(count) && count >= 1 && count <= MAX_REPEATS;
    total += count;
  }
  $("task-model-count").textContent = models.size ? `已选 ${models.size} 项${valid ? ` · 共 ${total} 次` : ""}` : "可多选";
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

function resetTask() {
  form.reset();
  outcomeUnknown = false;
  draftSnapshot = null;
  closeAuth();
  $("task-long").hidden = true;
  $("task-long-body").value = "";
  $("task-file-list").hidden = true;
  updateModels();
  updateTime();
}

function openForm(event) {
  if (!dialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const fromBoard = [...document.querySelectorAll("#model-choices [aria-pressed='true']")]
    .map((item) => item.dataset.model);
  if (!formWasOpened || event.currentTarget.id === "preset-link"
      || (!chosenModels().length && fromBoard.length)) {
    for (const input of selectable) input.checked = fromBoard.includes(input.value);
  }
  formWasOpened = true;
  updateModels();
  dialog.showModal();
  $("task-name").focus();
}

function inputPaths() {
  return fileInput.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function last(path) { return path.slice(path.lastIndexOf("/") + 1); }

function validPath(path) {
  const bytes = new TextEncoder();
  return path.startsWith("evaluation-inputs/") && !/[\\\u0000-\u001f\u007f]/.test(path)
    && path.split("/").every((item) => item !== "" && item !== "." && item !== "..")
    && bytes.encode(path).length <= 512 && bytes.encode(last(path)).length <= 180;
}

function taskData() {
  const name = $("task-name").value.trim();
  const prompt = $("task-prompt").value;
  const models = chosenModels();
  const paths = inputPaths();
  const mode = modeInput.value;
  const clock = $("task-time").value;
  if (!name || name.length > 120) {
    $("task-name").focus();
    throw new Error("请填写任务名称，最多 120 字。");
  }
  if (!prompt.trim() || prompt.includes("\u0000")) {
    $("task-prompt").focus();
    throw new Error("请填写有效的提示词。");
  }
  if (!models.length || models.some((id) => !MODELS.has(id))) {
    selectable[0].focus();
    throw new Error("至少选择一个评测模型。");
  }
  const repetitions = [];
  for (const model of models) {
    const { input } = repeatFields.get(model);
    const count = input.valueAsNumber;
    if (!Number.isInteger(count) || count < 1 || count > MAX_REPEATS) {
      input.focus();
      throw new Error(`${MODELS.get(model)} 的重复次数须为 1 至 ${MAX_REPEATS} 的整数。`);
    }
    if (count > 1) repetitions.push(`${model}=${count}`);
  }
  if (paths.length > 3 || paths.some((path) => !validPath(path))
      || new Set(paths.map(last)).size !== paths.length) {
    fileInput.focus();
    throw new Error("请填写 evaluation-inputs/ 下的仓库路径，最多三个，且文件名须互不相同。");
  }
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
  const body = [
    "### 执行方式", MODES.get(mode), "### 公开确认", "- [X] " + PUBLIC,
    "### 模型", models.map((id) => `${MODELS.get(id)} · ${id}`).join(", "),
    ...(repetitions.length ? ["### 重复次数", repetitions.join("\n")] : []),
    "### 最早执行时间", mode === "scheduled" && clock ? clock.replace("T", " ") : EMPTY,
    "### 参考文件", paths.join("\n") || EMPTY, "### 原始提示词", prompt
  ].join("\n\n");
  if (body.length > 65_000) throw new Error("任务正文超过 GitHub 可接受的长度，请缩短提示词。");
  if (/(github_pat_[A-Za-z0-9_]{24,}|gh[pousr]_[A-Za-z0-9]{24,})/.test(title + "\n" + body)) {
    throw new Error("任务中疑似包含 GitHub 凭证。请移除凭证后再提交公开任务。");
  }
  return { title, body };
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

async function listFiles() {
  const box = $("task-file-list");
  if (browsing) return;
  if (!box.hidden) {
    box.hidden = true;
    return;
  }
  if (outcomeUnknown) return;
  browsing = true;
  box.hidden = false;
  const content = document.createElement("p");
  content.textContent = "正在读取仓库文件…";
  box.replaceChildren(content);
  try {
    if (!listedFiles) {
      const response = await fetch(API + "/git/trees/main?recursive=1", {
        credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(9000)
      });
      if (!response.ok) throw new Error();
      const payload = await response.json();
      listedFiles = (payload.tree || []).filter((file) => file.type === "blob" && file.size <= 8 * 1024 * 1024
        && typeof file.path === "string" && validPath(file.path) && file.path !== "evaluation-inputs/README.md")
        .slice(0, 35);
    }
    if (!listedFiles.length) {
      content.textContent = "暂未找到资料，可在 GitHub 上传。";
      return;
    }
    box.replaceChildren(...listedFiles.map((file) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = file.path.slice("evaluation-inputs/".length);
      button.title = file.path;
      button.addEventListener("click", () => {
        const paths = inputPaths();
        if (paths.includes(file.path)) {
          note("该文件已选。");
          return;
        }
        if (paths.length >= 3) {
          note("一项任务最多引用 3 个文件。", true);
          return;
        }
        fileInput.value = [...paths, file.path].join("\n");
        note("已添加参考资料。");
      });
      return button;
    }));
  } catch {
    content.textContent = "暂时无法读取文件。可手动填写仓库路径。";
  } finally {
    browsing = false;
  }
}

function prepareFallback(event) {
  if (busy || outcomeUnknown) {
    event.preventDefault();
    return;
  }
  const task = validated();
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
  return fetch(url, {
    method: payload ? "POST" : "GET", headers,
    body: payload ? JSON.stringify(payload) : undefined,
    credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", redirect: "error",
    signal: AbortSignal.timeout(15_000)
  });
}

function setBusy(value) {
  busy = value;
  direct.disabled = value || outcomeUnknown;
  $("task-close").disabled = value;
  clearToken.disabled = value;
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
  const task = validated();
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
    const response = await apiRequest(API + "/issues", token, task);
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
direct.hidden = !canSubmit;
form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("input", (event) => {
  if (event.target === tokenInput || event.target === $("task-long-body")) return;
  fallback.href = WEB + "/issues/new";
  if (!draftSnapshot) return;
  draftSnapshot = null;
  $("task-long").hidden = true;
  $("task-long-body").value = "";
});
fallback.addEventListener("click", prepareFallback);
direct.addEventListener("click", publish);
clearToken.addEventListener("click", () => {
  forgetTabToken();
  note("已清除本标签页的令牌。");
  direct.focus();
});
$("task-close").addEventListener("click", () => { if (!busy) dialog.close(); });
dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
dialog.addEventListener("close", () => {
  closeAuth();
  if (!outcomeUnknown) note("");
});
window.addEventListener("pagehide", forgetTabToken);
$("task-models").addEventListener("change", updateModels);
repeatList.addEventListener("input", updateModels);
modeInput.addEventListener("change", updateTime);
$("browse-files").addEventListener("click", listFiles);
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
  updateModels();
  dialog.showModal();
}
