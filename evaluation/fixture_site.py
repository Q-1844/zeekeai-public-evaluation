"""Synthetic DOM exercised by the public acceptance. All network is intercepted."""
from contextlib import contextmanager

from playwright.sync_api import sync_playwright

from scripts.common import CHAT, SITE
from .worker import Site, browser_executable

HOME = """<!doctype html><html lang="zh"><meta charset="utf-8"><title>Fixture</title>
<button id="entry">登录</button><div id="panel" hidden><button id="tab">账号密码</button>
<div id="form" hidden><input placeholder="输入邮箱或手机号"><input type="password" placeholder="输入密码">
<button id="submit">登录</button></div></div><div id="account" hidden><span>当前套餐</span><span>点数余额</span></div>
<script>
entry.onclick=()=>{entry.hidden=true;panel.hidden=false;};
tab.onclick=()=>{form.hidden=false;};
submit.onclick=()=>{panel.hidden=true;account.hidden=false;};
</script></html>"""

CHAT_PAGE = """<!doctype html><html lang="zh"><meta charset="utf-8"><title>Fixture</title>
<span>当前套餐</span><span>点数余额</span>
<button id="new">新对话</button>
<div id="msgs"></div>
<div id="chip"></div><input type="file" multiple hidden>
<textarea placeholder="输入消息"></textarea>
<button id="model" title="每 1M token 消耗：输入 1">deepseek-v4.1-flash</button>
<div data-chat-input-sheet hidden><input placeholder="搜索模型..."><button id="model-option"></button></div>
<button id="web" title="点击关闭联网">联网</button>
<button id="send" hidden><svg class="lucide-send"></svg>发送</button>
<button id="busy" title="停止生成" hidden>停止</button>
<script>
const $ = (id) => document.querySelector(id);
let uploaded = "";
let chatNumber = 0;
let history = [];
window.fixtureEvents = [];
const composer = $("textarea");
const model = $("#model");
const panel = $("[data-chat-input-sheet]");
const search = panel.querySelector("input");
const option = $("#model-option");
model.onclick = () => { panel.hidden = !panel.hidden; };
search.oninput = () => { option.textContent = search.value; };
option.onclick = () => {
    model.textContent = option.textContent;
    panel.hidden = true;
    $("#web").title = "点击关闭联网";
    if (document.body.dataset.breakSwitch === "reset") {
        $("#msgs").replaceChildren();
        history = [];
    }
};
$("#new").onclick = () => {
    $("#msgs").replaceChildren();
    composer.value = "";
    $("#chip").textContent = "";
    $("input[type=file]").value = "";
    uploaded = "";
    history = [];
    chatNumber += 1;
    window.fixtureEvents.push({type: "new", chat: chatNumber});
};
$("#web").onclick = () => { $("#web").title = "点击开启联网"; };
$("input[type=file]").onchange = async event => {
    const file = event.target.files[0];
    uploaded = (await file.text()).trim();
    $("#chip").textContent = file.name;
};
composer.oninput = () => { $("#send").hidden = !composer.value; };
composer.onkeydown = event => {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    const prompt = composer.value;
    const eventInfo = {type: "send", chat: chatNumber, round: history.length + 1, model: model.textContent,
        offline: $("#web").title === "点击开启联网", busy: !$("#busy").hidden};
    window.fixtureEvents.push(eventInfo);
    if (eventInfo.busy) return;
    const previous = history.at(-1);
    history.push(prompt);
    const user = document.createElement("div");
    user.dataset.msgIndex = String((history.length - 1) * 2);
    user.className = "justify-end";
    const bubble = document.createElement("div");
    bubble.className = "whitespace-pre-wrap";
    bubble.style.whiteSpace = "pre-wrap";
    bubble.textContent = prompt;
    user.append(bubble);
    const assistant = document.createElement("div");
    assistant.dataset.msgIndex = String(history.length * 2 - 1);
    const body = document.createElement("div");
    body.className = "space-y-4";
    assistant.append(body);
    $("#msgs").append(user, assistant);
    composer.value = "";
    $("#send").hidden = true;
    $("#busy").hidden = false;
    const reply = uploaded + "\\n合成对话 " + chatNumber + " · " + eventInfo.round + " · " + eventInfo.model
                + (previous ? "\\n上轮用户消息：" + previous : "") + "\\n"
                + "## 合成小节\\n此正文由验收页面产生，用来确认附件和结果的完整性。\\n".repeat(18)
                + "\\n" + prompt.split("\\n").pop();
    $("#chip").textContent = "";
    $("input[type=file]").value = "";
    uploaded = "";
    setTimeout(() => { body.textContent = reply.slice(0, 20); }, 200);
    setTimeout(() => {
        body.textContent = reply;
        $("#busy").hidden = true;
        const download = document.createElement("button");
        download.title = "下载 MD";
        download.textContent = "下载 MD";
        const bill = document.createElement("span");
        bill.textContent = "本次消耗 0 点";
        assistant.append(download, bill);
        download.onclick = () => {
            const url = URL.createObjectURL(new Blob([reply], {type:"text/markdown"}));
            const link = document.createElement("a");
            link.href = url;
            link.download = "fixture.md";
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
        };
    }, 750);
};
</script></html>"""


@contextmanager
def fake_site():
    with sync_playwright() as playwright:
        with playwright.chromium.launch(executable_path=browser_executable()) as browser:
            context = browser.new_context(locale="zh-CN", accept_downloads=True, service_workers="block")

            def route(request):
                page = {SITE: HOME, CHAT: CHAT_PAGE}.get(request.request.url)
                if page:
                    request.fulfill(status=200, content_type="text/html; charset=utf-8", body=page)
                else:
                    request.abort()

            context.route("**/*", route)
            yield Site(context.new_page(), "fixture", "fixture")
