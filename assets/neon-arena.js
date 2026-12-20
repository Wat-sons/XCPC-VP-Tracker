(function () {
  "use strict";

  var DATA = window.XCPC_DATA || { meta: {}, contests: [] };
  // CF 上打过、但链接表没收的比赛（省级赛 / 邀请赛 / 网络赛），由 build_extra_contests.py 生成
  var EXTRA = (window.EXTRA_CONTESTS && window.EXTRA_CONTESTS.contests) || [];

  (function mergeExtra() {
    var have = {};
    DATA.contests = DATA.contests || [];
    DATA.contests.forEach(function (c) { have[c.id] = 1; });
    EXTRA.forEach(function (e, i) {
      var id = "x" + (e.contestId || i);
      if (have[id]) return;
      var year = null;
      var m = String(e.name || "").match(/(20\d{2})/);
      if (m) year = parseInt(m[1], 10);
      if (!year && e.firstSubmission) year = parseInt(String(e.firstSubmission).slice(0, 4), 10);
      DATA.contests.push({
        id: id,
        year: year || 0,
        // 用生成器判定好的类型，不再一律当成"区域赛"
        category: e.category || (e.kind === "round" ? "cf-round" : "gym-other"),
        categories: e.categories || [e.category || (e.kind === "round" ? "cf-round" : "gym-other")],
        // 赛事体系按名字真实判定；CF 的 Round 既不是 ICPC 也不是 CCPC，就留空
        series: e.series || (/CCPC/i.test(e.name) ? "CCPC" : (/ICPC/i.test(e.name) ? "ICPC" : null)),
        nameCn: null,
        nameEn: e.name || ("Codeforces " + e.contestId),
        siteRaw: e.name || String(e.contestId),
        section: "CF 上打过（链接表未收录）",
        isSite: false,
        cfId: e.contestId,
        kind: e.kind,
        totalProblems: null,
        problemCount: e.problemCount || 0,
        solvedCount: e.solvedCount || 0,
        links: e.url ? [{ label: e.kind === "gym" ? "CF Gym" : "CF", url: e.url, kind: e.kind === "gym" ? "CF Gym" : "其它" }] : [],
        note: "",
        solutionDir: null,
        repoUrl: null,
        hasEditorial: false,
        problems: Object.keys(e.problems || {}).sort().map(function (idx) {
          var st = e.problems[idx];
          return {
            id: idx,
            solved: false,
            cpp: [],
            md: [],
            note: null,
            unknown: !st.ok,
            cfOk: !!st.ok,
            cfTries: st.tries || 0
          };
        })
      });
    });
  })();

  var CONTESTS = DATA.contests || [];
  // CF 抓取结果（可选）：window.CF_PROGRESS = {contests:{"<contestId>":{...}}}
  var CF = (window.CF_PROGRESS && window.CF_PROGRESS.contests) ? window.CF_PROGRESS : null;
  var SKEY = "xcpc-vp-tracker-v2";
  var SOUND_KEY = "xcpc-vp-sound-v1";
  var PKEY = { none: 0, solved: 1, review: 2 };
  var STATE_NAME = { 0: "none", 1: "solved", 2: "review" };
  var STATE_TEXT = { 0: "未做", 1: "已过", 2: "待复习" };
  var STATUS_TEXT = { none: "STANDBY", doing: "IN PROGRESS", done: "CLEARED" };

  var CONTEST_BY_ID = Object.create(null);
  CONTESTS.forEach(function (c) {
    CONTEST_BY_ID[c.id] = c;
  });

  /* ---------------- 状态 ---------------- */
  // vp[id]  : true，或 {on:true, src:"cf"|"me"}（带来源）
  // prob[k] : 0/1/2，或 {st:1, src:"repo"|"cf"|"me"}
  // seeded  : {"repo":[...], "cf":[...]} 各来源已种过的键，保证可重复种而不覆盖手动修改
  var S = { vp: {}, prob: {}, open: {}, seeded: { repo: [], cf: [] } };

  function isObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }

  function stringList(value) {
    return Array.isArray(value) ? value.filter(function (item) { return typeof item === "string"; }) : [];
  }

  function normalizeSeeded(value) {
    if (Array.isArray(value)) {
      // 兼容最早版本把 seeded 存成单个数组的档
      return { repo: stringList(value), cf: [] };
    }
    if (isObject(value)) {
      return { repo: stringList(value.repo), cf: stringList(value.cf) };
    }
    return { repo: [], cf: [] };
  }

  function load() {
    try {
      var raw = localStorage.getItem(SKEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!isObject(o)) return;
      S.vp = isObject(o.vp) ? o.vp : {};
      S.prob = isObject(o.prob) ? o.prob : {};
      S.open = isObject(o.open) ? o.open : {};
      S.seeded = normalizeSeeded(o.seeded);
    } catch (e) {
      console.warn("读取进度失败", e);
    }
  }

  function save() {
    try {
      localStorage.setItem(SKEY, JSON.stringify(S));
      return true;
    } catch (e) {
      toast("保存失败：浏览器存储不可用");
      return false;
    }
  }

  /* ---------------- 状态读取（支持新旧两种存法） ---------------- */
  function probVal(k) {
    var v = S.prob[k];
    if (v === undefined || v === null) return { st: 0, src: null };
    if (typeof v === "number") {
      var n = (v === 1 || v === 2) ? v : 0;
      return { st: n, src: "me" };
    }
    if (!isObject(v)) return { st: 0, src: null };
    var st = typeof v.st === "number" ? v.st : 0;
    if (st !== 0 && st !== 1 && st !== 2) st = 0;
    return { st: st, src: v.src || "me" };
  }

  function vpVal(id) {
    var v = S.vp[id];
    if (!v) return { on: false, src: null };
    if (v === true) return { on: true, src: "me" };
    if (!isObject(v)) return { on: false, src: null };
    return { on: !!v.on, src: v.src || "me" };
  }

  function probState(cid, pid) { return probVal(cid + "/" + pid).st; }
  function vpOn(id) { return vpVal(id).on; }

  /* 从 CF 链接里取 contestId —— 必须限定 codeforces.com，
     否则会把 qoj.ac/contest/1252 这种当成 CF 的比赛号（踩过这个坑） */
  function cfIdOfLink(url) {
    var u = String(url || "");
    if (u.indexOf("codeforces.com") === -1) return null;
    var m = u.match(/(?:gym|contest)\/(\d+)/);
    return m ? m[1] : null;
  }

  /* 把 CF 抓到的比赛和页面的赛站对应起来 */
  function cfForContest(c) {
    if (!CF) return null;
    var cands = [];
    (c.links || []).forEach(function (l) {
      var id = cfIdOfLink(l.url);
      if (id && CF.contests[id]) cands.push(CF.contests[id]);
    });
    if (!cands.length && c.cfId && CF.contests[String(c.cfId)]) cands.push(CF.contests[String(c.cfId)]);
    if (!cands.length) return null;
    // 一张卡片可能挂多场 CF 比赛；优先用"确定 VP"的那场，其次正式参赛，最后才补题
    var rank = { vp: 0, contest: 1, practice: 2, other: 3 };
    cands.sort(function (a, b) { return (rank[a.status] || 9) - (rank[b.status] || 9); });
    return cands[0];
  }

  /* 预勾选：仓库里有题解 → 已过；CF 上 AC 过 → 已过；CF 判定 VP → 整场已 VP。
     任何手动选择（src=me，无论开或关）都不会被重新同步覆盖。 */
  function seed() {
    var changed = false;
    S.seeded = normalizeSeeded(S.seeded);

    function put(k, st, src, bucket) {
      if (S.seeded[bucket].indexOf(k) !== -1) return; // 这一来源种过了
      S.seeded[bucket].push(k);
      changed = true;
      var cur = probVal(k);
      // 用户手动改过的（src=me）不覆盖；两个来源都指向"已过"时取最高
      if (cur.src === "me") return;
      if (st === 1 && cur.st !== 1) S.prob[k] = { st: 1, src: src };
    }

    CONTESTS.forEach(function (c) {
      c.problems.forEach(function (p) {
        var k = c.id + "/" + p.id;
        if (p.solved) put(k, 1, "repo", "repo");
      });

      var cf = cfForContest(c);
      if (!cf) return;
      Object.keys(cf.problems || {}).forEach(function (idx) {
        if (!cf.problems[idx].ok) return;
        var k = c.id + "/" + idx;
        put(k, 1, "cf", "cf");
      });
      if (cf.status === "vp") {
        var v = vpVal(c.id);
        // 之前的版本会在刷新时把手动取消的 VP 又勾回来；src=me 表示用户的明确决定。
        if (!v.on && v.src !== "me") {
          S.vp[c.id] = { on: true, src: "cf" };
          changed = true;
        }
      }
    });
    if (changed) save();
  }

  function toggleVp(id) {
    var v = vpVal(id);
    S.vp[id] = v.on ? { on: false, src: "me" } : { on: true, src: "me" };
    save();
  }

  function cycleProb(cid, pid) {
    var k = cid + "/" + pid;
    var cur = probVal(k).st;
    S.prob[k] = { st: (cur + 1) % 3, src: "me" };
    save();
  }

  function clearProb(cid, pid) {
    S.prob[cid + "/" + pid] = { st: 0, src: "me" };
    save();
  }

  /* ---------------- 统计 ---------------- */
  function contestStats(c) {
    var total = c.problems.length || (c.totalProblems || 0);
    var solved = 0, review = 0;
    c.problems.forEach(function (p) {
      var st = probState(c.id, p.id);
      if (st === 1) solved++;
      else if (st === 2) review++;
    });
    var pct = total ? Math.round(solved * 100 / total) : 0;
    var vpv = vpVal(c.id);
    var vp = vpv.on;
    // 勾了整场 = 已 VP；没勾但动过题 = 进行中
    var touched = solved > 0 || review > 0;
    return {
      total: total,
      solved: solved,
      review: review,
      pct: pct,
      vp: vp,
      vpSrc: vpv.src,
      touched: touched,
      status: vp ? "done" : (touched ? "doing" : "none")
    };
  }

  function allStats() {
    var o = { contest: 0, vp: 0, doing: 0, prob: 0, solved: 0, review: 0, has: 0 };
    CONTESTS.forEach(function (c) {
      var s = contestStats(c);
      o.contest++;
      if (s.status === "done") o.vp++;
      else if (s.status === "doing") o.doing++;
      if (c.solutionDir) o.has++;
      o.prob += s.total;
      o.solved += s.solved;
      o.review += s.review;
    });
    return o;
  }

  /* ---------------- 游戏化读数（全部来自真实进度） ---------------- */
  function xpForLevel(level) {
    return 250 * (level - 1) * level;
  }

  function rankForLevel(level) {
    if (level >= 15) return "NEON LEGEND";
    if (level >= 10) return "ALGORITHM ACE";
    if (level >= 7) return "ARENA TACTICIAN";
    if (level >= 5) return "CODE EXPLORER";
    if (level >= 3) return "INITIATE";
    return "ROOKIE";
  }

  function playerProgress(stats) {
    var xp = stats.solved * 10 + stats.vp * 50;
    var level = 1;
    while (xpForLevel(level + 1) <= xp) level++;
    var base = xpForLevel(level);
    var next = xpForLevel(level + 1);
    var pct = Math.round((xp - base) * 100 / (next - base));
    return {
      xp: xp,
      level: level,
      rank: rankForLevel(level),
      pct: pct,
      base: base,
      next: next
    };
  }

  function perfectRuns() {
    var count = 0;
    CONTESTS.forEach(function (c) {
      var s = contestStats(c);
      if (s.vp && s.total > 0 && s.solved >= s.total) count++;
    });
    return count;
  }

  function archivedContests() {
    var count = 0;
    CONTESTS.forEach(function (c) {
      if (c.solutionDir) count++;
    });
    return count;
  }

  function getAchievements(stats) {
    var o = stats || allStats();
    var perfect = perfectRuns();
    var archived = archivedContests();
    return [
      {
        id: "first-blood",
        icon: "icon-crosshair",
        title: "FIRST BLOOD",
        desc: "完成第一场已 VP 的虚拟赛。",
        current: o.vp,
        target: 1,
        unlocked: o.vp >= 1
      },
      {
        id: "perfect-run",
        icon: "icon-crown",
        title: "PERFECT RUN",
        desc: "在一场已 VP 中通过全部题目。",
        current: perfect,
        target: 1,
        unlocked: perfect >= 1
      },
      {
        id: "archivist",
        icon: "icon-archive",
        title: "ARCHIVIST",
        desc: "归档 10 场带仓库题解的赛站。",
        current: archived,
        target: 10,
        unlocked: archived >= 10
      },
      {
        id: "problem-hunter",
        icon: "icon-hunter",
        title: "PROBLEM HUNTER",
        desc: "累计通过 1000 道题。",
        current: o.solved,
        target: 1000,
        unlocked: o.solved >= 1000
      },
      {
        id: "vp-veteran",
        icon: "icon-flag",
        title: "VP VETERAN",
        desc: "累计完成 100 场已 VP。",
        current: o.vp,
        target: 100,
        unlocked: o.vp >= 100
      },
      {
        id: "ghost-protocol",
        icon: "icon-crown",
        title: "GHOST PROTOCOL",
        desc: "把全部 " + o.prob + " 道题标记为已过。",
        current: o.solved,
        target: o.prob,
        unlocked: o.prob > 0 && o.solved >= o.prob,
        hidden: true
      }
    ];
  }

  function unlockedAchievementIds(stats) {
    return getAchievements(stats).filter(function (a) { return a.unlocked; }).map(function (a) { return a.id; });
  }

  /* ---------------- DOM ---------------- */
  var el = {
    list: document.getElementById("list"),
    q: document.getElementById("q"),
    series: document.getElementById("f-series"),
    cat: document.getElementById("f-cat"),
    year: document.getElementById("f-year"),
    status: document.getElementById("f-status"),
    sort: document.getElementById("f-sort"),
    resultCount: document.getElementById("result-count"),
    clearFilters: document.getElementById("clear-filters"),
    archiveTotal: document.getElementById("archive-total"),
    achievementList: document.getElementById("achievements-list"),
    achievementCount: document.getElementById("achievement-count"),
    achievementToast: document.getElementById("achievement-toast"),
    toast: document.getElementById("toast"),
    soundToggle: document.getElementById("sound-toggle"),
    soundLabel: document.getElementById("sound-label"),
    achievementsPanel: document.querySelector(".achievements"),
    achievementsToggle: document.getElementById("achievements-toggle"),
    heroTitle: document.querySelector(".hero__title"),
    boot: document.getElementById("boot")
  };

  /* ---------------- 渲染辅助 ---------------- */
  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function pad3(n) { return String(n).padStart(3, "0"); }
  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function subName(c) {
    var cn = c.nameCn || "", en = c.nameEn || "";
    if (!en) return "";
    // 没有中文名时主标题已经用了英文名，副标题再显示一遍就是重复
    if (!cn) return "";
    return en;
  }

  function displayName(c) {
    var cn = c.nameCn || "";
    var en = c.nameEn || "";
    var base = cn || en;
    if (!base) return esc(c.siteRaw || "（未命名）");
    // 链接表原文带「站」字的才是地名（威海站 / Weihai Site），补"站"；
    // 不带的是整场比赛的名字（第八届 CCPC 网络预选赛），原样显示
    var dn = (c.isSite === false) ? base : base + " 站";
    var sn = subName(c);
    return esc(dn) + (sn ? '<span class="en"> ' + esc(sn) + "</span>" : "");
  }

  /* 比赛类型的中文标签 —— CF 的 Div 场不是区域赛，别贴错 */
  var CAT_LABEL = {
    regional: "区域赛",
    online: "网络赛",
    provincial: "省赛",
    invitational: "邀请赛",
    national: "国赛",
    collegiate: "大学生赛",
    "cf-div": "CF Div 场",
    "cf-edu": "CF Educational",
    "cf-round": "CF Round",
    "gym-other": "CF 其它"
  };
  function catLabel(c) { return CAT_LABEL[c.category] || c.category || "比赛"; }
  /* 一场比赛可能同时是省赛+邀请赛，把所有适用标签都拿出来 */
  function catLabels(c) {
    var list = (c.categories && c.categories.length) ? c.categories : [c.category || "gym-other"];
    return list.map(function (k) { return { key: k, label: CAT_LABEL[k] || k }; });
  }
  /* 类型标签的 HTML（复用时保留颜色区分） */
  function catTagsHtml(c) {
    return catLabels(c).map(function (x) {
      return '<span class="tag cat ' + esc(x.key) + '">' + esc(x.label) + "</span>";
    }).join("");
  }
  /* 筛选时按"任一标签命中"算 */
  function matchesCat(c, want) {
    if (!want) return true;
    if (c.category === want) return true;
    return !!(c.categories && c.categories.indexOf(want) !== -1);
  }
  /* 从名字里抠出 Div 级别，做成小标记 */
  function divTag(c) {
    var m = String(c.nameEn || "").match(/Div\.?\s*(\d)/);
    return m ? ("Div. " + m[1]) : null;
  }

  function years() {
    var set = {};
    CONTESTS.forEach(function (c) { set[c.year] = 1; });
    return Object.keys(set).sort();
  }

  function hasActiveFilters() {
    return !!(el.q.value.trim() || el.series.value || el.cat.value || el.year.value || el.status.value);
  }

  function applyFilters() {
    var q = el.q.value.trim().toLowerCase();
    var series = el.series.value, cat = el.cat.value, year = el.year.value, status = el.status.value;
    var out = CONTESTS.filter(function (c) {
      if (series && c.series !== series) return false;
      if (!matchesCat(c, cat)) return false;
      if (year && String(c.year) !== year) return false;
      if (q) {
        var hay = [c.nameCn, c.nameEn, c.siteRaw, c.section, c.year, c.series].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      if (status) {
        var s = contestStats(c);
        if (status === "has") { if (!c.solutionDir) return false; }
        else if (s.status !== status) return false;
      }
      return true;
    });
    var sortBy = el.sort.value;
    out.sort(function (a, b) {
      // 年份是档案库的一级章节；排序只在当年组内生效。
      if (a.year !== b.year) return a.year - b.year;
      if (sortBy === "unsolved") {
        var d = (contestStats(a).total - contestStats(a).solved) - (contestStats(b).total - contestStats(b).solved);
        if (d) return -d;
      } else if (sortBy === "progress") {
        var d2 = contestStats(b).pct - contestStats(a).pct;
        if (d2) return d2;
      }
      // 排序：CCPC → ICPC → 无赛事归属（CF 的场次排最后）
      var rank = { "CCPC": 0, "ICPC": 1 };
      var ra = rank[a.series] === undefined ? 2 : rank[a.series];
      var rb = rank[b.series] === undefined ? 2 : rank[b.series];
      if (ra !== rb) return ra - rb;
      return (a.nameEn || a.nameCn || "").localeCompare(b.nameEn || b.nameCn || "");
    });
    return out;
  }

  /* ---------------- 题目 / 赛站 HTML ---------------- */
  function problemClass(p, pv) {
    return "p state-" + STATE_NAME[pv.st]
      + (p.unknown ? " unknown" : "")
      + ((pv.src === "cf" && pv.st === 1) ? " from-cf" : "");
  }

  function problemSourceText(p, pv) {
    if (p.unknown) return "仓库未收录，题号据官方题数补齐";
    if (pv.src === "cf" && pv.st === 1) return "CF 上已 AC（自动勾选）";
    if (pv.src === "repo" && pv.st === 1) return "仓库已有题解（自动勾选）";
    if (pv.src === "me") return "你手动标记的";
    return "尚未标记";
  }

  function problemLabel(c, p, pv) {
    var label = "题 " + p.id + "，" + STATE_TEXT[pv.st];
    label += "；" + problemSourceText(p, pv);
    if (p.unknown && pv.src !== "cf") label += "，虚线框仅表示仓库未收录";
    return label + "。点击切换状态，右键或 Delete 清空";
  }

  function problemTitle(c, p, pv) {
    var title = "题 " + p.id;
    if (p.unknown) title += "（仓库未收录，题号据官方题数补齐）";
    else if (p.solved) title += " · 仓库已有题解";
    if (pv.src === "cf" && pv.st === 1) title += " · CF 上已 AC（自动勾选）";
    else if (pv.src === "me" && pv.st > 0) title += " · 你手动标记的";
    return title + " · 当前：" + STATE_TEXT[pv.st];
  }

  function problemButtonInner(p, pv) {
    return '<span class="mk" aria-hidden="true">'
      + (pv.st === 1 ? "✓" : pv.st === 2 ? "↻" : "")
      + "</span><span>" + esc(p.id) + "</span>"
      + ((pv.src === "cf" && pv.st === 1) ? '<span class="cfdot" aria-hidden="true" title="CF 上已 AC">CF</span>' : "");
  }

  function problemHtml(c, p, i) {
    var pv = probVal(c.id + "/" + p.id);
    var sub = "";
    if (p.solved) {
      var items = "";
      (p.cpp || []).forEach(function (fn, idx) {
        items += '<a href="https://github.com/Wat-sons/XCPC-Solutions/blob/main/' + esc(c.solutionDir) + "/"
          + esc(p.id) + "/" + esc(fn) + '" target="_blank" rel="noopener noreferrer" title="' + esc(fn) + '">'
          + (idx === 0 ? "C++" : "C++" + (idx + 1)) + "</a>";
      });
      if (p.md && p.md.length) {
        items += '<a href="https://github.com/Wat-sons/XCPC-Solutions/blob/main/' + esc(c.solutionDir) + "/"
          + esc(p.id) + "/" + esc(p.md[0]) + '" target="_blank" rel="noopener noreferrer" title="' + esc(p.md[0]) + '">题解</a>';
      }
      if (items) sub = '<span class="src">' + items + "</span>";
    }
    return '<div class="pi" style="--i:' + i + '">'
      + '<button type="button" class="' + problemClass(p, pv) + '" data-c="' + esc(c.id) + '" data-p="' + esc(p.id)
      + '" data-state="' + STATE_NAME[pv.st] + '" data-src="' + esc(pv.src || "") + '" title="' + esc(problemTitle(c, p, pv)) + '">'
      + problemButtonInner(p, pv)
      + '<span class="sr-only"> — ' + esc(problemLabel(c, p, pv)) + "</span>"
      + "</button>"
      + sub
      + "</div>";
  }

  function microHtml(c) {
    return c.problems.map(function (p) {
      var pv = probVal(c.id + "/" + p.id);
      return '<span class="micro-cell state-' + STATE_NAME[pv.st]
        + (p.unknown ? " unknown" : "")
        + ((pv.src === "cf" && pv.st === 1) ? " from-cf" : "")
        + '"></span>';
    }).join("");
  }

  function linksHtml(c) {
    var html = (c.links || []).map(function (l) {
      var k = l.kind === "QOJ" ? "qoj" : (l.kind === "CF Gym" ? "cf" : (l.kind === "VJudge" ? "vj" : ""));
      return '<a class="' + k + '" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label || l.kind) + "</a>";
    }).join("");
    if (c.repoUrl) html += '<a href="' + esc(c.repoUrl) + '" target="_blank" rel="noopener noreferrer">仓库题解</a>';
    if (c.hasEditorial && c.solutionDir) {
      html += '<a href="https://github.com/Wat-sons/XCPC-Solutions/blob/main/' + esc(c.solutionDir)
        + '/editorial.md" target="_blank" rel="noopener noreferrer">外链题解</a>';
    }
    return html;
  }

  function cardMetaText(c, s) {
    var meta = "题目地图 // " + s.total + " 题 · 已过 " + s.solved;
    if (s.review) meta += " · 待复习 " + s.review;
    return meta + " // 点击方块循环：未做 → 已过 → 待复习";
  }

  function cfStatusText(cf) {
    if (cf.status === "vp") return "CF 判定 <b>确定 VP</b>（有 VIRTUAL 标记）";
    if (cf.status === "contest") return "CF 判定 <b>正式参赛</b>（比赛窗口内提交）";
    if (cf.status === "practice") return "CF 只有赛后补题记录（不算 VP）";
    return "CF 记录";
  }

  function renderCard(c) {
    var s = contestStats(c);
    var open = S.open[c.id] === true;
    var status = s.status;
    var originalIndex = CONTESTS.indexOf(c) + 1;
    var bodyId = "body-" + esc(c.id);
    var cf = cfForContest(c);
    var linkHtml = linksHtml(c);
    var seriesLabel = c.series || (c.cfId || (cf && cf.contestId) ? "CF" : "OPEN");

    var noteHtml = "";
    if (c.note) noteHtml += '<div class="note"><b>NOTE //</b> ' + esc(c.note) + "</div>";
    if (cf) {
      var cfBits = [];
      cfBits.push(cfStatusText(cf));
      cfBits.push("AC " + cf.solvedCount + " 题");
      if (cf.handles && cf.handles.length) cfBits.push("账号 " + esc(cf.handles.join(" / ")));
      if (cf.firstSubmission) cfBits.push("首次提交 " + esc(cf.firstSubmission));
      noteHtml += '<div class="note cfnote"><b>CF SYNC //</b> ' + cfBits.join(" · ") + "</div>";
    } else if (CF && c.solutionDir === null && !c.cfId) {
      noteHtml += '<div class="note">CF 上没有这场比赛的提交记录。</div>';
    }
    if (!c.solutionDir) noteHtml += '<div class="note note--missing">仓库里还没有这个赛站的题解，先打 VP，补完题解再传上去。</div>';

    var vpTitle = s.vpSrc === "cf"
      ? "由 CF 的 VIRTUAL 标记自动判定；点一下可改为手动状态"
      : "标记整场 VP 已完成";
    // The visible button text is always "已 VP"; keep that text inside the
    // accessible name so voice-control users can address it by what they see.
    var vpVisible = "已 VP" + (s.vpSrc === "cf" ? "·CF" : "");
    var vpLabel = s.vp
      ? vpVisible + "，当前已完成，点击切换为未完成"
      : vpVisible + "，当前未标记，点击标记整场 VP 已完成";

    var metaBits = [];
    catLabels(c).forEach(function (x) { metaBits.push('<span class="meta-cat">' + esc(x.label) + "</span>"); });
    var dv = divTag(c);
    if (dv) metaBits.push('<span class="meta-div">' + esc(dv) + "</span>");
    metaBits.push("<span>" + (c.totalProblems ? "官方 " + c.totalProblems + " 题" : "题数 " + s.total) + "</span>");
    if (c.solutionDir) metaBits.push('<span class="meta-repo">题解</span>');
    if (cf && cf.status === "vp") metaBits.push('<span class="meta-cf">CF 已 VP</span>');
    var firstLink = (c.links || [])[0];
    if (firstLink) {
      metaBits.push('<a class="launch-link" href="' + esc(firstLink.url)
        + '" target="_blank" rel="noopener noreferrer" aria-label="开赛：在新标签页打开 '
        + esc(firstLink.label || firstLink.kind || "比赛") + '">开赛 <span aria-hidden="true">↗</span></a>');
    }

    var probs = c.problems.map(function (p, i) { return problemHtml(c, p, i); }).join("");

    return '<article class="card status-' + status + (open ? " open" : "") + (status === "done" ? " done" : "")
      + '" data-id="' + esc(c.id) + '" data-status="' + status + '">'
      + '<div class="card__hd" data-act="toggle">'
      +   '<div class="card__index" aria-hidden="true"><span>#</span><strong>' + pad3(originalIndex) + '</strong><span class="card__series">' + esc(seriesLabel) + "</span></div>"
      +   '<div class="card__summary">'
      +     '<button type="button" class="title-toggle" data-act="toggle" aria-expanded="' + open + '" aria-controls="' + bodyId + '">'
      +       '<span class="title">' + displayName(c) + "</span>"
      +     "</button>"
      +     '<div class="card__meta">' + metaBits.join("") + "</div>"
      +   "</div>"
      +   '<div class="card__telemetry">'
      +     '<div class="card__statusline"><span class="status-chip status-' + status + '">' + STATUS_TEXT[status] + "</span>"
      +       '<span class="card__pct">' + s.pct + "%</span></div>"
      +     '<div class="card__micro-wrap"><div class="card__micro" aria-hidden="true">' + microHtml(c) + '</div><span class="count">' + s.solved + "/" + s.total + "</span></div>"
      +   "</div>"
      +   '<div class="card__actions">'
      +     '<button type="button" class="vp' + (s.vp ? " on" : "") + '" data-act="vp" aria-pressed="' + s.vp
      +       '" title="' + esc(vpTitle) + '" aria-label="' + esc(vpLabel) + '">'
      +       '<span class="box" aria-hidden="true">✓</span><span>已 VP</span>'
      +       (s.vpSrc === "cf" ? '<span class="cf-mark">·CF</span>' : "")
      +     "</button>"
      +     '<button type="button" class="card__chevron" data-act="toggle" aria-expanded="' + open
      +       '" aria-controls="' + bodyId + '" aria-label="' + (open ? "收起题目" : "展开题目") + '">'
      +       '<svg class="icon" aria-hidden="true" focusable="false"><use href="#icon-chevron"></use></svg>'
      +     "</button>"
      +   "</div>"
      + "</div>"
      + '<div class="card__body" id="' + bodyId + '" aria-hidden="' + (!open) + '"' + (open ? "" : " inert") + ">"
      +   '<div class="card__body-inner"><div class="card__content">'
      +     '<div class="card__maphead"><p class="sec-label">' + esc(cardMetaText(c, s)) + "</p>"
      +       '<div class="links">' + linkHtml + "</div></div>"
      +     '<div class="plist">' + (probs || '<div class="empty">暂无题目数据</div>') + "</div>"
      +     noteHtml
      +   "</div></div>"
      + "</div>"
      + "</article>";
  }

  function yearStats(items) {
    var total = 0, solved = 0, vp = 0;
    items.forEach(function (c) {
      var s = contestStats(c);
      total += s.total;
      solved += s.solved;
      if (s.vp) vp++;
    });
    return { total: total, solved: solved, vp: vp, pct: total ? Math.round(solved * 100 / total) : 0 };
  }

  function renderYearGroup(group) {
    var ys = yearStats(group.items);
    var yearKey = esc(group.year || "unknown");
    return '<section class="year-group" data-year="' + yearKey + '" aria-labelledby="year-' + yearKey + '">'
      + '<header class="year-head" id="year-' + yearKey + '">'
      +   '<div class="year-head__year"><span>YEAR</span><strong>' + esc(group.year || "----") + "</strong></div>"
      +   '<div class="year-head__rule" aria-hidden="true"></div>'
      +   '<div class="year-head__stats"><span><b>' + group.items.length + "</b> 场</span>"
      +     '<span>已 VP <b>' + ys.vp + "</b></span><span>题 <b>" + ys.solved + "/" + ys.total + "</b></span>"
      +     '<span class="year-head__bar" aria-hidden="true"><i style="width:' + ys.pct + '%"></i></span></div>'
      + "</header>"
      + '<div class="year-list">' + group.items.map(renderCard).join("") + "</div>"
      + "</section>";
  }

  function emptyStateHtml() {
    return '<div class="archive-empty">'
      + '<span class="archive-empty__code" aria-hidden="true">NO SIGNAL</span>'
      + "<strong>没有符合条件的赛站。</strong>"
      + "<p>调整搜索词、年份或状态筛选，再试一次。</p>"
      + '<button type="button" class="btn btn--ghost" data-act="clear-filters">清除全部筛选</button>'
      + "</div>";
  }

  function render() {
    var rows = applyFilters();
    var groups = [];
    var byYear = Object.create(null);
    rows.forEach(function (c) {
      var year = c.year || 0;
      if (!byYear[year]) {
        byYear[year] = { year: year, items: [] };
        groups.push(byYear[year]);
      }
      byYear[year].items.push(c);
    });
    el.list.innerHTML = groups.map(renderYearGroup).join("") || emptyStateHtml();
    el.resultCount.textContent = "显示 " + rows.length + " / " + CONTESTS.length;
    el.clearFilters.hidden = !hasActiveFilters();
    el.archiveTotal.textContent = pad3(CONTESTS.length);
    updateHeader();
  }

  function refreshCardStats(card, c) {
    if (!card || !c) return;
    var s = contestStats(c);
    var status = s.status;
    card.classList.remove("status-done", "status-doing", "status-none");
    card.classList.add("status-" + status);
    card.classList.toggle("done", status === "done");
    card.setAttribute("data-status", status);
    var statusChip = card.querySelector(".status-chip");
    if (statusChip) {
      statusChip.className = "status-chip status-" + status;
      statusChip.textContent = STATUS_TEXT[status];
    }
    var count = card.querySelector(".count");
    if (count) count.textContent = s.solved + "/" + s.total;
    var pct = card.querySelector(".card__pct");
    if (pct) pct.textContent = s.pct + "%";
    var micro = card.querySelector(".card__micro");
    if (micro) micro.innerHTML = microHtml(c);
    var label = card.querySelector(".sec-label");
    if (label) label.textContent = cardMetaText(c, s);
  }

  /* ---------------- 数字 / 等级 / 成就 ---------------- */
  var metricFrames = {};

  function animateNumber(id, value, suffix) {
    var node = document.getElementById(id);
    if (!node) return;
    var next = String(value);
    if (node.getAttribute("data-value") === next) return;
    node.setAttribute("data-value", next);
    var finalText = next + (suffix || "");
    if (reducedMotion()) {
      node.textContent = finalText;
      return;
    }
    if (metricFrames[id]) cancelAnimationFrame(metricFrames[id]);
    var from = Number(String(node.textContent).replace(/[^\d.-]/g, ""));
    if (!isFinite(from)) from = 0;
    if (from === value) {
      node.textContent = finalText;
      return;
    }
    var startTime = null;
    var duration = 450;
    function tick(ts) {
      if (startTime === null) startTime = ts;
      var p = Math.min(1, (ts - startTime) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      var current = Math.round(from + (value - from) * eased);
      node.textContent = current + (suffix || "");
      if (p < 1) metricFrames[id] = requestAnimationFrame(tick);
      else node.textContent = finalText;
    }
    metricFrames[id] = requestAnimationFrame(tick);
  }

  function updatePlayer(o) {
    var p = playerProgress(o);
    var levelEl = document.getElementById("player-level");
    var rankEl = document.getElementById("player-rank");
    var expText = document.getElementById("exp-text");
    var expFill = document.getElementById("exp-fill");
    var expBar = document.getElementById("exp-bar");
    var expCurrent = document.getElementById("exp-current");
    var expNext = document.getElementById("exp-next");
    if (levelEl) levelEl.textContent = "LV. " + String(p.level).padStart(2, "0");
    if (rankEl) rankEl.textContent = p.rank;
    if (expText) expText.textContent = p.pct + "% EXP";
    if (expFill) expFill.style.width = p.pct + "%";
    if (expBar) {
      expBar.setAttribute("aria-valuenow", String(p.pct));
      expBar.setAttribute("aria-valuetext", p.pct + "%，" + p.xp + " / " + p.next + " XP，下一级 " + p.next + " XP");
    }
    if (expCurrent) expCurrent.textContent = p.xp.toLocaleString("en-US") + " XP";
    if (expNext) expNext.textContent = p.next.toLocaleString("en-US") + " XP";
  }

  function updateAchievements(stats, freshIds) {
    var list = getAchievements(stats);
    var fresh = freshIds || [];
    var unlocked = list.filter(function (a) { return a.unlocked; }).length;
    el.achievementCount.textContent = unlocked + " / " + list.length;
    el.achievementList.innerHTML = list.map(function (a) {
      var hidden = !!a.hidden && !a.unlocked;
      var stateClass = a.unlocked ? "is-unlocked" : (hidden ? "is-hidden" : "is-locked");
      var stateText = a.unlocked ? "已解锁" : (hidden ? "隐藏" : "下一目标");
      var icon = hidden
        ? '<span aria-hidden="true">?</span>'
        : '<svg class="icon" aria-hidden="true" focusable="false"><use href="#' + a.icon + '"></use></svg>';
      var progress = "";
      if (!a.unlocked) {
        if (hidden) {
          progress = '<div class="achievement__progress"><span>???</span></div>';
        } else {
          var pct = Math.min(100, Math.round(a.current * 100 / Math.max(1, a.target)));
          progress = '<div class="achievement__progress"><span>' + esc(a.current + " / " + a.target) + "</span>"
            + '<span class="achievement__bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span></div>';
        }
      }
      return '<li class="achievement ' + stateClass
        + (fresh.indexOf(a.id) !== -1 ? " is-new" : "")
        + '" data-achievement="' + a.id + '">'
        + '<div class="achievement__icon" aria-hidden="true">' + icon + '</div>'
        + '<div class="achievement__body">'
        +   '<h3 class="achievement__title">' + esc(hidden ? "???" : a.title) + "</h3>"
        +   '<p class="achievement__desc">' + esc(hidden ? "达成条件暂未公开。" : a.desc) + "</p>"
        +   progress
        + "</div>"
        + '<span class="achievement__state">' + stateText + "</span>"
        + "</li>";
    }).join("");
  }

  function updateHeader() {
    var o = allStats();
    var pctC = o.contest ? Math.round(o.vp * 100 / o.contest) : 0;
    var pctP = o.prob ? Math.round(o.solved * 100 / o.prob) : 0;

    animateNumber("s-contest", o.contest, "");
    animateNumber("s-vp", o.vp, "");
    animateNumber("s-doing", o.doing, "");
    animateNumber("s-prob", o.prob, "");
    animateNumber("s-solved", o.solved, "");
    animateNumber("s-pct", pctC, "%");
    animateNumber("s-pct2", pctP, "%");

    var bar = document.getElementById("s-bar");
    if (bar) bar.style.width = pctC + "%";
    var bar2 = document.getElementById("s-bar2");
    if (bar2) bar2.style.width = pctP + "%";
    var wrap = document.getElementById("s-bar-wrap");
    if (wrap) {
      wrap.setAttribute("aria-valuenow", String(pctC));
      wrap.setAttribute("aria-valuetext", o.vp + " / " + o.contest + " 场已 VP，" + pctC + "%");
    }
    var wrap2 = document.getElementById("s-bar2-wrap");
    if (wrap2) {
      wrap2.setAttribute("aria-valuenow", String(pctP));
      wrap2.setAttribute("aria-valuetext", o.solved + " / " + o.prob + " 题已过，" + pctP + "%");
    }

    updatePlayer(o);
    updateAchievements(o);
    document.title = "NEON ARENA · 已 VP " + o.vp + "/" + o.contest;
  }

  /* ---------------- 音效 / 动效 / 提示 ---------------- */
  var audioCtx = null;
  var soundEnabled = false;
  var toastTimer = null;
  var popTimer = null;
  var glitchTimer = null;
  try { soundEnabled = localStorage.getItem(SOUND_KEY) === "1"; } catch (e) {}

  function updateSoundButton() {
    if (!el.soundToggle) return;
    el.soundToggle.setAttribute("aria-pressed", soundEnabled ? "true" : "false");
    el.soundToggle.setAttribute(
      "aria-label",
      soundEnabled
        ? "SOUND ON，提示音已开启，点击静音"
        : "SOUND OFF，提示音默认静音，点击开启"
    );
    if (el.soundLabel) el.soundLabel.textContent = soundEnabled ? "SOUND ON" : "SOUND OFF";
    var use = el.soundToggle.querySelector("use");
    if (use) use.setAttribute("href", soundEnabled ? "#icon-sound-on" : "#icon-sound-off");
  }

  function playTone(kind) {
    if (!soundEnabled) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
      var schemes = {
        unlock: [523.25, 659.25, 783.99],
        ac: [659.25, 880],
        review: [392, 329.63],
        vp: [440, 659.25],
        click: [660]
      };
      var notes = schemes[kind] || schemes.click;
      var now = audioCtx.currentTime;
      notes.forEach(function (freq, idx) {
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        var at = now + idx * 0.085;
        osc.type = "square";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.028, at + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(at);
        osc.stop(at + 0.09);
      });
    } catch (e) {
      /* Sound is an optional enhancement; never let audio failure break logging. */
    }
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    try { localStorage.setItem(SOUND_KEY, soundEnabled ? "1" : "0"); } catch (e) {}
    updateSoundButton();
    if (soundEnabled) playTone("click");
    else if (audioCtx && audioCtx.state === "running") audioCtx.suspend();
  }

  var compactAchievements = window.matchMedia ? window.matchMedia("(max-width: 1160px)") : null;

  function setAchievementsCollapsed(collapsed) {
    if (!el.achievementsPanel || !el.achievementsToggle) return;
    el.achievementsPanel.classList.toggle("is-collapsed", collapsed);
    el.achievementsToggle.setAttribute("aria-expanded", String(!collapsed));
    el.achievementsToggle.textContent = collapsed ? "展开" : "收起";
  }

  function initAchievementsDisclosure() {
    if (!compactAchievements) return;
    setAchievementsCollapsed(compactAchievements.matches);
    var onChange = function (event) { setAchievementsCollapsed(event.matches); };
    if (compactAchievements.addEventListener) compactAchievements.addEventListener("change", onChange);
    else if (compactAchievements.addListener) compactAchievements.addListener(onChange);
  }

  function toast(msg) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove("show"); }, 1900);
  }

  function glitchTitle() {
    if (!el.heroTitle || reducedMotion()) return;
    el.heroTitle.classList.remove("is-glitching");
    // Force a reflow so the one-shot animation can be replayed.
    void el.heroTitle.offsetWidth;
    el.heroTitle.classList.add("is-glitching");
    clearTimeout(glitchTimer);
    glitchTimer = setTimeout(function () { el.heroTitle.classList.remove("is-glitching"); }, 700);
  }

  function burstParticles(chip, state) {
    if (!chip || reducedMotion()) return;
    var palette = state === 1
      ? ["#42e695", "#b9ffdc", "#21e6d0"]
      : state === 2
        ? ["#f0c75e", "#ffe8a3", "#f0c75e"]
        : ["#8e88aa", "#c9c5db", "#635d82"];
    var count = state === 0 ? 4 : 7;
    for (var i = 0; i < count; i++) {
      var p = document.createElement("span");
      p.className = "p-particle";
      p.setAttribute("aria-hidden", "true");
      var angle = (Math.PI * 2 * i) / count + (state === 1 ? 0.2 : 0.55);
      var dist = 10 + ((i * 7) % 9);
      p.style.setProperty("--dx", Math.round(Math.cos(angle) * dist) + "px");
      p.style.setProperty("--dy", Math.round(Math.sin(angle) * dist) + "px");
      p.style.setProperty("--particle-color", palette[i % palette.length]);
      chip.appendChild(p);
      (function (node) {
        setTimeout(function () {
          if (node.parentNode) node.parentNode.removeChild(node);
        }, 480);
      })(p);
    }
  }

  function showAchievementPopup(freshIds, stats) {
    if (!el.achievementToast || !freshIds.length) return;
    var achievements = getAchievements(stats);
    var first = achievements.filter(function (a) { return a.id === freshIds[0]; })[0];
    if (!first) return;
    el.achievementToast.innerHTML = '<div class="unlock-pop__icon" aria-hidden="true">'
      + '<svg class="icon" focusable="false"><use href="#' + first.icon + '"></use></svg></div>'
      + '<div><p class="unlock-pop__eyebrow">ACHIEVEMENT UNLOCKED'
      + (freshIds.length > 1 ? " ×" + freshIds.length : "") + "</p>"
      + '<p class="unlock-pop__title">' + esc(first.title) + "</p>"
      + '<p class="unlock-pop__body">' + esc(first.desc)
      + (freshIds.length > 1 ? " 另有 " + (freshIds.length - 1) + " 项成就同时解锁。" : "") + "</p></div>";
    el.achievementToast.hidden = false;
    clearTimeout(popTimer);
    popTimer = setTimeout(function () { el.achievementToast.hidden = true; }, 4500);
  }

  function notifyNewAchievements(beforeIds) {
    var stats = allStats();
    var now = unlockedAchievementIds(stats);
    var fresh = now.filter(function (id) { return beforeIds.indexOf(id) === -1; });
    if (!fresh.length) return;
    updateAchievements(stats, fresh);
    showAchievementPopup(fresh, stats);
    playTone("unlock");
    glitchTitle();
  }

  /* ---------------- 事件 ---------------- */
  function findChip(card, pid) {
    if (!card) return null;
    var chips = card.querySelectorAll(".p");
    for (var i = 0; i < chips.length; i++) {
      if (chips[i].dataset.p === pid) return chips[i];
    }
    return null;
  }

  function findCard(id) {
    var cards = el.list.querySelectorAll(".card");
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].dataset.id === id) return cards[i];
    }
    return null;
  }

  function setChipVisual(chip, p, pv) {
    chip.className = problemClass(p, pv);
    chip.dataset.state = STATE_NAME[pv.st];
    chip.dataset.src = pv.src || "";
    chip.setAttribute("title", problemTitle(CONTEST_BY_ID[chip.dataset.c], p, pv));
    chip.innerHTML = problemButtonInner(p, pv)
      + '<span class="sr-only"> — ' + esc(problemLabel(CONTEST_BY_ID[chip.dataset.c], p, pv)) + "</span>";
  }

  function pulseChip(chip, state) {
    if (!chip) return;
    var cls = state === 1 ? "just-ac" : state === 2 ? "just-review" : "just-clear";
    chip.classList.remove(cls);
    void chip.offsetWidth;
    chip.classList.add(cls);
    burstParticles(chip, state);
    setTimeout(function () { chip.classList.remove(cls); }, 430);
  }

  function reorderNeeded() {
    // 当列表按进度/未过题数排序，或按进度状态筛选时，单题变化会移动卡片。
    return el.sort.value !== "year" || (el.status.value && el.status.value !== "has");
  }

  function afterChipChange(chip, c, p, beforeAchievements) {
    var pv = probVal(c.id + "/" + p.id);
    var card = chip.closest(".card");
    if (reorderNeeded()) {
      var cid = c.id, pid = p.id;
      render();
      var newCard = findCard(cid);
      chip = findChip(newCard, pid);
      if (chip) chip.focus({ preventScroll: true });
    } else {
      setChipVisual(chip, p, pv);
      refreshCardStats(card, c);
      updateHeader();
    }
    if (chip) pulseChip(chip, pv.st);
    if (pv.st === 1) playTone("ac");
    else if (pv.st === 2) playTone("review");
    notifyNewAchievements(beforeAchievements);
  }

  function handleChipCycle(chip) {
    var c = CONTEST_BY_ID[chip.dataset.c];
    if (!c) return;
    var p = c.problems.filter(function (x) { return x.id === chip.dataset.p; })[0];
    if (!p) return;
    var before = unlockedAchievementIds(allStats());
    cycleProb(c.id, p.id);
    afterChipChange(chip, c, p, before);
  }

  function handleChipClear(chip) {
    var c = CONTEST_BY_ID[chip.dataset.c];
    if (!c) return;
    var p = c.problems.filter(function (x) { return x.id === chip.dataset.p; })[0];
    if (!p) return;
    var before = unlockedAchievementIds(allStats());
    clearProb(c.id, p.id);
    afterChipChange(chip, c, p, before);
  }

  function handleVpToggle(btn) {
    var card = btn.closest(".card");
    if (!card) return;
    var id = card.dataset.id;
    var before = unlockedAchievementIds(allStats());
    var wasOn = vpVal(id).on;
    toggleVp(id);
    render();
    var freshCard = findCard(id);
    if (freshCard) {
      var freshBtn = freshCard.querySelector(".vp");
      if (freshBtn) freshBtn.focus({ preventScroll: true });
    }
    if (!wasOn) {
      glitchTitle();
      playTone("vp");
      toast("已标记整场 VP");
    }
    notifyNewAchievements(before);
  }

  function toggleCard(card) {
    var id = card.dataset.id;
    var open = !(S.open[id] === true);
    S.open[id] = open;
    save();
    card.classList.toggle("open", open);
    var body = card.querySelector(".card__body");
    if (body) {
      body.setAttribute("aria-hidden", String(!open));
      if (open) body.removeAttribute("inert");
      else body.setAttribute("inert", "");
    }
    var controls = card.querySelectorAll(".title-toggle, .card__chevron");
    for (var i = 0; i < controls.length; i++) {
      controls[i].setAttribute("aria-expanded", String(open));
      if (controls[i].classList.contains("card__chevron")) {
        controls[i].setAttribute("aria-label", open ? "收起题目" : "展开题目");
      }
    }
  }

  function clearFilters() {
    el.q.value = "";
    el.series.value = "";
    el.cat.value = "";
    el.year.value = "";
    el.status.value = "";
    el.sort.value = "year";
    render();
    el.q.focus();
  }

  el.list.addEventListener("click", function (ev) {
    var target = ev.target;
    if (!target || !target.closest) return;
    var chip = target.closest(".p");
    if (chip) { handleChipCycle(chip); return; }
    var vp = target.closest('[data-act="vp"]');
    if (vp) { handleVpToggle(vp); return; }
    var clear = target.closest('[data-act="clear-filters"]');
    if (clear) { clearFilters(); return; }
    var hd = target.closest('[data-act="toggle"]');
    if (hd) {
      if (target.closest("a")) return;
      var card = hd.closest(".card");
      if (card) toggleCard(card);
    }
  });

  el.list.addEventListener("contextmenu", function (ev) {
    var chip = ev.target.closest ? ev.target.closest(".p") : null;
    if (!chip) return;
    ev.preventDefault();
    handleChipClear(chip);
  });

  el.list.addEventListener("keydown", function (ev) {
    if (ev.key !== "Delete" && ev.key !== "Backspace") return;
    var chip = ev.target.closest ? ev.target.closest(".p") : null;
    if (!chip) return;
    ev.preventDefault();
    handleChipClear(chip);
  });

  [el.q, el.series, el.cat, el.year, el.status, el.sort].forEach(function (x) {
    x.addEventListener("input", render);
    x.addEventListener("change", render);
  });

  el.clearFilters.addEventListener("click", clearFilters);

  document.getElementById("b-expand").addEventListener("click", function () {
    applyFilters().forEach(function (c) { S.open[c.id] = true; });
    save();
    render();
  });
  document.getElementById("b-collapse").addEventListener("click", function () {
    S.open = {};
    save();
    render();
  });
  document.getElementById("b-reset").addEventListener("click", function () {
    if (!confirm("清空所有 VP 标记和单题进度？此操作不可撤销。\n（建议先「导出进度」备份）")) return;
    S = { vp: {}, prob: {}, open: {}, seeded: { repo: [], cf: [] } };
    save();
    render();
    toast("已重置");
  });

  document.getElementById("b-export").addEventListener("click", function () {
    var d = new Date();
    var stamp = d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + "-" + pad2(d.getHours()) + pad2(d.getMinutes());
    var payload = {
      app: "xcpc-vp-tracker",
      version: 1,
      exportedAt: d.toISOString(),
      vp: S.vp,
      prob: S.prob,
      seeded: normalizeSeeded(S.seeded)
    };
    var blob = new Blob([JSON.stringify(payload, null, 1)], { type: "application/json;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "xcpc-vp-progress-" + stamp + ".json";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    toast("已导出进度文件");
  });

  document.getElementById("b-import").addEventListener("click", function () {
    var inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".json,application/json";
    inp.addEventListener("change", function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var o = JSON.parse(fr.result);
          if (!o || typeof o !== "object" || (!o.vp && !o.prob)) throw new Error("格式不对");
          if (!confirm("导入会覆盖当前进度，继续？")) return;
          S.vp = isObject(o.vp) ? o.vp : {};
          S.prob = isObject(o.prob) ? o.prob : {};
          S.seeded = normalizeSeeded(o.seeded);
          save();
          render();
          toast("已导入进度");
        } catch (e) {
          alert("导入失败：" + e.message);
        }
      };
      fr.readAsText(f);
    });
    inp.click();
  });

  if (el.soundToggle) el.soundToggle.addEventListener("click", toggleSound);
  if (el.achievementsToggle) {
    el.achievementsToggle.addEventListener("click", function () {
      var willCollapse = el.achievementsToggle.getAttribute("aria-expanded") === "true";
      setAchievementsCollapsed(willCollapse);
    });
  }
  initAchievementsDisclosure();

  /* ---------------- 启动 ---------------- */
  var ty = document.getElementById("f-year");
  years().forEach(function (y) {
    var opt = document.createElement("option");
    opt.value = y;
    opt.textContent = y + " 年";
    ty.appendChild(opt);
  });
  var srcEl = document.getElementById("src");
  if (srcEl) srcEl.href = DATA.meta.source || "#";
  var genEl = document.getElementById("gen");
  if (genEl) genEl.textContent = DATA.meta.generatedAt || "—";

  (function updateDate() {
    var d = new Date();
    var dateEl = document.getElementById("sys-date");
    if (!dateEl) return;
    dateEl.textContent = d.getFullYear() + "." + pad2(d.getMonth() + 1) + "." + pad2(d.getDate());
    dateEl.setAttribute("datetime", d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()));
  })();

  updateSoundButton();
  load();
  seed();
  render();

  if (el.boot) {
    if (reducedMotion()) {
      el.boot.classList.add("is-done");
      setTimeout(function () { if (el.boot && el.boot.parentNode) el.boot.parentNode.removeChild(el.boot); }, 0);
    } else {
      setTimeout(function () {
        if (!el.boot) return;
        el.boot.classList.add("is-done");
        setTimeout(function () { if (el.boot && el.boot.parentNode) el.boot.parentNode.removeChild(el.boot); }, 360);
        glitchTitle();
      }, 560);
    }
  }
})();
