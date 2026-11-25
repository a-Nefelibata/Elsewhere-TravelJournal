# 时空旅迹 · 应用与 UI 美化交接

更新于 2026-11-23。**足迹地图首页已验收，全局导航已统一；其余页面功能可用，接下来逐页确定视觉设计。**

## 先跑一遍应用

这是一个单人旅行手账。用户在「我的旅程」创建旅程、填写城市停留并写图文日记，随后可以在地图上回看足迹，在统计页回顾旅行，在榜单里给去过的城市排序。桌面优先，也支持手机操作。

从项目根目录打开两个 PowerShell 终端，分别运行 `./scripts/start-backend.ps1` 和 `./scripts/start-frontend.ps1`。打开[足迹地图](http://127.0.0.1:5173/)，点击国家板块，或用[测试用数据-日本足迹直达链接](http://127.0.0.1:5173/?country=JP)查看卷轴。弹窗里的相关旅程可进入旅程详情，再进入日记。实际数量、日期和封面随本机数据变化。

前端使用 React、TypeScript、Vite 和 MUI；FastAPI 提供相对路径 `/api` 与 `/media`，开发时由 Vite 代理。业务数据保存在 PostgreSQL，上传原图保存在本地上传目录。足迹由**已到访且计入足迹的停留记录**决定；写日记和上传照片不会自动点亮城市。首次安装、迁移、手机访问及测试库说明见 [README](../README.md)；数据库与上传目录需配套备份，见[备份恢复说明](BACKUP_RESTORE.md)。

## 页面与进度

路由集中在 [main.tsx](../frontend/src/main.tsx)。以下状态区分了业务功能和视觉验收。

| 页面 / 入口 | 当前状态与设计方向 |
| --- | --- |
| [足迹地图](../frontend/src/footprints/HomePage.tsx) · `/` | **A 航海图册，已验收。** 作为纸色、装饰密度和中文排版的实物参考。 |
| [旅行统计](../frontend/src/statistics/StatisticsPage.tsx) · `/statistics` | 统计与图表已实现。方向为 **A 航海图册**，具体页面样式待确认。 |
| [我的旅程](../frontend/src/trips/TripsPage.tsx) · `/trips`，以及[旅程详情](../frontend/src/trips/TripDetail.tsx) | 列表、旅程编辑、路线和停留时间轴已实现。方向为 **B 花园手稿**；讨论时先明确本轮做列表还是详情。 |
| [日记](../frontend/src/diaries/DiaryPage.tsx) · `/trips/:tripId/diaries/:diaryId/*` | 阅读、编辑、图片和手动保存已实现。方向同为 **B 花园手稿**，视觉稿待确认。 |
| [我的榜单](../frontend/src/rankings/RankingsPage.tsx) · `/rankings/*` | 自定义榜单、城市条目与手动排序已实现。方向为 **C 星象秘典**，牌面和星月纹样可在出图时探索。 |

**全局导航归应用外壳所有。** [App.tsx](../frontend/src/App.tsx) 和 [App.module.css](../frontend/src/App.module.css) 负责所有页面共用的罗盘玫瑰、帆船侧栏、选中态及窄屏底部导航；嵌套日记路由归属「我的旅程」。首页专属的纸纹、留白等放在首页正文。以后若要改导航，先明确对其他路由的影响。

## 首页以什么为准

[首页 v3 定稿](assets/updated-design-homepage.png)用于核对整体构图；定稿之后用户又确认了墨绿色标题、地图装饰分层、火漆信封和卷轴纸面。对照最终效果时，看[首页实拍](assets/screenshot-homepage-overview.png)与[足迹详情实拍](assets/screenshot-homepage-footprint-detail.png)。

- **地图与标题。** 「我的足迹」和三项真实统计同处页首；副标题、右上角新建按钮和重复的地图标题已去掉。海洋在底层，真实国家板块和城市点位在中层，雕像、玫瑰边框、罗盘和帆船在上层。缩放或拖动后装饰仍可见，地图仍可点选。实现见 [WorldMap.tsx](../frontend/src/footprints/WorldMap.tsx)。
- **足迹详情。** 点击国家后，信笺在地图右侧向下展开，约 420 毫秒；关闭时反向收卷，约 280 毫秒。上下卷边固定，长内容在纸面内部滚动。纸面使用一张完整纹理，三个花饰位置沿用首页的灰粉玫瑰。组件和样式分别见 [FootprintDetails.tsx](../frontend/src/footprints/FootprintDetails.tsx) 和 [FootprintDetails.module.css](../frontend/src/footprints/FootprintDetails.module.css)。
- **最近旅程。** 上传封面优先，缺省统一使用星月火漆信封。悬浮时轻轻上移 3px 并出现淡阴影。布局、卡片及地图样式见 [Footprints.module.css](../frontend/src/footprints/Footprints.module.css)，已采用的插画在 [art/v3](../frontend/public/art/v3/)。

## 如何接手下一页

1. **与用户选定页面和范围。** 总基调是复古手账。航海图册侧重地图、旧纸与罗盘；花园手稿可借鉴穆夏的植物曲线和花卉插画；星象秘典可探索塔罗牌面、月相与古典拱窗。后两者目前是方向，具体组件、构图和动画仍需讨论。
2. **先对着现有页面讨论，再由用户确认是否先生成效果图。** 明确要展示的真实字段、主操作和关键状态。涉及展开或翻页时，可以像信笺卷轴一样同时出初始和完成两个状态。
3. **确认效果后实现。** 对照定稿处理插画、边框、字体粗细、纸纹和留白。文字、数据、交互控件仍由页面渲染。复用全局导航；组件归属或变更范围不明确时先询问。
4. **用实际页面验收。** 同尺寸截图对照定稿，核对桌面与手机宽度、长内容、空态、键盘焦点和减少动态效果设置；验证原有入口及保存、返回等操作。在 `frontend` 中运行 `npm test` 和 `npm run build`。需要示例数据时使用测试库，保留个人旅行记录。

早期的[第一版交接说明](TRAVEL_JOURNAL_V1_HANDOFF.md)适合查业务约束，[第六阶段验收记录](STEP_6_VERIFICATION.md)适合查功能阶段的验证范围。此后的视觉进度以本交接和用户最新确认的设计为准。
