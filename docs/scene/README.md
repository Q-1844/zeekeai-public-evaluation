# 雨中实验室 V2

连续岸地的天气和光色随镜头所在位置变化，不再提供独立的背景预设。雨势、投影与篝火仍可独立调节；环境声音默认静音。

观测台使用混合雨景。雨势滑杆分别控制投影雨和全景雨，拉到零可关闭该层。在「投影与篝火」中可以选择整颗心、半颗心、月牙、光环、星芒、山脊和一行自定义文字，并将光束调到 70%–180%。切换时，光阑轮廓和水中倒影同步过渡，连续切换从当前轮廓接续。暂停或启用减少动态效果时直接应用所选形状。光束照亮连续下落的雨滴，离开光束后雨滴继续落入水面。水面由镜像相机实时绘制倒影，水纹随时间改变采样位置。可选的水边篝火与雨景同时出现，火焰、余烬和暖光也有倒影。

「雨帘与角色」提供图案对比、雨帘密度、雨丝长度、近水薄雾四个滑杆，以及朦胧、均衡、清晰三个预设。全景雨仍在原滑杆独立调节。文字使用更短的雨丝，中央的背景雨在投影开启时局部减弱。调整与角色可见状态保存在当前浏览器；恢复雨帘默认值会保留角色的设置。WebGL2 场景中的余烬与微光旅人各有一处石滩，可以分别原地暂停或隐藏。旅人会查看提灯、走到雨边伸手接雨，或到石座坐一会。两个居民的设置独立保存。兼容模式保留雨帘调节。减少动态效果会一同暂停场景和角色。

工作台和「沉浸观雨」共用同一个「镜头」控制，切换界面和刷新不会重置选择。在「镜头」选择「旅人侧视漫游」，可以隔着玻璃跟随旅人横向走过五片相连的岸地。侧视机位沿湖岸平行移动，也可切回旅人近景、湖畔全景或余烬近景、余烬侧视漫游。隐藏正在跟拍的角色会回到全景。暂停动画时仍可切换机位查看静帧。

旅人沿雨幕湖岸、星夜营地、黄昏船湾、风过灰岬和雾杉谷散步。停留和步频会有变化，有时会在回程再停一次。营地可以抬灯护火，灰岬可以迎风拢住斗篷，到林屋前可以举灯探雾。旅人也会甩去手套上的雨、借提灯暖暖手、慢慢呼吸，或看向天空。岸边能看到余烬时，旅人偶尔会抬手朝它点头。余烬则会探头看倒影、拢手或抖落几颗火星。岸路、天空及湖面延续成同一片空间。天气由湖岸上的连续坐标决定，进入雨区时雨丝、水纹和窗面水珠会逐渐增多。余烬可以从石滩过桥，沿岸自主探索营地、船湾、灰岬和杉谷，再回石滩养花。两位居民各自决定本次探索的目的地、步频和动作；每次返回起点后重新规划下一轮，而不是无限重复同一线路。

雨幕湖岸另一侧的木栈道通往旅人的双层家屋。旅人会进门停一会、逐级上楼，在长凳歇一会再出门。跟随旅人时，临湖立面和楼梯前方的楼板会淡出，便于观察两层室内。「小屋外景」和「小屋室内」也可直接选看。屋外只有疏雨，屋顶遮住落入室内的雨丝。沿岸步频放慢约两成，入屋和上下楼各有独立节奏。

灰岬之后的风逐渐收进雾杉谷。旅人会开门走进横叠木板的双层林屋，沿壁炉旁的楼梯上楼，在窗边坐一会再沿原路返回。镜头菜单里的「雾杉谷 · 木屋外景」和「雾杉谷 · 木屋室内」可以直接选看。跟拍旅人进入木屋时，临湖木墙和遮住楼梯的楼板会渐隐。

林屋的木纹按木板实际大小铺设，并为每块板错开纹理。木材和矿物表面共用两张 128×128 的程序纹理。柴堆、石块和杉树按几何分批绘制，后两排杉树使用更少的树冠顶点。

岸路几何常驻，以便脚步、岸线和相邻区域保持连续。营地、船湾、灰岬和杉谷的景物在接近时分别加载，远离后释放几何与材质。星光、晚霞、云层、谷雾和倒影使用同一组环境权重。开启环境声音后，不同岸段会改变合成底噪的音色。

玻璃仅在各个水珠的覆盖范围内合成折射，整张三维雨景使用相同分辨率的场景纹理。玻璃水珠使用弯曲的采样坐标、明暗弧线和高光表现折射。滑落水珠会收集较小的附着水珠，改变大小和速度，并留下逐渐消失的水痕。表单与文字在独立的可交互层，参与焦点管理与标准键盘输入。

| 模块 | 职责 |
| --- | --- |
| `controller.js` | 镜头、雨势、投影、声音、沉浸与特效开关 |
| `actors/roaming-schedule.js` | 每位居民独立的出行计划与连续时钟 |
| `actors/ember-trails.js` | 余烬的桥、岸路、地面高度与区域映射 |
| `webgl-world.js` | 透视相机、三维场景、尺寸与资源管理 |
| `observer-camera.js` | 沉浸机位、近景与横向跟拍 |
| `home/plan.js` / `world.js` | 家屋平面、栈道、剖视、楼板与踏步 |
| `actors/lumen/actions/stairs.js` | 上下楼的支撑脚、摆脚与逐级落脚 |
| `journey/route.js` / `landscape.js` | 连续岸路、站点、降雨范围及远山 |
| `journey/world.js` / `camp.js` / `dusk.js` / `wind.js` | 区域预加载与释放、营地、船湾和风岬景物 |
| `journey/forest.js` / `forest-cabin.js` / `forest-plan.js` | 杉谷的森林、雾层、两层木屋和旅人落脚面 |
| `rain-data.js` / `rain-volume.js` | 三维粒子实例、局部照明和落地波纹 |
| `curtain-data.js` / `curtain-light.js` | 连续雨场与投影采样、落水光区、薄雾和溅珠 |
| `projection-mask.js` | 投影参数、光阑过渡、文字光阑与共享机位 |
| `campfire.js` | 体积火焰、余烬和照亮岩石的局部光源 |
| `actors/ember-behavior.js` | 可独立取样的步态、转向、停留和观察行为 |
| `actors/ember-model.js` | 角色外观、落脚位置求解、姿态和体积火焰 |
| `actors/inhabitants.js` | 场景居民的登记、可见性、更新和生命周期 |
| `actors/behavior-library.js` | 两位居民共有的行为语义与情绪词表（不包含骨骼和动画） |
| `actors/action-director.js` / `resident-api.js` | 本地动作请求、适用条件、播放状态与浏览器模块接口 |
| `actors/resident-stage.js` | 余烬所在的石滩、接触阴影、水面暖光、火星和薄蒸汽 |
| `actors/lumen/stage.js` | 旅人的落脚区域、接触阴影和邻居感知 |
| `actors/lumen/shore-walk.js` / `shore-route.js` | 岸路地形、巡游路径与按弧长取样的落脚点 |
| `actors/lumen/model.js` | 原创旅人骨架控制、双骨段求解、兜帽和衣着 |
| `actors/lumen/garments.js` / `lantern.js` | 油布斗篷、围巾和活动提灯 |
| `actors/lumen/behavior.js` / `actions/` | 旅人的本地巡游与可独立调用的动作 |
| `rain-tuning.js` | 可调范围、预设和配置校验 |
| `water.js` / `sky.js` | 平面反射、掠射角天空与薄雾 |
| `wet-glass.js` | 水珠动力学、实时取样折射与渲染目标 |
| `panel-optics.js` | 在实际面板边缘用雨景纹理绘制折射及反光 |
| `fallback-world.js` | WebGL2 不可用时的 Canvas 2D 雨景 |
| `audio.js` | 经用户操作播放的合成环境声 |
| `../spatial-focus.js` | 卡片三维路径、原位交接、焦点与反向归位 |

空间过渡使用每张卡片的实际位置、尺寸和三轴角度。聚焦后由原有的原生对话框接收键盘与指针。队列、运行记录和档案将原始列表移到阅读面板，关闭时归还，确保刷新、筛选和下载始终指向同一批 DOM 节点。

投影雨场在桌面使用 19,200 条实例雨丝，紧凑模式使用 8,600 条。全景雨分别使用 6,500 条和 2,350 条。页面不可见时暂停渲染，编辑时放慢雨景更新。持续慢帧时逐步降低场景分辨率。触控和减少动态效果模式采用稳定布局，声音、动画和整套视觉特效可以独立控制。

## 接入新角色

在 `actors/inhabitants.js` 的居民名单中注册 `{id, create}`。工厂返回场景节点 `group`，以及 `resize(width,height)`、`setMode(mode)`、`update(delta,ratio,rain,water,nearby)` 和 `dispose()`。如果需要让别的居民感知自己，提供 `observe()` 返回世界坐标、朝向和当前行为。隐藏的居民会从感知表移除。渲染器统一绘制角色、雨和镜像水面。现有余烬继续使用原来的身体和动作。

旅人外观接收 `pose(state)`。状态包括位置、朝向、两只脚的落点和上身动作参数。旅人在默认石滩使用局部坐标，`LumenStage` 可传入别处的 `region`、`createGround` 和 `locate`。`region` 提供家、观景、接雨、休息四个落脚区域的锚点、石座高度和 `ground(x,z)`，也可选提供 `trail` 路径和 `rainAt(x)` 降雨权重。旅人的行为只取样区域资料与周围居民，外观无需知道地图。若要接入动画素材，另写外观的 `pose` 适配骨骼或帧序列即可。

旅人动作按文件存放，在 `actors/lumen/actions/index.js` 的 `actions` 中登记。每项声明动作名、通道、默认时长、是否循环、优先级和所需条件。上身姿态混合在各通道优先选用符合条件的动作，再将不同通道的数值偏移相加。走路和转身由行为传入当前位置、目的位置与朝向，在各自模块内求出安装在地面的支撑脚和摆动脚。手臂在躯干的局部坐标中求解，提灯跟随握持的手。现有动作包括待机、步行、转向、巡视、坐下及起身、接雨、提灯、检查提灯和低头观水。行为取样报告当前动作与经过时间，供未来的观察与决策代码读取。

两个居民各自用种子生成巡游路线和停留节奏，逐帧取样可重现，停留动作会避免在同一处连续重复。调试时可直接给 `createLumenBehavior(region, seed)` 和 `emberBehavior(seed)` 传入种子。动作抽选借鉴了 [Unreal Engine 的 Random Player](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AnimNode_RandomPlayer?application_version=5.6)。

斗篷领口固定，双层布面用受限的程序形变表现惯性、褶皱和风。围巾沿斗篷外侧取样，下摆有地面与石座高度约束，提灯和伸手从前襟的开口活动。这套形变围绕当前动作设计，适合 WebGL2 与静态站点。之后增加大范围肢体动作，可为对应布面新增约束或更换布料求解器。

## 短桥偶遇

旅人往返小屋时会在栈道岔口短暂停留。如果余烬也在可停脚的状态，两位居民会分别走向同一处石滩，各有站位。第一次由旅人提灯招呼，余烬抬手、点头并扬起少量火星。下一次换余烬先示意，两人会转向水面静听片刻。散开后，各自走回原来的停留点再续上巡游。偶遇有冷却时间，已排队或正在播放的动作请求优先。暂停一位居民会中止双人互动，另一位自然收势返回；暂停的一位恢复活动后再返回。

桥面与脚底高度共用 `encounter-layout.js`。配对与时间安排在 `resident-encounter.js`，两位居民分别复用自己的步态和转身动作。角色近景会在实际交会时轻移到两人之间。通过 `getState(id).encounter` 能查看当前配对编号、类型和阶段。只处于接近、交会或离开阶段时有值；这段时间角色会报告忙碌。实现参考了 [AI Town 的交会距离及冷却](https://github.com/a16z-infra/ai-town/blob/main/convex/constants.ts)、[Unreal Engine Smart Objects 的预留机制](https://dev.epicgames.com/documentation/en-us/unreal-engine/smart-objects-in-unreal-engine---overview) 和 [《模拟人生 4》的姿态约束](https://www.gdcvault.com/play/1021210/Concurrent-Interactions-in-The-Sims)。

## 居民与物品

在「沉浸观雨」选「旅人近景」，可跟着旅人进屋和沿岸散步。「小屋室内」是固定机位，切换镜头不会把居民传送到物品旁。想看石滩上的花，选「跟随余烬」。需要 WebGL2、播放中的场景和自由活动的居民。

| 位置 | 物品 ID | 行为 |
| --- | --- | --- |
| 湖畔小屋二楼 | `cinema` | 旅人第一次回家会坐下，按扶手开关，观看《归航》或《云上来信》，关机后再起身。再次进屋时也可能只休息 |
| 黄昏船湾 | `pier-lamp` | 旅人按下船灯旁的按钮，灯光亮起，照暖斗篷边缘，随后熄灭 |
| 风过灰岬 | `chimes` | 旅人拨动铜管，停步侧耳。开启环境声音、镜头靠近灰岬时可以听见三声轻响 |
| 雨幕湖岸 | `fire-bud` | 余烬在石滩东端蹲下拢手，花瓣借火光打开，热度消散后再合拢 |

交互时，`residentActions.getState(id).interaction` 是一份独立快照，包含物品 `id`、阶段 `phase`、进度 `progress` 和强度 `power`。放映时另有 `program`，`beacon` 对应《归航》，`ascent` 对应《云上来信》。放映进度指影片本身，其他物件的进度包含预备与收势。空闲或隐藏时返回 `null`。使用物品期间，额外的动作请求返回 `busy`。暂停角色会保留当前姿态和物品状态。

新增物品时，在 `objects/interactions.js` 声明触点和动作曲线，把停留安排在对应居民的路线中。物件网格由所在区域创建和释放。根据同一个角色时间计算手势和物件反馈，换镜头或重新载入岸段时可以从当前时刻继续。交互位置和角色动作分开的做法参考 [Unreal Engine Smart Objects](https://dev.epicgames.com/documentation/en-us/unreal-engine/smart-objects-in-unreal-engine---overview)。

`objects/reels.js` 用本地画布绘制两段原创动画。屏幕在第一次可见放映时创建一张 480 × 270 的纹理，主相机和水面共用。播放进度跨过下一个画格才重新绘制和上传，暂停时复用已有纹理。风铃用 Web Audio 合成，在用户打开环境声音后才会发声。所有交互均在浏览器内运行。

## 从同页面代码调用动作

现有自主巡游仍会自动选择动作。未来的 Agent 可通过同页面 ES 模块读取状态、按动作名、共用行为语义或情绪标签提交一次请求。**行为是意图，动作是角色自己的具体实现。** 旅人与余烬不共用骨骼或动画资源，也不需要为此修改雨景渲染器。暂不提供 HTTP 服务、持续情绪模拟或模型调用。

```js
const {residentActions, residentMoods, residentBehaviors}
  = await import("./scene/actors/resident-api.js");
const ids = residentActions.listResidents();
const state = residentActions.getState("lumen");
const catalog = residentActions.listBehaviors("lumen");
const request = residentActions.request("lumen", {behavior: "express-joy", mood: "happy"});
// 同一行为，余烬会使用自己的动作。
const emberRequest = residentActions.request("ember", {behavior: "express-joy", mood: "happy"});
// 也可以只使用 {mood: "curious"} 或 {action: "raise-lantern"}。
if (request.ok) console.log(request.requestId);
```

| 共用行为 | 旅人可能的表现 | 余烬可能的表现 |
| --- | --- | --- |
| `observe` | 巡视、望水、举灯探雾 | 望水、探看倒影 |
| `listen` | 驻足侧耳 | 偏头听雨 |
| `rest` | 慢呼吸、借灯暖手 | 舒展、拢手安静停留 |
| `shelter` | 护灯、迎风拢斗篷 | 拢手保护火苗 |
| `express-joy` | 抬头、提灯、舒展手掌 | 舒展身体、闪动火苗或抖落火星 |
| `express-sadness` | 垂首、收拢提灯 | 垂首、减弱火苗与眼部表情 |
| `greet` | 向余烬抬手点头 | 向旅人抬手示意 |

| 接口 | 返回 |
| --- | --- |
| `listResidents()` | 已连接场景中的居民 ID |
| `listBehaviors()` | 共用行为词表、名称、含义 |
| `listBehaviors(id)` | 该角色支持的行为、具体动作 ID、按最近一次感知过滤的 `eligibleHere`（尚无感知时为 null） |
| `listActions(id)` | 动作 ID、名称、时长、情绪与行为标签、适用地点、前置条件 |
| `getState(id)` | 可见模式、播放状态、位置、动作、行为标签、地点、雨量、可感知条件、偶遇阶段、物品互动、最近一次请求 |
| `request(id, {behavior, mood?})` / `request(id, {action})` / `request(id, {mood})` | 接收后返回请求 ID 和 `queued`，实际开始时记录选中的动作。拒绝时返回原因 |
| `cancel(id, requestId)` | 取消尚未播放的请求 |

`eligibleHere` 只表示地点与所需条件匹配，不保证立即开始。请求会等到下一个适合的站立停留，再用该停留剩余的时间完成动作及收势。转身、步行、上下楼、坐下与起身继续由巡游和落脚算法负责；`rest` 表示原地放松，不会自动寻找座位。每位居民至多同时处理一个请求。`playing` 表示动作正在播放，随后变为 `completed`；等待超过 45 秒模拟时间会变为 `expired`。尚未启动的问候须有邻近且可见的另一位居民；开始后固定其目标方向直到收势。隐藏角色会取消未完成请求，暂停时计时随世界停住。WebGL2 不可用时接口处于未连接状态。

情绪标签是当次动作选择条件，并非角色心理状态。支持平静（`calm`）、好奇（`curious`）、疲倦（`weary`）、警觉（`wary`）、活泼（`playful`）、友好（`friendly`）、高兴（`happy`）、低落（`sad`）。`behavior` 与 `mood` 同时指定时，动作必须同时满足两者，不匹配会明确拒绝。以后新增角色只需提供自己的动作目录，给适合的动作登记这些行为和情绪标签；有新动作语义时再扩充词表。现阶段没有加入情绪推断、长期记忆、对话或远程控制。

行为及场景适用条件参考 [Unreal Engine Gameplay Tags](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-gameplay-tags-in-unreal-engine)、[Unreal Engine Smart Objects](https://dev.epicgames.com/documentation/en-us/unreal-engine/smart-objects-in-unreal-engine---overview) 与 [Yuka 的目标评估机制](https://github.com/Mugen87/yuka/blob/master/src/goal/GoalEvaluator.js)。一次性姿态与收势参考 [Godot AnimationTree 的 OneShot](https://docs.godotengine.org/en/stable/tutorials/animation/animation_tree.html#oneshot)。本项目使用原有 Three.js 和自己的程序化动画，未加入这些引擎或第三方角色素材。

## 本地运行

在仓库根目录运行 `python3 -m http.server 8000 -d docs`，访问 `http://localhost:8000/`。本地可编辑任务、检查配置并转到 GitHub 确认。页面内令牌直提沿用原来的 GitHub Pages 来源校验。正式的 Pages 工作流仍负责生成公开数据快照。

`node tests/test_studio_scene.mjs` 检查场景数据和轻量渲染路径。安装 Playwright 和 Chromium 后，可用 `ZEEKE_OFFLINE_BROWSER_TESTS=1 ZEEKE_REQUIRE_WEBGL=1 python3 -m unittest discover -s tests -v` 检查 WebGL2 和评测流程。浏览器测试拦截外部请求并使用模拟数据。

## 参考

研究了 [Rainform](https://github.com/afterimage-lab/Rainform) 的分层降雨、落水相位与波纹，也参考了 [Garg 与 Nayar 的雨丝渲染研究](https://doi.org/10.1145/1141911.1141985) 对雨滴亮度形态的分析，以及 [Lucas Bebber 的 RainEffect](https://tympanus.net/codrops/2015/11/04/rain-water-effect-experiments/) 的水珠汇聚、滑落和视图取样。这两项参考的源码和资产均未引入。面板边缘折射参考了 [Kube 的浏览器玻璃实验](https://kube.io/blog/liquid-glass-css-svg/)，并直接用渲染纹理与 WebGL 实现。渲染依赖为仓库原有的 [Three.js r165](https://github.com/mrdoob/three.js/tree/r165)，授权见 `../vendor/three/LICENSE`。标题的字体子集来自 Noto Serif CJK SC，授权见 `../type/OFL.txt`。水面与投影参考了 [Three.js Reflector](https://threejs.org/docs/pages/Reflector.html) 和 [SpotLight 光阑](https://threejs.org/docs/pages/SpotLight.html)。篝火参考 [The Book of Shaders 的分形噪声讲解](https://thebookofshaders.com/13/) 以及 [Three.js Demos 的体积火焰](https://threejsdemos.com/demos/shaders/fire)，采用独立实现。环境实现参考了 [Three.js 海面示例](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_shaders_ocean.html) 的天空与水面关系。远景和天空着色均为项目自绘。

雨帘对齐和落滴间距参考了[大阪站水之时钟](https://www.osakastationcity.com/green/sg/)和[卡内基梅隆大学多层水滴显示](https://publications.ri.cmu.edu/a-multi-layered-display-with-water-drops)。余烬的抵达减速、支撑脚与摆动脚设计参考了 [Yuka](https://github.com/Mugen87/yuka)、[Procedural Spider](https://github.com/majidmanzarpour/threejs-procedural-spider) 和 [THREE.Fire](https://github.com/mattatz/THREE.Fire) 的公开示例。雨帘调节的预设和实时反馈参考了 [Tweakpane](https://tweakpane.github.io/docs/catalog.html)。新增功能使用项目已有的 Three.js 和原生控件。

微光旅人的肩领轮廓参考了 [Tom Zhao 的 Sky 角色设计集](https://www.tomzhao.com/sky-characters) 的剪影处理。支撑脚与摆腿参考了 [Three Procedural Locomotion 的步态记录](https://github.com/PabloMesquida/three-procedural-locomotion/blob/main/docs/en/naturalness.md)，领口固定与布面惯性参考了 [Cape Physics](https://github.com/VictorZakharov/cape-physics)。姿态通道的组织参考了 [Three.js 动画系统](https://threejs.org/manual/pages/animation-system.html)。旅人的几何、材质、纹样和动作均在本项目中实现。


跟拍参考 [Cinemachine Follow Camera](https://github.com/Unity-Technologies/com.unity.cinemachine/blob/main/com.unity.cinemachine/Documentation~/setup-follow-camera.md) 将镜头位移和瞄准分开处理。岸路用项目已有的 Three.js 对路线取样，行为层按等弧长安放每一步，景物与材质在此项目中绘制。

横向机位借鉴了 [Cinemachine Position Composer](https://docs.unity.cn/Packages/com.unity.cinemachine@3.1/manual/CinemachinePositionComposer.html) 的跟拍容差。岸段预加载参考了 [Unreal Engine Level Streaming Volumes](https://dev.epicgames.com/documentation/en-us/unreal-engine/level-streaming-volumes-reference-in-unreal-engine) 在接近可见范围前加载区域的做法。

家屋观察参考了 [Home 3D Viewer 的剖视](https://github.com/pspk001/home)。上楼动作参考了 [Pablo Mesquida 的楼梯步态记录](https://www.pablopx.com/en/notes/locomotion-stairs)，踏步高度和落脚共用家屋平面参数。

雾杉谷的木屋与林地由代码生成，参考了两座挪威木屋的选址、层次和木材质感。[Cabin Nordmarka](https://www.archdaily.com/26496/cabin-nordmarka-jva) · [Skigard Hytte](https://www.archdaily.com/938440/skigard-hytte-cabin-mork-ulnes-architects)
