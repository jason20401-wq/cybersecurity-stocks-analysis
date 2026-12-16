// ============================================================
// CYBER//SOC 資安股監控中心 主程式
// ============================================================
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const S = { market: null, news: [], charts: {}, tab: "boot" };

// ---------- 小工具 ----------
const isNum = (v) => typeof v === "number" && isFinite(v);
const fmt = (v, d = 2) => (isNum(v) ? v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : "—");
const fmtPct = (v, d = 2, sign = true) => (isNum(v) ? (sign && v > 0 ? "+" : "") + v.toFixed(d) + "%" : "—");
const cls = (v) => (!isNum(v) || Math.abs(v) < 1e-9 ? "flat" : v > 0 ? "up" : "down");
const priceDigits = (p) => (!isNum(p) ? 2 : p >= 1000 ? 0 : p >= 100 ? 1 : 2);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const code = (sym) => sym.replace(/\.(TW|TWO)$/, "");
const COLORS = ["#00ff9c", "#38e1ff", "#ffb020", "#ff5ca8", "#c58cff", "#7cf0c5", "#ff7a45", "#9ad0ff", "#e6f06a", "#ff3b5c", "#5af0ff", "#b0ff5c"];

function syms(filter) {
  return Object.values(S.market.symbols).filter(filter || (() => true));
}
const isStock = (s) => !["etf", "bench", "fx", "hedge"].includes(s.group);
const fxRate = () => S.market.symbols["TWD=X"]?.price || 32;

if (window.Chart) {
  Chart.defaults.color = "#8ea79c";
  Chart.defaults.font.family = '"JetBrains Mono", "Noto Sans TC", monospace';
  Chart.defaults.font.size = 11;
  Chart.defaults.borderColor = "#15241e";
  Chart.defaults.plugins.legend.labels.boxWidth = 10;
  Chart.defaults.plugins.tooltip.backgroundColor = "rgba(5,10,8,.95)";
  Chart.defaults.plugins.tooltip.borderColor = "#27443a";
  Chart.defaults.plugins.tooltip.borderWidth = 1;
}
function makeChart(id, cfg) {
  if (!window.Chart) return null;
  if (S.charts[id]) S.charts[id].destroy();
  S.charts[id] = new Chart(document.getElementById(id), cfg);
  return S.charts[id];
}

// ---------- 資料載入 ----------
async function getJSON(url) {
  const r = await fetch(url + "?t=" + Date.now(), { cache: "no-store" });
  if (!r.ok) throw new Error(url + " " + r.status);
  return r.json();
}

// 部署在 Google Apps Script 時，資料由後端即時抓取；在本機或 GitHub 則讀 data/*.json
const IS_GAS = typeof google !== "undefined" && google.script && google.script.run;
function gasCall(fn, arg) {
  return new Promise((resolve, reject) => {
    google.script.run.withSuccessHandler((s) => resolve(JSON.parse(s))).withFailureHandler(reject)[fn](arg);
  });
}
const loadMarket = (force) => (IS_GAS ? gasCall("getMarket", !!force) : getJSON("data/market.json"));
const loadNews = (force) => (IS_GAS ? gasCall("getNews", !!force) : getJSON("data/news.json"));

function showError(msg) {
  const out = $("#cmdOut");
  if (!out) return;
  out.hidden = false;
  out.innerHTML += `<span class="down">⚠ ${esc(msg)}</span>\n`;
}
window.addEventListener("error", (e) => showError(`${e.message} (${(e.filename || "").split("/").pop()}:${e.lineno})`));
window.addEventListener("unhandledrejection", (e) => showError("Promise: " + (e.reason && (e.reason.message || e.reason))));

async function init() {
  (window.__early || []).forEach((m) => showError("早期錯誤：" + m));
  bootLog();
  if (IS_GAS) $("#mktStatus").textContent = "正在抓取即時報價…";
  if (IS_GAS) $("#quoteNote").innerHTML = "網頁不會自己跳動，按右上角 <b>⟳ 更新資料</b> 會立刻向 Yahoo Finance 抓當下報價（美股接近即時，台股可能延遲約 20 分鐘）。本益比、毛利率等基本面為定期快照。";
  try {
    S.market = await loadMarket(false);
  } catch (e) {
    $("#mktStatus").textContent = IS_GAS ? "資料載入失敗，請按「更新資料」再試一次" : "資料載入失敗（請用網頁伺服器開啟，不要直接雙擊 html）";
    console.error(e);
    return;
  }
  if (IS_GAS) $("#mktStatus").textContent = "報價已取得，正在讀取新聞…";
  try { S.news = (await loadNews(false)).items || []; } catch (e) { S.news = []; showError("新聞載入失敗：" + (e && e.message)); }
  if (IS_GAS) $("#mktStatus").textContent = "正在繪製圖表…";

  // 每個區塊獨立執行：某一塊出錯不會讓整個網站停住，並把錯誤顯示出來方便除錯
  const errs = [];
  const steps = [renderDrivers, renderAllQuotes, renderChain, renderPerf, renderValuation, renderEvents, renderRule40,
    renderPolicy, renderSeason, renderQuiz, renderGlossary, renderNews, renderLit, renderHedge, setupNav, setupCmd,
    updateStatus, renderSummaries];
  for (const f of steps) {
    try { f(); } catch (e) { errs.push(`${f.name}: ${e && e.message}`); console.error(f.name, e); }
  }
  if (errs.length) {
    const out = $("#cmdOut");
    out.hidden = false;
    out.innerHTML = '<span class="down">⚠ 部分區塊載入失敗：</span>\n' + errs.map(esc).join("\n");
  }
  setInterval(updateStatus, 30000);
  $("#refreshBtn").addEventListener("click", refreshData);
}

function renderAllQuotes() {
  $("#updatedAt").textContent = S.market.updated;
  renderTicker();
  renderSnapshot();
  renderMovers();
  renderNewsMini();
  renderQuoteTable();
}

// 手動更新：只有按下「更新資料」按鈕才會重新讀取
async function refreshData() {
  const btn = $("#refreshBtn");
  if (btn.disabled) return;
  btn.disabled = true;
  btn.textContent = "⟳ 更新中…";
  const before = S.market.updated;
  try {
    S.market = await loadMarket(true);
    try { S.news = (await loadNews(true)).items || []; } catch (e) { /* 保留舊新聞 */ }
    renderAllQuotes();
    drawPerf();
    renderValuation();
    renderEvents();
    drawRule40();
    drawSeason();
    renderNews();
    renderHedge();
    renderSummaries();
    updateStatus();
    btn.textContent = S.market.updated === before ? "✓ 已是最新" : "✓ 已更新";
    $("#updatedAt").classList.add("flash");
    setTimeout(() => $("#updatedAt").classList.remove("flash"), 1000);
  } catch (e) {
    console.error(e);
    btn.textContent = "✕ 更新失敗";
  }
  setTimeout(() => { btn.textContent = "⟳ 更新資料"; btn.disabled = false; }, 2000);
}

// ---------- 市場狀態 ----------
function zoneParts(tz) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(new Date());
  const get = (t) => p.find((x) => x.type === t)?.value;
  return { wd: get("weekday"), m: (+get("hour") % 24) * 60 + +get("minute") };
}
function updateStatus() {
  const tw = zoneParts("Asia/Taipei"), us = zoneParts("America/New_York");
  const wk = (d) => !["Sat", "Sun"].includes(d);
  const twOpen = wk(tw.wd) && tw.m >= 540 && tw.m <= 810;
  const usOpen = wk(us.wd) && us.m >= 570 && us.m <= 960;
  $("#mktStatus").innerHTML = `台股 ${twOpen ? '<b class="up">盤中</b>' : "收盤"} · 美股 ${usOpen ? '<b class="up">盤中</b>' : "收盤"}`;
  $("#liveDot").classList.toggle("open", twOpen || usOpen);
}

// ---------- 開機動畫 ----------
function bootLog() {
  const lines = [
    ["m", "[ 0.000] CYBER//SOC kernel loading…"],
    ["", "[ 0.112] mount /data/market.json ............ OK"],
    ["", "[ 0.240] connect feed: TWSE / TPEx / NASDAQ / NYSE  OK"],
    ["c", "[ 0.391] loading threat intel: ransomware, supply-chain, DDoS"],
    ["w", "[ 0.522] WARN  geopolitical risk level: ELEVATED"],
    ["", "[ 0.640] modules: drivers ✓ quotes ✓ event-study ✓ rule40 ✓"],
    ["e", "[ 0.733] ALERT phishing attempt blocked → see /lab"],
    ["", "[ 0.901] analyst session ready. type `help` below."],
  ];
  const el = $("#bootLog");
  let i = 0, j = 0, html = "";
  const tick = () => {
    if (i >= lines.length) { el.innerHTML = html + '<span class="cursor"></span>'; return; }
    const [c, t] = lines[i];
    j += 3;
    const part = t.slice(0, j);
    el.innerHTML = html + `<span class="${c}">${esc(part)}</span><span class="cursor"></span>`;
    if (j >= t.length) { html += `<span class="${c}">${esc(t)}</span>\n`; i++; j = 0; setTimeout(tick, 120); }
    else setTimeout(tick, 12);
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.innerHTML = lines.map(([c, t]) => `<span class="${c}">${esc(t)}</span>`).join("\n"); return; }
  tick();
}

// ---------- 01 驅動因子 ----------
function bars(n, us) {
  return `<span class="bars ${us ? "us" : ""}">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= n ? "on" : ""}"></i>`).join("")}</span>`;
}
function renderDrivers() {
  $("#drivers").innerHTML = DRIVERS.map((d) => `
    <article class="drv" data-k="${d.key}">
      <div class="drv-head"><div class="drv-icon">${d.icon}</div><div><h4>${d.title}</h4><span class="tag">${d.horizon}</span></div></div>
      <p>${d.short}</p>
      <div class="meter"><span>台股</span>${bars(d.tw)}<span>美股</span>${bars(d.us, true)}</div>
      <div class="drv-detail">${d.detail}<br><a href="#${d.tab}" data-go="${d.tab}">&gt; 前往相關分析</a></div>
    </article>`).join("");
  $$("#drivers .drv").forEach((el) => el.addEventListener("click", (e) => {
    if (e.target.closest("[data-go]")) return;
    el.classList.toggle("open");
  }));
}

// ---------- 跑馬燈 / 快照 / 強弱 ----------
function renderTicker() {
  const list = syms((s) => s.group !== "fx");
  const item = (s) => `<span class="ticker-item" data-scan="${s.symbol}"><span class="s">${esc(s.zh)} ${code(s.symbol)}</span>${fmt(s.price, priceDigits(s.price))} <span class="${cls(s.pct)}">${fmtPct(s.pct)}</span></span>`;
  const html = list.map(item).join("");
  $("#tickerTrack").innerHTML = html + html;
}

function groupAvgPct(filter) {
  const v = syms(filter).map((s) => s.pct).filter(isNum);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
function renderSnapshot() {
  const twA = groupAvgPct((s) => s.market === "TW" && isStock(s));
  const usA = groupAvgPct((s) => s.market === "US" && isStock(s));
  const m = S.market.symbols;
  const card = (lbl, val, sub, digits) => `<div class="snap-card"><div class="lbl">${lbl}</div><div class="big ${digits === "pct" ? cls(val) : ""}">${digits === "pct" ? fmtPct(val) : val}</div><div class="sub">${sub}</div></div>`;
  const q = (sym) => { const s = m[sym]; return s ? `${esc(s.zh)} ${fmt(s.price, priceDigits(s.price))} <span class="${cls(s.pct)}">${fmtPct(s.pct)}</span>` : ""; };
  $("#snapshot").innerHTML =
    card("TW_CYBER_AVG 台股資安平均", twA, `${syms((s) => s.market === "TW" && isStock(s)).length} 檔等權平均 · ${q("00875.TW")}`, "pct") +
    card("US_CYBER_AVG 美股資安平均", usA, `${syms((s) => s.market === "US" && isStock(s)).length} 檔等權平均 · ${q("CIBR")}`, "pct") +
    card("TAIEX 加權指數", m["^TWII"]?.pct, q("^TWII"), "pct") +
    card("S&P 500", m["^GSPC"]?.pct, q("^GSPC"), "pct");
}
function renderMovers() {
  const list = syms(isStock).filter((s) => isNum(s.pct)).sort((a, b) => b.pct - a.pct);
  const max = Math.max(1, ...list.map((s) => Math.abs(s.pct)));
  $("#movers").innerHTML = list.map((s) => {
    const w = (Math.abs(s.pct) / max) * 50;
    const style = s.pct >= 0 ? `left:50%;width:${w}%;background:var(--up)` : `right:50%;width:${w}%;background:var(--down)`;
    return `<div class="mover" data-scan="${s.symbol}"><span class="nm">${esc(s.zh)}<small>${code(s.symbol)}</small></span><span class="pc ${cls(s.pct)}">${fmtPct(s.pct)}</span><span class="bar"><i style="${style}"></i></span></div>`;
  }).join("");
}
function renderNewsMini() {
  $("#newsMini").innerHTML = S.news.slice(0, 7).map((n) => `<li><a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(stripSrc(n.title, n.source))}</a> <span class="src">${esc(n.source)}</span></li>`).join("") || '<li class="muted">暫無新聞</li>';
}

// ---------- 02 行情表 ----------
let quoteFilter = "all";
function renderQuoteTable() {
  const f = quoteFilter;
  const pass = (s) => s.group !== "fx" && (f === "all" || (f === "etf" ? s.group === "etf" : s.market === f && s.group !== "etf"));
  const sections = [
    ["<span class=\"mk tw\">TW</span> 台股資安", (s) => s.market === "TW" && isStock(s)],
    ["<span class=\"mk us\">US</span> 美股資安", (s) => s.market === "US" && isStock(s)],
    ["ETF", (s) => s.group === "etf"],
    ["大盤基準", (s) => s.group === "bench"],
    ["傳統避險資產", (s) => s.group === "hedge"],
  ];
  let html = `<thead><tr><th>名稱 / 代號</th><th class="l">類型</th><th>價格</th><th>漲跌</th><th>漲跌幅</th><th>52 週位置</th><th>本益比</th><th>殖利率</th><th>資料日</th></tr></thead><tbody>`;
  for (const [title, fn] of sections) {
    const rows = syms((s) => fn(s) && pass(s));
    if (!rows.length) continue;
    html += `<tr class="grp"><td colspan="9">&#47;&#47; ${title}</td></tr>`;
    for (const s of rows) {
      const fd = s.fund || {};
      const g = GROUPS[s.group] || {};
      let pos = "—";
      if (isNum(fd.fiftyTwoWeekHigh) && isNum(fd.fiftyTwoWeekLow) && isNum(s.price) && fd.fiftyTwoWeekHigh > fd.fiftyTwoWeekLow) {
        const p = Math.max(0, Math.min(1, (s.price - fd.fiftyTwoWeekLow) / (fd.fiftyTwoWeekHigh - fd.fiftyTwoWeekLow)));
        pos = `<span title="低 ${fmt(fd.fiftyTwoWeekLow)} / 高 ${fmt(fd.fiftyTwoWeekHigh)}" style="display:inline-block;width:80px;height:6px;background:#15241e;position:relative;vertical-align:middle"><i style="position:absolute;left:calc(${p * 100}% - 3px);top:-3px;width:6px;height:12px;background:var(--green)"></i></span>`;
      }
      html += `<tr class="click" data-scan="${s.symbol}">
        <td class="nm">${esc(s.zh)}<small>${code(s.symbol)}</small></td>
        <td class="l"><span class="pill" style="color:${g.color}">${g.label || ""}</span></td>
        <td>${fmt(s.price, priceDigits(s.price))}</td>
        <td class="${cls(s.change)}">${isNum(s.change) ? (s.change > 0 ? "+" : "") + fmt(s.change, priceDigits(s.price)) : "—"}</td>
        <td class="${cls(s.pct)}">${fmtPct(s.pct)}</td>
        <td>${pos}</td>
        <td>${fmt(fd.trailingPE, 1)}</td>
        <td>${isNum(fd.dividendYield) && fd.dividendYield > 0 ? fd.dividendYield.toFixed(2) + "%" : "—"}</td>
        <td class="muted">${s.date || ""}</td></tr>`;
    }
  }
  $("#quoteTable").innerHTML = html + "</tbody>";
}

// ---------- 個股詳細 ----------
function openScan(sym) {
  const s = S.market.symbols[sym];
  if (!s) return;
  const fd = s.fund || {};
  const g = GROUPS[s.group] || {};
  $("#mTitle").innerHTML = `${esc(s.zh)} <small>${esc(sym)} · ${esc(s.name || "")}</small> <span class="${cls(s.pct)}">${fmt(s.price, priceDigits(s.price))} ${fmtPct(s.pct)}</span>`;
  $("#mNote").innerHTML = `<span class="pill" style="color:${g.color}">${g.label || ""}</span> ${esc(COMPANY_NOTES[sym] || g.desc || "")}`;
  const cur = s.market === "TW" ? "億台幣" : "億美元";
  const kv = [
    ["市值", isNum(fd.marketCap) ? fmt(fd.marketCap / 1e8, 0) + " " + cur : "—"],
    ["本益比", fmt(fd.trailingPE, 1)],
    ["股價營收比 P/S", fmt(fd.priceToSalesTrailing12Months, 1)],
    ["殖利率", isNum(fd.dividendYield) && fd.dividendYield > 0 ? fd.dividendYield.toFixed(2) + "%" : "—"],
    ["毛利率", isNum(fd.grossMargins) && fd.grossMargins > 0 ? (fd.grossMargins * 100).toFixed(1) + "%" : "—"],
    ["營收成長 YoY", isNum(fd.revenueGrowth) ? fmtPct(fd.revenueGrowth * 100, 1) : "—"],
    ["Rule of 40", isNum(r40(s)) ? r40(s).toFixed(1) : "—"],
    ["1 年報酬", fmtPct(periodReturn(s, 1), 1)],
  ];
  $("#mKv").innerHTML = kv.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("");
  $("#modal").hidden = false;
  const h = s.hist || { d: [], c: [] };
  const n = Math.min(h.d.length, 252);
  makeChart("mChart", {
    type: "line",
    data: { labels: h.d.slice(-n), datasets: [{ data: h.c.slice(-n), borderColor: "#00ff9c", backgroundColor: "rgba(0,255,156,.08)", fill: true, pointRadius: 0, borderWidth: 1.6, tension: 0.1 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { maxTicksLimit: 6 } } }, interaction: { mode: "index", intersect: false } },
  });
}
function closeModal() { $("#modal").hidden = true; }

// ---------- 03 台美對照 ----------
function renderChain() {
  const cols = ["tw-service", "tw-si", "tw-dist", "us-platform", "us-cloud"];
  $("#chain").innerHTML = cols.map((k) => {
    const g = GROUPS[k];
    const list = syms((s) => s.group === k);
    return `<div class="chain-col" style="border-top:3px solid ${g.color}"><h4 style="color:${g.color}">${k.startsWith("tw") ? "<span class=\"mk tw\">TW</span>" : "<span class=\"mk us\">US</span>"} ${g.label}</h4><p>${g.desc}</p>
      ${list.map((s) => `<button class="chip" data-scan="${s.symbol}">${esc(s.zh)}<small>${code(s.symbol)}</small></button>`).join("")}</div>`;
  }).join("");
}

function periodReturn(s, years) {
  const h = s.hist; if (!h || !h.c.length) return null;
  const end = h.c[h.c.length - 1];
  const start = new Date(h.d[h.d.length - 1]); start.setDate(start.getDate() - Math.round(years * 365));
  const ds = start.toISOString().slice(0, 10);
  const i = h.d.findIndex((d) => d >= ds);
  if (i < 0 || h.d[0] > ds) return null;
  return (end / h.c[i] - 1) * 100;
}

// 等權重組合：每日報酬取平均後累積
function equalWeightSeries(members, dates) {
  const maps = members.map((s) => { const m = new Map(); s.hist.d.forEach((d, i) => m.set(d, s.hist.c[i])); return m; });
  const out = [1];
  for (let t = 1; t < dates.length; t++) {
    const rs = [];
    maps.forEach((m) => { const a = m.get(dates[t - 1]), b = m.get(dates[t]); if (isNum(a) && isNum(b) && a > 0) rs.push(b / a - 1); });
    const r = rs.length ? rs.reduce((x, y) => x + y, 0) / rs.length : 0;
    out.push(out[t - 1] * (1 + r));
  }
  return out;
}

let perfYears = 1;
const perfSel = new Set(["TWAVG", "USAVG", "^TWII", "^GSPC"]);
function perfSeriesDefs() {
  const m = S.market.symbols;
  const defs = [
    { id: "TWAVG", label: "台股資安平均", color: "#00ff9c" },
    { id: "USAVG", label: "美股資安平均", color: "#38e1ff" },
    { id: "00875.TW", label: "00875 國泰網路資安", color: "#7cf0c5" },
    { id: "CIBR", label: "CIBR 資安 ETF", color: "#9ad0ff" },
    { id: "^TWII", label: "台股加權", color: "#ffb020" },
    { id: "^GSPC", label: "S&P 500", color: "#ff7a45" },
  ];
  let ci = 0;
  syms(isStock).forEach((s) => defs.push({ id: s.symbol, label: `${s.zh} ${code(s.symbol)}`, color: COLORS[ci++ % COLORS.length], single: true }));
  return defs.filter((d) => d.id.endsWith("AVG") || m[d.id]);
}
function renderPerf() {
  const defs = perfSeriesDefs();
  $("#perfChecks").innerHTML = defs.map((d) => `<label class="${perfSel.has(d.id) ? "on" : ""}" ${d.single ? 'data-single="1"' : ""}><input type="checkbox" value="${d.id}" ${perfSel.has(d.id) ? "checked" : ""}><span class="sw" style="background:${d.color}"></span>${esc(d.label)}</label>`).join("");
  drawPerf();
}
function drawPerf() {
  const m = S.market.symbols;
  const defs = perfSeriesDefs().filter((d) => perfSel.has(d.id));
  const last = m["^GSPC"].hist.d.at(-1) > m["^TWII"].hist.d.at(-1) ? m["^GSPC"].hist.d.at(-1) : m["^TWII"].hist.d.at(-1);
  const st = new Date(last); st.setDate(st.getDate() - Math.round(perfYears * 365));
  const startStr = st.toISOString().slice(0, 10);
  const twDates = m["^TWII"].hist.d.filter((d) => d >= startStr);
  const usDates = m["^GSPC"].hist.d.filter((d) => d >= startStr);
  const all = [...new Set([...twDates, ...usDates])].sort();

  const datasets = defs.map((d) => {
    let dates, vals;
    if (d.id === "TWAVG") { dates = twDates; vals = equalWeightSeries(syms((s) => s.market === "TW" && isStock(s)), dates); }
    else if (d.id === "USAVG") { dates = usDates; vals = equalWeightSeries(syms((s) => s.market === "US" && isStock(s)), dates); }
    else {
      const h = m[d.id].hist; const idx = h.d.findIndex((x) => x >= startStr);
      dates = idx < 0 ? [] : h.d.slice(idx); const c = idx < 0 ? [] : h.c.slice(idx);
      vals = c.map((x) => x / c[0]);
    }
    const mp = new Map(dates.map((x, i) => [x, vals[i]]));
    let lastV = null; const first = dates[0];
    const data = all.map((x) => { if (x < first) return null; if (mp.has(x)) lastV = mp.get(x); return lastV == null ? null : +((lastV - 1) * 100).toFixed(2); });
    return { label: d.label, data, borderColor: d.color, backgroundColor: d.color, borderWidth: d.id.endsWith("AVG") ? 2.4 : 1.4, pointRadius: 0, tension: 0.05, spanGaps: true };
  });
  makeChart("perfChart", {
    type: "line", data: { labels: all, datasets },
    options: {
      maintainAspectRatio: false, interaction: { mode: "index", intersect: false }, animation: false,
      plugins: { legend: { position: "bottom" }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmtPct(c.parsed.y, 1)}` } } },
      scales: { x: { ticks: { maxTicksLimit: 8 } }, y: { ticks: { callback: (v) => v + "%" } } },
    },
  });
}

const VAL_COLS = [
  { k: "zh", t: "名稱", l: true },
  { k: "grp", t: "類型", l: true },
  { k: "cap", t: "市值(億美元)", d: 0 },
  { k: "pe", t: "本益比", d: 1 },
  { k: "ps", t: "P/S", d: 1 },
  { k: "gm", t: "毛利率%", d: 1 },
  { k: "g", t: "營收成長%", d: 1 },
  { k: "fcf", t: "FCF利潤率%", d: 1 },
  { k: "r40", t: "Rule40", d: 1 },
  { k: "dy", t: "殖利率%", d: 2 },
  { k: "r1", t: "1年報酬%", d: 1 },
];
let valSort = { k: "cap", dir: -1 };
function r40(s) {
  const f = s.fund || {};
  if (!isNum(f.revenueGrowth) || !isNum(f.freeCashflow) || !isNum(f.totalRevenue) || f.totalRevenue <= 0) return null;
  return f.revenueGrowth * 100 + (f.freeCashflow / f.totalRevenue) * 100;
}
function valRows() {
  return syms(isStock).map((s) => {
    const f = s.fund || {};
    const usd = s.market === "TW" ? 1 / fxRate() : 1;
    return {
      sym: s.symbol, zh: s.zh, market: s.market, grp: GROUPS[s.group]?.label, color: GROUPS[s.group]?.color,
      cap: isNum(f.marketCap) ? (f.marketCap * usd) / 1e8 : null,
      pe: isNum(f.trailingPE) && f.trailingPE < 1000 ? f.trailingPE : f.trailingPE >= 1000 ? Infinity : null,
      ps: f.priceToSalesTrailing12Months,
      gm: isNum(f.grossMargins) && f.grossMargins > 0 ? f.grossMargins * 100 : null,
      g: isNum(f.revenueGrowth) ? f.revenueGrowth * 100 : null,
      fcf: isNum(f.freeCashflow) && isNum(f.totalRevenue) && f.totalRevenue > 0 ? (f.freeCashflow / f.totalRevenue) * 100 : null,
      r40: r40(s),
      dy: isNum(f.dividendYield) ? f.dividendYield : null,
      r1: periodReturn(s, 1),
    };
  });
}
function renderValuation() {
  const rows = valRows().sort((a, b) => {
    const x = a[valSort.k], y = b[valSort.k];
    if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
    return typeof x === "string" ? x.localeCompare(y) * valSort.dir : (x - y) * valSort.dir;
  });
  const head = `<thead><tr>${VAL_COLS.map((c) => `<th class="${c.l ? "l" : ""}" data-k="${c.k}">${c.t}${valSort.k === c.k ? (valSort.dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead>`;
  const body = rows.map((r) => `<tr class="click" data-scan="${r.sym}">${VAL_COLS.map((c) => {
    const v = r[c.k];
    if (c.k === "zh") return `<td class="nm">${r.market === "TW" ? "<span class=\"mk tw\">TW</span>" : "<span class=\"mk us\">US</span>"} ${esc(v)}<small>${code(r.sym)}</small></td>`;
    if (c.k === "grp") return `<td class="l"><span class="pill" style="color:${r.color}">${esc(v)}</span></td>`;
    if (v === Infinity) return `<td class="muted">>999</td>`;
    const color = ["g", "fcf", "r1"].includes(c.k) ? cls(v) : c.k === "r40" && isNum(v) ? (v >= 40 ? "pass" : "flat") : "";
    return `<td class="${color}">${c.k === "dy" && v === 0 ? "—" : fmt(v, c.d)}</td>`;
  }).join("")}</tr>`).join("");
  $("#valTable").innerHTML = head + "<tbody>" + body + "</tbody>";
  $$("#valTable th").forEach((th) => th.addEventListener("click", () => {
    const k = th.dataset.k; valSort = { k, dir: valSort.k === k ? -valSort.dir : -1 }; renderValuation();
  }));
}

// ---------- 04 事件研究 ----------
let evIdx = 6, evWin = 10, evMode = "raw";
const evSel = new Set(["CRWD", "PANW", "FTNT", "CIBR", "6690.TWO", "6214.TW", "00875.TW"]);
const benchOf = (s) => (s.market === "TW" ? "^TWII" : "^GSPC");

// 回傳 t = -5..win 的累積報酬（%），以 t=-1 收盤為 0
function eventPath(s, date, win, pre = 5) {
  const h = s.hist; if (!h) return null;
  const i0 = h.d.findIndex((d) => d >= date);
  if (i0 < pre || i0 < 1 || i0 + win >= h.d.length) return null;
  const base = h.c[i0 - 1];
  const out = [];
  for (let t = -pre; t <= win; t++) out.push((h.c[i0 + t] / base - 1) * 100);
  return { path: out, d0: h.d[i0] };
}
function abnormalPath(s, date, win) {
  const a = eventPath(s, date, win), b = eventPath(S.market.symbols[benchOf(s)], date, win);
  if (!a || !b) return null;
  return { path: a.path.map((v, i) => v - b.path[i]), d0: a.d0 };
}
function renderEvents() {
  $("#timeline").innerHTML = EVENTS.map((e, i) => `<button class="ev ${i === evIdx ? "on" : ""}" data-i="${i}" style="color:${i === evIdx ? EVENT_TYPES[e.type].color : ""}">
    <span class="d">${e.date}</span><span class="pt" style="color:${EVENT_TYPES[e.type].color}"></span><span class="t">${esc(e.title)}</span>
    <span class="pill" style="color:${EVENT_TYPES[e.type].color};font-size:11.5px">${EVENT_TYPES[e.type].label}</span></button>`).join("");
  $$("#timeline .ev").forEach((b) => b.addEventListener("click", () => { evIdx = +b.dataset.i; renderEvents(); }));
  const list = syms((s) => s.group !== "bench" && s.group !== "fx");
  let ci = 0;
  $("#evChecks").innerHTML = list.map((s) => `<label class="${evSel.has(s.symbol) ? "on" : ""}"><input type="checkbox" value="${s.symbol}" ${evSel.has(s.symbol) ? "checked" : ""}><span class="sw" style="background:${COLORS[ci++ % COLORS.length]}"></span>${esc(s.zh)}</label>`).join("");
  drawEvent();
  renderEvSummary();
}
function drawEvent() {
  const e = EVENTS[evIdx];
  $("#evTitle").innerHTML = `<span>${esc(e.title)}</span><small>${e.date} · ${EVENT_TYPES[e.type].label}</small>`;
  $("#evDesc").textContent = e.desc;
  $("#winVal").textContent = evWin;
  const list = syms((s) => s.group !== "bench" && s.group !== "fx");
  const colorOf = {}; list.forEach((s, i) => (colorOf[s.symbol] = COLORS[i % COLORS.length]));
  const labels = []; for (let t = -5; t <= evWin; t++) labels.push("t" + (t >= 0 ? "+" : "") + t);
  const datasets = [];
  const rows = [];
  for (const s of list) {
    const raw = eventPath(s, e.date, evWin), ab = abnormalPath(s, e.date, evWin);
    if (raw) rows.push({ s, raw: raw.path.at(-1), ab: ab ? ab.path.at(-1) : null });
    if (!evSel.has(s.symbol)) continue;
    const p = evMode === "raw" ? raw : ab;
    if (!p) continue;
    datasets.push({ label: `${s.zh}`, data: p.path.map((v) => +v.toFixed(2)), borderColor: colorOf[s.symbol], backgroundColor: colorOf[s.symbol], borderWidth: 1.8, pointRadius: 0, tension: 0.15 });
  }
  if (evMode === "raw") {
    ["^GSPC", "^TWII"].forEach((b) => {
      const p = eventPath(S.market.symbols[b], e.date, evWin);
      if (p) datasets.push({ label: S.market.symbols[b].zh, data: p.path.map((v) => +v.toFixed(2)), borderColor: "#6d7f77", borderDash: [5, 4], borderWidth: 1.4, pointRadius: 0 });
    });
  }
  makeChart("evChart", {
    type: "line", data: { labels, datasets },
    options: {
      maintainAspectRatio: false, interaction: { mode: "index", intersect: false }, animation: { duration: 300 },
      plugins: { legend: { position: "bottom" }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmtPct(c.parsed.y, 2)}` } } },
      scales: {
        y: { ticks: { callback: (v) => v + "%" }, grid: { color: (c) => (c.tick.value === 0 ? "#3a6455" : "#15241e") } },
        x: { grid: { color: (c) => (c.index === 4 ? "rgba(255,59,92,.6)" : "#15241e") } },
      },
    },
  });
  rows.sort((a, b) => (b.ab ?? -1e9) - (a.ab ?? -1e9));
  $("#evTable").innerHTML = `<thead><tr><th>標的</th><th>t+${evWin} 累積</th><th>超額報酬</th></tr></thead><tbody>` +
    rows.map((r) => `<tr class="click" data-scan="${r.s.symbol}"><td class="nm">${esc(r.s.zh)}<small>${code(r.s.symbol)}</small></td><td class="${cls(r.raw)}">${fmtPct(r.raw, 1)}</td><td class="${cls(r.ab)}">${fmtPct(r.ab, 1)}</td></tr>`).join("") +
    (rows.length ? "" : `<tr><td colspan="3" class="muted">此事件時這些股票多半還沒上市或資料不足</td></tr>`) + "</tbody>";
}
function renderEvSummary() {
  const groups = [
    { label: "美股資安個股平均", f: (s) => s.market === "US" && isStock(s) },
    { label: "台股資安個股平均", f: (s) => s.market === "TW" && isStock(s) },
    { label: "CIBR", f: (s) => s.symbol === "CIBR" },
    { label: "00875", f: (s) => s.symbol === "00875.TW" },
  ];
  const evRes = EVENTS.map((e) => groups.map((g) => {
    const v = syms(g.f).map((s) => abnormalPath(s, e.date, evWin)).filter(Boolean).map((p) => p.path.at(-1));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  }));
  let html = `<thead><tr><th>事件</th>${groups.map((g) => `<th>${g.label.replace("個股平均", "")}</th>`).join("")}</tr></thead><tbody>`;
  EVENTS.forEach((e, i) => {
    html += `<tr class="click" data-ev="${i}"><td class="nm" style="color:${EVENT_TYPES[e.type].color}">${esc(e.title.slice(0, 12))}${e.title.length > 12 ? "…" : ""}</td>${evRes[i].map((v) => `<td class="${cls(v)}">${fmtPct(v, 1)}</td>`).join("")}</tr>`;
  });
  const attackIdx = EVENTS.map((e, i) => (e.type === "attack" || e.type === "geo" ? i : -1)).filter((i) => i >= 0);
  const avg = groups.map((_, gi) => { const v = attackIdx.map((i) => evRes[i][gi]).filter(isNum); return v.length ? { m: v.reduce((a, b) => a + b, 0) / v.length, pos: v.filter((x) => x > 0).length, n: v.length } : null; });
  html += `<tr class="grp"><td>攻擊+地緣 平均</td>${avg.map((a) => `<td class="${a ? cls(a.m) : ""}">${a ? fmtPct(a.m, 1) : "—"}</td>`).join("")}</tr></tbody>`;
  $("#evSummary").innerHTML = html;
  $$("#evSummary tr[data-ev]").forEach((tr) => tr.addEventListener("click", () => { evIdx = +tr.dataset.ev; renderEvents(); }));
  const us = avg[0], tw = avg[1];
  const say = (a, name) => (a ? `${name}在 ${a.n} 次攻擊／地緣事件後 ${evWin} 天，平均超額報酬 ${fmtPct(a.m, 1)}，其中 ${a.pos} 次為正。` : "");
  $("#evInsight").innerHTML = `📊 ${say(us, "美股資安股")}${say(tw, "台股資安股")}<br>注意：樣本只有幾次事件，而且同一時間還有利率、財報等其他因素，結果只能當作「觀察」，不能當成因果證明。`;
}

// ---------- 05 Rule of 40 ----------
const r40Show = new Set(["TW", "US"]);
function renderRule40() {
  $("#r40Checks").innerHTML = [["US", "<span class=\"mk us\">US</span> 美股", "#38e1ff"], ["TW", "<span class=\"mk tw\">TW</span> 台股", "#00ff9c"]].map(([k, l, c]) => `<label class="on"><input type="checkbox" value="${k}" checked><span class="sw" style="background:${c}"></span>${l}</label>`).join("");
  drawRule40();
  const calc = () => {
    const g = +$("#gSlider").value, m = +$("#mSlider").value, sc = g + m;
    $("#gVal").textContent = g; $("#mVal").textContent = m;
    const verdict = sc >= 40 ? ["pass", "✅ 健康：成長與獲利的平衡很好"] : sc >= 25 ? ["flat", "⚠ 普通：還可以，但要看趨勢"] : ["fail", "⛔ 偏弱：成長不夠快、也不夠賺錢"];
    const peers = valRows().filter((r) => isNum(r.r40)).sort((a, b) => b.r40 - a.r40);
    const near = peers.reduce((best, r) => (!best || Math.abs(r.r40 - sc) < Math.abs(best.r40 - sc) ? r : best), null);
    $("#r40Out").innerHTML = `${g} + ${m} = <span class="score ${verdict[0]}">${sc}</span><br>${verdict[1]}${near ? `<br><span class="muted">最接近的公司：${esc(near.zh)} (${near.r40.toFixed(1)})</span>` : ""}`;
  };
  $("#gSlider").addEventListener("input", calc); $("#mSlider").addEventListener("input", calc); calc();
}
function drawRule40() {
  const rows = valRows().filter((r) => isNum(r.g) && isNum(r.fcf) && r40Show.has(r.market));
  const toPt = (r) => ({ x: +r.g.toFixed(1), y: +r.fcf.toFixed(1), r: Math.max(4, Math.min(28, Math.sqrt(r.cap || 1) / 2.2)), name: r.zh, sym: r.sym, score: r.r40 });
  const ds = (mk, color) => ({ label: mk === "US" ? "美股" : "台股", data: rows.filter((r) => r.market === mk).map(toPt), backgroundColor: color + "55", borderColor: color, borderWidth: 1.5 });
  const xs = rows.map((r) => r.g), ys = rows.map((r) => r.fcf);
  const xmin = Math.min(-10, ...xs) - 5, xmax = Math.max(60, ...xs) + 5;
  makeChart("r40Chart", {
    type: "bubble",
    data: {
      datasets: [ds("US", "#38e1ff"), ds("TW", "#00ff9c"),
        { type: "line", label: "Rule of 40 線", data: [{ x: xmin, y: 40 - xmin }, { x: xmax, y: 40 - xmax }], borderColor: "#ffb020", borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0 }],
    },
    options: {
      maintainAspectRatio: false,
      onClick: (_, els) => { const el = els[0]; if (el && el.datasetIndex < 2) { const p = S.charts.r40Chart.data.datasets[el.datasetIndex].data[el.index]; openScan(p.sym); } },
      plugins: {
        legend: { position: "bottom" },
        tooltip: { callbacks: { label: (c) => (c.raw.name ? `${c.raw.name}: 成長 ${c.raw.x}% + FCF ${c.raw.y}% = ${c.raw.score.toFixed(1)}` : "x + y = 40") } },
      },
      scales: {
        x: { min: xmin, max: xmax, title: { display: true, text: "營收成長率 %" } },
        y: { min: Math.min(-20, ...ys) - 5, max: Math.max(50, ...ys) + 5, title: { display: true, text: "自由現金流利潤率 %" } },
      },
    },
  });
  const rank = valRows().filter((r) => isNum(r.r40)).sort((a, b) => b.r40 - a.r40);
  const max = Math.max(...rank.map((r) => Math.abs(r.r40)), 40);
  $("#r40Rank").innerHTML = rank.map((r, i) => `<div class="rank" data-scan="${r.sym}" style="cursor:pointer"><span class="r">${i + 1}</span><span>${r.market === "TW" ? "<span class=\"mk tw\">TW</span>" : "<span class=\"mk us\">US</span>"} ${esc(r.zh)}</span><span class="v ${r.r40 >= 40 ? "pass" : r.r40 < 0 ? "fail" : ""}">${r.r40.toFixed(1)}</span>
    <span class="track"><i style="width:${(Math.max(0, r.r40) / max) * 100}%;background:${r.r40 >= 40 ? "var(--green)" : "#3b5a4e"}"></i></span></div>`).join("");
}

// ---------- 06 政策 / 季節性 ----------
function renderPolicy() {
  $("#policy").innerHTML = POLICY.map((p) => `<div class="pol"><div class="y">${p.y}</div><h4>${esc(p.t)}</h4><p>${esc(p.d)}</p></div>`).join("");
}
function monthlyReturns(s) {
  const h = s.hist, lastOf = new Map();
  h.d.forEach((d, i) => lastOf.set(d.slice(0, 7), h.c[i]));
  const keys = [...lastOf.keys()].sort();
  const res = {};
  for (let i = 1; i < keys.length; i++) res[keys[i]] = (lastOf.get(keys[i]) / lastOf.get(keys[i - 1]) - 1) * 100;
  return res;
}
function renderSeason() {
  const list = syms((s) => s.group !== "fx");
  const sel = $("#seasonSel");
  sel.innerHTML = list.map((s) => `<option value="${s.symbol}" ${s.symbol === "6690.TWO" ? "selected" : ""}>${esc(s.zh)} ${code(s.symbol)}</option>`).join("");
  sel.addEventListener("change", drawSeason);
  drawSeason();
}
function heatColor(v) {
  if (!isNum(v)) return "transparent";
  const a = Math.min(1, Math.abs(v) / 15);
  return v >= 0 ? `rgba(255,77,106,${0.12 + a * 0.75})` : `rgba(34,211,138,${0.12 + a * 0.7})`;
}
function drawSeason() {
  const s = S.market.symbols[$("#seasonSel").value];
  const mr = monthlyReturns(s);
  const curMonth = s.hist.d.at(-1).slice(0, 7);
  const years = [...new Set(Object.keys(mr).map((k) => k.slice(0, 4)))].sort();
  const months = [...Array(12)].map((_, i) => String(i + 1).padStart(2, "0"));
  let html = `<thead><tr><th>年份</th>${months.map((m) => `<th>${+m}月</th>`).join("")}</tr></thead><tbody>`;
  const sums = months.map(() => []);
  for (const y of years) {
    html += `<tr><td class="yr">${y}</td>${months.map((m, i) => {
      const k = `${y}-${m}`, v = mr[k];
      if (isNum(v) && k !== curMonth) sums[i].push(v);
      return `<td style="background:${heatColor(v)}" title="${k}">${isNum(v) ? v.toFixed(1) + (k === curMonth ? "*" : "") : ""}</td>`;
    }).join("")}</tr>`;
  }
  const avg = sums.map((a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null));
  const win = sums.map((a) => (a.length ? (a.filter((x) => x > 0).length / a.length) * 100 : null));
  html += `<tr class="avg"><td class="yr">平均</td>${avg.map((v) => `<td style="background:${heatColor(v * 2)}">${isNum(v) ? v.toFixed(1) : ""}</td>`).join("")}</tr>`;
  html += `<tr><td class="yr">上漲機率</td>${win.map((v) => `<td>${isNum(v) ? v.toFixed(0) + "%" : ""}</td>`).join("")}</tr></tbody>`;
  $("#heat").innerHTML = html;
  makeChart("seasonChart", {
    type: "bar",
    data: { labels: months.map((m) => +m + "月"), datasets: [{ label: "平均月報酬 %", data: avg.map((v) => (isNum(v) ? +v.toFixed(2) : null)), backgroundColor: avg.map((v) => (v >= 0 ? "rgba(255,77,106,.7)" : "rgba(34,211,138,.7)")) }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: (v) => v + "%" } } } },
  });
  const q = (ms) => { const v = ms.map((i) => avg[i]).filter(isNum); return v.reduce((a, b) => a + b, 0) / (v.length || 1); };
  const h1 = q([0, 1, 2, 3, 4, 5]), h2 = q([6, 7, 8, 9, 10, 11]);
  const best = avg.indexOf(Math.max(...avg.filter(isNum)));
  $("#seasonNote").innerHTML = `${esc(s.zh)}：上半年平均月報酬 ${fmtPct(h1, 2)}、下半年 ${fmtPct(h2, 2)}；歷史上表現最好的月份是 <b>${best + 1} 月</b>。樣本只有 ${years.length} 年，月份效應可能只是巧合。「*」為本月尚未結束。台灣習慣紅色代表上漲、綠色代表下跌。`;
}

// ---------- 07 實驗室 ----------
const QZ = { i: 0, score: 0, answered: false };
function renderQuiz() {
  const q = QUIZ[QZ.i];
  if (!q) {
    const lvl = QZ.score === QUIZ.length ? "🏆 資安長等級" : QZ.score >= QUIZ.length - 2 ? "🛡 合格的資安意識" : "🎣 你可能已經被釣走了…";
    $("#quiz").innerHTML = `<div class="panel" style="grid-column:1/-1;text-align:center"><h3 style="justify-content:center">測驗結束：${QZ.score} / ${QUIZ.length}</h3><p>${lvl}</p>
      <p class="small muted">Verizon DBIR 等報告長年指出「人」是最常見的入侵入口，所以資安意識訓練、郵件防護、多因素驗證都是穩定的資安生意。</p>
      <button class="btn" id="qzAgain">&gt; 再玩一次</button></div>`;
    $("#qzAgain").onclick = () => { QZ.i = 0; QZ.score = 0; QZ.answered = false; renderQuiz(); };
    return;
  }
  $("#quiz").innerHTML = `
    <div class="mail"><div class="mail-head"><div><b>寄件者：</b>${esc(q.from)}</div><div><b>主旨：</b>${esc(q.subject)}</div></div><div class="mail-body">${esc(q.body)}</div></div>
    <div class="quiz-side">
      <div class="quiz-meta"><span>第 ${QZ.i + 1} / ${QUIZ.length} 封</span><span>得分 ${QZ.score}</span></div>
      <div class="quiz-btns"><button class="b-phish" data-a="1">🎣 是釣魚</button><button class="b-safe" data-a="0">✅ 是安全的</button></div>
      <div class="quiz-res" id="qzRes"></div>
    </div>`;
  $$(".quiz-btns button").forEach((b) => b.addEventListener("click", () => {
    if (QZ.answered) return;
    QZ.answered = true;
    const right = (b.dataset.a === "1") === q.phish;
    if (right) QZ.score++;
    $$(".quiz-btns button").forEach((x) => (x.disabled = true));
    $("#qzRes").innerHTML = `<p class="${right ? "ok" : "ng"}">${right ? "答對了！" : "答錯了！"}這封${q.phish ? "是釣魚郵件" : "是正常郵件"}。</p><p>${esc(q.why)}</p>
      ${q.who.length ? `<p class="small">🛡 防護方式：${esc(q.defense)}<br>相關公司：${q.who.map((w) => `<a href="#" data-scan="${w}">${esc(S.market.symbols[w]?.zh || w)}</a>`).join("、")}</p>` : ""}
      <button class="btn" id="qzNext">&gt; 下一封</button>`;
    $("#qzNext").onclick = () => { QZ.i++; QZ.answered = false; renderQuiz(); };
  }));
}
function renderGlossary() {
  $("#gloss").innerHTML = GLOSSARY.map((g) => `<div class="g-card"><h4>${esc(g.term)}</h4><p>${esc(g.plain)}</p><div class="who">${g.who.map((w) => `<button data-scan="${w}">${esc(S.market.symbols[w]?.zh || w)}</button>`).join("")}</div></div>`).join("");
}

// ---------- 08 新聞 ----------
let newsF = "all";
function stripSrc(title, src) { return src && title.endsWith(" - " + src) ? title.slice(0, -(src.length + 3)) : title; }
function renderNews() {
  const tagName = { tw: "台股資安", us: "美股資安", threat: "攻擊事件" };
  const list = S.news.filter((n) => newsF === "all" || n.tag === newsF);
  $("#newsList").innerHTML = list.map((n) => {
    const d = new Date(n.date);
    return `<li><a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(stripSrc(n.title, n.source))}</a>
      <div class="meta"><span class="t-${n.tag}">[${tagName[n.tag]}]</span> ${esc(n.source)} · ${isNaN(d) ? "" : d.toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</div></li>`;
  }).join("") || '<li class="muted">暫無新聞</li>';
}

// ---------- 09 文獻 ----------
let litF = "all";
function apa(l) { return `${l.authors} (${l.year}). ${l.title}. ${l.venue}`; }
function litLink(l) {
  if (l.cat === "policy") return "https://law.moj.gov.tw/Law/LawSearchResult.aspx?ty=ONEBAR&kw=" + encodeURIComponent(l.title);
  if (l.cat === "industry") return "https://www.google.com/search?q=" + encodeURIComponent(l.title + " " + l.authors);
  return "https://scholar.google.com/scholar?q=" + encodeURIComponent(`"${l.title}"`);
}
function renderLit() {
  const cats = { all: "全部", ...LIT_CATS };
  $("#litFilter").innerHTML = Object.entries(cats).map(([k, v]) => `<button data-f="${k}" class="${k === litF ? "on" : ""}">${v} ${k === "all" ? LITERATURE.length : LITERATURE.filter((l) => l.cat === k).length}</button>`).join("");
  $$("#litFilter button").forEach((b) => b.addEventListener("click", () => { litF = b.dataset.f; renderLit(); }));
  $("#lit").innerHTML = LITERATURE.filter((l) => litF === "all" || l.cat === litF).map((l, i) => `
    <article class="lit-card"><span class="cat">[${LIT_CATS[l.cat]}] ${l.year}</span><h4>${esc(l.title)}</h4><div class="au">${esc(l.authors)} · <i>${esc(l.venue)}</i></div>
      <ul>${l.core.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
      <div class="sup">🔗 支撐本站：${esc(l.support)}</div>
      <div class="acts"><a class="btn" href="${litLink(l)}" target="_blank" rel="noopener">查詢原文</a><button class="btn" data-apa="${esc(apa(l))}">複製 APA 引文</button></div>
    </article>`).join("");
  $$("#lit [data-apa]").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.apa); b.textContent = "已複製 ✓"; }
    catch {
      // GAS 網頁在 iframe 裡，剪貼簿 API 可能被擋，改用舊方法
      const ta = document.createElement("textarea");
      ta.value = b.dataset.apa; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      b.textContent = document.execCommand("copy") ? "已複製 ✓" : "複製失敗";
      ta.remove();
    }
    setTimeout(() => (b.textContent = "複製 APA 引文"), 1500);
  }));
}

// ---------- 導覽 / 事件委派 ----------
const TABS = ["boot", "quotes", "compare", "events", "hedge", "rule40", "policy", "lab", "news", "refs"];
function go(tab) {
  if (!TABS.includes(tab)) return false;
  S.tab = tab;
  $$(".tab").forEach((t) => t.classList.toggle("active", t.id === "tab-" + tab));
  $$("#nav button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  try { if (location.hash !== "#" + tab) history.replaceState(null, "", "#" + tab); } catch (e) { /* GAS iframe 內可能不允許 */ }
  Object.values(S.charts).forEach((c) => c && c.resize());
  return true;
}
function setupNav() {
  $$("#nav button").forEach((b) => b.addEventListener("click", () => { go(b.dataset.tab); window.scrollTo({ top: 0, behavior: "smooth" }); }));
  document.addEventListener("click", (e) => {
    const g = e.target.closest("[data-go]");
    if (g) { e.preventDefault(); go(g.dataset.go); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    const sc = e.target.closest("[data-scan]");
    if (sc) { e.preventDefault(); openScan(sc.dataset.scan); }
  });
  $("#mClose").addEventListener("click", closeModal);
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  $$("#quoteFilter button").forEach((b) => b.addEventListener("click", () => {
    quoteFilter = b.dataset.f; $$("#quoteFilter button").forEach((x) => x.classList.toggle("on", x === b)); renderQuoteTable();
  }));
  $$("#perfRange button").forEach((b) => b.addEventListener("click", () => {
    perfYears = +b.dataset.r; $$("#perfRange button").forEach((x) => x.classList.toggle("on", x === b)); drawPerf();
  }));
  $("#perfChecks").addEventListener("change", (e) => {
    const v = e.target.value; e.target.checked ? perfSel.add(v) : perfSel.delete(v);
    e.target.parentElement.classList.toggle("on", e.target.checked); drawPerf();
  });
  $("#evChecks").addEventListener("change", (e) => {
    const v = e.target.value; e.target.checked ? evSel.add(v) : evSel.delete(v);
    e.target.parentElement.classList.toggle("on", e.target.checked); drawEvent();
  });
  $("#winSlider").addEventListener("input", (e) => { evWin = +e.target.value; drawEvent(); renderEvSummary(); renderSummaries(); });
  $$("#evMode button").forEach((b) => b.addEventListener("click", () => {
    evMode = b.dataset.m; $$("#evMode button").forEach((x) => x.classList.toggle("on", x === b)); drawEvent();
  }));
  $("#r40Checks").addEventListener("change", (e) => {
    const v = e.target.value; e.target.checked ? r40Show.add(v) : r40Show.delete(v);
    e.target.parentElement.classList.toggle("on", e.target.checked); drawRule40();
  });
  $$("#newsFilter button").forEach((b) => b.addEventListener("click", () => {
    newsF = b.dataset.f; $$("#newsFilter button").forEach((x) => x.classList.toggle("on", x === b)); renderNews();
  }));
  window.addEventListener("hashchange", () => go(location.hash.slice(1)));
  if (location.hash) go(location.hash.slice(1));
}

// ---------- 指令列 ----------
function findSym(q) {
  q = q.trim().toLowerCase(); if (!q) return null;
  const all = Object.values(S.market.symbols);
  return (all.find((s) => s.symbol.toLowerCase() === q || code(s.symbol).toLowerCase() === q) ||
    all.find((s) => s.zh.toLowerCase().includes(q) || (s.name || "").toLowerCase().includes(q)))?.symbol;
}
function setupCmd() {
  const out = $("#cmdOut");
  const print = (t) => { out.hidden = false; out.innerHTML = t; };
  const tabNames = { boot: "總覽", quotes: "即時行情", compare: "台美對照", events: "駭客事件研究", hedge: "避險屬性", rule40: "Rule of 40", policy: "政策・季節性", lab: "資安實驗室", news: "情資新聞", refs: "文獻回顧" };
  const cmds = {
    help: () => print(`可用指令：
  <b>ls</b>                 列出所有分頁
  <b>cd</b> &lt;分頁&gt;          切換分頁，例如 cd events
  <b>scan</b> &lt;代號/名稱&gt;    查看個股，例如 scan CRWD、scan 安碁
  <b>top</b>                今日漲幅前 5 名
  <b>r40</b>                Rule of 40 前 5 名
  <b>whoami</b>             關於本站
  <b>clear</b>              清除畫面`),
    ls: () => print(TABS.map((t, i) => `drwxr-xr-x  ${String(i + 1).padStart(2, "0")}  <a href="#${t}" data-go="${t}">${t}/</a>  ${tabNames[t]}`).join("\n")),
    cd: (a) => (go(a) ? print(`→ 已切換到 /${a}`) : print(`cd: ${esc(a)}: 找不到分頁。輸入 ls 看看有哪些。`)),
    scan: (a) => { const s = findSym(a); s ? (openScan(s), print(`[scan] ${esc(s)} … 完成`)) : print(`scan: 找不到「${esc(a)}」`); },
    top: () => print(syms(isStock).filter((s) => isNum(s.pct)).sort((a, b) => b.pct - a.pct).slice(0, 5).map((s, i) => `${i + 1}. ${esc(s.zh).padEnd(12)} <span class="${cls(s.pct)}">${fmtPct(s.pct)}</span>`).join("\n")),
    r40: () => print(valRows().filter((r) => isNum(r.r40)).sort((a, b) => b.r40 - a.r40).slice(0, 5).map((r, i) => `${i + 1}. ${esc(r.zh).padEnd(12)} ${r.r40.toFixed(1)}`).join("\n")),
    whoami: () => print("CYBER//SOC：用資料看懂台美資安股的課堂專題網站。\n資料：Yahoo Finance、Google News。非投資建議。"),
    clear: () => { out.hidden = true; out.innerHTML = ""; },
    sudo: () => print('<span class="down">權限不足：這個事件會被回報給 SOC 😏</span>'),
  };
  $("#cmdForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const raw = $("#cmdInput").value.trim(); if (!raw) return;
    const [c, ...rest] = raw.split(/\s+/); const arg = rest.join(" ");
    const fn = cmds[c.toLowerCase()];
    if (fn) fn(arg);
    else if (findSym(raw)) cmds.scan(raw);
    else print(`${esc(c)}: command not found。輸入 help 看指令。`);
    $("#cmdInput").value = "";
  });
}

init();
