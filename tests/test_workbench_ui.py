import json
import os
import re
import tempfile
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

from evaluation.github_native import OWNER, OWNER_ID, parse_issue
from evaluation.worker import browser_executable
from test_conversations import DEEPSEEK, GEMINI, GLM, KIMI, QWEN

SITE = "https://q-1844.github.io/zeekeai-public-evaluation/"
REPO = "https://github.com/Q-1844/zeekeai-public-evaluation"
DOCS = Path(__file__).resolve().parents[1] / "docs"
TAG = "evaluation-1234-1"
SYNTHETIC = "github_pat_" + "fixture_" * 8


@unittest.skipUnless(os.getenv("ZEEKE_OFFLINE_BROWSER_TESTS") == "1", "opt-in Playwright fixture")
class WorkbenchTests(unittest.TestCase):
    def test_editor_library_progress_and_preview_at_desktop_and_mobile_widths(self):
        with tempfile.TemporaryDirectory() as directory, sync_playwright() as playwright:
            args = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if os.getenv("ZEEKE_REQUIRE_WEBGL") == "1" else []
            with playwright.chromium.launch(executable_path=browser_executable(), downloads_path=directory, args=args) as browser:
                for width in (1440, 390):
                    with self.subTest(width=width):
                        try:
                            self.exercise(browser, width)
                        finally:
                            for context in browser.contexts:
                                context.close()

    def exercise(self, browser, width):
        page = browser.new_page(viewport={"width": width, "height": 850}, is_mobile=width == 390,
                                has_touch=width == 390, accept_downloads=True)
        posts, errors = [], []
        page.on("pageerror", lambda error: errors.append(error.message))
        release = {"tag_name": TAG, "assets": [
            {"name": f"zeekeai-results-1234-1.{ext}",
             "browser_download_url": f"{REPO}/releases/download/{TAG}/zeekeai-results-1234-1.{ext}"}
            for ext in ("md", "json", "zip")
        ]}
        result = {"model": GEMINI, "state": "done", "round": 1, "prompt": "原始输入\n有换行",
                  "result": {"reply": "原始回复\n不应改写", "duration_seconds": 3.4, "cost_points": 0}}
        report = [{"title": "模拟结果", "conversation_schema": 2, "subtasks": [{"name": "复核", "number": 1,
                   "experiments": [{"number": 1, "rounds": [result]}]}]}]
        index = {"schema": 1, "results": {TAG: {"source": "synthetic-fixture", "tasks": [
            {"title": "模拟结果", "subtasks": [{"name": "复核", "repeats": 1, "rounds": 1}],
             "cases": [{"model": GEMINI, "seconds": 3.4, "points": 0, "state": "done"}]}
        ]}}}
        run = {"id": 1234, "status": "in_progress", "actor": {"id": OWNER_ID}, "event": "issues"}
        issue = {"number": 91, "state": "open", "user": {"id": OWNER_ID, "login": OWNER},
                 "title": "[公开评测] 测试队列", "labels": [{"name": "zeeke-eval-review"}],
                 "body": '### 对话配置\n\n```json\n{"version":2,"subtasks":[{"repeats":1,"rounds":[{}]}]}\n```'}
        progress = {"completed": 1, "total": 2, "subtasks": [{"total": 2}],
                    "subtask": 1, "repetition": 1, "repetitions": 1, "round": 2, "rounds": 2, "model": GEMINI}

        def website(route):
            path = urlsplit(route.request.url).path.removeprefix("/zeekeai-public-evaluation/")
            if path == f"run-details/{TAG}.json":
                return route.fulfill(json=report)
            file = DOCS / (path or "index.html")
            return route.fulfill(path=file) if file.is_file() else route.abort()

        def api(route):
            request = route.request
            path = urlsplit(request.url).path
            authorization = request.headers.get("authorization")
            if path == "/user":
                self.assertEqual(authorization, "Bearer " + SYNTHETIC)
                return route.fulfill(json={"login": OWNER, "id": OWNER_ID})
            if path.endswith("/issues") and request.method == "POST":
                self.assertEqual(authorization, "Bearer " + SYNTHETIC)
                self.assertNotIn(SYNTHETIC, request.post_data)
                posts.append(request.post_data_json)
                return route.fulfill(status=201, json=issue)
            self.assertIsNone(authorization)
            if path.endswith("/issues"):
                return route.fulfill(json=[issue])
            if path.endswith("/comments"):
                return route.fulfill(json=[{"user": {"id": 41898282}, "body":
                    "<!-- zeeke-evaluation-claim:1234 -->\n<!-- zeeke-evaluation-progress:"
                    + json.dumps(progress) + " -->"}])
            if path.endswith("/releases"):
                return route.fulfill(json=[release])
            if path.endswith("/runs"):
                return route.fulfill(json={"workflow_runs": [run]})
            if path.endswith("/contents/results.json"):
                return route.fulfill(json=index)
            if path.endswith("/git/trees/main"):
                return route.fulfill(json={"tree": [{"path": "evaluation-inputs/fixture.txt", "type": "blob", "size": 16}]})
            return route.fulfill(json={})

        page.route(SITE + "**", website)
        page.route("https://api.github.com/**", api)
        page.context.route("https://github.com/**", lambda route: route.fulfill(body="Issue preview"))
        page.goto(SITE)
        expect(page.locator("#active-run")).to_contain_text("1/2 轮已确认", timeout=25000)
        # The atmosphere is locally rendered and linked to the genuine status
        # fixture; theme and camera controls must never initiate evaluation.
        expect(page.locator("#scene-status")).to_contain_text("Gemini · 1/2 轮已确认", timeout=25000)
        require_webgl = os.getenv("ZEEKE_REQUIRE_WEBGL") == "1"
        expect(page.locator("#rain-world")).to_have_attribute("data-renderer", "webgl" if require_webgl else re.compile("^(webgl|compatibility)$"), timeout=45000)
        if require_webgl:
            expect(page.locator("canvas.webgl-rain")).to_be_visible()
            self.assertTrue(page.locator("canvas.webgl-rain").evaluate("(canvas) => !!canvas.getContext('webgl2')"))
        heart = page.get_by_role("slider", name="心形雨")
        wide = page.get_by_role("slider", name="全景雨")
        expect(heart).to_have_value("108")
        expect(wide).to_have_value("59")
        heart.press("End")
        expect(heart).to_have_attribute("aria-valuetext", "120%")
        expect(wide).to_have_value("59")
        camera = page.get_by_role("combobox", name="镜头", exact=True)
        has_webgl = page.locator("#rain-world").get_attribute("data-renderer") == "webgl"
        if has_webgl:
            expect(camera).to_be_visible()
            camera.select_option("lumen-side")
        else:
            expect(camera).not_to_be_visible()
        page.locator("#scene-focus").click()
        expect(page.locator("body")).to_have_class(re.compile("rain-focus"))
        if has_webgl:
            expect(camera).to_be_visible()
            expect(camera).to_have_value("lumen-side")
            expect(camera).to_have_value("lumen-side")
            expect(page.locator("#scene-location")).to_have_text("雨幕湖岸")
            page.locator("#scene-tuning summary").click()
            lumen_control = page.get_by_role("combobox", name="微光旅人")
            lumen_control.select_option("hidden")
            expect(camera).to_have_value("vista")
            expect(camera.locator('option[data-subject="lumen"]:disabled')).to_have_count(2)
            lumen_control.select_option("live")
            page.locator("#scene-tuning summary").click()
            camera.select_option("lumen")
            expect(camera).to_have_value("lumen")
            camera.select_option("ember")
            expect(camera).to_have_value("ember")
            # Hiding the tracked character returns to the lake and blocks that shot.
            page.locator("#scene-tuning summary").click()
            ember_control = page.get_by_role("combobox", name="余烬")
            ember_control.select_option("hidden")
            expect(camera).to_have_value("vista")
            expect(camera.locator('option[data-subject="ember"]:disabled')).to_have_count(2)
            ember_control.select_option("live")
            page.locator("#scene-tuning summary").click()
            camera.select_option("ember-side")
        elif page.locator("#rain-world").get_attribute("data-renderer") == "compatibility":
            expect(camera).not_to_be_visible()
        wide.press("Home")
        expect(wide).to_have_value("0")
        expect(heart).to_have_value("120")
        if require_webgl:
            first = page.screenshot()
            second = page.screenshot()
            self.assertGreater(len(first), 10000)
            self.assertNotEqual(first, second, "animated rain must render different frames")
        page.locator("#scene-focus").click()
        expect(page.locator("body")).not_to_have_class(re.compile("rain-focus"))
        if has_webgl:
            expect(camera).to_be_visible()
            expect(camera).to_have_value("ember-side")
        else:
            expect(camera).not_to_be_visible()
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("#rain-world")).to_have_attribute("data-renderer", "webgl" if require_webgl else re.compile("^(webgl|compatibility)$"), timeout=45000)
        expect(heart).to_have_value("120")
        expect(wide).to_have_value("0")
        wide.press("End")
        expect(heart).to_have_value("120")
        expect(page.locator("[data-scene-mode]")).to_have_count(0)
        expect(page.locator("#scene-glass")).to_have_count(0)
        expect(page.locator("#scene-environment")).to_have_count(0)
        if has_webgl:
            expect(camera).to_have_value("ember-side")
        expect(heart).to_have_value("120")
        expect(wide).to_have_value("120")
        projector = page.locator(".weather-light summary")
        projector.click()
        shape = page.get_by_label("灯光形状")
        size = page.get_by_role("slider", name="灯光大小")
        fire = page.get_by_role("checkbox", name="水边篝火")
        expect(size).to_have_value("118")
        size.press("End")
        expect(size).to_have_attribute("aria-valuetext", "180%")
        shape.select_option("half")
        expect(page.get_by_role("slider", name="半心雨")).to_have_value("120")
        for value, name in (("crescent", "月牙雨"), ("ring", "环形雨"),
                            ("spark", "星芒雨"), ("ridge", "山脊雨")):
            shape.select_option(value)
            expect(page.get_by_role("slider", name=name)).to_have_value("120")
        shape.select_option("text")
        message = page.locator("#light-message")
        message.fill("今夜有雨")
        expect(page.get_by_role("slider", name="文字雨")).to_have_value("120")
        fire.check()
        projector.click()
        page.reload(wait_until="domcontentloaded")
        projector.click()
        expect(shape).to_have_value("text")
        expect(size).to_have_value("180")
        expect(message).to_have_value("今夜有雨")
        expect(fire).to_be_checked()
        fire.uncheck()
        shape.select_option("heart")
        projector.click()
        tuning = page.locator("#scene-tuning summary")
        tuning.click()
        contrast = page.get_by_role("slider", name="图案对比")
        expect(contrast).to_have_value("132")
        page.get_by_role("button", name="朦胧", exact=True).click()
        expect(contrast).to_have_value("91")
        page.get_by_role("button", name="清晰", exact=True).click()
        expect(page.get_by_role("slider", name="雨帘密度")).to_have_value("100")
        contrast.press("End")
        expect(contrast).to_have_attribute("aria-valuetext", "185%")
        resident = page.get_by_role("combobox", name="余烬")
        traveler = page.get_by_role("combobox", name="微光旅人")
        expect(traveler).to_have_value("live")
        has_webgl = page.locator("#rain-world").get_attribute("data-renderer") == "webgl"
        if has_webgl:
            resident.select_option("still")
            expect(resident).to_have_value("still")
            resident.select_option("hidden")
            expect(traveler).to_have_value("live")
            traveler.select_option("still")
            expect(resident).to_have_value("hidden")
        else:
            expect(traveler).to_be_disabled()
            expect(resident).to_be_disabled()
        page.keyboard.press("Escape")
        expect(page.locator("#scene-tuning")).not_to_have_attribute("open", "")
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("#rain-world")).to_have_attribute("data-renderer", "webgl" if has_webgl else "compatibility", timeout=45000)
        tuning.click()
        expect(contrast).to_have_value("185")
        expect(page.get_by_role("slider", name="雨丝长度")).to_have_value("62")
        if has_webgl:
            expect(resident).to_have_value("hidden")
            expect(traveler).to_have_value("still")
            traveler.select_option("live")
        page.get_by_role("button", name="恢复雨帘默认", exact=True).click()
        expect(contrast).to_have_value("132")
        expect(page.get_by_role("button", name="均衡", exact=True)).to_have_attribute("aria-pressed", "true")
        expect(resident).to_have_value("hidden" if has_webgl else "live")
        tuning.click()
        page.locator("#scene-effects").click()
        expect(page.locator("#rain-world")).to_be_hidden()
        expect(heart).to_be_disabled()
        expect(wide).to_be_disabled()
        expect(camera).to_be_disabled()
        page.locator("#scene-effects").click()
        expect(page.locator("#rain-world")).to_be_visible()
        queue_button = page.locator('.nav-item[data-station="queue"]')
        closed_before_first_frame = queue_button.evaluate("""element => {
            element.click();
            const dialog = document.getElementById("station-dialog");
            if (!dialog.open) return false;
            dialog.dispatchEvent(new Event("cancel", {cancelable: true}));
            return !dialog.open;
        }""")
        self.assertTrue(closed_before_first_frame)
        expect(page.locator("#queue #queue-list")).to_contain_text("测试队列")
        queue_button.click()
        expect(page.locator("#station-content #queue-list")).to_contain_text("测试队列")
        page.keyboard.press("Escape")
        expect(page.locator("#station-dialog")).to_be_hidden()
        expect(page.locator("#queue #queue-list")).to_contain_text("测试队列")
        page.locator('[data-model="deepseek-v4.1-flash"]').click()
        expect(page.locator('[data-model="deepseek-v4.1-flash"]')).to_have_attribute("aria-pressed", "true")
        page.locator('[data-model="deepseek-v4.1-flash"]').click()
        page.locator("#scene-motion").click()
        expect(page.locator("#scene-motion")).to_have_attribute("aria-pressed", "false")
        page.locator("#scene-motion").click()
        expect(page.locator("#scene-motion")).to_have_attribute("aria-pressed", "true")
        page.locator("#scene-motion").click()
        page.get_by_role("button", name="查看对话").click()
        detail = page.locator("#result-detail")
        expect(detail.get_by_text("小任务 1 · 复核")).to_be_visible()
        detail.locator(".result-experiment > summary").click()
        detail.locator(".result-turn > summary").click()
        expect(detail.locator("pre").last).to_have_text("原始回复\n不应改写")
        page.locator("#detail-close").click()

        page.locator("[data-new-task]").first.click()
        task = page.locator("#task-dialog")
        library = page.locator("#prompt-library")
        task.locator("#task-name").fill("预测验收")
        original = "  第一轮完整提示词\n保持原样  "

        def set_round(index, model, text):
            current = task.locator(".conversation-round").nth(index)
            current.get_by_label("本轮模型").select_option(model)
            current.get_by_label("本轮提示词").fill(text)
            return current

        first = set_round(0, DEEPSEEK, original)
        first.get_by_role("button", name="存入提示词库").click()
        library.locator("#library-name").fill("历史复核")
        library.locator("#library-category").fill("实验类别")
        library.get_by_role("button", name="保存模板").click()
        expect(library.get_by_text("已保存到提示词库。")).to_be_visible()
        page.locator("#library-close").click()
        first.locator("summary").click()
        first.get_by_role("button", name="浏览仓库文件").click()
        first.get_by_role("button", name="fixture.txt").click()

        task.get_by_role("button", name="添加一轮").click()
        second = task.locator(".conversation-round").nth(1)
        second.get_by_label("本轮模型").select_option(GEMINI)
        second.get_by_role("button", name="从提示词库选取").click()
        library.locator("#library-search").fill("实验类别")
        library.get_by_role("button", name="使用", exact=True).click()
        expect(second.get_by_label("本轮提示词")).to_have_value(original)
        second.get_by_label("本轮提示词").fill("反面证据")
        task.get_by_role("button", name="复制第 2 轮").click()
        set_round(2, GLM, "收束结论")
        task.get_by_role("button", name="上移第 3 轮").click()
        task.get_by_role("button", name="下移第 2 轮").click()
        task.get_by_label("小任务名称").fill("A 基线")
        task.get_by_label("独立重复次数").fill("3")
        task.locator("#add-subtask").click()
        task.get_by_label("小任务名称").fill("B 独立复核")
        set_round(0, KIMI, "初始判断")
        task.get_by_role("button", name="添加一轮").click()
        set_round(1, QWEN, "检查偏差")
        task.get_by_label("独立重复次数").fill("5")
        task.get_by_role("button", name="复制小任务").click()
        task.get_by_role("button", name="删除小任务").click()
        task.get_by_role("button", name="左移小任务").click()
        task.get_by_role("button", name="右移小任务").click()
        task.get_by_role("button", name="A 基线", exact=True).click()
        expect(task.locator(".round-prompt").first).to_have_value(original)
        expect(task.locator("#conversation-totals")).to_contain_text("8 个独立对话")
        expect(task.locator("#conversation-totals")).to_contain_text("预计 19 条消息")
        task.locator("#task-consent").check()
        expect(task.locator("#github-submit")).to_be_hidden()
        task.locator("#review-task").click()
        expect(task.locator("#task-review")).to_be_visible()
        expect(task.locator("#review-content pre").first).to_have_text(original)
        with page.expect_popup() as event:
            task.locator("#github-submit").click()
        popup = event.value
        expect(popup.locator("body")).to_have_text("Issue preview")
        fields = parse_qs(urlsplit(popup.url).query)
        popup.close()
        task.locator("#direct-submit").click()
        task.locator("#task-token").fill(SYNTHETIC)
        task.locator("#direct-submit").click()
        expect(task.locator("#task-feedback")).to_contain_text("任务已提交")
        self.assertEqual(len(posts), 1)
        candidate = posts[0]
        if "body" in fields:
            self.assertEqual(fields["body"], [candidate["body"]])
        parsed = parse_issue({**issue, **candidate}, OWNER)
        self.assertEqual(parsed["subtasks"][0]["rounds"][0]["prompt"], original)
        self.assertEqual(parsed["subtasks"][0]["rounds"][0]["paths"], ["evaluation-inputs/fixture.txt"])
        self.assertEqual([subtask["repeats"] for subtask in parsed["subtasks"]], [3, 5])
        self.assertEqual([step["model"] for step in parsed["subtasks"][0]["rounds"]], [DEEPSEEK, GEMINI, GLM])
        task.locator("#task-close").click()
        page.reload()
        page.locator("#prompt-library-main").click()
        library.locator("#library-search").fill("历史复核")
        expect(library.locator(".library-entry")).to_have_count(1)
        with page.expect_download() as event:
            library.locator("#library-export").click()
        exported = json.loads(Path(event.value.path()).read_bytes())
        self.assertEqual(exported["prompts"][0]["text"], original)
        library.get_by_role("button", name="编辑").click()
        library.locator("#library-name").fill("已改名")
        library.get_by_role("button", name="保存模板").click()
        library.locator("#library-search").fill("已改名")
        library.get_by_role("button", name="复制模板").click()
        library.get_by_role("button", name="保存模板").click()
        library.locator("#library-search").fill("已改名")
        expect(library.locator(".library-entry")).to_have_count(2)
        library.get_by_role("button", name="删除", exact=True).first.click()
        expect(library.locator(".library-entry")).to_have_count(1)
        library.locator("#library-file").set_input_files({"name": "restore.json", "mimeType": "application/json",
                                                         "buffer": json.dumps(exported).encode()})
        expect(library.get_by_text("已合并导入提示词库。")).to_be_visible()
        library.locator("#library-search").fill("历史复核")
        expect(library.locator(".library-entry")).to_have_count(1)
        self.assertEqual(errors, [])
        page.close()
