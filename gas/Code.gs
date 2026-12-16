/**
 * CYBER//SOC 資安股監控中心 — Google Apps Script 後端
 * 網頁按「更新資料」時，由這裡即時向 Yahoo Finance 抓報價與歷史股價、向 Google News 抓新聞。
 * 基本面（本益比、毛利率…）變動慢，使用 Fund.gs 裡的快照。
 */

var HIST_START = '2019-06-01';
var CACHE_SEC = 600; // 開網頁時 10 分鐘內共用快取；按「更新資料」會強制重抓

// [代號, 中文名, 市場, 類型]
var SYMBOLS = [
  ['7765.TW', '中華資安', 'TW', 'tw-service'],
  ['6690.TWO', '安碁資訊', 'TW', 'tw-service'],
  ['6214.TW', '精誠', 'TW', 'tw-si'],
  ['2480.TW', '敦陽科', 'TW', 'tw-si'],
  ['6163.TWO', '華電網', 'TW', 'tw-si'],
  ['6865.TWO', '偉康', 'TW', 'tw-si'],
  ['3029.TW', '零壹', 'TW', 'tw-dist'],
  ['6112.TW', '邁達特', 'TW', 'tw-dist'],
  ['00875.TW', '國泰網路資安', 'TW', 'etf'],
  ['CRWD', 'CrowdStrike', 'US', 'us-cloud'],
  ['PANW', 'Palo Alto', 'US', 'us-platform'],
  ['FTNT', 'Fortinet', 'US', 'us-platform'],
  ['CHKP', 'Check Point', 'US', 'us-platform'],
  ['ZS', 'Zscaler', 'US', 'us-cloud'],
  ['NET', 'Cloudflare', 'US', 'us-cloud'],
  ['OKTA', 'Okta', 'US', 'us-cloud'],
  ['S', 'SentinelOne', 'US', 'us-cloud'],
  ['CIBR', 'First Trust 資安 ETF', 'US', 'etf'],
  ['HACK', 'Amplify 資安 ETF', 'US', 'etf'],
  ['BUG', 'Global X 資安 ETF', 'US', 'etf'],
  ['^TWII', '台股加權指數', 'TW', 'bench'],
  ['0050.TW', '元大台灣50', 'TW', 'bench'],
  ['^GSPC', 'S&P 500', 'US', 'bench'],
  ['QQQ', 'Nasdaq 100 (QQQ)', 'US', 'bench'],
  ['GLD', '黃金 ETF (GLD)', 'US', 'hedge'],
  ['TLT', '美國長債 ETF (TLT)', 'US', 'hedge'],
  ['TWD=X', '美元兌台幣', 'FX', 'fx']
];

function doGet() {
  return HtmlService.createTemplateFromFile('index')
    .evaluate()
    .setTitle('CYBER//SOC 資安股監控中心')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

function nowTaipei_() {
  return Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd HH:mm');
}

function chartUrl_(sym, host) {
  var p1 = Math.floor(new Date(HIST_START + 'T00:00:00Z').getTime() / 1000);
  var p2 = Math.floor(Date.now() / 1000) + 86400;
  return 'https://' + host + '/v8/finance/chart/' + encodeURIComponent(sym) +
    '?period1=' + p1 + '&period2=' + p2 + '&interval=1d&events=div%2Csplit';
}

function req_(url) {
  return { url: url, muteHttpExceptions: true, headers: { 'User-Agent': 'Mozilla/5.0' } };
}

function round_(v, d) {
  if (v === null || v === undefined || isNaN(v)) return null;
  var f = Math.pow(10, d);
  return Math.round(v * f) / f;
}

function parseChart_(json, def) {
  var r = json.chart.result[0];
  var meta = r.meta;
  var ts = r.timestamp || [];
  var q = r.indicators.quote[0] || {};
  var adj = (r.indicators.adjclose && r.indicators.adjclose[0].adjclose) || q.close || [];
  var off = meta.gmtoffset || 0;
  var d = [], c = [], raw = [];
  for (var i = 0; i < ts.length; i++) {
    if (adj[i] === null || adj[i] === undefined) continue;
    d.push(new Date((ts[i] + off) * 1000).toISOString().slice(0, 10));
    c.push(round_(adj[i], 3));
    raw.push(q.close ? q.close[i] : adj[i]);
  }
  var price = meta.regularMarketPrice;
  if (price === undefined || price === null) price = raw[raw.length - 1];
  var lastDate = meta.regularMarketTime ? new Date((meta.regularMarketTime + off) * 1000).toISOString().slice(0, 10) : d[d.length - 1];
  // 前一交易日收盤：最後一根 K 棒如果就是今天，取倒數第二根
  var prev = null;
  if (raw.length >= 2) prev = d[d.length - 1] === lastDate ? raw[raw.length - 2] : raw[raw.length - 1];
  var out = {
    symbol: def[0], zh: def[1], market: def[2], group: def[3],
    price: price, prev: prev,
    change: prev ? round_(price - prev, 4) : null,
    pct: prev ? round_((price / prev - 1) * 100, 3) : null,
    date: lastDate, currency: meta.currency,
    hist: { d: d, c: c }
  };
  if (typeof FUND !== 'undefined' && FUND[def[0]]) {
    out.name = FUND[def[0]].name;
    out.fund = FUND[def[0]].fund;
  }
  return out;
}

/** 前端呼叫：取得全部行情。force=true 時忽略快取（「更新資料」按鈕） */
function getMarket(force) {
  var cache = CacheService.getScriptCache();
  var symbols = {};
  var need = [];
  SYMBOLS.forEach(function (def) {
    var hit = force ? null : cache.get('sym:' + def[0]);
    if (hit) symbols[def[0]] = JSON.parse(hit);
    else need.push(def);
  });

  ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'].forEach(function (host) {
    if (!need.length) return;
    var resps = UrlFetchApp.fetchAll(need.map(function (def) { return req_(chartUrl_(def[0], host)); }));
    var still = [];
    resps.forEach(function (res, i) {
      var def = need[i];
      try {
        if (res.getResponseCode() !== 200) throw new Error('HTTP ' + res.getResponseCode());
        var o = parseChart_(JSON.parse(res.getContentText()), def);
        symbols[def[0]] = o;
        var s = JSON.stringify(o);
        if (s.length < 95000) cache.put('sym:' + def[0], s, CACHE_SEC);
        cache.put('last:' + def[0], s.length < 95000 ? s : '', 21600);
      } catch (e) {
        still.push(def);
      }
    });
    need = still;
  });

  // 還是失敗的：用最近一次成功的資料（最多 6 小時）
  var failed = [];
  need.forEach(function (def) {
    var last = cache.get('last:' + def[0]);
    if (last) symbols[def[0]] = JSON.parse(last);
    else failed.push(def[0]);
  });

  // 保持原本順序
  var ordered = {};
  SYMBOLS.forEach(function (def) { if (symbols[def[0]]) ordered[def[0]] = symbols[def[0]]; });
  return JSON.stringify({ updated: nowTaipei_(), symbols: ordered, failed: failed, fundDate: typeof FUND_DATE !== 'undefined' ? FUND_DATE : '' });
}

/** 前端呼叫：取得新聞 */
function getNews(force) {
  var cache = CacheService.getScriptCache();
  if (!force) {
    var hit = cache.get('news');
    if (hit) return hit;
  }
  var feeds = [
    ['tw', 'https://news.google.com/rss/search?q=' + encodeURIComponent('資安 股票 OR 資安股 OR 資安概念股') + '&hl=zh-TW&gl=TW&ceid=TW:zh-Hant'],
    ['us', 'https://news.google.com/rss/search?q=' + encodeURIComponent('cybersecurity stocks') + '&hl=en-US&gl=US&ceid=US:en'],
    ['threat', 'https://news.google.com/rss/search?q=' + encodeURIComponent('駭客攻擊 OR 勒索軟體 OR 資料外洩') + '&hl=zh-TW&gl=TW&ceid=TW:zh-Hant']
  ];
  var resps = UrlFetchApp.fetchAll(feeds.map(function (f) { return req_(f[1]); }));
  var items = [];
  resps.forEach(function (res, i) {
    try {
      var root = XmlService.parse(res.getContentText()).getRootElement();
      var list = root.getChild('channel').getChildren('item');
      list.slice(0, 25).forEach(function (it) {
        var src = it.getChild('source');
        items.push({
          tag: feeds[i][0],
          title: it.getChildText('title'),
          link: it.getChildText('link'),
          date: it.getChildText('pubDate'),
          source: src ? src.getText() : ''
        });
      });
    } catch (e) { /* 單一來源失敗就略過 */ }
  });
  items.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  var out = JSON.stringify({ updated: nowTaipei_(), items: items });
  if (out.length < 95000) cache.put('news', out, CACHE_SEC);
  return out;
}
