"""
把網站打包成 Google Apps Script 需要的格式，輸出到 gas/ 資料夾。
用法： python scripts/build_gas.py    然後在 gas/ 裡執行  clasp push
（gas/Code.gs 與 gas/appsscript.json 是手寫的，不會被覆蓋）
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAS = os.path.join(ROOT, "gas")


def read(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return f.read()


def write(name, text):
    with open(os.path.join(GAS, name), "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def main():
    os.makedirs(GAS, exist_ok=True)

    # CSS / JS 包成可 include 的 html
    write("style.html", "<style>\n" + read("css/style.css") + "\n</style>\n")
    for name in ("content", "analysis", "app"):
        write(name + ".html", "<script>\n" + read(f"js/{name}.js") + "\n</script>\n")

    # index.html：把外部 css/js 換成 include
    html = read("index.html")
    html = html.replace('<link rel="stylesheet" href="css/style.css">', "<?!= include('style'); ?>")
    for name in ("content", "analysis", "app"):
        html = html.replace(f'<script src="js/{name}.js"></script>', f"<?!= include('{name}'); ?>")
    assert "css/style.css" not in html and 'src="js/' not in html, "index.html 替換失敗"
    # GAS 會自己加 viewport 與 title
    html = re.sub(r'\s*<meta name="viewport"[^>]*>', "", html)
    write("index.html", html)

    # 基本面快照
    market = json.loads(read("data/market.json"))
    fund = {s: {"name": v.get("name"), "fund": v.get("fund")} for s, v in market["symbols"].items() if v.get("fund")}
    write("Fund.gs",
          "// 自動產生：基本面快照（python scripts/build_gas.py）\n"
          f"var FUND_DATE = {json.dumps(market['updated'][:10])};\n"
          f"var FUND = {json.dumps(fund, ensure_ascii=False, indent=1)};\n")
    print("built gas/:", sorted(os.listdir(GAS)))


if __name__ == "__main__":
    main()
