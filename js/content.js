// ============================================================
// 網站的靜態內容：驅動因子、公司介紹、事件、名詞、測驗、文獻
// 想改文字就改這個檔案
// ============================================================

const GROUPS = {
  "tw-service": { label: "資安服務型", desc: "SOC 監控、滲透測試、資安顧問，賣的是「人力 + 專業」", color: "#00ff9c" },
  "tw-si": { label: "系統整合型", desc: "幫企業 / 政府把各家設備軟體整合起來，資安是其中一塊", color: "#38e1ff" },
  "tw-dist": { label: "代理經銷型", desc: "代理國外資安大廠產品在台灣銷售，賺價差與服務費", color: "#ffb020" },
  "us-platform": { label: "網路防護平台", desc: "防火牆起家，往平台化、訂閱化轉型", color: "#c58cff" },
  "us-cloud": { label: "雲端原生 SaaS", desc: "純雲端訂閱制，看 ARR 成長與續約率", color: "#ff5ca8" },
  "etf": { label: "資安 ETF", desc: "一籃子資安股", color: "#9aa7b0" },
  "bench": { label: "大盤基準", desc: "比較用", color: "#5d6b73" },
};

const COMPANY_NOTES = {
  "7765.TW": "中華電信旗下資安子公司，2024 年上市。主力是 SOC 資安監控、滲透測試、資安顧問，客戶多為政府與關鍵基礎設施。",
  "6690.TWO": "宏碁集團旗下，台灣老牌 SOC 資安監控服務商，政府與金融業客戶比重高。",
  "6214.TW": "大型資訊服務與系統整合集團，資安是其中一個事業群（代理 + 整合 + 服務）。",
  "2480.TW": "老牌系統整合商，替企業與政府建置機房、網路與資安方案。",
  "6163.TWO": "系統整合與網路建置商，承接政府、電信與企業的網路與資安專案。",
  "6865.TWO": "資訊系統整合與服務商，規模較小，資料較少。",
  "3029.TW": "資訊與網通產品代理經銷商，代理多家國外資安與網通品牌。",
  "6112.TW": "IT 解決方案與代理經銷商，代理雲端、資安與企業軟硬體。",
  "00875.TW": "國泰投信發行的網路資安 ETF，成分股以美國資安大廠為主，用台幣就能買。",
  "CRWD": "端點防護 (EDR/XDR) 龍頭，雲端原生。2024/7 一次錯誤更新造成全球大當機，是經典事件案例。",
  "PANW": "全球市值最大的資安公司，防火牆起家，近年積極「平台化」並大舉併購。",
  "FTNT": "防火牆出貨量大廠，自研 ASIC 晶片，硬體 + 訂閱並行。",
  "CHKP": "以色列老牌防火牆廠，成長慢但獲利穩、毛利率極高，常被視為「價值型資安股」。",
  "ZS": "零信任 / SASE 雲端安全代表，所有流量經過它的雲端檢查。",
  "NET": "Cloudflare：CDN、DDoS 防護、零信任網路，市場給它很高的成長溢價。",
  "OKTA": "身分驗證與存取管理 (IAM) 龍頭，「登入」這件事的資安公司。",
  "S": "SentinelOne：AI 端點防護，CrowdStrike 的主要挑戰者，規模較小、尚未穩定獲利。",
  "CIBR": "First Trust 的 Nasdaq 資安 ETF，規模最大的資安 ETF 之一。",
  "HACK": "最早的資安 ETF 之一（Amplify）。",
  "BUG": "Global X 資安 ETF，費用率較低。",
};

// ---------- 驅動因子小卡 ----------
const DRIVERS = [
  {
    icon: "⚠", key: "breach", title: "駭客事件與新聞熱度",
    short: "大型攻擊一爆發，資安股常被當成「題材股」短線拉抬。",
    detail: "勒索軟體、供應鏈攻擊、大規模外洩上新聞時，市場會預期企業加碼資安預算。不過通常是短線脈衝，能不能延續要看後續有沒有真的接到訂單。本站「事件研究」分頁用真實股價驗證這件事。",
    tw: 4, us: 3, horizon: "短期", tab: "events",
  },
  {
    icon: "⚖", key: "policy", title: "政府法規與預算",
    short: "台股資安股的大客戶是政府、國營事業與金融業，法規就是訂單。",
    detail: "「資安即國安」政策、《資通安全管理法》(2019 施行)、數位發展部與資通安全署 (2022 成立) 都在擴大公部門與關鍵基礎設施的資安需求。金管會對金融業的資安要求也是穩定需求來源。",
    tw: 5, us: 2, horizon: "中長期", tab: "policy",
  },
  {
    icon: "🌏", key: "geo", title: "地緣政治",
    short: "台灣是網攻頻繁的地區，兩岸或國際情勢緊張時題材容易發酵。",
    detail: "2022 年俄烏戰爭、同年 8 月美國眾議院議長訪台期間台灣政府網站遭 DDoS，都讓「網路戰」成為市場話題。地緣風險越高，國防與關鍵基礎設施的資安預算越容易被推上去。",
    tw: 5, us: 3, horizon: "事件型", tab: "events",
  },
  {
    icon: "🤖", key: "ai", title: "AI 與雲端轉型",
    short: "企業上雲、導入 AI，攻擊面變大，資安需求跟著長大。",
    detail: "每多一個雲端服務、遠端員工、AI 模型，就多一個要保護的入口。美國雲端資安 (零信任、SASE、AI 安全) 是這波的最大受惠者，台股則透過代理與整合間接受惠。",
    tw: 3, us: 5, horizon: "長期", tab: "compare",
  },
  {
    icon: "🔁", key: "subs", title: "訂閱制與續約率",
    short: "美股資安是 SaaS 生意，看 ARR 成長與續約率，不太看本益比。",
    detail: "客戶每年續訂、而且越買越多 (淨續約率 >100%)，營收就像水庫一樣穩定累積。這也是為什麼美股資安股本益比可以上百倍：市場買的是未來的現金流。本站用 Rule of 40 來衡量。",
    tw: 2, us: 5, horizon: "長期", tab: "rule40",
  },
  {
    icon: "💵", key: "rate", title: "利率",
    short: "高估值成長股最怕升息，2022 年美國升息時資安股大幅修正。",
    detail: "成長股的價值大多來自遙遠未來的現金流，利率越高，折現回來越不值錢。所以 Fed 的利率決策對美股資安股影響很大；台股資安股本益比較低、殖利率較高，受利率影響相對小。",
    tw: 2, us: 5, horizon: "總經", tab: "compare",
  },
  {
    icon: "📅", key: "season", title: "年底結案季節性",
    short: "政府標案多在下半年驗收結案，台股資安股營收常有 Q4 旺季。",
    detail: "公部門預算按年度執行，很多專案集中在年底驗收認列營收，所以台股系統整合與資安服務商的營收常常「前低後高」。本站「季節性」分頁用歷史股價看股價是否也有月份效應。",
    tw: 4, us: 1, horizon: "季節", tab: "policy",
  },
  {
    icon: "🧩", key: "mna", title: "併購與大廠動態",
    short: "資安產業很破碎，大廠一直在併購，消息常帶動整個族群。",
    detail: "大型平台廠 (Palo Alto、CrowdStrike 等) 與科技巨頭持續收購新創補齊產品線，例如 Google 在 2025 年宣布收購雲端資安公司 Wiz。併購消息會重新定價同類公司，台股代理商也會跟著代理線的變動受影響。",
    tw: 2, us: 4, horizon: "事件型", tab: "news",
  },
];

// ---------- 事件研究用事件 ----------
// date = 消息公開日（若遇假日，程式會自動對到下一個交易日）
const EVENTS = [
  { date: "2020-12-14", type: "attack", title: "SolarWinds 供應鏈攻擊曝光", desc: "駭客入侵 IT 管理軟體 SolarWinds 的更新程式，美國多個政府機關受害，被視為史上最嚴重的供應鏈攻擊之一。" },
  { date: "2021-05-10", type: "attack", title: "Colonial Pipeline 勒索攻擊", desc: "美國最大燃油管線業者遭勒索軟體攻擊停擺，東岸出現搶油潮，勒索軟體成為國安議題。" },
  { date: "2021-12-10", type: "attack", title: "Log4Shell 漏洞公開", desc: "Java 常用元件 Log4j 爆出極嚴重漏洞，全球數以億計的系統受影響，企業緊急修補。" },
  { date: "2022-02-24", type: "geo", title: "俄烏戰爭爆發", desc: "實體戰爭伴隨大規模網路攻擊，「網路戰」成為市場焦點。" },
  { date: "2022-08-02", type: "geo", title: "裴洛西訪台・政府網站遭 DDoS", desc: "美國眾議院議長訪台期間，台灣總統府、外交部等網站遭大流量攻擊，台灣資安概念股受市場關注。" },
  { date: "2023-06-01", type: "attack", title: "MOVEit 大規模資料外洩", desc: "檔案傳輸軟體 MOVEit 漏洞被勒索集團大規模利用，數千個組織資料外洩。" },
  { date: "2024-07-19", type: "self", title: "CrowdStrike 更新釀全球當機", desc: "CrowdStrike 一次錯誤的軟體更新讓全球約 850 萬台 Windows 電腦藍屏，航空、銀行、醫院大亂。這次「資安公司自己就是事件主角」。" },
  { date: "2025-04-03", type: "macro", title: "美國對等關稅衝擊（對照組）", desc: "非資安事件，當作對照組：看總經大利空時，資安股是抗跌還是跟著大盤跌。" },
];

const EVENT_TYPES = {
  attack: { label: "駭客攻擊", color: "#ff3b5c" },
  geo: { label: "地緣政治", color: "#ffb020" },
  self: { label: "公司自身事故", color: "#c58cff" },
  macro: { label: "總經對照組", color: "#38e1ff" },
};

// ---------- 政策時間軸 ----------
const POLICY = [
  { y: "2016", t: "「資安即國安」", d: "政府將資安提升到國家安全層級，成為後續政策主軸。" },
  { y: "2018", t: "《資通安全管理法》公布", d: "公務機關與關鍵基礎設施提供者有法定資安義務（2019/1/1 施行）。" },
  { y: "2019", t: "資安法正式施行", d: "機關依等級導入資安防護、稽核、監控，帶動 SOC 與顧問需求。" },
  { y: "2022", t: "數位發展部・資通安全署成立", d: "資安有了專責部會，國家資安預算與治理更集中。" },
  { y: "2023+", t: "金融業資安強化", d: "金管會推動金融資安行動方案，金融業資安投資持續增加。" },
  { y: "近年", t: "資安法修法・關鍵基礎設施", d: "持續擴大規範範圍與罰則，並強化關鍵基礎設施與供應鏈資安要求（細節以主管機關公告為準）。" },
];

// ---------- 名詞 → 公司 ----------
const GLOSSARY = [
  { term: "NGFW 次世代防火牆", plain: "公司網路的大門警衛，檢查每個進出的封包是不是壞人。", who: ["PANW", "FTNT", "CHKP"] },
  { term: "EDR / XDR 端點防護", plain: "裝在每台電腦上的保鑣，發現可疑行為就隔離。", who: ["CRWD", "S"] },
  { term: "零信任 / SASE", plain: "「預設誰都不相信」，每次連線都重新驗證，不管你在公司內還是外。", who: ["ZS", "NET", "PANW"] },
  { term: "IAM 身分管理", plain: "管「誰可以登入什麼」，單一登入、多因素驗證都是它。", who: ["OKTA"] },
  { term: "DDoS 防護 / CDN", plain: "有人用海量流量把網站塞爆時，幫你把流量吸收、過濾掉。", who: ["NET"] },
  { term: "SOC / MDR 資安監控", plain: "24 小時有人盯著你的系統警報，出事就通報處理。", who: ["7765.TW", "6690.TWO"] },
  { term: "滲透測試 / 紅隊演練", plain: "付錢請「好人駭客」來攻擊自己，找出漏洞。", who: ["7765.TW", "6690.TWO"] },
  { term: "系統整合 SI", plain: "幫客戶把不同廠牌的設備與軟體湊成一套能用的系統。", who: ["6214.TW", "2480.TW", "6163.TWO"] },
  { term: "代理經銷", plain: "把國外大廠產品引進台灣賣，附帶導入與維護服務。", who: ["3029.TW", "6112.TW", "6214.TW"] },
  { term: "勒索軟體 Ransomware", plain: "把你的檔案加密鎖住，要付贖金才解鎖，是近年最常見的攻擊。", who: ["CRWD", "S", "7765.TW"] },
];

// ---------- 釣魚郵件測驗 ----------
const QUIZ = [
  {
    from: "service@paypa1-security.com", subject: "【緊急】您的帳戶將在 24 小時內停用",
    body: "親愛的用戶，我們偵測到異常登入，請立即點擊下方連結驗證身分，否則帳戶將被永久停用。",
    phish: true, why: "寄件網域把 l 換成 1（paypa1），加上製造急迫感、要你點連結，是典型釣魚手法。", defense: "郵件安全閘道、IAM 多因素驗證", who: ["OKTA", "CHKP"],
  },
  {
    from: "hr@yourcompany.com.tw", subject: "下週三部門聚餐地點",
    body: "大家好，下週三晚上 6:30 在公司附近的餐廳聚餐，請在表單回覆是否參加。表單連結在公司內網公告。",
    phish: false, why: "來自公司正確網域、內容平常、沒有要你輸入密碼或下載附件，也沒有製造恐慌。", defense: "—", who: [],
  },
  {
    from: "ceo.office@gmail.com", subject: "幫我處理一下，很急",
    body: "我在開會不方便講電話，請馬上幫我買 10 張 1000 元的遊戲點數卡，拍序號傳給我，回來再報帳。",
    phish: true, why: "冒充老闆的「商務電子郵件詐騙 (BEC)」：用免費信箱、強調很急、要求買點數卡。", defense: "員工資安意識訓練、郵件防護", who: ["7765.TW", "PANW"],
  },
  {
    from: "noreply@github.com", subject: "[GitHub] A new SSH key was added to your account",
    body: "A new public key was added to your account. If you did not add this key, please review your security settings at github.com/settings/keys.",
    phish: false, why: "官方網域、只是通知、要你「自己」到官網檢查而不是點奇怪連結。不過若不是你本人操作，就該立刻檢查！", defense: "—", who: [],
  },
  {
    from: "invoice@dhl-delivery-tw.net", subject: "包裹配送失敗，請下載附件重新填寫地址",
    body: "您的包裹因地址不完整無法配送，請下載附件 Invoice_8841.zip 並開啟其中的檔案填寫資料。",
    phish: true, why: "冒充物流、要你開壓縮檔附件，裡面通常是惡意程式（可能是勒索軟體的入口）。", defense: "端點防護 EDR、郵件沙箱", who: ["CRWD", "S", "FTNT"],
  },
  {
    from: "it-support@yourcompany.com.tw", subject: "信箱容量已滿，請重新登入擴充",
    body: "您的信箱已達 99%，請點此連結並輸入帳號密碼以免費擴充容量：http://mail-upgrade.yourcompany.com.tw.login-portal.ru",
    phish: true, why: "看起來像公司網域，但真正的網址結尾是 .ru；要你輸入帳密，是盜帳號釣魚。", defense: "零信任存取、DNS 過濾", who: ["ZS", "NET"],
  },
];

// ---------- 文獻回顧 ----------
// 連結使用 Google Scholar / 官方搜尋，避免錯誤的 DOI
const LITERATURE = [
  {
    cat: "classic", title: "The adjustment of stock prices to new information",
    authors: "Fama, E. F., Fisher, L., Jensen, M. C., & Roll, R.", year: 1969, venue: "International Economic Review, 10(1), 1–21.",
    core: ["開創「事件研究法」：看股價如何反應新資訊", "以異常報酬衡量事件的市場影響", "效率市場假說的經典實證"],
    support: "本站「事件研究」分頁計算事件前後累積報酬，方法源自此文。",
  },
  {
    cat: "classic", title: "Event studies in economics and finance",
    authors: "MacKinlay, A. C.", year: 1997, venue: "Journal of Economic Literature, 35(1), 13–39.",
    core: ["系統化整理事件研究法的步驟", "估計期、事件窗、異常報酬的定義", "討論檢定方法與常見陷阱"],
    support: "本站以「個股報酬減大盤報酬」當作簡化版異常報酬，參考此文的架構。",
  },
  {
    cat: "classic", title: "The economics of information security investment",
    authors: "Gordon, L. A., & Loeb, M. P.", year: 2002, venue: "ACM Transactions on Information and System Security, 5(4), 438–457.",
    core: ["提出著名的 Gordon-Loeb 模型", "企業最適資安投資不超過預期損失的約 37%", "資安支出是可以用經濟學計算的投資"],
    support: "說明資安預算的經濟邏輯，對應「駭客事件 → 預算 → 營收」的驅動因子。",
  },
  {
    cat: "classic", title: "The economics of information security",
    authors: "Anderson, R., & Moore, T.", year: 2006, venue: "Science, 314(5799), 610–613.",
    core: ["資安問題常是誘因問題而非技術問題", "外部性與資訊不對稱導致資安投資不足", "奠定資安經濟學這個領域"],
    support: "解釋為何需要「法規」推動資安需求，對應政策驅動因子。",
  },
  {
    cat: "event", title: "The economic cost of publicly announced information security breaches: Empirical evidence from the stock market",
    authors: "Campbell, K., Gordon, L. A., Loeb, M. P., & Zhou, L.", year: 2003, venue: "Journal of Computer Security, 11(3), 431–448.",
    core: ["用事件研究法分析資安外洩公告", "涉及機密資料外洩時股價顯著下跌", "不同類型外洩影響不同"],
    support: "支持「被駭公司股價會跌」的論點，本站事件研究的出發點。",
  },
  {
    cat: "event", title: "The effect of internet security breach announcements on market value: Capital market reactions for breached firms and internet security developers",
    authors: "Cavusoglu, H., Mishra, B., & Raghunathan, S.", year: 2004, venue: "International Journal of Electronic Commerce, 9(1), 69–104.",
    core: ["被駭公司在公告後兩天平均市值下跌", "資安廠商在同一時間反而出現正的異常報酬", "直接支持「駭客事件是資安股題材」"],
    support: "本站核心假說：攻擊事件 → 資安股上漲，就是這篇的發現。",
  },
  {
    cat: "event", title: "Is there a cost to privacy breaches? An event study",
    authors: "Acquisti, A., Friedman, A., & Telang, R.", year: 2006, venue: "ICIS 2006 Proceedings.",
    core: ["隱私外洩對股價有負面但短暫的影響", "影響在事件後幾天就消退", "提醒事件效應通常是短期的"],
    support: "支持本站「駭客題材多是短線脈衝」的看法。",
  },
  {
    cat: "finance", title: "Risk management, firm reputation, and the impact of successful cyberattacks on target firms",
    authors: "Kamiya, S., Kang, J.-K., Kim, J., Milidonis, A., & Stulz, R. M.", year: 2021, venue: "Journal of Financial Economics, 139(3), 719–749.",
    core: ["成功的網攻造成受害公司顯著股東財富損失", "損失主要來自聲譽受損", "攻擊後公司會調整風險管理"],
    support: "說明企業為何願意為資安付費：攻擊的代價遠超過直接損失。",
  },
  {
    cat: "finance", title: "Cybersecurity risk",
    authors: "Florackis, C., Louca, C., Michaely, R., & Weber, M.", year: 2023, venue: "Review of Financial Studies, 36(1), 351–407.",
    core: ["用 10-K 文字建立公司層級的資安風險指標", "資安風險高的公司股票有較高報酬（風險溢酬）", "網攻發生時這些公司表現較差"],
    support: "顯示資安已經是市場會「定價」的風險，資安需求是結構性的。",
  },
  {
    cat: "industry", title: "The Rule of 40% for a healthy SaaS company",
    authors: "Feld, B.", year: 2015, venue: "Feld Thoughts (blog).",
    core: ["營收成長率 + 獲利率 ≥ 40% 視為健康", "在成長與獲利之間取得平衡", "成為 SaaS 估值的業界標準"],
    support: "本站「Rule of 40」分頁的評估標準。",
  },
  {
    cat: "industry", title: "Data Breach Investigations Report (DBIR)",
    authors: "Verizon.", year: "年度", venue: "Verizon Business（年度報告）.",
    core: ["每年分析上萬起真實資安事件", "整理最常見的攻擊手法與產業別", "人為因素（如釣魚）始終是主要入口"],
    support: "本站「釣魚郵件測驗」強調人為因素，呼應 DBIR 的長期發現。",
  },
  {
    cat: "industry", title: "Cost of a Data Breach Report",
    authors: "IBM Security & Ponemon Institute.", year: "年度", venue: "IBM（年度報告）.",
    core: ["估算全球資料外洩的平均成本", "比較產業、地區與偵測時間的差異", "導入 AI 與自動化可降低損失"],
    support: "量化「被駭的代價」，說明企業資安預算的動機。",
  },
  {
    cat: "policy", title: "資通安全管理法",
    authors: "中華民國立法院 / 數位發展部資通安全署.", year: 2018, venue: "總統令公布，2019 年 1 月 1 日施行（後續修正以全國法規資料庫為準）.",
    core: ["規範公務機關與關鍵基礎設施提供者的資安義務", "依機關等級要求防護、稽核與通報", "是台灣資安服務需求的法源基礎"],
    support: "本站「政策雷達」與台股資安股的政策驅動因子。",
  },
];

const LIT_CATS = {
  classic: "經典理論", event: "事件研究實證", finance: "財務頂刊", industry: "業界報告", policy: "法規政策",
};
