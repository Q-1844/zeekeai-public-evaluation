# 雨中实验室 · 场景实现

背景占据整个视口，不是内容区中的图表。三维雨场按距离分配雨丝密度、尺寸和落速，GPU 使用实例化几何绘制摄像机朝向的细丝。落地波纹的时间相位取自同一雨场；水面采用平面反射摄像机。轻微鼠标视差同时作用于观察摄像机和前景卡片，背景不接收鼠标事件，卡片始终保留标准表单和键盘操作。

| 模块 | 职责 |
| --- | --- |
| `controller.js` | 渲染器选择、动画与声音、视差、沉浸模式、真实状态显示 |
| `webgl-world.js` | 三维场景、透视摄像机、尺寸与资源管理 |
| `rain-data.js` / `rain-volume.js` | 三维粒子实例和落地波纹 |
| `water.js` / `sky.js` | 平面反射、光照空间和薄雾 |
| `fallback-world.js` | WebGL2 不可用时的轻量 Canvas2D 投影 |
| `audio.js` | 用户操作后合成雨声 |
| `../styles/` | 色彩变量、浮动工作台、任务编辑器 |
| `../vendor/three/` | 固定版本的 MIT Three.js 以及 Reflector |

参考 [Rainform](https://github.com/afterimage-lab/Rainform) 的雨景构图与深度层次，未复制其非商业授权源码。实际 Three.js 组件来自 [官方 r165](https://github.com/mrdoob/three.js/tree/r165)，许可证和修改说明见 vendor 目录。其余雨丝、水面、雾和界面代码为本项目实现。

桌面最多 6,500 个实例，紧凑模式最多 2,350 个，限制像素比和反射贴图大小。编辑时减少帧率，页面不可见时暂停更新，支持系统减少动态效果设置。页面、依赖和声音均在本地完成，无额外 CDN 或服务。

离线逻辑检查：`node tests/test_studio_scene.mjs`。浏览器验收需要 Playwright 的 Chromium（`ZEEKE_OFFLINE_BROWSER_TESTS=1 python -m unittest discover -s tests -v`）。设置 `ZEEKE_REQUIRE_WEBGL=1` 时，使用软件 WebGL2 检查真正的渲染路径、动态画面和任务编辑器，全部 GitHub/评测 API 请求使用本地模拟数据。
