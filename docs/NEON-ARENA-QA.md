# NEON ARENA QA 记录

日期：2026-12-20
环境：Windows，Node v22.23.2，系统 Chrome（Playwright `channel: 'chrome'`；headless）。

## 自动化回归

```text
npm run test:e2e
Running 11 tests using 1 worker
11 passed
```

覆盖：

- 真实数据首屏：160 场 / 1344 题，40 场已 VP，默认展开 18 场有题解的赛站；玩家等级、EXP、成就数量均由这些真实值推导。
- 搜索（中文 / 英文）、赛制、类型、年份、状态、展开全部、收起全部、清除筛选。
- 单题 `未做 → 已过 → 待复习` 循环、右键清空、键盘 Delete 清空、刷新后持久化。
- 旧存档形状（布尔 VP / 数字题目状态 / `seeded: []`）读取；手动修改不被仓库题解/CF 自动种子覆盖，包括手动取消 CF VP。
- 整场 VP 切换、FIRST BLOOD / PERFECT RUN 解锁弹窗与真实数据一致性。
- JSON 导出文件名与精确顶层字段；导入覆盖、旧 `seeded` 数组归一化、重载后保留。
- 重置的取消/确认分支与清空后的存储结构。
- 损坏的 localStorage、静音默认值、声音开关持久化、`prefers-reduced-motion`。
- 390px 触屏布局：成就默认折叠可展开，题目按钮 46px，无横向滚动；768px 重排后无溢出。
- axe WCAG 2.0/2.1 A/AA 扫描：无 serious / critical 违规。

## 运行时 / 资源自查

对 320 / 390 / 768 / 1440 宽度加载真实页面，等待 boot 结束后检查：

| 宽度 | 横向溢出 | 重复 ID | 赛站卡 | 题目按钮 | 运行时错误 / 失败资源 |
|---:|---:|---:|---:|---:|---|
| 320 | 0 | 0 | 160 | 1344 | 0 |
| 390 | 0 | 0 | 160 | 1344 | 0 |
| 768 | 0 | 0 | 160 | 1344 | 0 |
| 1440 | 0 | 0 | 160 | 1344 | 0 |

- 字体状态 `document.fonts.status === "loaded"`。
- 移动端展开成就并打开第一张赛站卡、切换一道题后再次运行 axe：无 serious / critical 违规。
- `node --check assets/neon-arena.js`、`scripts/serve.mjs`、`scripts/capture-neon-screenshots.mjs` 通过。
- `git diff --exit-code -- data.js cf-progress.js extra-contests.js vp-data.json cf-progress.json extra-contests.json` 退出码 0，数据文件未修改。

## 真实截图

- `docs/evidence/neon-arena-desktop.png` — 1440×1000 首屏
- `docs/evidence/neon-arena-archive.png` — 展开第一张任务档案后的档案区
- `docs/evidence/neon-arena-mobile.png` — 390×844 首屏
- `docs/evidence/neon-arena-mobile-archive.png` — 390px 展开题目后的档案区

截图由 `node scripts/capture-neon-screenshots.mjs` 在系统 Chrome 中重新生成。

## 说明

项目仍是零构建的静态站，没有打包步骤；运行时也不依赖 npm。`package.json` 里的 Playwright / axe 仅用于开发期测试。未执行 `git commit` 或 `git push`。
