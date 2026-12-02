# ZEEKEAI 公开评测

**[打开中文评测工作台](https://q-1844.github.io/zeekeai-public-evaluation/)**。工作台集中显示队列、运行阶段和公开结果。
点击「新建任务」即可在工作台填写名称、提示词、模型、资料路径和执行时间。之后可以直接提交 Issue，或把完整草稿交给 GitHub 最后确认。
对于超长草稿，工作台可以复制完整正文，再进入 GitHub 粘贴。
发布后的结果指标通过独立展示索引同步。

### 雨中实验室

工作台的全屏雨景采用本地 Three.js r165 模块、三维实例化雨丝、水面实时反射和撞击波纹，任务卡片则是独立的可访问 HTML 层。中央「沉浸观雨」可暂时隐藏工作区，投影雨和全景雨可独立调节。「投影与篝火」可更换光束形状、调节大小、输入一行文字或点燃水边篝火。移动端降低渲染密度，设备不支持 WebGL2 时自动使用兼容雨景；动态场景和声音不参与任何评测执行。
前端目录按场景、布局和业务逻辑分离，见 [雨景实现说明](docs/scene/README.md)。

使用 GitHub Issues 填表、标准 Linux Actions 运行本仓库的兼容性和模型评测，在 Releases 下载 Markdown、JSON 与 ZIP。使用手机或电脑浏览器即可操作。

**这里的 Issues、仓库文件、评测结果和 Actions 日志均公开。仅使用可公开的软件测试材料。账号密码只填入仓库的 Actions Secrets。**

| 操作 | 入口 |
| --- | --- |
| 新建任务 | [中文 Issue 表单](https://github.com/Q-1844/zeekeai-public-evaluation/issues/new?template=zeeke-evaluation.yml) |
| 上传参考文件 | [上传到 evaluation-inputs](https://github.com/Q-1844/zeekeai-public-evaluation/upload/main/evaluation-inputs) |
| 查看和调整待执行任务 | [Issues](https://github.com/Q-1844/zeekeai-public-evaluation/issues) |
| 手动运行、查看记录 | [ZEEKEAI 公开评测 Actions](https://github.com/Q-1844/zeekeai-public-evaluation/actions/workflows/evaluate.yml) |
| 下载公开结果 | [Releases](https://github.com/Q-1844/zeekeai-public-evaluation/releases) |

[评测工作台](https://q-1844.github.io/zeekeai-public-evaluation/)优先读取 GitHub 的实时记录。读取异常或限流时，工作台显示最近一次公开快照和采集时间，运行状态以 Actions 为准。

## 首次配置

在 [Actions Secrets](https://github.com/Q-1844/zeekeai-public-evaluation/settings/secrets/actions) 创建 `ZEEKEAI_USERNAME` 和 `ZEEKEAI_PASSWORD`。GitHub Secrets 与仓库绑定。登录凭证只在真实执行的步骤注入，任务、日志和结果中均不记录登录资料。模拟验收无需这些 Secrets。

## 在工作台直接提交

1. 使用所有者账号 Q-1844 [创建细粒度令牌](https://github.com/settings/personal-access-tokens/new?name=ZEEKEAI+Issue+submission&target_name=Q-1844&expires_in=90&issues=write)。链接预填 90 天有效期，可按需调整。
2. 在 Repository access 选择 Only select repositories，只选 `zeekeai-public-evaluation`。仓库权限只需 Issues 的 Read and write，并保留 GitHub 默认的 Metadata 只读。
3. 在工作台填写公开任务，检查配置后选择「直接提交」。首次粘贴令牌后确认。勾选「在此标签页内重复使用」后，可连续直接提交。工作台每次用 GitHub API 核对所有者身份。刷新、关闭或点击「清除令牌」后需要重新粘贴。
4. 无令牌时选择「去 GitHub 确认」。两种方式都会创建同一格式的 Issue，后续执行和计费遵循同一评测流程。

## 提交和执行

### 在工作台编排多轮对话

1. 打开[评测工作台](https://q-1844.github.io/zeekeai-public-evaluation/#new-task)，填写大任务名称。用「添加小任务」建立独立对话，在顶部切换编辑；用小任务旁的按钮调整顺序、复制或删除。
2. 在每个小任务内逐轮选择模型、填写完整提示词，按需添加本轮参考资料。底部可设 1–10 次独立重复。每次重复新开对话，同一次重复内各轮共用历史。模型切换后如无法核对当前对话与前面消息，会停止发送后续轮次。
3. 用「从提示词库选取」插入模板，或用「存入提示词库」保存当前文本。内置示例可选用或复制。自建模板留在当前浏览器，可通过 JSON 导出和合并导入。已经提交的任务记录提交时的提示词全文。
4. 查看小任务、独立对话及消息总数，勾选公开确认并点击「检查任务配置」。核对每轮模型、提示词和附件后，再选择「去 GitHub 确认」或「直接提交」。正文较长时，按工作台提示复制完整正文到 GitHub。
5. 运行时，工作台和 Issue 展示已确认轮数、当前小任务、重复序号、轮次和模型。完成后，从「结果历史」打开「查看对话」或下载 Markdown、JSON、ZIP。工作台预览最近的多轮报告，较早或较大的报告可下载原始 JSON 后在详情中打开。多轮 ZIP 按 Issue、小任务、重复实验分目录，每个已确认轮次一个 Markdown。

一个大任务最多 10 个小任务，每个小任务最多 10 轮，合计最多 40 条消息。每轮最多 3 个参考文件，单个最多 8 MiB，单轮合计最多 16 MiB。同一大任务去重后的参考文件最多 64 MiB。执行程序预留发布时间，达到运行预算时停止开始下一轮，并发布已经确认的回复。各格式的公开导出上限为 32 MiB。

### 原生单轮表单

1. 打开原生 Issue 表单，保留标题前缀 `[公开评测]`。填写提示词并确认所有输入和输出可公开。可多选 Gemini、GLM、Kimi、Qwen、DeepSeek 的五个指定型号。在「重复次数」中每行填写 `模型 ID=次数`，例如 `deepseek-v4.1-flash=10`。留空时每个模型执行一次，每次使用独立对话。
2. 如需参考资料，先上传到 `evaluation-inputs/`，在表单填写相对路径，每行一个。最多三个，单个至多 8 MiB，合计不超过 16 MiB。上传的文件和后续 Git 历史都可被访问。
3. 选「提交后立即执行」会触发运行。选「仅保存，手动执行」先创建任务，再到 Actions 选 `mode=issue`，输入 Issue 编号并勾选 `confirm`。仅仓库所有者可以触发真实对话，第三方发帖、评论或提交 PR 不会启动真实任务。
4. 选「定时队列」可填北京时间 `YYYY-MM-DD HH:MM` 作为最早可领时间。留空表示下次检查时可领。Actions 的 `mode=due` 可手动执行 1 至 3 项到期任务。尚未领取的任务可在 Issue 编辑或关闭取消。
5. 已领取任务记录在 Issue 评论。若中断或点数待核对，先在 ZEEKEAI 核对，再关闭该 Issue 以继续其他任务。已领取的 Issue 不会重发。
6. 完成后从 Issue 评论或 Releases 下载 Markdown、JSON、ZIP。Markdown 是整份汇总，JSON 包含原始提示词及每次测试的完整记录。ZIP 每条已保存回复各占一个 Markdown 文件，例如 `deepseek-v4.1-flash-run-01.md`、`deepseek-v4.1-flash-run-02.md`。单项任务可直接解压读取，批量导出按 Issue 分文件夹。每次测试串行新开一个对话，运行窗口不足时停止开始下一次测试，已完成的结果仍会导出。模拟结果中的 0 点来自测试夹具。

## 验收与长期调度

Actions 手动模式 `fixture` 在真实的 GitHub 公开仓库创建验收 Issue，并用网络隔离的合成页面对 DeepSeek 连续模拟两次，验证独立对话、附件、长回复、Markdown 和公开下载。它使用 0 个 ZEEKEAI 点数。`acceptance` 使用真实站点，但只发送一条合成 DeepSeek 任务，并检查独立附件标记、回复尾标和原生 Markdown。它使用账户已有的点数。

多轮离线验收在安装仓库依赖和 Playwright Chromium 后运行 `ZEEKE_OFFLINE_BROWSER_TESTS=1 python3 -m unittest discover -s tests -v`。测试只访问拦截的模拟页面，覆盖 8 个独立对话与 19 条消息、切换模型丢失历史时中止、三种导出，以及桌面和手机布局。

默认没有 cron。确认适合长期运行后，才在工作流启用北京时间 00:17、08:17、16:17 的计划触发，并设置 `ZEEKE_PUBLIC_SCHEDULE=true`。空队列跳过浏览器和依赖安装。暂停提交即运行可设置 `ZEEKE_PUBLIC_AUTO_START=false`。

### 已完成的验收

| 验收 | 结果 |
| --- | --- |
| [模拟浏览器运行](https://github.com/Q-1844/zeekeai-public-evaluation/actions/runs/46021545044) | 公开 Issue、合成 TXT、回复完整性及三种下载验证通过，使用 0 点 |
| [真实站点运行](https://github.com/Q-1844/zeekeai-public-evaluation/actions/runs/46021756973) | DeepSeek 单次提交，读取 TXT 标记，原生 Markdown 626 字符，74.62 秒，站点显示 1 点 |
| [真实结果下载](https://github.com/Q-1844/zeekeai-public-evaluation/releases/tag/evaluation-46021756973-1) | Markdown、JSON、ZIP 均已从公开链接下载并核对 |

## 免费资源和使用条款

工作流固定使用公开仓库的标准 GitHub 托管 Linux runner。结果通过 Releases 的三个小文件交付，每个上限 8 MiB。工作流没有配置 Actions 制品存储、缓存、Git LFS、付费或自托管运行器。Actions 账户预算可在 GitHub 账单中设置达到限额时停止使用，取决于账号和预算范围。本项目不修改账号预算或给 ZEEKEAI 充值。

公开 Actions 仅用于本仓库相关的软件兼容性和模型评测。常规测试应控制请求规模和频率，遵守 GitHub Actions 附加条款及 ZEEKEAI 协议。

[GitHub 标准运行器计费](https://docs.github.com/en/actions/concepts/billing-and-usage) · [Releases 存储](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases) · [支出预算](https://docs.github.com/en/billing/how-tos/set-up-budgets) · [GitHub Actions 附加条款](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features) · [ZEEKEAI 用户协议](https://zeekeai.com/terms)
