// ============================================================
// 避險屬性分析 + 每個分頁的重點總結
// （會用到 app.js 裡的工具函式，例如 syms、isStock、equalWeightSeries）
// ============================================================

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const median = (a) => {
  const b = a.filter(isNum).sort((x, y) => x - y);
  if (!b.length) return null;
  const m = Math.floor(b.length / 2);
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
};

// ---------- 共用：等權重組合當成一條股價序列 ----------
let _avgCache = { key: null };
function avgSeries(market) {
  if (_avgCache.key !== S.market.updated) _avgCache = { key: S.market.updated };
  if (!_avgCache[market]) {
    const bench = S.market.symbols[market === "TW" ? "^TWII" : "^GSPC"];
    const d = bench.hist.d;
    _avgCache[market] = { d, c: equalWeightSeries(syms((s) => s.market === market && isStock(s)), d) };
  }
  return _avgCache[market];
}
function groupPeriodReturn(market, years) {
  const h = avgSeries(market);
  const st = new Date(h.d.at(-1)); st.setDate(st.getDate() - Math.round(years * 365));
  const i = h.d.findIndex((x) => x >= st.toISOString().slice(0, 10));
  return i < 0 ? null : (h.c.at(-1) / h.c[i] - 1) * 100;
}

// ============================================================
// 避險屬性
// ============================================================
const CRISES = [
  { name: "COVID 崩盤", s: "2020-02-19", e: "2020-03-23" },
  { name: "2022 升息熊市", s: "2022-01-03", e: "2022-10-12" },
  { name: "2024 台股 8 月閃崩", s: "2024-07-11", e: "2024-08-05" },
  { name: "2025 關稅衝擊", s: "2025-02-19", e: "2025-04-08" },
];
let hedgeYears = 3;

function windowReturn(h, s, e) {
  if (!h || !h.d.length || h.d[0] > s) return null;
  let i = -1, j = -1;
  for (let k = 0; k < h.d.length; k++) { if (h.d[k] <= s) i = k; if (h.d[k] <= e) j = k; }
  if (i < 0 || j <= i) return null;
  return (h.c[j] / h.c[i] - 1) * 100;
}
function groupWindowReturn(market, s, e) {
  return mean(syms((x) => x.market === market && isStock(x)).map((x) => windowReturn(x.hist, s, e)).filter(isNum));
}

// 計算 Beta、相關係數、上下檔捕獲率、最差交易日表現、最大回撤
function hedgeMetrics(series, bench, years) {
  const bh = bench.hist;
  const st = new Date(bh.d.at(-1)); st.setDate(st.getDate() - Math.round(years * 365));
  const start = st.toISOString().slice(0, 10);
  const bm = new Map(bh.d.map((d, i) => [d, bh.c[i]]));
  const pts = [];
  series.d.forEach((d, i) => { if (d >= start && bm.has(d) && isNum(series.c[i])) pts.push([series.c[i], bm.get(d)]); });
  if (pts.length < 60) return null;
  const rs = [], rb = [];
  for (let k = 1; k < pts.length; k++) { rs.push(pts[k][0] / pts[k - 1][0] - 1); rb.push(pts[k][1] / pts[k - 1][1] - 1); }
  const ms = mean(rs), mb = mean(rb);
  let cov = 0, vb = 0, vs = 0;
  rs.forEach((r, k) => { cov += (r - ms) * (rb[k] - mb); vb += (rb[k] - mb) ** 2; vs += (r - ms) ** 2; });
  const down = rb.map((b, k) => (b < 0 ? k : -1)).filter((k) => k >= 0);
  const up = rb.map((b, k) => (b > 0 ? k : -1)).filter((k) => k >= 0);
  const cut = [...rb].sort((a, b) => a - b)[Math.floor(rb.length * 0.05)];
  const worst = rb.map((b, k) => (b <= cut ? k : -1)).filter((k) => k >= 0);
  let peak = -Infinity, mdd = 0;
  pts.forEach(([c]) => { peak = Math.max(peak, c); mdd = Math.min(mdd, c / peak - 1); });
  return {
    beta: cov / vb,
    corr: cov / Math.sqrt(vb * vs),
    downCap: (mean(down.map((k) => rs[k])) / mean(down.map((k) => rb[k]))) * 100,
    upCap: (mean(up.map((k) => rs[k])) / mean(up.map((k) => rb[k]))) * 100,
    worstS: mean(worst.map((k) => rs[k])) * 100,
    worstB: mean(worst.map((k) => rb[k])) * 100,
    vol: Math.sqrt(vs / rs.length) * Math.sqrt(252) * 100,
    mdd: mdd * 100,
  };
}

function hedgeRows(years) {
  const m = S.market.symbols;
  const rows = [
    { id: "USAVG", label: "美股資安平均", kind: "avg-us", series: avgSeries("US"), bench: m["^GSPC"] },
    { id: "TWAVG", label: "台股資安平均", kind: "avg-tw", series: avgSeries("TW"), bench: m["^TWII"] },
  ];
  ["GLD", "TLT"].forEach((s) => m[s] && rows.push({ id: s, label: m[s].zh, kind: "hedge", series: m[s].hist, bench: m["^GSPC"] }));
  ["CIBR", "00875.TW"].forEach((s) => m[s] && rows.push({ id: s, label: m[s].zh, kind: "etf", series: m[s].hist, bench: m[s].market === "TW" ? m["^TWII"] : m["^GSPC"] }));
  syms(isStock).forEach((s) => rows.push({ id: s.symbol, label: s.zh, kind: s.market === "TW" ? "tw" : "us", series: s.hist, bench: s.market === "TW" ? m["^TWII"] : m["^GSPC"] }));
  rows.forEach((r) => (r.m = hedgeMetrics(r.series, r.bench, years)));
  return rows;
}

function hedgeLevel(mt) {
  if (!mt) return { t: "資料不足", c: "flat" };
  // 跟大盤相關低，但自己跌很深的，不能算避險
  if (mt.beta < 0.9 && mt.mdd < -45) return { t: "低連動但自身風險大", c: "flat" };
  if (mt.beta < 0.5 && mt.downCap < 60) return { t: "有避險效果", c: "pass" };
  if (mt.beta < 0.9 && mt.downCap < 95) return { t: "偏防禦", c: "pass" };
  if (mt.beta <= 1.1 && mt.downCap <= 110) return { t: "跟大盤差不多", c: "flat" };
  return { t: "比大盤更抖", c: "fail" };
}

let _hedgeBound = false;
function renderHedge() {
  if (!_hedgeBound) {
    _hedgeBound = true;
    $$("#hedgeRange button").forEach((b) => b.addEventListener("click", () => {
      hedgeYears = +b.dataset.r; $$("#hedgeRange button").forEach((x) => x.classList.toggle("on", x === b)); drawHedgeTable();
    }));
  }
  drawCrisis();
  drawHedgeTable();
}

function drawCrisis() {
  const m = S.market.symbols;
  const series = [
    { label: "S&P 500", color: "#ff7a45", f: (c) => windowReturn(m["^GSPC"].hist, c.s, c.e) },
    { label: "美股資安平均", color: "#38e1ff", f: (c) => groupWindowReturn("US", c.s, c.e) },
    { label: "台股加權", color: "#ffb020", f: (c) => windowReturn(m["^TWII"].hist, c.s, c.e) },
    { label: "台股資安平均", color: "#00ff9c", f: (c) => groupWindowReturn("TW", c.s, c.e) },
    { label: "黃金 GLD", color: "#e6d36a", f: (c) => windowReturn(m["GLD"]?.hist, c.s, c.e) },
    { label: "美債 TLT", color: "#9aa7b0", f: (c) => windowReturn(m["TLT"]?.hist, c.s, c.e) },
  ];
  makeChart("crisisChart", {
    type: "bar",
    data: {
      labels: CRISES.map((c) => [c.name, `${c.s.slice(2)} → ${c.e.slice(2)}`]),
      datasets: series.map((s) => ({ label: s.label, data: CRISES.map((c) => { const v = s.f(c); return isNum(v) ? +v.toFixed(1) : null; }), backgroundColor: s.color + "cc", borderColor: s.color, borderWidth: 1 })),
    },
    options: {
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmtPct(c.parsed.y, 1)}` } } },
      scales: { y: { ticks: { callback: (v) => v + "%" }, grid: { color: (c) => (c.tick.value === 0 ? "#3a6455" : "#15241e") } } },
    },
  });
}

function drawHedgeTable() {
  const rows = hedgeRows(hedgeYears);
  const kindTag = { "avg-us": "<span class=\"mk us\">US</span>", "avg-tw": "<span class=\"mk tw\">TW</span>", hedge: "<span class=\"pill\" style=\"color:#e6d36a\">避險</span>", etf: "<span class=\"pill\" style=\"color:#9aa7b0\">ETF</span>", us: "<span class=\"mk us\">US</span>", tw: "<span class=\"mk tw\">TW</span>" };
  let html = `<thead><tr><th>標的</th><th>Beta</th><th>相關係數</th><th>下跌捕獲率</th><th>上漲捕獲率</th><th>最差5%日：它 / 大盤</th><th>年化波動</th><th>最大回撤</th><th class="l">判定</th></tr></thead><tbody>`;
  rows.forEach((r, i) => {
    if (i === 2) html += `<tr class="grp"><td colspan="9">&#47;&#47; 傳統避險資產與 ETF</td></tr>`;
    if (i === 6) html += `<tr class="grp"><td colspan="9">&#47;&#47; 個股</td></tr>`;
    const mt = r.m, lv = hedgeLevel(mt);
    const bold = r.kind.startsWith("avg") ? "font-weight:800" : "";
    if (!mt) { html += `<tr><td class="nm">${kindTag[r.kind]} ${esc(r.label)}</td><td colspan="8" class="muted l">上市時間太短，資料不足</td></tr>`; return; }
    html += `<tr class="${r.id.endsWith("AVG") ? "" : "click"}" ${r.id.endsWith("AVG") ? "" : `data-scan="${r.id}"`} style="${bold}">
      <td class="nm">${kindTag[r.kind]} ${esc(r.label)}</td>
      <td class="${mt.beta < 0.9 ? "pass" : mt.beta > 1.1 ? "fail" : ""}">${mt.beta.toFixed(2)}</td>
      <td>${mt.corr.toFixed(2)}</td>
      <td class="${mt.downCap < 95 ? "pass" : mt.downCap > 110 ? "fail" : ""}">${mt.downCap.toFixed(0)}%</td>
      <td>${mt.upCap.toFixed(0)}%</td>
      <td><span class="${cls(mt.worstS)}">${fmtPct(mt.worstS, 2)}</span> / <span class="${cls(mt.worstB)}">${fmtPct(mt.worstB, 2)}</span></td>
      <td>${mt.vol.toFixed(0)}%</td>
      <td class="down">${mt.mdd.toFixed(0)}%</td>
      <td class="l ${lv.c}">${lv.t}</td></tr>`;
  });
  $("#hedgeTable").innerHTML = html + "</tbody>";

  // 散佈圖
  const pt = (r) => ({ x: +r.m.beta.toFixed(2), y: +r.m.downCap.toFixed(0), name: r.label, sym: r.id });
  const ok = rows.filter((r) => r.m);
  const grp = (f, label, color, radius) => ({ label, data: ok.filter(f).map(pt), backgroundColor: color + "88", borderColor: color, pointRadius: radius, pointHoverRadius: radius + 2 });
  makeChart("hedgeScatter", {
    type: "scatter",
    data: {
      datasets: [
        grp((r) => r.kind === "us", "美股資安個股", "#38e1ff", 5),
        grp((r) => r.kind === "tw", "台股資安個股", "#00ff9c", 5),
        grp((r) => r.kind.startsWith("avg"), "族群平均", "#ffffff", 9),
        grp((r) => r.kind === "etf", "資安 ETF", "#9aa7b0", 6),
        grp((r) => r.kind === "hedge", "黃金 / 美債", "#e6d36a", 9),
      ],
    },
    options: {
      maintainAspectRatio: false,
      onClick: (_, els) => { const el = els[0]; if (!el) return; const p = S.charts.hedgeScatter.data.datasets[el.datasetIndex].data[el.index]; if (!p.sym.endsWith("AVG")) openScan(p.sym); },
      plugins: { legend: { position: "bottom" }, tooltip: { callbacks: { label: (c) => `${c.raw.name}: Beta ${c.raw.x} / 下跌捕獲 ${c.raw.y}%` } } },
      scales: {
        x: { title: { display: true, text: "Beta（越小越不跟大盤）" }, grid: { color: (c) => (c.tick.value === 1 ? "#ffb02088" : "#15241e") } },
        y: { title: { display: true, text: "下跌捕獲率 %（越小越抗跌）" }, grid: { color: (c) => (c.tick.value === 100 ? "#ffb02088" : "#15241e") } },
      },
    },
  });

  // 結論
  const get = (id) => rows.find((r) => r.id === id)?.m;
  const us = get("USAVG"), tw = get("TWAVG"), gld = get("GLD"), tlt = get("TLT");
  const crisisDiff = (mk, bench) => mean(CRISES.map((c) => { const a = groupWindowReturn(mk, c.s, c.e), b = windowReturn(S.market.symbols[bench].hist, c.s, c.e); return isNum(a) && isNum(b) ? a - b : null; }).filter(isNum));
  const usC = crisisDiff("US", "^GSPC"), twC = crisisDiff("TW", "^TWII");
  const card = (title, mt, cd, tag) => {
    const lv = hedgeLevel(mt);
    return `<div class="v-card"><div class="v-t">${tag} ${title}</div><div class="v-big ${lv.c}">${lv.t}</div>
      <div class="small">Beta <b>${mt ? mt.beta.toFixed(2) : "—"}</b> · 下跌捕獲 <b>${mt ? mt.downCap.toFixed(0) + "%" : "—"}</b><br>股災期間平均比大盤 <b class="${cls(cd)}">${fmtPct(cd, 1)}</b></div></div>`;
  };
  $("#hedgeVerdict").innerHTML =
    card("美股資安股", us, usC, "<span class=\"mk us\">US</span>") +
    card("台股資安股", tw, twC, "<span class=\"mk tw\">TW</span>") +
    `<div class="v-card"><div class="v-t">對照：傳統避險資產</div><div class="v-big pass">黃金 Beta ${gld ? gld.beta.toFixed(2) : "—"}</div>
      <div class="small">美債 TLT Beta <b>${tlt ? tlt.beta.toFixed(2) : "—"}</b><br>真正的避險資產 Beta 會接近 0 甚至為負</div></div>` +
    `<p class="small muted" style="grid-column:1/-1;margin:0">以上為近 ${hedgeYears} 年數據（切換下方期間會一起更新）。過去表現不代表未來。</p>`;
  S.hedge = { us, tw, gld, tlt, usC, twC };
  if (typeof setupCmd === "function" && $(".tldr")) renderSummaries();
}

// ============================================================
// 每個分頁的重點總結 (TL;DR)
// ============================================================
function eventAvgAbn(filter) {
  const ids = EVENTS.map((e, i) => (e.type === "attack" || e.type === "geo" ? i : -1)).filter((i) => i >= 0);
  const per = ids.map((i) => mean(syms(filter).map((s) => abnormalPath(s, EVENTS[i].date, evWin)).filter(Boolean).map((p) => p.path.at(-1)))).filter(isNum);
  return per.length ? { m: mean(per), pos: per.filter((x) => x > 0).length, n: per.length } : null;
}

function summaries() {
  const m = S.market.symbols;
  const stocks = syms(isStock).filter((s) => isNum(s.pct));
  const sorted = [...stocks].sort((a, b) => b.pct - a.pct);
  const twA = groupAvgPct((s) => s.market === "TW" && isStock(s));
  const usA = groupAvgPct((s) => s.market === "US" && isStock(s));
  const vr = valRows();
  const out = {};

  out.boot = [
    "資安股吃的是<b>「恐懼」</b>（駭客事件）與<b>「法規」</b>（政府預算）。台股更吃政策與地緣政治，美股更吃訂閱成長與利率。",
    `今天台股資安平均 <b class="${cls(twA)}">${fmtPct(twA)}</b>（加權 <span class="${cls(m["^TWII"]?.pct)}">${fmtPct(m["^TWII"]?.pct)}</span>），美股資安平均 <b class="${cls(usA)}">${fmtPct(usA)}</b>（S&amp;P 500 <span class="${cls(m["^GSPC"]?.pct)}">${fmtPct(m["^GSPC"]?.pct)}</span>）。`,
    sorted.length ? `最強：${esc(sorted[0].zh)} <span class="${cls(sorted[0].pct)}">${fmtPct(sorted[0].pct)}</span>；最弱：${esc(sorted.at(-1).zh)} <span class="${cls(sorted.at(-1).pct)}">${fmtPct(sorted.at(-1).pct)}</span>。` : "",
  ];

  const upN = stocks.filter((s) => s.pct > 0).length, dnN = stocks.filter((s) => s.pct < 0).length;
  const pos = stocks.map((s) => { const f = s.fund || {}; return isNum(f.fiftyTwoWeekHigh) && isNum(f.fiftyTwoWeekLow) && f.fiftyTwoWeekHigh > f.fiftyTwoWeekLow ? { s, p: (s.price - f.fiftyTwoWeekLow) / (f.fiftyTwoWeekHigh - f.fiftyTwoWeekLow) } : null; }).filter(Boolean).sort((a, b) => b.p - a.p);
  out.quotes = [
    `追蹤 ${stocks.length} 檔資安個股：今天 <b class="up">${upN} 檔上漲</b>、<b class="down">${dnN} 檔下跌</b>。`,
    pos.length ? `最接近 52 週高點：<b>${esc(pos[0].s.zh)}</b>；最接近 52 週低點：<b>${esc(pos.at(-1).s.zh)}</b>。` : "",
    "資料不會自己跳動，按右上角「⟳ 更新資料」才會讀取最新報價。",
  ];

  const gmTW = median(vr.filter((r) => r.market === "TW").map((r) => r.gm)), gmUS = median(vr.filter((r) => r.market === "US").map((r) => r.gm));
  const peTW = median(vr.filter((r) => r.market === "TW").map((r) => r.pe).filter((x) => x !== Infinity));
  const psTW = median(vr.filter((r) => r.market === "TW").map((r) => r.ps)), psUS = median(vr.filter((r) => r.market === "US").map((r) => r.ps));
  const tw1 = groupPeriodReturn("TW", 1), us1 = groupPeriodReturn("US", 1);
  out.compare = [
    `<b>生意模式完全不同</b>：美股毛利率中位數 <b>${fmt(gmUS, 0)}%</b>（賣自家軟體），台股只有 <b>${fmt(gmTW, 0)}%</b>（賣服務、整合、代理）。`,
    `所以估值也不同：台股本益比中位數約 <b>${fmt(peTW, 1)} 倍</b>、股價營收比 ${fmt(psTW, 1)} 倍；美股股價營收比中位數高達 <b>${fmt(psUS, 1)} 倍</b>。`,
    `近 1 年：台股資安平均 <b class="${cls(tw1)}">${fmtPct(tw1, 1)}</b>（加權 ${fmtPct(periodReturn(m["^TWII"], 1), 1)}），美股資安平均 <b class="${cls(us1)}">${fmtPct(us1, 1)}</b>（S&amp;P 500 ${fmtPct(periodReturn(m["^GSPC"], 1), 1)}）。`,
  ];

  const eu = eventAvgAbn((s) => s.market === "US" && isStock(s)), et = eventAvgAbn((s) => s.market === "TW" && isStock(s));
  const crwd = m.CRWD ? eventPath(m.CRWD, "2024-07-19", evWin) : null;
  out.events = [
    `駭客攻擊與地緣事件後 ${evWin} 個交易日，<b>美股</b>資安股平均超額報酬 <b class="${cls(eu?.m)}">${fmtPct(eu?.m, 1)}</b>（${eu?.n ?? 0} 次中 ${eu?.pos ?? 0} 次為正）；<b>台股</b> <b class="${cls(et?.m)}">${fmtPct(et?.m, 1)}</b>（${et?.n ?? 0} 次中 ${et?.pos ?? 0} 次為正）。`,
    crwd ? `反例：2024 年 CrowdStrike 自己出包，CRWD 之後 ${evWin} 天 <b class="${cls(crwd.path.at(-1))}">${fmtPct(crwd.path.at(-1), 1)}</b>，「資安公司本身就是事件主角」時是利空。` : "",
    "結論：駭客新聞對資安股多半是<b>短線題材</b>，與 Cavusoglu 等人 (2004) 的研究一致；但樣本少，不能當成穩賺的策略。",
  ];

  const h = S.hedge || {};
  out.hedge = [
    `近 ${hedgeYears} 年，美股資安股 Beta <b>${h.us ? h.us.beta.toFixed(2) : "—"}</b>、台股資安股 Beta <b>${h.tw ? h.tw.beta.toFixed(2) : "—"}</b>；黃金只有 <b>${h.gld ? h.gld.beta.toFixed(2) : "—"}</b>。`,
    `大盤崩跌期間，美股資安平均比 S&amp;P 500 <b class="${cls(h.usC)}">${fmtPct(h.usC, 1)}</b>，台股資安平均比加權指數 <b class="${cls(h.twC)}">${fmtPct(h.twC, 1)}</b>。`,
    `<b>美股</b>：${h.us && h.us.beta > 0.9 ? "資安股是高 Beta 成長股，<b>不是避險資產</b>，大盤跌時跌得更多" : "有一定的防禦性"}。`,
    `<b>台股</b>：${h.tw && h.tw.beta < 0.9 ? "資安股 Beta 偏低、看起來比較抗跌，但一部分原因是加權指數由台積電等半導體主導，資安股本來就不跟電子股同步；而且個股自己的波動不小，<b>算「低連動」，不等於真正的避險資產</b>" : "跟大盤連動高，不算避險資產"}。`,
    "結論：資安是「<b>不容易被砍預算的產業</b>」，但股價不像黃金、公債那樣能在股災時保護你。",
  ];

  const passUS = vr.filter((r) => r.market === "US" && isNum(r.r40)), passTW = vr.filter((r) => r.market === "TW" && isNum(r.r40));
  const best = [...vr].filter((r) => isNum(r.r40)).sort((a, b) => b.r40 - a.r40)[0];
  out.rule40 = [
    `Rule of 40 及格：美股 <b>${passUS.filter((r) => r.r40 >= 40).length} / ${passUS.length}</b> 家，台股 <b>${passTW.filter((r) => r.r40 >= 40).length} / ${passTW.length}</b> 家。`,
    best ? `分數最高：<b>${esc(best.zh)}</b>（${best.r40.toFixed(1)}）。` : "",
    "台股資安公司多是服務、整合、代理，不是 SaaS，用 Rule of 40 看本來就吃虧；這個分頁的重點是看出兩種商業模式的差距。",
  ];

  const twStocks = syms((s) => s.market === "TW" && isStock(s));
  const h2win = twStocks.filter((s) => {
    const mr = monthlyReturns(s), by = Array.from({ length: 12 }, () => []);
    Object.entries(mr).forEach(([k, v]) => by[+k.slice(5) - 1].push(v));
    const av = by.map(mean);
    return mean(av.slice(6).filter(isNum)) > mean(av.slice(0, 6).filter(isNum));
  }).length;
  out.policy = [
    "台股資安股最大的客戶是政府與金融業：從「資安即國安」、《資通安全管理法》到數位部成立，<b>法規一直在擴大需求</b>。",
    `季節性：${twStocks.length} 檔台股資安股中，有 <b>${h2win} 檔</b>下半年平均月報酬高於上半年（呼應年底標案結案），但年數不多，可能只是巧合。`,
  ];

  out.lab = [
    "多數資安事件的起點是<b>「人」</b>：點了釣魚信、下載了惡意附件。這也是為什麼資安是每年都要花的錢。",
    `${GLOSSARY.length} 個常見資安名詞，每個都對應到「誰在賺這個錢」，點公司名稱可看股價。`,
  ];

  const cnt = (t) => S.news.filter((n) => n.tag === t).length;
  out.news = [
    `目前共 ${S.news.length} 則：台股資安 ${cnt("tw")}、美股資安 ${cnt("us")}、攻擊事件 ${cnt("threat")}。`,
    S.news[0] ? `最新：<a href="${esc(S.news[0].link)}" target="_blank" rel="noopener">${esc(stripSrc(S.news[0].title, S.news[0].source))}</a>` : "",
  ];

  out.refs = [
    `共 ${LITERATURE.length} 筆文獻，分成三條主線：<b>事件研究法</b>（Fama 等人, 1969；MacKinlay, 1997）、<b>資安經濟學</b>（Gordon &amp; Loeb, 2002；Anderson &amp; Moore, 2006）、<b>資安與股價</b>（Cavusoglu 等人, 2004；Kamiya 等人, 2021；Florackis 等人, 2023）。`,
    "每張卡片都標了「支撐本站」哪個分析，可直接複製 APA 引文。",
  ];
  return out;
}

function renderSummaries() {
  const all = summaries();
  for (const [tab, lines] of Object.entries(all)) {
    const sec = document.getElementById("tab-" + tab);
    if (!sec) continue;
    let box = sec.querySelector(".tldr");
    if (!box) {
      box = document.createElement("div");
      box.className = "tldr";
      const first = sec.querySelector("h2.sec");
      tab === "boot" ? sec.querySelector(".hero").after(box) : first.after(box);
    }
    box.innerHTML = `<div class="tldr-h">TL;DR 本頁重點</div><ul>${lines.filter(Boolean).map((l) => `<li>${l}</li>`).join("")}</ul>`;
  }
}
