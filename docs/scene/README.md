# 雨中实验室 V2

「环境」可切换静水夜雨、松谷雨雾、雾港灯火和极光静湾。远山、树线、港口和灯塔使用程序绘制的分层背景，位于不同景深，天空光、地景和水色随环境一同切换。雨势、投影和篝火可以自由组合，选择保存在当前浏览器。环境声音默认静音，开启后会随环境调整音色。

观测台使用混合雨景。雨势滑杆分别控制投影雨和全景雨，拉到零可关闭该层。在「投影与篝火」中可以选择整颗心、半颗心、月牙、光环、星芒、山脊和一行自定义文字，并将光束调到 70%–180%。切换时，光阑轮廓和水中倒影同步过渡，连续切换从当前轮廓接续。暂停或启用减少动态效果时直接应用所选形状。光束照亮连续下落的雨滴，离开光束后雨滴继续落入水面。水面由镜像相机实时绘制倒影，水纹随时间改变采样位置。可选的水边篝火与雨景同时出现，火焰、余烬和暖光也有倒影。

「雨帘与角色」提供图案对比、雨帘密度、雨丝长度、近水薄雾四个滑杆，以及朦胧、均衡、清晰三个预设。全景雨仍在原滑杆独立调节。文字使用更短的雨丝，中央的背景雨在投影开启时局部减弱。调整与角色可见状态保存在当前浏览器；恢复雨帘默认值会保留角色的设置。WebGL2 场景中的余烬在水边石台自行转向、散步和停歇，可以原地暂停或隐藏。兼容模式保留雨帘调节。减少动态效果会一同暂停场景和角色。

窗面始终覆有水珠。玻璃仅在各个水珠的覆盖范围内合成折射，整张三维雨景使用相同分辨率的场景纹理。玻璃水珠使用弯曲的采样坐标、明暗弧线和高光表现折射。滑落水珠会收集较小的附着水珠，改变大小和速度，并留下逐渐消失的水痕。表单与文字在独立的可交互层，参与焦点管理与标准键盘输入。

| 模块 | 职责 |
| --- | --- |
| `controller.js` | 环境、雨势、投影、声音、沉浸与特效开关 |
| `environment*.js` | 环境切换、天空光照、程序绘制的远景及其两种渲染路径 |
| `webgl-world.js` | 透视相机、三维场景、尺寸与资源管理 |
| `rain-data.js` / `rain-volume.js` | 三维粒子实例、局部照明和落地波纹 |
| `curtain-data.js` / `curtain-light.js` | 连续雨场与投影采样、落水光区、薄雾和溅珠 |
| `projection-mask.js` | 投影参数、光阑过渡、文字光阑与共享机位 |
| `campfire.js` | 体积火焰、余烬和照亮岩石的局部光源 |
| `actors/ember-behavior.js` | 可独立取样的步态、转向、停留和观察行为 |
| `actors/ember-model.js` | 角色外观、落脚位置求解、姿态和体积火焰 |
| `actors/resident-stage.js` | 角色场景坐标、接触阴影、水面暖光、火星和薄蒸汽 |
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

`ResidentStage` 接受 `{behavior, model}`。行为的 `sample(seconds)` 返回石台局部坐标 `x`、`z`、转向 `yaw`、时间和姿态状态。余烬的行为另提供 `feet`、步幅和休息进度。外观提供一个 Three.js `group`、`pose(state)` 和 `dispose()`。外观把 `x`、`z`、`yaw` 应用到自身，脚底以局部 `y=0` 为支撑面；石台离水高度、接触阴影和镜面反射由场景管理。发热角色还可提供世界坐标 `heatAnchor` 和 `heat(state)`。普通外观省略这两项即可。

透明 PNG、逐帧贴图和分层动画可以通过平面网格接入，用 `pose` 选择朝向和画面。三维模型可在同一方法里更新骨骼或混合动画。背景与水面仍由主场景绘制。运行时只加载当前实现的余烬。

## 本地运行

在仓库根目录运行 `python3 -m http.server 8000 -d docs`，访问 `http://localhost:8000/`。本地可编辑任务、检查配置并转到 GitHub 确认。页面内令牌直提沿用原来的 GitHub Pages 来源校验。正式的 Pages 工作流仍负责生成公开数据快照。

`node tests/test_studio_scene.mjs` 检查场景数据和轻量渲染路径。安装 Playwright 和 Chromium 后，可用 `ZEEKE_OFFLINE_BROWSER_TESTS=1 ZEEKE_REQUIRE_WEBGL=1 python3 -m unittest discover -s tests -v` 检查 WebGL2 和评测流程。浏览器测试拦截外部请求并使用模拟数据。

## 参考

研究了 [Rainform](https://github.com/afterimage-lab/Rainform) 的分层降雨、落水相位与波纹，也参考了 [Garg 与 Nayar 的雨丝渲染研究](https://doi.org/10.1145/1141911.1141985) 对雨滴亮度形态的分析，以及 [Lucas Bebber 的 RainEffect](https://tympanus.net/codrops/2015/11/04/rain-water-effect-experiments/) 的水珠汇聚、滑落和视图取样。这两项参考的源码和资产均未引入。面板边缘折射参考了 [Kube 的浏览器玻璃实验](https://kube.io/blog/liquid-glass-css-svg/)，并直接用渲染纹理与 WebGL 实现。渲染依赖为仓库原有的 [Three.js r165](https://github.com/mrdoob/three.js/tree/r165)，授权见 `../vendor/three/LICENSE`。标题的字体子集来自 Noto Serif CJK SC，授权见 `../type/OFL.txt`。水面与投影参考了 [Three.js Reflector](https://threejs.org/docs/pages/Reflector.html) 和 [SpotLight 光阑](https://threejs.org/docs/pages/SpotLight.html)。篝火参考 [The Book of Shaders 的分形噪声讲解](https://thebookofshaders.com/13/) 以及 [Three.js Demos 的体积火焰](https://threejsdemos.com/demos/shaders/fire)，采用独立实现。环境实现参考了 [Three.js 海面示例](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_shaders_ocean.html) 的天空与水面关系。远景和天空着色均为项目自绘。

雨帘对齐和落滴间距参考了[大阪站水之时钟](https://www.osakastationcity.com/green/sg/)和[卡内基梅隆大学多层水滴显示](https://publications.ri.cmu.edu/a-multi-layered-display-with-water-drops)。余烬的抵达减速、支撑脚与摆动脚设计参考了 [Yuka](https://github.com/Mugen87/yuka)、[Procedural Spider](https://github.com/majidmanzarpour/threejs-procedural-spider) 和 [THREE.Fire](https://github.com/mattatz/THREE.Fire) 的公开示例。雨帘调节的预设和实时反馈参考了 [Tweakpane](https://tweakpane.github.io/docs/catalog.html)。新增功能使用项目已有的 Three.js 和原生控件。
