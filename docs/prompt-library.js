import { openSpatial, closeSpatial, registerSpatial } from "./spatial-focus.js?v=5";
const KEY = "zeekeai.prompt-library.v1";
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_ENTRIES = 100;
const EXAMPLES = [
  ["初始预测", "基线", "根据我给出的资料，以指定时间为信息截止点。写出你的初始预测、关键依据和最可能导致判断失误的不确定因素。"],
  ["反面证据检查", "复核", "回顾上一个判断。列出与它最冲突的证据，区分资料中的事实和假设，并说明什么证据会改变你的结论。"],
  ["概率预测", "概率", "把候选结果定义为互斥事件，给出加总为 100% 的概率。解释主要权重，并指出最敏感的假设。"],
  ["独立审查", "复核", "审查此前的推理与证据。指出逻辑跳跃、未核实的陈述和可能的事后信息，并给出修正意见。"],
  ["最终结论", "汇总", "基于当前对话中的证据，给出最终判断。列出与初始判断相比的变化、原因以及仍无法确认的部分。"]
].map(([name, category, text]) => ({ name, category, text, builtin: true }));
const $ = (id) => document.getElementById(id);

function entry(value) {
  const category = value?.category ?? "";
  if (!value || typeof value.name !== "string" || typeof value.text !== "string"
      || typeof category !== "string" || !value.name.trim() || value.name.length > 80
      || category.length > 40 || !value.text.trim() || value.text.length > 64000
      || value.text.includes("\u0000")) throw new Error("请填写有效的名称和提示词。");
  return { name: value.name.trim(), category: category.trim(), text: value.text };
}

function decode(json) {
  if (new TextEncoder().encode(json).length > MAX_BYTES) throw new Error("JSON 文件不能超过 2 MiB。");
  const value = JSON.parse(json);
  if (value?.version !== 1 || !Array.isArray(value.prompts) || value.prompts.length > MAX_ENTRIES) {
    throw new Error("请选择工作台导出的提示词库 JSON。");
  }
  return value.prompts.map(entry);
}

function encoded(records) {
  return JSON.stringify({ version: 1, prompts: records }, null, 2);
}

export function createPromptLibrary() {
  const dialog = $("prompt-library");
  const edit = $("library-edit");
  const list = $("library-entries");
  const search = $("library-search");
  const feedback = $("library-feedback");
  const file = $("library-file");
  let items = [];
  let editIndex = null;
  let pick = null;
  let readError = false;
  try {
    const data = localStorage.getItem(KEY);
    if (data) items = decode(data);
  } catch { readError = true; }

  function notice(text, error = false) {
    feedback.hidden = !text;
    feedback.textContent = text;
    feedback.classList.toggle("error", error);
  }

  function button(text, click, primary = false) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = `button compact ${primary ? "dark" : "subtle"}`;
    element.textContent = text;
    element.addEventListener("click", click);
    return element;
  }

  function write(records) {
    const data = encoded(records);
    if (records.length > MAX_ENTRIES || new TextEncoder().encode(data).length > MAX_BYTES) {
      notice("提示词库最多 100 条，JSON 合计最多 2 MiB。", true);
      return false;
    }
    try { localStorage.setItem(KEY, data); }
    catch { notice("当前浏览器无法保存提示词库。", true); return false; }
    items = records;
    readError = false;
    return true;
  }

  function startEditor(value = {}, index = null) {
    editIndex = index;
    $("library-name").value = value.name ?? "";
    $("library-category").value = value.category ?? "";
    $("library-text").value = value.text ?? "";
    edit.hidden = false;
    $("library-name").focus();
  }

  function card(item, index) {
    const row = document.createElement("article");
    row.className = "library-entry";
    const heading = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = item.name;
    const meta = document.createElement("small");
    meta.textContent = [item.builtin ? "内置示例" : "我的模板", item.category].filter(Boolean).join(" · ");
    heading.append(title, meta);
    const body = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "查看正文";
    const preview = document.createElement("pre");
    preview.textContent = item.text;
    body.append(summary, preview);
    const controls = document.createElement("div");
    controls.className = "task-actions";
    if (pick) controls.append(button("使用", () => { pick(item.text); closeSpatial(dialog); }, true));
    if (!item.builtin) controls.append(button("编辑", () => startEditor(item, index)));
    controls.append(button("复制模板", () => startEditor({ ...item, name: item.name.slice(0, 75) + " · 副本" })));
    if (!item.builtin) controls.append(button("删除", () => {
      if (write(items.filter((_, position) => position !== index))) {
        edit.hidden = true;
        notice("模板已删除。");
        render();
      }
    }));
    row.append(heading, controls, body);
    return row;
  }

  function render() {
    const query = search.value.trim().toLowerCase();
    const matches = [...items, ...EXAMPLES].flatMap((item, index) =>
      [item.name, item.category, item.text].some((part) => part.toLowerCase().includes(query)) ? [card(item, index)] : []);
    list.replaceChildren(...matches);
    if (!matches.length) {
      const empty = document.createElement("p");
      empty.className = "data-message";
      empty.textContent = "没有找到匹配的模板。";
      list.append(empty);
    }
  }

  function open({ onSelect = null, draft } = {}) {
    pick = onSelect;
    search.value = "";
    edit.hidden = true;
    notice(readError ? "浏览器中的提示词库无法读取。可导入之前的 JSON 备份。" : "", readError);
    render();
    const trigger = document.activeElement;
    openSpatial(dialog, trigger?.closest("dialog") ? null : trigger, trigger);
    if (draft !== undefined) startEditor({ text: draft });
    else search.focus();
  }

  edit.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      const item = entry({ name: $("library-name").value, category: $("library-category").value,
        text: $("library-text").value });
      const next = [...items];
      if (editIndex === null) next.unshift(item);
      else next[editIndex] = item;
      if (write(next)) {
        edit.hidden = true;
        search.value = "";
        notice("已保存到提示词库。");
        render();
      }
    } catch (error) { notice(error.message, true); }
  });
  search.addEventListener("input", render);
  $("library-new").addEventListener("click", () => startEditor());
  $("library-cancel").addEventListener("click", () => { edit.hidden = true; });
  registerSpatial(dialog);
  $("library-close").addEventListener("click", () => closeSpatial(dialog));
  $("library-import").addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const archive = file.files[0];
    file.value = "";
    if (!archive) return;
    try {
      if (archive.size > MAX_BYTES) throw new Error("JSON 文件不能超过 2 MiB。");
      const imported = decode(await archive.text());
      const next = [...new Map([...items, ...imported].map((item) => [JSON.stringify(item), item])).values()];
      if (write(next)) {
        edit.hidden = true;
        notice("已合并导入提示词库。");
        render();
      }
    } catch (error) { notice(error instanceof SyntaxError ? "JSON 格式无效。" : error.message, true); }
  });
  $("library-export").addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([encoded(items)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "zeekeai-prompts.json";
    dialog.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });
  return { open };
}
