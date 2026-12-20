# NEON ARENA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不改变既有存档、筛选和打卡逻辑的前提下，把 XCPC-VP-Tracker 重构为 NEON ARENA 赛博朋克像素风训练终端。

**Architecture:** 保持静态站、零运行时依赖。`index.html` 只保留语义骨架、SVG 图案和脚本引用；主题与交互分别进入 `assets/neon-arena.css`、`assets/neon-arena.js`。业务状态和 localStorage schema 原样沿用，新增的等级/成就全部由 `allStats()` 和既有状态实时推导。

**Tech Stack:** HTML5、CSS3、原生 ES5 兼容 JavaScript、SVG；测试用 Playwright + axe（devDependencies，仅开发期）。

---

### Task 1: 测试与静态服务骨架

**Files:**
- Create: `package.json`, `playwright.config.mjs`, `scripts/serve.mjs`, `tests/neon.spec.mjs`
- Read: `index.html`, `scripts/_domtest.js`

- [x] **Step 1: 写失败测试**
  - 使用 `tests/neon.spec.mjs` 覆盖：首屏品牌/玩家/4 个主 HUD；默认展开；`localStorage` key 与字段；筛选、排序、展开/收起；题目循环和右键清空；整场 VP；导出下载字段；导入覆盖和旧 `seeded: []` 兼容；重置；移动端无横向溢出；axe 无 serious/critical。
  - 在测试中使用 `page.addInitScript` 预置 `xcpc-vp-tracker-v2`，避免依赖个人浏览器状态。
- [x] **Step 2: 运行并确认红灯**
  - `npm install --no-audit --no-fund`
  - `npm run test:e2e` → 页面尚无 `.neon-brand`、`[data-achievement]` 等元素，断言失败。
- [x] **Step 3: 仅搭测试设施**
  - `scripts/serve.mjs` 用 `node:http` 提供静态文件（MIME：html/js/css/svg/woff2，path traversal 防护，端口 `4173`）。
  - `playwright.config.mjs` 使用系统 Chrome，`webServer: node scripts/serve.mjs`。

### Task 2: 数据与交互迁移

**Files:**
- Modify: `index.html`（移除旧内联脚本/CSS）
- Create: `assets/neon-arena.js`

- [x] **Step 1: 搬运状态层**
  - 原样保留 `SKEY = "xcpc-vp-tracker-v2"`、`PKEY`、`STATE_NAME`、`load/save/probVal/vpVal`、`seed`、`toggleVp/cycleProb/clearProb`、`contestStats/allStats`、`cfIdOfLink/cfForContest`、`applyFilters`。
  - `seed()` 前保证 `S.seeded.repo/cf` 是数组；`load()` 与导入都会归一化数组型 `seeded`。
  - 导出仍只写 `app/version/exportedAt/vp/prob/seeded`。
- [x] **Step 2: 新渲染层**
  - `render()` 生成任务卡（`card`, `data-id`, `.title` 等关键钩子保留），显示编号、标签、外链、状态、进度、题目轨道。
  - 题目按钮用真实 `<button class="p">`，保留 `data-c/data-p`、`.state-*`、`.unknown`、`.from-cf`、`.mk`、`.cfdot`。
  - `refreshCardStats(card)` 就地更新状态、计数、轨道、VP；排序或状态筛选激活时安全重绘并恢复焦点。
  - 展开由 title 按钮和 chevron 按钮共同控制，更新 `aria-expanded`、`aria-hidden`、`inert`；保留整行点击。
  - 右键清空并更新可访问名称；新增 Delete/Backspace 键盘清空等价路径。
- [x] **Step 3: 新交互反馈层**
  - `updateHeader()` 更新数字（rAF 短动画、reduced motion 直接写）、进度条、等级/称号/EXP。
  - 成就 `getAchievements()` 依赖真实 `allStats()` 与 `contestStats()`；渲染 4 个可验证成就，并显示日期类未启用说明。
  - 新增 `sound-toggle`（默认静音，localStorage `xcpc-vp-sound-v1`，Web Audio 合成短音）。
  - 新增 `announceUnlocked(before, after)` 成就弹窗、粒子、glitch；初始化时不弹。
  - 日期时钟、boot overlay、导出/导入/重置 toast 的原有触发点保持。

### Task 3: NEON ARENA 语义 HTML

**Files:**
- Rewrite: `index.html`

- [x] **Step 1: 页头与 Hero**
  - 放 `.neon-brand`、`.player-card`、`#player-name`（QUCHEN_）、`#player-level`、`#player-rank`、`#exp-bar`、`#exp-text`、`#sys-date`、`#sound-toggle`、像素头像与低饱和城市 SVG。
- [x] **Step 2: 主区**
  - 统计：保留 ID `s-contest/s-vp/s-doing/s-pct/s-bar/s-prob/s-solved/s-pct2/s-bar2`；主 HUD 四卡 + 题目次读数。
  - Mission control：保留控件 ID `q/f-series/f-cat/f-year/f-status/f-sort/b-expand/b-collapse/b-export/b-import/b-reset`，加 `#result-count`、`#clear-filters`、正确 label。
  - Archive：`#list`、标题、计数；空状态由 JS 注入。
  - Achievements：`#achievements-list`、`#achievement-count`、`#achievement-toast`、日期不可推断说明。
  - Footer：保留 `#src/#gen`、原说明文本。
  - 添加 skip link、noscript、boot overlay、toast、SVG symbol sprite。

### Task 4: 主题、版式、动效

**Files:**
- Create: `assets/neon-arena.css`
- Create: `assets/fonts/press-start-2p.woff2`, `assets/fonts/jetbrains-mono-var.woff2`, `assets/fonts/OFL-PressStart2P.txt`, `assets/fonts/OFL-JetBrainsMono.txt`

- [x] **Step 1: 设计令牌与基础**
  - 在 `:root` 定义 `#10111B/#211D33/#24243B/#A855F7/#21E6D0/#FF4FA3/#42E695/#F0C75E`；全局无亮/暗媒体切换（主题固定）。
  - body 背景像素网格 + 固定低透明扫描线；字体本地 `@font-face`。
  - 宽度 `min(1320px, calc(100% - 32px))`；所有 flex/grid 子项 `min-width:0`。
- [x] **Step 2: 区块样式**
  - Hero：城市天际线层、glitch 标题、玩家卡（截角/像素角）、等级 EXP、系统状态。
  - HUD：4 列截角面板；图标/编号/主题色短线；次级读数。
  - Mission control：终端面板、label 小字、输入/select/button 统一 1px 线 + focus-visible。
  - Archive 卡：5 区 grid（编号/摘要/遥测/VP/chevron）、状态徽章、像素进度轨道、展开 grid 动画、题目 42–46px、AC 闪/复习呼吸、CF/unknown 区分、源链接。
  - Achievements：粘性右栏、像素徽章、锁定/解锁、进度；移动端压缩。
  - Footer、boot、toast、成就弹窗、粒子。
- [x] **Step 3: 响应式与 reduced motion**
  - 1024 以下取消右栏；760 以下压缩统计 2×2、筛选自动换行、卡片摘要/遥测重排；触控目标 ≥44；无水平溢出。
  - `@media (prefers-reduced-motion: reduce)` 关闭全部动画/过渡、boot 隐藏、粒子禁用。

### Task 5: 验证、修复、文档

**Files:**
- Modify: `README.md`, `.gitignore`
- Modify tests as needed.

- [x] **Step 1:** 运行 `npm run test:e2e`，修复失败与 axe 违规。
- [x] **Step 2:** 真实 Chrome 截图桌面 1440 与移动 390，人工查看关键布局。
- [x] **Step 3:** 额外检查：`node --check assets/neon-arena.js`; HTTP 200 获取 index/css/js/fonts/数据；无外部运行时资源；JSON 导入导出 schema。
- [x] **Step 4:** 更新 README 的界面、玩法口径、测试命令、文件结构与本轮验证记录。
- [x] **Step 5:** `git diff --check`、`git status --short`，确认未修改数据文件，不自动提交/推送。
