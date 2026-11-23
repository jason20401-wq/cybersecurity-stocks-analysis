"""
抓取資安股行情、歷史股價、基本面與新聞，輸出成 data/*.json 給網站使用。
本機執行： pip install yfinance   然後   python scripts/fetch_data.py
GitHub Actions 也會定時執行這支程式（見 .github/workflows/update-data.yml）。
"""
import json
import math
import os
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta

import yfinance as yf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
HIST_START = "2019-06-01"
TPE = timezone(timedelta(hours=8))

# group: tw-service 資安服務 / tw-si 系統整合 / tw-dist 代理經銷 / us-platform / us-cloud / etf / bench
SYMBOLS = [
    # ---- 台股 ----
    ("7765.TW", "中華資安", "TW", "tw-service"),
    ("6690.TWO", "安碁資訊", "TW", "tw-service"),
    ("6214.TW", "精誠", "TW", "tw-si"),
    ("2480.TW", "敦陽科", "TW", "tw-si"),
    ("6163.TWO", "華電網", "TW", "tw-si"),
    ("6865.TWO", "偉康", "TW", "tw-si"),
    ("3029.TW", "零壹", "TW", "tw-dist"),
    ("6112.TW", "邁達特", "TW", "tw-dist"),
    ("00875.TW", "國泰網路資安", "TW", "etf"),
    # ---- 美股 ----
    ("CRWD", "CrowdStrike", "US", "us-cloud"),
    ("PANW", "Palo Alto", "US", "us-platform"),
    ("FTNT", "Fortinet", "US", "us-platform"),
    ("CHKP", "Check Point", "US", "us-platform"),
    ("ZS", "Zscaler", "US", "us-cloud"),
    ("NET", "Cloudflare", "US", "us-cloud"),
    ("OKTA", "Okta", "US", "us-cloud"),
    ("S", "SentinelOne", "US", "us-cloud"),
    ("CIBR", "First Trust 資安 ETF", "US", "etf"),
    ("HACK", "Amplify 資安 ETF", "US", "etf"),
    ("BUG", "Global X 資安 ETF", "US", "etf"),
    # ---- 大盤基準 ----
    ("^TWII", "台股加權指數", "TW", "bench"),
    ("0050.TW", "元大台灣50", "TW", "bench"),
    ("^GSPC", "S&P 500", "US", "bench"),
    ("QQQ", "Nasdaq 100 (QQQ)", "US", "bench"),
    # ---- 傳統避險資產（避險屬性比較用）----
    ("GLD", "黃金 ETF (GLD)", "US", "hedge"),
    ("TLT", "美國長債 ETF (TLT)", "US", "hedge"),
    # ---- 匯率（換算台股市值成美元用）----
    ("TWD=X", "美元兌台幣", "FX", "fx"),
]

FUND_KEYS = [
    "marketCap", "trailingPE", "forwardPE", "priceToSalesTrailing12Months",
    "priceToBook", "dividendYield", "revenueGrowth", "grossMargins",
    "operatingMargins", "profitMargins", "freeCashflow", "totalRevenue",
    "returnOnEquity", "beta", "fiftyTwoWeekHigh", "fiftyTwoWeekLow",
]


def clean(v):
    if v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    if math.isnan(f) or math.isinf(f):
        return None
    return f


def fetch_symbol(sym, zh, market, group, with_hist=True, with_fund=True):
    t = yf.Ticker(sym)
    out = {"symbol": sym, "zh": zh, "market": market, "group": group}

    # 近期報價（用 5 日資料算漲跌，比 fast_info 穩定）
    h5 = t.history(period="5d", interval="1d", auto_adjust=False)
    if len(h5) >= 1:
        last = clean(h5["Close"].iloc[-1])
        prev = clean(h5["Close"].iloc[-2]) if len(h5) >= 2 else None
        out["price"] = last
        out["prev"] = prev
        out["change"] = round(last - prev, 4) if last is not None and prev else None
        out["pct"] = round((last / prev - 1) * 100, 3) if last is not None and prev else None
        out["date"] = h5.index[-1].strftime("%Y-%m-%d")
        out["volume"] = clean(h5["Volume"].iloc[-1])
    try:
        fi = t.fast_info
        lp = clean(fi.get("lastPrice"))
        pc = clean(fi.get("previousClose"))
        if lp:
            out["price"] = lp
            if pc:
                out["prev"] = pc
                out["change"] = round(lp - pc, 4)
                out["pct"] = round((lp / pc - 1) * 100, 3)
        out["currency"] = fi.get("currency")
    except Exception:
        pass

    if with_hist:
        h = t.history(start=HIST_START, interval="1d", auto_adjust=True)
        out["hist"] = {
            "d": [i.strftime("%Y-%m-%d") for i in h.index],
            "c": [round(float(x), 3) if clean(x) is not None else None for x in h["Close"]],
        }

    if with_fund and group not in ("bench", "fx", "hedge"):
        try:
            info = t.info
            out["name"] = info.get("longName") or info.get("shortName")
            out["fund"] = {k: clean(info.get(k)) for k in FUND_KEYS}
        except Exception as e:
            print("  info failed:", sym, e, file=sys.stderr)
    return out


def fetch_news():
    feeds = [
        ("tw", "https://news.google.com/rss/search?q=" + urllib.parse.quote("資安 股票 OR 資安股 OR 資安概念股") + "&hl=zh-TW&gl=TW&ceid=TW:zh-Hant"),
        ("us", "https://news.google.com/rss/search?q=" + urllib.parse.quote("cybersecurity stocks") + "&hl=en-US&gl=US&ceid=US:en"),
        ("threat", "https://news.google.com/rss/search?q=" + urllib.parse.quote("駭客攻擊 OR 勒索軟體 OR 資料外洩") + "&hl=zh-TW&gl=TW&ceid=TW:zh-Hant"),
    ]
    items = []
    for tag, url in feeds:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            xml = urllib.request.urlopen(req, timeout=20).read()
            root = ET.fromstring(xml)
            for it in root.iter("item"):
                src = it.find("source")
                items.append({
                    "tag": tag,
                    "title": (it.findtext("title") or "").strip(),
                    "link": it.findtext("link"),
                    "date": it.findtext("pubDate"),
                    "source": src.text if src is not None else "",
                })
        except Exception as e:
            print("  news failed:", tag, e, file=sys.stderr)

    def ts(x):
        try:
            return datetime.strptime(x["date"], "%a, %d %b %Y %H:%M:%S %Z").timestamp()
        except Exception:
            return 0

    items.sort(key=ts, reverse=True)
    per_tag = {}
    result = []
    for it in items:
        per_tag[it["tag"]] = per_tag.get(it["tag"], 0) + 1
        if per_tag[it["tag"]] <= 25:
            result.append(it)
    return result


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "full"  # full | quotes
    os.makedirs(DATA, exist_ok=True)
    now = datetime.now(TPE).strftime("%Y-%m-%d %H:%M")

    market_path = os.path.join(DATA, "market.json")
    old = {}
    if mode == "quotes" and os.path.exists(market_path):
        with open(market_path, encoding="utf-8") as f:
            old = json.load(f).get("symbols", {})

    symbols = {}
    for sym, zh, market, group in SYMBOLS:
        print("fetch", sym)
        try:
            if mode == "quotes" and sym in old:
                d = fetch_symbol(sym, zh, market, group, with_hist=False, with_fund=False)
                merged = dict(old[sym])
                merged.update(d)
                symbols[sym] = merged
            else:
                symbols[sym] = fetch_symbol(sym, zh, market, group)
        except Exception as e:
            print("  failed:", sym, e, file=sys.stderr)
            if sym in old:
                symbols[sym] = old[sym]

    with open(market_path, "w", encoding="utf-8") as f:
        json.dump({"updated": now, "symbols": symbols}, f, ensure_ascii=False, separators=(",", ":"))

    # 小檔：只有報價，讓網頁每分鐘輪詢也不吃流量
    quotes = {s: {k: v.get(k) for k in ("zh", "market", "group", "price", "change", "pct", "date", "currency")}
              for s, v in symbols.items()}
    with open(os.path.join(DATA, "quotes.json"), "w", encoding="utf-8") as f:
        json.dump({"updated": now, "quotes": quotes}, f, ensure_ascii=False, separators=(",", ":"))

    news = fetch_news()
    # 某個新聞來源抓失敗時，保留上次該類別的新聞
    news_path = os.path.join(DATA, "news.json")
    if os.path.exists(news_path):
        with open(news_path, encoding="utf-8") as f:
            old_news = json.load(f).get("items", [])
        got = {n["tag"] for n in news}
        news += [n for n in old_news if n["tag"] not in got]
    if news:
        with open(os.path.join(DATA, "news.json"), "w", encoding="utf-8") as f:
            json.dump({"updated": now, "items": news}, f, ensure_ascii=False, separators=(",", ":"))
    print("done", now, len(symbols), "symbols,", len(news), "news")


if __name__ == "__main__":
    main()
