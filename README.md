# CYBER//SOC 資安股監控中心

台美資安股分析網站：驅動因子、即時行情、駭客事件研究、Rule of 40、政策與季節性、釣魚郵件測驗、文獻回顧。

## 檔案結構

| 路徑 | 內容 |
|---|---|
| `index.html` | 網頁本體 |
| `css/style.css` | 終端機風格樣式 |
| `js/content.js` | **文字內容**（驅動因子、事件、名詞、測驗、文獻），改內容改這裡 |
| `js/app.js` | 圖表與互動程式 |
| `data/*.json` | 股價、基本面、新聞（由程式自動產生） |
| `scripts/fetch_data.py` | 抓資料的 Python 程式 |
| `.github/workflows/update-data.yml` | GitHub Actions：交易時段每 15 分鐘自動更新報價 |

## 本機預覽

網頁要讀 `data/*.json`，所以不能直接雙擊 html，要開一個小伺服器：

```
python -m http.server 8000
```

然後開 http://localhost:8000

## 手動更新資料

```
pip install yfinance
python scripts/fetch_data.py          # 完整更新（含歷史股價）
python scripts/fetch_data.py quotes   # 只更新報價
```

## 發佈到 GitHub Pages

1. 在 GitHub 建一個新 repo，把整個資料夾推上去。
2. Settings → Pages → Source 選 `Deploy from a branch`，分支選 `main`、資料夾 `/ (root)`。
3. Settings → Actions → General → Workflow permissions 選 **Read and write permissions**（讓自動更新可以寫回資料）。
4. Actions 分頁手動跑一次 `Update market data` 確認正常。

> GitHub 排程在尖峰時段可能延遲幾分鐘到十幾分鐘，所以報價是「近即時」。

## 免責聲明

課堂專題研究用途，不構成任何投資建議。
