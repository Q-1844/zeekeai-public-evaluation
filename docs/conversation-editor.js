const MAX_SUBTASKS = 10;
const MAX_ROUNDS = 10;
const MAX_REPEATS = 10;
const MAX_MESSAGES = 40;
const $ = (id) => document.getElementById(id);

function node(tag, text, classes) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (classes) el.className = classes;
  return el;
}

function action(text, callback, disabled = false, name = text) {
  const button = node("button", text, "button subtle compact");
  button.type = "button";
  button.disabled = disabled;
  button.setAttribute("aria-label", name);
  if (text === "↑" || text === "↓") {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", text === "↑" ? "M12 19V5m-6 6 6-6 6 6" : "M12 5v14m-6-6 6 6 6-6");
    svg.append(path);
    button.replaceChildren(svg);
    button.classList.add("icon-action");
  }
  button.addEventListener("click", callback);
  return button;
}

function field(text, control) {
  const label = node("label", text, "task-field");
  label.append(control);
  return label;
}

export function validPath(path) {
  const bytes = new TextEncoder();
  return path.startsWith("evaluation-inputs/") && !/[\\\u0000-\u001f\u007f]/.test(path)
    && path.split("/").every((part) => part !== "" && part !== "." && part !== "..")
    && bytes.encode(path).length <= 512 && bytes.encode(path.split("/").at(-1)).length <= 180;
}

const pathsFrom = (text) => text.split(/\r?\n/).map((path) => path.trim()).filter(Boolean);
const emptyRound = () => ({ model: "", prompt: "", files: "" });
const defaultSubtask = (position) => ({ name: `小任务 ${position}`, repeats: "1", rounds: [emptyRound()] });

export function createConversationEditor({ models, files, uploadURL, library, onChange }) {
  const area = $("active-subtask");
  const tabs = $("subtask-tabs");
  const add = $("add-subtask");
  const totals = $("conversation-totals");
  let subtasks = [defaultSubtask(1)];
  let active = 0;
  let changed = false;

  function showTotals() {
    const counts = subtasks.map((subtask) => Number(subtask.repeats));
    const valid = counts.every((count) => Number.isInteger(count) && count >= 1 && count <= MAX_REPEATS);
    const conversations = counts.reduce((sum, count) => sum + count, 0);
    const messages = counts.reduce((sum, count, index) => sum + count * subtasks[index].rounds.length, 0);
    totals.replaceChildren(
      node("span", `${subtasks.length} 个小任务`),
      node("span", valid ? `${conversations} 个独立对话` : "请填写有效重复次数"),
      node("strong", valid ? `预计 ${messages} 条消息` : "预计消息数待计算")
    );
    if (valid && messages > MAX_MESSAGES) totals.append(node("small", `超出单任务 ${MAX_MESSAGES} 条消息上限`));
    totals.classList.toggle("over-limit", valid && messages > MAX_MESSAGES);
    subtasks.forEach((subtask, index) => {
      const meta = tabs.children[index]?.querySelector(".subtask-tab-meta");
      if (meta) meta.textContent = `${subtask.rounds.length} 轮 · ${subtask.repeats || "—"} 次重复`;
    });
  }

  function markChanged() {
    changed = true;
    showTotals();
    onChange();
  }

  function redraw() {
    markChanged();
    render();
  }

  function shift(items, index, delta) {
    [items[index], items[index + delta]] = [items[index + delta], items[index]];
  }

  function renameCopy(name) {
    return `${name.slice(0, 75)} · 副本`;
  }

  function renderFiles(turn) {
    const block = node("details", undefined, "round-files");
    const summary = node("summary");
    const updateLabel = () => {
      const count = pathsFrom(turn.files).length;
      summary.textContent = count ? `参考资料 · ${count} 个` : "参考资料 · 选填";
    };
    updateLabel();
    const input = node("textarea");
    input.rows = 2;
    input.setAttribute("aria-label", "本轮参考文件路径");
    input.placeholder = "evaluation-inputs/资料.txt";
    input.value = turn.files;
    input.addEventListener("input", () => {
      turn.files = input.value;
      updateLabel();
      markChanged();
    });
    const fileList = node("div", undefined, "task-file-list");
    fileList.hidden = true;
    const status = node("small");
    status.setAttribute("role", "status");
    const upload = node("a", "上传资料 ↗", "text-link");
    upload.href = uploadURL;
    upload.target = "_blank";
    upload.rel = "noreferrer";
    const browse = action("浏览仓库文件", async () => {
      fileList.hidden = !fileList.hidden;
      if (fileList.hidden) return;
      fileList.replaceChildren(node("p", "正在读取公开资料…"));
      try {
        const existing = await files();
        fileList.replaceChildren(...existing.map(({ path }) => action(path.slice("evaluation-inputs/".length), () => {
          const paths = pathsFrom(turn.files);
          if (paths.includes(path)) { status.textContent = "已选择该文件。"; return; }
          if (paths.length >= 3) { status.textContent = "每轮最多选择 3 个文件。"; return; }
          input.value = [...paths, path].join("\n");
          input.dispatchEvent(new Event("input"));
          status.textContent = "已添加参考文件。";
        })));
        if (!existing.length) fileList.append(node("p", "暂无可选资料，请先上传。"));
      } catch {
        fileList.replaceChildren(node("p", "暂时无法读取仓库，可手动填写路径。"));
      }
    });
    const buttons = node("div", undefined, "task-label-row");
    buttons.append(upload, browse);
    block.append(summary, field("仓库路径，每行一个，最多 3 个", input), buttons, fileList, status);
    return block;
  }

  function renderRound(subtask, turn, index) {
    const section = node("section", undefined, "conversation-round");
    const label = `第 ${index + 1} 轮`;
    section.setAttribute("aria-label", label);
    section.dataset.round = String(index + 1);
    const top = node("div", undefined, "task-label-row");
    const commands = node("div", undefined, "task-actions");
    commands.append(
      action("↑", () => { shift(subtask.rounds, index, -1); redraw(); }, index === 0, `上移${label}`),
      action("↓", () => { shift(subtask.rounds, index, 1); redraw(); }, index === subtask.rounds.length - 1, `下移${label}`),
      action("复制", () => { subtask.rounds.splice(index + 1, 0, { ...turn }); redraw(); },
        subtask.rounds.length >= MAX_ROUNDS, `复制${label}`),
      action("删除", () => { subtask.rounds.splice(index, 1); redraw(); }, subtask.rounds.length === 1, `删除${label}`)
    );
    top.append(node("h4", label), commands);

    const select = node("select");
    for (const [id, brand] of [["", "请选择模型"], ...models]) {
      const option = node("option", id ? `${brand} · ${id}` : brand);
      option.value = id;
      select.append(option);
    }
    select.value = turn.model;
    select.addEventListener("change", () => { turn.model = select.value; markChanged(); });
    const prompt = node("textarea");
    prompt.className = "round-prompt";
    prompt.rows = 5;
    prompt.maxLength = 64000;
    prompt.placeholder = "填写本轮发送给模型的完整内容…";
    prompt.value = turn.prompt;
    const updatePrompt = () => { turn.prompt = prompt.value; markChanged(); };
    prompt.addEventListener("input", updatePrompt);
    const helpers = node("div", undefined, "task-actions round-helpers");
    helpers.append(
      action("从提示词库选取", () => library.open({ onSelect: (text) => {
        prompt.value = text;
        updatePrompt();
      }})),
      action("存入提示词库", () => library.open({ draft: turn.prompt }))
    );
    const controls = node("div", undefined, "round-controls");
    controls.append(field("本轮模型", select), helpers);
    section.append(top, controls, field("本轮提示词", prompt), renderFiles(turn));
    return section;
  }

  function render() {
    tabs.replaceChildren(...subtasks.map((subtask, index) => {
      const tab = action(subtask.name.trim() || `小任务 ${index + 1}`, () => {
        active = index;
        render();
        tabs.children[index].focus();
      });
      tab.classList.add("subtask-tab");
      tab.setAttribute("aria-pressed", String(active === index));
      const title = node("span", subtask.name.trim() || `小任务 ${index + 1}`, "subtask-tab-title");
      const meta = node("small", `${subtask.rounds.length} 轮 · ${subtask.repeats || "—"} 次重复`, "subtask-tab-meta");
      tab.replaceChildren(node("span", String(index + 1).padStart(2, "0"), "subtask-tab-number"), title, meta);
      return tab;
    }));
    add.disabled = subtasks.length >= MAX_SUBTASKS;
    const subtask = subtasks[active];
    const head = node("div", undefined, "subtask-heading");
    const input = node("input");
    input.value = subtask.name;
    input.maxLength = 80;
    input.addEventListener("input", () => {
      subtask.name = input.value;
      const title = subtask.name.trim() || `小任务 ${active + 1}`;
      tabs.children[active].querySelector(".subtask-tab-title").textContent = title;
      tabs.children[active].setAttribute("aria-label", title);
      markChanged();
    });
    const tools = node("div", undefined, "task-actions");
    tools.append(
      action("左移", () => { shift(subtasks, active, -1); active -= 1; redraw(); }, active === 0, "左移小任务"),
      action("右移", () => { shift(subtasks, active, 1); active += 1; redraw(); },
        active === subtasks.length - 1, "右移小任务"),
      action("复制", () => {
        const copy = { name: renameCopy(subtask.name), repeats: subtask.repeats, rounds: subtask.rounds.map((turn) => ({ ...turn })) };
        subtasks.splice(active + 1, 0, copy);
        active += 1;
        redraw();
      }, subtasks.length >= MAX_SUBTASKS, "复制小任务"),
      action("删除", () => {
        subtasks.splice(active, 1);
        active = Math.min(active, subtasks.length - 1);
        redraw();
      }, subtasks.length === 1, "删除小任务")
    );
    head.append(field("小任务名称", input), tools);
    const rounds = node("div", undefined, "conversation-rounds");
    rounds.append(...subtask.rounds.map((round, index) => renderRound(subtask, round, index)));
    const footer = node("div", undefined, "subtask-footer");
    const repeats = node("input");
    repeats.type = "number";
    repeats.min = "1";
    repeats.max = String(MAX_REPEATS);
    repeats.step = "1";
    repeats.inputMode = "numeric";
    repeats.value = subtask.repeats;
    repeats.addEventListener("input", () => { subtask.repeats = repeats.value; markChanged(); });
    footer.append(field("独立重复次数（1–10）", repeats));
    footer.append(node("small", "每次重复都会新开对话，按上方顺序执行全部轮次。"));
    const addRound = action("＋ 添加一轮", () => {
      subtask.rounds.push(emptyRound());
      redraw();
      area.querySelector(".conversation-round:last-child select").focus();
    }, subtask.rounds.length >= MAX_ROUNDS);
    area.replaceChildren(head, rounds, addRound, footer);
    showTotals();
  }

  function invalid(index, message, selector, round = null) {
    active = index;
    render();
    const scope = round === null ? area : area.querySelectorAll(".conversation-round")[round];
    const field = scope.querySelector(selector);
    if (field) {
      const wrapper = field.closest("details");
      if (wrapper) wrapper.open = true;
      field.focus();
    }
    throw new Error(message);
  }

  function read() {
    const plan = subtasks.map((subtask, index) => {
      const name = subtask.name.trim();
      const repeats = Number(subtask.repeats);
      if (!name || /[\u0000-\u001f]/.test(name)) invalid(index, "请填写有效的小任务名称。", ".subtask-heading input");
      if (!Number.isInteger(repeats) || repeats < 1 || repeats > MAX_REPEATS) {
        invalid(index, "每个小任务的独立重复次数为 1–10。", "input[type=number]");
      }
      const rounds = subtask.rounds.map((turn, round) => {
        const prefix = `${name} · 第 ${round + 1} 轮`;
        if (!models.has(turn.model)) invalid(index, `${prefix}：请选择模型。`, "select", round);
        if (!turn.prompt.trim() || turn.prompt.includes("\u0000")) {
          invalid(index, `${prefix}：请填写提示词。`, ".round-prompt", round);
        }
        const paths = pathsFrom(turn.files);
        if (paths.length > 3 || paths.some((path) => !validPath(path))
            || new Set(paths.map((path) => path.split("/").at(-1))).size !== paths.length) {
          invalid(index, `${prefix}：最多引用 3 个仓库路径，文件名须各不相同。`, ".round-files textarea", round);
        }
        return { model: turn.model, prompt: turn.prompt, paths };
      });
      return { name, repeats, rounds };
    });
    if (plan.reduce((sum, task) => sum + task.repeats * task.rounds.length, 0) > MAX_MESSAGES) {
      throw new Error(`每个大任务最多发送 ${MAX_MESSAGES} 条消息，请减少轮次或重复次数。`);
    }
    return plan;
  }

  add.addEventListener("click", () => {
    subtasks.push(defaultSubtask(subtasks.length + 1));
    active = subtasks.length - 1;
    redraw();
    area.querySelector(".subtask-heading input").focus();
  });
  render();
  return {
    read,
    seed(selected) {
      if (changed || !selected.length) return;
      subtasks = selected.map((model) => ({ name: models.get(model), repeats: "1",
        rounds: [{ ...emptyRound(), model }] }));
      active = 0;
      render();
    },
    reset() { subtasks = [defaultSubtask(1)]; active = 0; changed = false; render(); }
  };
}
