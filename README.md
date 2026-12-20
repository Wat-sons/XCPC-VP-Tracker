# NEON ARENA · XCPC VP 打卡台

给你（quchen / Wat-sons）打 XCPC 虚拟赛（VP）用的 **Pixel City × Competitive Arena** 训练终端：打开页面先看到像素夜城和终端操作员，再把每一场打卡收进按年份组织的任务档案。数据全部来自 [XCPC-Solutions](https://github.com/Wat-sons/XCPC-Solutions) 仓库，不手工维护。

**在线版：<https://wat-sons.github.io/XCPC-VP-Tracker/>**

> **V2.1 · NEON ARENA**（2026-12-20，第二轮）：不再往 Dashboard 上加卡片，而是重排信息架构——像素场景 Hero → 单条 HUD → 年份任务档案；原 V2.0 的存档、JSON 格式和打卡逻辑保持不变，旧存档无需迁移。
>
> 验证结果见 [NEON ARENA QA 记录](docs/NEON-ARENA-QA.md)，本轮视觉与数据口径见 [V2 设计稿](docs/superpowers/specs/2026-12-20-neon-arena-v2-design.md)；第一轮设计稿保留在 [V2.0 设计稿](docs/superpowers/specs/2026-12-20-neon-arena-design.md)。

## 它解决什么问题

`XCPC-Solutions` 里的题解是散在 `solutions/CCPC/Regionals/2020/.../D/quchen_D.cpp` 这种目录里的，看的时候不知道：

- 一共收了哪些赛站、每站多少题、我自己过了哪些；
- 哪几场我打过 VP、哪几场还没碰；
- 下一场该打什么；
- 每场比赛去哪打（QOJ / CF Gym / VJudge）。

这个面板把这些收进年份章节：**每个任务 = 一场比赛**，折叠时只看标题、赛制、状态和完成率，点开后是像素题目地图。

## 功能

| 功能 | 说明 |
|---|---|
| 整场 VP 勾选 | 卡片右侧「已 VP」按钮，标记这场打过了 |
| **CF 自动同步** | 从 Codeforces 抓你的提交，**有 `VIRTUAL` 标记的比赛自动打勾**，AC 过的题自动标「已过」 |
| 单题勾选 | 点题号方块循环切换 **未做 → 已过 → 待复习**；右键（或聚焦后按 Delete）直接清空 |
| 自动预勾选 | 仓库里**已有你题解**的题也会自动勾成「已过」 |
| 双进度条 | 单条 HUD 同时显示「整场 VP 完成度」和「单题通过度」 |
| 筛选排序 | 按 CCPC/ICPC、区域赛/网络赛/省赛、年份、状态筛选；可按未过题数或完成度排序 |
| 开打入口 | 每条任务行给首个外链「开赛 ↗」，展开后完整列出 QOJ / CF Gym / VJudge、仓库题解和外链题解 |
| 进度导出导入 | 导出 JSON 备份，换设备时导入恢复 |
| 玩家等级 | 根据真实已过题数和已 VP 数实时计算等级、称号与 EXP |
| 像素任务档案 | 2020→2026 年份章节、紧凑任务行、默认全部折叠、题目像素地图、AC 绿色块、待复习黄色块、CF 青角标、未收录虚线框 |
| 成就系统 | 6 项分「已解锁 / 下一目标 / 隐藏」三态；全部从真实状态推导，解锁弹窗与可选 8-bit 音效默认静音 |
| 移动端 | ≥44px 主要触控目标、筛选紧凑排列、成就折叠成摘要、无横向溢出；尊重 `prefers-reduced-motion` |

**覆盖范围**：160 场（链接表的 72 场 + CF 上打过但链接表没收的 88 场），1344 道题。

## NEON ARENA 视觉与游戏化口径

### 界面

- 首屏是原创像素城市 + 终端操作员 `pixel-operator.svg`：左侧 `WELCOME BACK, PLAYER / THE NEXT CHALLENGE AWAITS.`，一个进入档案的按钮；玩家身份和等级移入下方 HUD，不再与场景抢空间。
- HUD 压成一条得分板：左侧 `QUCHEN_`、等级 / EXP / 两条真实公式；右侧四主指标；底部题数、已过题、题目完成率与两条像素进度条。
- 档案区紧跟 HUD：搜索、五个下拉、五个操作按钮与结果计数合成紧凑任务工具条。桌面 1440×1000 首屏能看到年份章节和第一条任务，移动端 390×844 首屏向下约 1.4 页进入任务。
- 任务按 2020→2026 七个年份章节排列：Press Start 年份大字、组内场次 / 已 VP / 题目进度，以及默认折叠的紧凑任务行（约 73px，原 V2.0 为 151px 的卡片）。
- 点击任务标题或展开箭头后出现题目像素地图；方块语义保持原样，但加入像素高光/暗边、待复习底纹、CF 绿色块 + 青角标。
- 成就栏在桌面为 282px 粘性侧栏，≤1160px 折叠成一条摘要（可展开）。移动端默认没有长成就区挡在档案前。
- 设计令牌：底色 `#10111B`、面板 `#211D33/#24243B`、紫 `#A855F7`、青 `#21E6D0`、粉 `#FF4FA3`、绿 `#42E695`、黄 `#F0C75E`；字体 Press Start 2P / JetBrains Mono 本地托管，运行时零外部资源。

### 等级与 EXP

只使用当前真实进度，没有虚构历史数据：

```text
EXP  = 已过题 × 10 + 已 VP × 50
升到 L 级所需累计 EXP = 250 × L × (L - 1)
```

当前等级、段内百分比和下一级门槛都由上面两式实时计算；称号按等级段映射（ROOKIE → INITIATE → CODE EXPLORER → ARENA TACTICIAN → ALGORITHM ACE → NEON LEGEND）。

### 成就

| 成就 | 状态 / 解锁条件 | 数据来源 |
|---|---|---|
| FIRST BLOOD | 已解锁：≥1 场已 VP（当前 40 场） | `vp` 状态 |
| PERFECT RUN | 已解锁：≥1 场「已 VP 且当场全部题已过」（当前 18 场） | `vp` + `prob` |
| ARCHIVIST | 已解锁：≥10 场带仓库题解（当前 18 场） | `data.js` 的 `solutionDir` |
| PROBLEM HUNTER | 下一目标：累计已过题 ≥1000（当前 585 / 1000） | `prob`（含自动预勾选） |
| VP VETERAN | 下一目标：已 VP ≥100（当前 40 / 100） | `vp` |
| GHOST PROTOCOL | 隐藏：未解锁时只显示 `???`，达成条件暂不输出 | 全量已过题（内部条件） |

基线为 3 / 6 已解锁，页面直接显示下一目标的数字与进度条。已解锁项只显示达成条件，不显示任何伪造日期；**NIGHT OWL / CONSISTENCY 未启用**：旧存档没有训练时间戳，不能从已有进度倒推出日期。若以后要启用，需要先设计并迁移真实的训练记录格式，而不是从现有状态反推。

## CF 同步是怎么判定 "VP 过" 的

这是整个项目里最需要说清楚的一件事。CF 的 `user.status` 接口每条提交都带 `author.participantType`，实测取值和含义：

| 值 | 含义 | 算不算 VP |
|---|---|---|
| `VIRTUAL` | 注册了虚拟参赛 | ✅ **算，这是硬证据** |
| `CONTESTANT` | 比赛进行中正式参赛 | ❌ 是打正式赛，不是 VP |
| `PRACTICE` | 比赛结束后的补题 | ❌ **不算**（`relativeTimeSeconds` 会是哨兵值 2147483647） |
| `OUT_OF_COMPETITION` | 打星参赛 | ❌ 不算 |

在 quchen 的两个账号（2266 + 483 条提交）上逐条核对过，结论：

- **40 场有 `VIRTUAL` 标记** → 面板自动打勾
- **68 场是正式参赛** → 面板不勾（那是打比赛，不是 VP）
- **393 场只有 PRACTICE** → 面板不勾，但会在卡片里注明 "CF 只有赛后补题记录（不算 VP）"

> 注意：CF 的**排行榜接口不返回 VP 选手**（只返回正式选手），所以不能靠排行榜判断；必须用 `user.status` 里的 `participantType`。

## QOJ 同步

QOJ 是 UOJ 框架，`/api/*` 和公开提交页**都要求登录态**，所以必须用账号密码：

```powershell
$env:QOJ_USER = "quchen"
$env:QOJ_PASS = "你的密码"      # 只用于本次登录，不写入任何文件
python scripts\sync_qoj.py
```

成功会生成 `qoj-progress.json`。**注意**：QOJ 的页面结构属于内部实现，如果它改版，解析会失效 —— 脚本在解析到 0 条时会明确报警，不会静默成功。

## 进度存在哪

存在**你本机浏览器的 `localStorage`**，不上传任何数据、不需要登录。
好处是随便勾；代价是换浏览器/换设备不同步 —— 用「导出进度 / 导入进度」手动搬。

存档键仍是 `xcpc-vp-tracker-v2`，字段仍是 `{vp, prob, open, seeded}`；导出 JSON 的顶层字段仍是 `app / version / exportedAt / vp / prob / seeded`。导入兼容最早版本把 `seeded` 写成数组的旧档（读入时归一化为 `{repo:[...], cf:[]}`）。

**优先级**：你手动勾的永远优先。CF 同步来的标记带 `·CF` 角标；你点一下就会变回手动状态（`src:"me"`），之后重新同步不会覆盖你的选择，包括手动取消的 VP 标记。

提示音开关单独存在 `xcpc-vp-sound-v1`（默认关闭，不进入导出 JSON）。清空浏览器数据会丢进度，重要节点建议导出备份。

## 数据是怎么来的

三层数据，各自独立可重跑：

| 文件 | 生成脚本 | 数据来源 |
|---|---|---|
| `data.js` | `scripts/generate_data.py` | XCPC-Solutions 的 `docs/XCPC-Problem-Links.md` + `solutions/` |
| `cf-progress.js` | `scripts/sync_codeforces.py` | Codeforces 公开 API |
| `extra-contests.js` | `scripts/build_extra_contests.py` | CF 上打过但链接表没收的比赛 |

### 完整重建流程

```powershell
# 1. 拉 XCPC-Solutions
git clone --depth 1 git@github.com:Wat-sons/XCPC-Solutions.git D:\path\to\XCPC-Solutions

# 2. 赛站数据
python scripts\generate_data.py --repo "D:\path\to\XCPC-Solutions" --out .

# 3. CF 进度（公开 API，无需登录）
python scripts\sync_codeforces.py

# 4. 补充链接表没收录的比赛
python scripts\build_extra_contests.py

# 5. 打包成页面能直接引入的 .js
python scripts\build_page_data.py
```

### 题目清单的口径

- **实线方块**：该题号在仓库里已有你的题解，或 CF 上已 AC。
- **绿色实心 + 青色角标 / CF 徽标**：这条「已过」同时是 CF 同步来的；状态仍是 AC，青色只作为来源识别。
- **虚线方块**：按该赛站**官方题数**从 A 起补齐的占位题号，表示仓库尚未收录这道题。
- **黄色框、底纹与 ↻**：待复习；**绿色实心与 ✓**：已过。

## 目录

```text
index.html                  语义骨架、像素图标 sprite、页面区块
assets/neon-arena.css       视觉系统 / 响应式 / 动效 / reduced motion
assets/neon-arena.js        状态、渲染、成就、音效（原单文件逻辑迁移）
assets/neon-city.svg        像素城市天际线（原创绘制）
assets/pixel-operator.svg   像素玩家头像（原创绘制）
assets/fonts/               Press Start 2P + JetBrains Mono 与 OFL 许可证
data.js                     赛站与题解数据
cf-progress.js              CF 抓取结果
extra-contests.js           CF 补充比赛
vp-data.json / cf-progress.json / extra-contests.json   对应的纯 JSON
package.json / package-lock.json   仅开发期测试依赖（Playwright + axe），运行时不依赖 npm
playwright.config.mjs       E2E / axe 配置（系统 Chrome）
tests/neon.spec.mjs         12 条真实浏览器回归测试
scripts/serve.mjs           本地静态预览（127.0.0.1:4318）
scripts/capture-neon-screenshots.mjs  截图证据生成
scripts/generate_data.py    赛站数据生成
scripts/sync_codeforces.py  CF 同步
scripts/build_extra_contests.py  补充比赛
scripts/build_page_data.py 打包成 .js
scripts/sync_qoj.py         QOJ 同步（需要账号密码）
docs/superpowers/           V2.0 / V2.1 设计稿与实施记录
docs/evidence/              桌面 / 移动端真实截图
```

## 本地预览与测试

```powershell
npm install                  # 只安装 Playwright / axe 开发依赖
npm run serve                # http://127.0.0.1:4318
npm run test:e2e             # 12 条：年份分组/首屏预算、筛选、旧存档、成就三态、移动端、axe
node scripts\capture-neon-screenshots.mjs   # 重新生成 docs/evidence 截图
```

测试使用系统 Chrome（Playwright `channel: 'chrome'`）和真实浏览器 DOM / localStorage / 下载事件，不依赖内部函数导出。旧的内联 DOM 假环境脚本（`_domtest.js` / `_vpstate.js` / `_probe.js`）已随单文件脚本拆分移除；真实浏览器测试取代它们。

当前验证记录：12/12 Playwright 测试通过，axe 无 serious / critical 违规；320 / 360 / 390 / 768 / 1024 / 1280 / 1440 宽度无横向溢出。

## 已知限制

- 单题进度和 VP 标记都存在本机浏览器，仓库里不会留下记录。
- 普通 CF Round 若你**赛后补题但没注册 VP**，面板不会打勾（这是刻意的，避免误标）。
- QOJ 同步需要密码；QOJ 改版会导致解析失效。
- 补充进来的 68 场"正式参赛"不是 VP，只是为了让你看到自己在 CF 上打过哪些比赛。
- 训练成就 `NIGHT OWL` / `CONSISTENCY` 需要可信时间戳；当前版本不采集日期，故不启用。成就也不显示解锁时间，避免用演示数据伪装历史。
- 默认不展开任何任务；只有你点开过（或使用展开全部）的赛站才保留 `open` 状态，刷新后保持。
- 像素城市窗灯、粒子与 glitch 均为轻量装饰；`prefers-reduced-motion` 下全部关闭。
