# NEON ARENA V2.1 QA 记录

日期：2026-12-20
环境：Windows，Node v22.23.2，系统 Chrome（Playwright `channel: 'chrome'`；headless）。
版本：**V2.1 · Pixel City × Competitive Arena**；数据基线：160 场 / 1344 题。

## 本轮目标检查

| 项目 | V2.0 | V2.1 |
|---|---:|---:|
| 1440×1000 档案区顶部 | 1293px | **583px** |
| 1440×1000 第一条任务顶部 | 1393px 左右 | **847px** |
| 390×844 档案区顶部 | 2503px | **777px** |
| 390×844 第一条任务顶部 | 约 2700px | **1242px** |
| 默认展开任务 | 18 场 | **0 场** |
| 折叠任务行高（1440） | 约 151px | **73px** |
| 成就状态 | 4 项全部解锁 | **3 / 6 解锁；2 个下一目标；1 个隐藏** |

以上为真实 Chrome DOM 测量；1440×1000 首屏可见年份章节和第一条任务。

## 自动化回归

```text
npm run test:e2e
Running 12 tests using 1 worker
12 passed (46.0s)
```

覆盖：

- 真实数据首屏：160 场 / 1344 题 / 7 个年份章节 / 40 已 VP / 585 已过题；默认全部折叠。
- 年份分组：`.year-group` 2020→2026；2020 组 11 场，2025 组 60 场；组内进度由真实状态计算。
- 搜索（中文 / 英文）、赛制、类型、年份、状态、排序；筛选后仍按年份分组；结果计数与清除筛选。
- 展开 / 收起全部；单张任务标题展开、`aria-expanded` 更新、刷新后的 `open` 状态保留。
- 单题 `未做 → 已过 → 待复习`、右键清空、键盘 Delete 清空、跨刷新持久化。
- 旧存档（布尔 VP / 数字题目状态 / `seeded: []`）读取；手动修改不被仓库题解 / CF 自动种子覆盖，包括手动取消 CF VP。
- 整场 VP 切换、FIRST BLOOD / PERFECT RUN 解锁弹窗；新目标与隐藏条件不泄露。
- JSON 导出文件名与精确顶层字段；导入覆盖、旧 `seeded` 数组归一化、重载后保留。
- 重置的取消 / 确认分支与清空后的存储结构。
- 损坏 localStorage、静音默认值、声音开关持久化、`prefers-reduced-motion`。
- 390px 触屏：成就默认折叠可展开、题目按钮 46px、主要触控目标 ≥44px、无横向滚动。
- axe WCAG 2.0/2.1 A/AA：无 serious / critical 违规；移动端展开成就、打开任务并切换一道题后再次扫描也通过。

## 运行时 / 资源自查

对 320 / 360 / 390 / 768 / 1024 / 1280 / 1440 宽度重新加载真实页面，等待 boot 结束后：

| 宽度 | 横向溢出 | 重复 ID | 卡片 | 题目按钮 | 年份组 | 档案顶部 | 首条任务顶部 |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 320 | 0 | 0 | 160 | 1344 | 7 | 772px | 1261px |
| 360 | 0 | 0 | 160 | 1344 | 7 | 760px | 1225px |
| 390 | 0 | 0 | 160 | 1344 | 7 | 777px | 1242px |
| 768 | 0 | 0 | 160 | 1344 | 7 | 792px | 1145px |
| 1024 | 0 | 0 | 160 | 1344 | 7 | 643px | 908px |
| 1280 | 0 | 0 | 160 | 1344 | 7 | 568px | 833px |
| 1440 | 0 | 0 | 160 | 1344 | 7 | 583px | 847px |

- 各宽度运行时错误 / 失败资源：0；字体状态 `document.fonts.status === "loaded"`。
- 初始成就 6 个，其中 1 个 `.is-hidden`；默认展开任务 0 个。
- 320 / 360 / 390 为移动端触摸上下文。
- `node --check assets/neon-arena.js`、`scripts/serve.mjs`、`scripts/capture-neon-screenshots.mjs` 通过。
- `git diff --exit-code -- data.js cf-progress.js extra-contests.js vp-data.json cf-progress.json extra-contests.json` 退出码 0，数据文件未修改。
- 静态站无构建步骤；运行时无 npm 依赖。

## 真实数据与成就口径

- 基线：160 场、1344 题、40 已 VP、78 进行中、585 已过题、25% VP 完成率、44% 题目完成率。
- 玩家：LV.06 CODE EXPLORER，7,850 XP，下一级 10,500 XP，段内 12%。
- EXP = 已过题 × 10 + 已 VP × 50；升到 L 级累计门槛 = 250 × L × (L − 1)。
- 已解锁（3）：FIRST BLOOD（40 VP）、PERFECT RUN（18 场全过）、ARCHIVIST（18 个带仓库题解的赛站）。
- 下一目标（2）：PROBLEM HUNTER 585 / 1000、VP VETERAN 40 / 100。
- 隐藏（1）：GHOST PROTOCOL；未解锁时只渲染 `???` 与“达成条件暂未公开”，不输出条件文本。
- 旧存档没有真实时间戳：不显示解锁日期；NIGHT OWL / CONSISTENCY 不启用。
- 仍只使用 `xcpc-vp-tracker-v2` 存进度、`xcpc-vp-sound-v1` 存声音设置，没有新增游戏化存档键。

## 真实截图

- `docs/evidence/neon-arena-desktop.png` — 1440×1000 首屏（城市 + 操作员 + HUD + 年份入口）
- `docs/evidence/neon-arena-archive.png` — 展开第一条任务后的档案区
- `docs/evidence/neon-arena-mobile.png` — 390×844 首屏
- `docs/evidence/neon-arena-mobile-archive.png` — 390px 展开题目后的档案区

截图由 `node scripts/capture-neon-screenshots.mjs` 在系统 Chrome 中重新生成。
