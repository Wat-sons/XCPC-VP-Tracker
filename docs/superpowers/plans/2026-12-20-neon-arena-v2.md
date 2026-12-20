# NEON ARENA V2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把已上线但偏 Dashboard 的 NEON ARENA 改为像素城市场景驱动的紧凑任务终端，不改变任何数据与存档语义。

**Architecture:** 仍是零构建静态站。重排 `index.html` 为“导航 → 场景 Hero → 单条 HUD → 档案工具条 → 年份分组档案 + 成就侧栏”；重写 `assets/neon-arena.css` 的版式；在 `assets/neon-arena.js` 中只调整渲染层（年份分组、紧凑行、成就三态、默认折叠），复用全部现有状态/筛选/导入导出函数。SVG 全部原创重画。

**Tech Stack:** HTML5 / CSS3 / 原生 JavaScript / 原创 SVG；开发期 Playwright + axe。

---

### Task 1: 更新回归契约（先红灯）

**Files:** Modify `tests/neon.spec.mjs`

- [x] **Step 1:** 基础测试改为 `.hud-metric` 数量 4，年度分组 7 个、首个年份 2020；默认 `.card.open` = 0；存档 baseline 仍为 160 / 1344 / 40 / 585。
- [x] **Step 2:** 新增断言：`.year-group[data-year="2020"]` 有 11 张卡；筛选/搜索后仍只渲染匹配年份组；`#b-expand` 展开所有 160、`#b-collapse` 归零。
- [x] **Step 3:** 新成就：初始 `first-blood / perfect-run / archivist` 解锁，`problem-hunter` / `vp-veteran` 锁定且含下一目标进度，`ghost-protocol` 隐藏且不泄露条件；`#achievement-count = 3 / 6`。VP 全关场景下解锁 first-blood + perfect-run 的路径保留。
- [x] **Step 4:** 添加 V2 版式断言：1440×1000 `archiveTop < 850`，首条任务进入首屏；390×844 `archiveTop < 1500`；成就侧栏在 1440 显示、≤1160 默认折叠；默认没有 `.card.open`。
- [x] **Step 5:** 运行 `npm run test:e2e`，预期新断言因旧 DOM（`.hud-card`、无 `.year-group`、成就全部解锁）而失败。

### Task 2: 重画原创像素资产

**Files:** Overwrite `assets/neon-city.svg`, `assets/pixel-operator.svg`; maybe `assets/favicon.svg`

- [x] **Step 1:** 城市：1440×460，远中近景、窗灯、全息环/大屏、屋顶信标、透视地面；24s+ `steps` 动画；`prefers-reduced-motion` 禁用。
- [x] **Step 2:** 操作员：64×48 格、头盔/面罩/耳机/连帽衫/手臂/发光键盘/终端屏；纯矩形/多边形、统一描边和高光，避免渐变与外部素材。
- [x] **Step 3:** 浏览器打开预览确认 404 为零；记录构图参数供 Hero CSS 定位。

### Task 3: 重建语义 HTML

**Files:** Rewrite `index.html`

- [x] **Step 1:** 导航：品牌（`.neon-brand`）、在线状态、`#sys-date`、`#sound-toggle`。
- [x] **Step 2:** Hero：`hero__scene` + city/operator `<img>`，文案 `WELCOME BACK, PLAYER`、三行 `THE NEXT CHALLENGE AWAITS.`、中文副标、`#hero-enter` 锚点链接；不再把玩家卡放 Hero。
- [x] **Step 3:** HUD：`#player-name`、`#player-level`、`#player-rank`、`#exp-bar/#exp-fill`、`#exp-text`、`#exp-current`、`#exp-next`、XP 规则；四个 `.hud-metric` 内保留 `#s-contest/#s-vp/#s-doing/#s-pct/#s-bar`；次读数保留 `#s-prob/#s-solved/#s-pct2/#s-bar2` 与 progressbar 包裹 id。
- [x] **Step 4:** 档案工具条：保留 `#q,#f-series,#f-cat,#f-year,#f-status,#f-sort,#b-expand,#b-collapse,#b-export,#b-import,#b-reset,#result-count,#clear-filters`，label 改为 sr-only/aria-label，减少可见英文。`#archive` 在 HUD 后直接出现。
- [x] **Step 5:** 成就侧栏（DOM 在档案前，桌面右栏；`#achievements-toggle` + `#achievements-list` + `#achievement-count` + `#achievement-toast` + 无日期脚注）。
- [x] **Step 6:** Footer 精简但保留 `#src/#gen`、localStorage 说明、虚线/实线释义；保留 boot、toast、skip link、noscript、icon sprite。

### Task 4: 重写 CSS 视觉系统

**Files:** Rewrite `assets/neon-arena.css`

- [x] **Step 1:** 色彩令牌与字体；网格/扫描线/像素边角；删除旧 Hero 玩家卡、HUD 四卡、旧 mission-control 大面板等无用规则。
- [x] **Step 2:** Hero 场景构图与文字安全区；操作员和城市的尺寸/定位/移动端重排；标题三行与一次性 glitch；CTA。
- [x] **Step 3:** 单条 HUD（左玩家、右四指标、底题数读数条）；数字字体与像素条。
- [x] **Step 4:** 档案工具条（紧凑两行）、结果行、年份章节（Press Start 大年份 + 细线 + 组进度）、紧凑任务行（`.card__hd` 四列 + 微型像素矩阵）、展开题目地图、像素方块四态/CF 角标/各种来源链接、年份组与空态。
- [x] **Step 5:** 成就侧栏三态、折叠；toast/unlock；Footer；`<=1160`、`<=900`、`<=600`、`<=360` 响应式；`prefers-reduced-motion` 与 print。

### Task 5: 改渲染与游戏化层

**Files:** Modify `assets/neon-arena.js`

- [x] **Step 1:** `applyFilters` 改为年份升序为主、年份组内按原规则排序；`render` 生成 `.year-group` + `.year-head` + 卡片；empty state 保留。`renderCard` 重新输出紧凑行 + 展开体（保留 data-act、`.title-toggle`、`.vp`、`aria-expanded`、`inert`、`count`、`.p` 等行为钩子）。
- [x] **Step 2:** 默认不自动展开；`toggleCard`、`refreshCardStats`、就地更新（micro-map）适配新 DOM。外链完整放展开体；行内 `开赛 ↗` 为首个外链。
- [x] **Step 3:** 成就：`getAchievements` 改为 6 项（targets 1000 题 / 100 VP / hidden full archive）；渲染 `.is-unlocked/.is-locked/.is-hidden`；隐藏项未解锁不输出条件；`#achievement-count` 3/6 基线；popup/toast 文案。
- [x] **Step 4:** HUD 更新（`updatePlayer` 不变但节点移动）；`s-bar` 在 pct metric 中；`updateAchievements` 保留解锁动画但可多次重绘。
- [x] **Step 5:** 折叠成就的 matchMedia 断点改 1160px；移动端摘要上显示解锁数；默认折叠时不占空间；初始桌面仍展开。
- [x] **Step 6:** 保持 seed、手动优先级、导入导出、重置、sound、date、boot、glitch、particles 所有逻辑。

### Task 6: 验证、文档与部署

**Files:** Modify `tests/neon.spec.mjs`, `README.md`, `docs/NEON-ARENA-QA.md`, regenerate screenshots.

- [x] **Step 1:** `node --check assets/neon-arena.js`; `npm run test:e2e` 全绿。
- [x] **Step 2:** 程序化检查 320/360/390/768/1024/1440：无溢出、无重复 id、160 卡/1344 题、没有失败请求/控制台错误；移动端 axe。
- [x] **Step 3:** 测量 `archiveTop`（1440、390），检查首屏预算；必要时压缩。
- [x] **Step 4:** 重新生成 `docs/evidence/neon-arena-*.png`，更新 README/QA（新布局、成就、阈值、命令）。
- [x] **Step 5:** `git diff --exit-code -- data.js ...`；`git diff --check`；提交并 push main；轮询 GitHub Pages 直到新版 HTML/CSS 返回 200。
