# NEON ARENA — XCPC 虚拟竞赛训练终端设计稿

日期：2026-12-20
范围：`D:\Claude Code project\projects\XCPC-VP-Tracker`

## 1. 目标

保留 XCPC-VP-Tracker 的全部进度逻辑，只重构视觉语言、信息层次与反馈体验。页面从数据后台升级为 **NEON ARENA — 虚拟竞赛训练终端**：赛博朋克负责氛围，像素艺术负责个性，数据面板负责实用。

## 2. 视觉系统

| 角色 | 值 | 用法 |
|---|---|---|
| 深空底色 | `#10111B` | 页面背景 |
| 面板底色 | `#211D33` / `#24243B` | HUD、赛站卡、筛选区 |
| 赛博紫 | `#A855F7` | 品牌、等级、结构线 |
| 电子青 | `#21E6D0` | 进度、焦点、系统状态 |
| 荧光粉 | `#FF4FA3` | 稀有成就、危险操作 |
| 完成绿 | `#42E695` | AC / 已 VP |
| 复习黄 | `#F0C75E` | 待复习 |

英文标题与数字用 JetBrains Mono，像素英文用 Press Start 2P，中文正文保持系统无衬线字体。霓虹色只用于状态、数字和短线，不做大面积渐变或玻璃拟态。背景使用低对比像素网格、水平扫描线和像素城市天际线。

## 3. 页面结构

1. **Top bar**：像素标识、`NEON ARENA / XCPC TRAINING SYSTEM`、`SYSTEM ONLINE`、当前日期、静音音效开关。
2. **Hero**：像素城市天际线、带一次性 glitch 的 `NEON ARENA` 字标、玩家卡。玩家固定为 `QUCHEN_`；显示根据真实进度计算的 `LV.`、称号、EXP 进度与百分比。
3. **Training telemetry**：四张 HUD（赛站、已 VP、进行中、VP 完成率）+ 题目总数、已过题、题目完成率的次读数。数值采用短时计数动画，进度条使用分段像素块。
4. **Mission control**：搜索、赛制、类型、年份、状态、排序六个原有控件，结果计数，展开/收起、导出/导入/重置。桌面为终端面板，移动端改为单列或两列自适应。
5. **Contest archive**：RPG 任务档案卡。编号、标题、年份/类型标签、外链、状态、进度、已 VP 勾选、展开收起和题目打卡全部保留。每张卡有按题号排列的像素进度格；展开后显示题目、仓库题解、题解/CF 说明。
6. **Achievements**：桌面在右侧粘性栏，移动端在筛选区之后；只读取当前真实状态，不推断训练日期。
7. **Footer**：数据来源、生成时间、localStorage 说明、虚线/实线框释义，以及 `NEON ARENA // TRAINING NEVER ENDS` 收尾。

## 4. 数据与保留逻辑

### 4.1 原样保留

- 数据文件与字段：`data.js`、`cf-progress.js`、`extra-contests.js` 不改。
- `localStorage` 键：`xcpc-vp-tracker-v2`。
- 状态形状：`{vp, prob, open, seeded:{repo:[], cf:[]}}`；`vp[id]` 仍为 `true` 或 `{on, src}`；`prob["cid/pid"]` 仍为数字或 `{st, src}`。
- 导入/导出 JSON 顶层字段：`app, version, exportedAt, vp, prob, seeded`。导入额外兼容旧的 `seeded: []` 写法并归一化，不改变导出格式。
- 筛选含义、排序、点击题目 `0 → 1 → 2 → 0`、右键清空、整场 VP 切换、展开/收起、扩展合并、CF 映射与仓库题解自动预勾选。

### 4.2 游戏化口径（不虚构）

- `EXP = 已过题 × 10 + 已 VP × 50`。
- 从 1 级升到 `L` 级所需累计 EXP 为 `250 × L × (L - 1)`；等级、当前段内百分比和下一级门槛均由该式实时计算。
- 成就：
  - `FIRST BLOOD`：至少 1 场已 VP。
  - `PERFECT RUN`：至少 1 场「已 VP 且当场所有题已过」。
  - `PROBLEM HUNTER`：累计已过题 ≥ 100。
  - `ARCHIVIST`：带仓库题解的赛站 ≥ 10（只反映仓库数据规模）。
- `NIGHT OWL`、`CONSISTENCY` 不启用：旧存档没有训练时间戳，不能推断日期。界面明确写出这一点。

## 5. 交互与动效

- 首屏 boot overlay ≤ 0.7 秒；`prefers-reduced-motion` 下立即跳过。
- 数字短时滚动（约 0.45 秒）；统计变化时只动画变化的数字。
- 展开用 CSS grid 行高校场动画，题目方块依次入场；关闭时用 `inert` 防止焦点进入隐藏内容。
- 赛站标题、题目方块都是真实按钮或有完整键盘替代；点击方块出现 4–8 个 2–3px 像素粒子，AC 有绿色短闪，待复习为黄色呼吸边框。
- 解锁新成就时弹出像素风提示窗并由 Web Audio 合成短促 8-bit 音；默认静音，用户主动打开后才发声，设置独立存 `xcpc-vp-sound-v1`。
- 切换 VP 时字标触发一次短 glitch；日常不持续闪烁。
- 城市窗灯以很慢的 `steps()` 动画变化，减少动态时全部关闭。

## 6. 响应式与可访问性

- 1440 / 1024 / 768 / 390 宽度均无横向溢出。
- 桌面：档案区 + 右侧 300px 成就栏；≤1024 单列，mission → achievements → archive。
- 移动端 ≥44px 可点击目标，筛选项换行不截断；展开/状态均有文字或符号，不依赖 hover。
- 焦点可见；skip link 直达档案；筛选有 label；动态反馈用 `aria-live`；进度有 `role=progressbar` 与完整文本。

## 7. 文件方案

- 修改 `index.html`：语义化页面骨架、内联像素 SVG 图标与城市。
- 新增 `assets/neon-arena.css`：主题、布局、响应式、动效。
- 新增 `assets/neon-arena.js`：迁移并增强原内联业务逻辑。
- 新增 `assets/fonts/`：Press Start 2P 与 JetBrains Mono 的本地字体与许可证。
- 新增 `package.json`、`playwright.config.mjs`、`scripts/serve.mjs`、`tests/neon.spec.mjs`：仅开发期使用的静态服务、端到端测试和 axe 检查；运行时不依赖 npm。
- 更新 `README.md`：新界面说明、数据口径、测试命令。
- 保留旧脚本；`scripts/_domtest.js` 等如与新结构不兼容，改为说明历史脚本或修复关键入口，不把过期结果当验证。

## 8. 验收

- 所有自动化测试通过；无 serious / critical axe 违规。
- 真实 Chrome 验证桌面与 390px 移动端截图、筛选、展开、题目循环、右键清空、VP 切换、成就、导出、导入、重置、刷新后持久化。
- 旧存档（数字/对象混合、`seeded` 数组）可读取；导入导出字段与旧版一致。
- 构建方面：静态站无构建产物，检查页面所有本地引用存在、无外部运行时依赖、Pages 相对路径有效。
