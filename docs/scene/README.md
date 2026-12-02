# 雨中实验室 V2

观测台使用一套混合雨景，提供独立的「心形雨」与「全景雨」滑杆。两项设定保存在浏览器里，拉到零可关闭该层。固定的心形光束照亮一部分连续下落的三维雨滴。离开光束后，雨滴会继续坠落，从中央到两侧都能看到雨丝、落水波纹和溅珠。全景雨分近、中、远三层。水面实时反射场景，并在掠射角与同一个天空光照函数衔接。

窗面始终覆有水珠。玻璃仅在各个水珠的覆盖范围内合成折射，整张三维雨景使用相同分辨率的场景纹理。玻璃水珠使用弯曲的采样坐标、明暗弧线和高光表现折射。滑落水珠会收集较小的附着水珠，改变大小和速度，并留下逐渐消失的水痕。表单与文字在独立的可交互层，参与焦点管理与标准键盘输入。

| 模块 | 职责 |
| --- | --- |
| `controller.js` | 两层雨势、声音、沉浸、暂停与特效开关 |
| `webgl-world.js` | 透视相机、三维场景、尺寸与资源管理 |
| `rain-data.js` / `rain-volume.js` | 三维粒子实例、局部照明和落地波纹 |
| `curtain-data.js` / `curtain-light.js` | 心形光阑、落水光区、贴地薄雾和溅珠 |
| `water.js` / `sky.js` | 平面反射、掠射角天空与薄雾 |
| `wet-glass.js` | 水珠动力学、实时取样折射与渲染目标 |
| `panel-optics.js` | 在实际面板边缘用雨景纹理绘制折射及反光 |
| `fallback-world.js` | WebGL2 不可用时的 Canvas 2D 雨景 |
| `audio.js` | 经用户操作播放的合成环境声 |
| `../spatial-focus.js` | 卡片三维路径、原位交接、焦点与反向归位 |

空间过渡使用每张卡片的实际位置、尺寸和三轴角度。聚焦后由原有的原生对话框接收键盘与指针。队列、运行记录和档案将原始列表移到阅读面板，关闭时归还，确保刷新、筛选和下载始终指向同一批 DOM 节点。

心形光束照亮的连续雨场在桌面使用 16,600 条实例雨丝，紧凑模式使用 7,600 条。全景雨分别使用 6,500 条和 2,350 条。页面不可见时暂停渲染，编辑时放慢雨景更新。持续慢帧时逐步降低场景分辨率。触控和减少动态效果模式采用稳定布局，声音、动画和整套视觉特效可以独立控制。

## 本地运行

在仓库根目录运行 `python3 -m http.server 8000 -d docs`，访问 `http://localhost:8000/`。本地可编辑任务、检查配置并转到 GitHub 确认。页面内令牌直提沿用原来的 GitHub Pages 来源校验。正式的 Pages 工作流仍负责生成公开数据快照。

`node tests/test_studio_scene.mjs` 检查场景数据和轻量渲染路径。安装 Playwright 和 Chromium 后，可用 `ZEEKE_OFFLINE_BROWSER_TESTS=1 ZEEKE_REQUIRE_WEBGL=1 python3 -m unittest discover -s tests -v` 检查 WebGL2 和评测流程。浏览器测试拦截外部请求并使用模拟数据。

## 参考

研究了 [Rainform](https://github.com/afterimage-lab/Rainform) 的分层降雨、落水相位与波纹，也参考了 [Garg 与 Nayar 的雨丝渲染研究](https://doi.org/10.1145/1141911.1141985) 对雨滴亮度形态的分析，以及 [Lucas Bebber 的 RainEffect](https://tympanus.net/codrops/2015/11/04/rain-water-effect-experiments/) 的水珠汇聚、滑落和视图取样。这两项参考的源码和资产均未引入。面板边缘折射参考了 [Kube 的浏览器玻璃实验](https://kube.io/blog/liquid-glass-css-svg/)，并直接用渲染纹理与 WebGL 实现。渲染依赖为仓库原有的 [Three.js r165](https://github.com/mrdoob/three.js/tree/r165)，授权见 `../vendor/three/LICENSE`。标题的字体子集来自 Noto Serif CJK SC，授权见 `../type/OFL.txt`。
