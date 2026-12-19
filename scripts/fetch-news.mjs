// 국내외 경제뉴스 RSS 자동 수집 → data/briefings.json 갱신
// - 제목/출처/발행시각/원문 링크만 저장합니다(본문 복제 없음).
// - market, themes, watchlist, editor_note 는 건드리지 않습니다(수동/검증 입력 영역).
// - 사용법: node scripts/fetch-news.mjs [--kind=morning|closing] [--force]
import fs from "node:fs";

const DATA = "data/briefings.json";
const MAX_NEWS = 12;      // 브리핑당 기사 수
const PER_FEED = 6;       // 피드당 최대 후보 수
const KEEP_DAYS = 60;     // 아카이브 보관 개수

const FEEDS = [
  // 국내
  { region: "kr", source: "연합뉴스", url: "https://www.yna.co.kr/rss/economy.xml" },
  { region: "kr", source: "연합뉴스 마켓+", url: "https://www.yna.co.kr/rss/market.xml" },
  { region: "kr", source: "한국경제", url: "https://www.hankyung.com/feed/finance" },
  { region: "kr", source: "매일경제", url: "https://www.mk.co.kr/rss/50200011/" },
  // 해외
  { region: "global", source: "연합뉴스 세계", url: "https://www.yna.co.kr/rss/international.xml" },
  { region: "global", source: "한국경제 국제", url: "https://www.hankyung.com/feed/international" },
  { region: "global", source: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
  { region: "global", source: "CNBC", url: "https://www.cnbc.com/id/10000664/device/rss/rss.html" },
];

const args = process.argv.slice(2);
const force = args.includes("--force");
const kindArg = (args.find(a => a.startsWith("--kind=")) || "").split("=")[1];

// KST 기준 시각
const kst = new Date(Date.now() + 9 * 3600 * 1000);
const pad = n => String(n).padStart(2, "0");
const today = `${kst.getUTCFullYear()}-${pad(kst.getUTCMonth() + 1)}-${pad(kst.getUTCDate())}`;
const dow = kst.getUTCDay(); // 0=일, 6=토
const kind = kindArg || (kst.getUTCHours() < 12 ? "morning" : "closing");

const decode = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;/g, "'").replace(/&#x27;/g, "'").replace(/&amp;/g, "&")
  .replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : "";
};

export function parseRss(xml, source, region) {
  const items = [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map(m => m[0]);
  const entries = items.length ? items : [...xml.matchAll(/<entry[\s>][\s\S]*?<\/entry>/gi)].map(m => m[0]);
  return entries.map(b => {
    const title = tag(b, "title");
    let url = tag(b, "link");
    if (!url) { const h = b.match(/<link[^>]*href="([^"]+)"/i); url = h ? h[1] : ""; }
    const dateStr = tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date");
    const t = dateStr ? new Date(dateStr) : null;
    return { title, url, source, region, ts: t && !isNaN(t) ? t.getTime() : 0 };
  }).filter(x => x.title && /^https?:\/\//.test(x.url));
}

const fmtTime = ts => {
  if (!ts) return "";
  const d = new Date(ts + 9 * 3600 * 1000);
  return `${pad(d.getUTCMonth() + 1)}.${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
};

async function fetchFeed(f) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(f.url, { signal: ctl.signal, headers: { "user-agent": "Mozilla/5.0 (economy-insight-bot)" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return parseRss(await r.text(), f.source, f.region).slice(0, PER_FEED * 3);
  } catch (e) {
    console.warn(`[skip] ${f.source}: ${e.message}`);
    return [];
  } finally { clearTimeout(timer); }
}


// ---- 시세 자동 입력 (best-effort) ----
// 오전: 나스닥·다우(전일 미국장 종가) / 마감: 코스피·코스닥.
// 값이 비정상이면 입력하지 않습니다. 수동 입력값(market.source 없음)은 덮어쓰지 않습니다.
const num = v => parseFloat(String(v ?? "").replace(/,/g, ""));
const fmtIdx = (close, ratio) =>
  `${close.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${ratio >= 0 ? "▲" : "▼"}${Math.abs(ratio).toFixed(2)}%)`;
async function getText(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { "user-agent": "Mozilla/5.0 (economy-insight-bot)" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}
const getJson = async url => JSON.parse(await getText(url));
const inRange = (v, lo, hi) => typeof v === "number" && v >= lo && v <= hi;

async function yahooIndex(sym, lo, hi) {
  const j = await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=10d&interval=1d`);
  const closes = (j.chart.result[0].indicators.quote[0].close || []).filter(x => typeof x === "number");
  if (closes.length < 2) throw new Error(sym + " 데이터 부족");
  const [prev, last] = closes.slice(-2);
  if (!inRange(last, lo, hi)) throw new Error(sym + " 값 이상");
  return fmtIdx(last, (last / prev - 1) * 100);
}
async function stooqIndex(sym, lo, hi) {
  const rows = (await getText(`https://stooq.com/q/d/l/?s=${encodeURIComponent(sym)}&i=d`)).trim().split("\n").slice(1).map(l => l.split(","));
  if (rows.length < 2) throw new Error(sym + " 데이터 부족");
  const last = num(rows.at(-1)[4]), prev = num(rows.at(-2)[4]);
  if (!inRange(last, lo, hi) || !(prev > 0)) throw new Error(sym + " 값 이상");
  return fmtIdx(last, (last / prev - 1) * 100);
}
async function naverIndex(code, lo, hi) {
  const j = await getJson(`https://m.stock.naver.com/api/index/${code}/basic`);
  const close = num(j.closePrice);
  let ratio = num(j.fluctuationsRatio);
  if (!inRange(close, lo, hi) || isNaN(ratio)) throw new Error(code + " 값 이상");
  const dir = j.compareToPreviousPrice && j.compareToPreviousPrice.name;
  if (dir && /FALL|DOWN/i.test(dir) && ratio > 0) ratio = -ratio;
  return fmtIdx(close, ratio);
}
async function firstOk(label, fns) {
  for (const fn of fns) {
    try { return await fn(); } catch (e) { console.warn(`[skip] ${label}: ${e.message}`); }
  }
  throw new Error(label + " 모든 소스 실패");
}

export async function fetchMarket(kind) {
  try {
    if (kind === "morning") {
      const [nasdaq, dow] = await Promise.all([
        firstOk("NASDAQ", [() => yahooIndex("^IXIC", 2000, 100000), () => stooqIndex("^ndq", 2000, 100000)]),
        firstOk("DOW", [() => yahooIndex("^DJI", 5000, 200000), () => stooqIndex("^dji", 5000, 200000)]),
      ]);
      return { items: [{ label: "NASDAQ", value: nasdaq }, { label: "DOW JONES", value: dow }], source: "auto", as_of: "미국 정규장 종가 기준 · 자동집계" };
    }
    const [kospi, kosdaq] = await Promise.all([
      firstOk("KOSPI", [() => naverIndex("KOSPI", 500, 30000), () => yahooIndex("^KS11", 500, 30000)]),
      firstOk("KOSDAQ", [() => naverIndex("KOSDAQ", 100, 5000), () => yahooIndex("^KQ11", 100, 5000)]),
    ]);
    return { items: [{ label: "KOSPI", value: kospi }, { label: "KOSDAQ", value: kosdaq }], source: "auto", as_of: "장 마감 기준 · 자동집계" };
  } catch (e) {
    console.warn("[skip] 시세 자동 입력 실패: " + e.message);
    return null;
  }
}

// ---- 주도 테마 · 체크포인트 자동 생성 ----
// ANTHROPIC_API_KEY 가 있으면 Claude 로, 없으면 키워드 집계로 생성합니다.
// 근거는 수집된 헤드라인과 지수 수치뿐이며, 수동 입력 값은 덮어쓰지 않습니다(analysis_source: "auto"만 갱신).
const THEME_KEYWORDS = {
  "반도체·AI": ["반도체", "삼성전자", "하이닉스", "마이크론", "엔비디아", "HBM", "메모리", "AI", "인공지능", "chip", "Nvidia", "Micron", "semiconductor"],
  "금리·통화정책": ["금리", "연준", "Fed", "FOMC", "ECB", "BOJ", "일본은행", "기준금리", "긴축", "인상", "인하", "국채", "rate", "inflation", "인플레"],
  "환율·달러": ["환율", "달러", "원화", "엔화", "dollar", "currency"],
  "조선·방산": ["조선", "방산", "HD한국조선", "한화에어로", "LIG넥스원", "shipbuilding"],
  "자동차": ["자동차", "현대차", "기아", "전기차", "EV", "Tesla", "테슬라", "auto"],
  "이차전지": ["이차전지", "배터리", "LG에너지", "에코프로", "2차전지", "battery"],
  "바이오·제약": ["바이오", "제약", "셀트리온", "알테오젠", "삼성바이오", "FDA", "pharma"],
  "에너지·유가": ["유가", "WTI", "원유", "OPEC", "LNG", "oil", "crude", "energy"],
  "로봇·자동화": ["로봇", "휴머노이드", "레인보우로보틱스", "robot"],
  "원전·전력": ["원전", "전력", "변압기", "데이터센터", "nuclear", "power grid"],
  "가상자산": ["비트코인", "가상자산", "코인", "이더리움", "bitcoin", "crypto"],
  "무역·관세": ["관세", "무역", "수출", "tariff", "trade"],
};
function keywordAnalysis(items, market, kind) {
  const scored = Object.entries(THEME_KEYWORDS).map(([name, kws]) => {
    const hits = items.filter(n => kws.some(k => n.title.toLowerCase().includes(k.toLowerCase())));
    return { name, hits };
  }).filter(x => x.hits.length).sort((a, b) => b.hits.length - a.hits.length).slice(0, 4);
  const themes = scored.map(x => ({
    name: x.name, status: "주목",
    reason: `오늘 수집된 기사 중 ${x.hits.length}건이 관련 이슈를 다뤘습니다. 대표 헤드라인: ${x.hits[0].title} (${x.hits[0].source})`,
    stocks: [],
  }));
  const idx = (market && market.items || []).map(i => `${i.label} ${i.value}`).join(", ");
  const watchlist = kind === "morning"
    ? [idx ? `전일 미국 증시(${idx})가 국내 개장 분위기에 미치는 영향` : "전일 미국 증시 흐름이 국내 개장에 미치는 영향",
       "미국 금리·달러 흐름과 원/달러 환율 방향", "외국인 현물·선물 수급 전환 여부", "주요 기업 실적·공시와 장 초반 거래대금"]
    : [idx ? `오늘 마감 지수(${idx}) 이후 다음 거래일 방향성` : "다음 거래일 방향성",
       "외국인·기관 수급의 지속성", "주도 업종 거래대금과 상승 종목 확산 여부", "시간외 공시 및 해외 지표·이벤트 일정"];
  return { themes, watchlist };
}
async function claudeAnalysis(items, market, kind, date) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const ctx = {
    date, briefing: kind === "morning" ? "오전 브리핑(개장 전, 전일 미국장 중심)" : "장 마감 브리핑(당일 한국장 중심)",
    indices: (market && market.items) || [],
    headlines: items.map(n => `${n.title} (${n.source})`),
  };
  const prompt = `당신은 한국 증시 데일리 브리핑 작성자입니다. 아래 JSON(지수와 오늘 수집된 헤드라인)만 근거로 한국어로 작성하세요.
규칙: 제공되지 않은 수치·종목·사건을 만들지 말 것. 종목명은 헤드라인에 등장한 것만. 투자 권유 표현 금지.
출력은 JSON만(코드펜스 없이):
{"themes":[{"name":"테마명","status":"강세|약세|주목|변수 중 하나","reason":"근거를 2문장 이내로","stocks":["헤드라인에 나온 종목"]}],"watchlist":["다음 거래일/오늘 확인할 체크포인트 한 줄"]}
themes는 3~4개, watchlist는 4~5개.

${JSON.stringify(ctx, null, 1)}`;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 90000);
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal: ctl.signal,
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5", max_tokens: 1800, messages: [{ role: "user", content: prompt }] }),
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const text = ((await r.json()).content || []).filter(c => c.type === "text").map(c => c.text).join("");
    const out = JSON.parse(text.replace(/```json|```/g, "").trim());
    if (!Array.isArray(out.themes) || !out.themes.length || !Array.isArray(out.watchlist) || !out.watchlist.length) throw new Error("형식 오류");
    out.themes = out.themes.slice(0, 4).map(x => ({
      name: String(x.name || ""), status: String(x.status || "주목"), reason: String(x.reason || ""),
      stocks: Array.isArray(x.stocks) ? x.stocks.map(String).slice(0, 6) : [],
    }));
    out.watchlist = out.watchlist.slice(0, 5).map(String);
    return out;
  } catch (e) {
    console.warn("[skip] Claude 분석 실패, 키워드 방식으로 대체: " + e.message);
    return null;
  } finally { clearTimeout(t); }
}

async function main() {
  if ((dow === 0 || dow === 6) && !force) {
    console.log(`${today} 은(는) 주말이라 건너뜁니다. (--force 로 강제 실행 가능)`);
    return;
  }
  const results = await Promise.all(FEEDS.map(fetchFeed));
  const dayAgo = Date.now() - 36 * 3600 * 1000;
  const seen = new Set();
  const pick = region => results.flat()
    .filter(x => x.region === region && (!x.ts || x.ts >= dayAgo))
    .sort((a, b) => b.ts - a.ts)
    .filter(x => { const k = x.url.split("?")[0]; if (seen.has(k)) return false; seen.add(k); return true; });

  // 국내/해외를 번갈아 섞어 균형 있게 구성
  const kr = pick("kr"), gl = pick("global");
  const news = [];
  for (let i = 0; news.length < MAX_NEWS && (i < kr.length || i < gl.length); i++) {
    if (kr[i]) news.push(kr[i]);
    if (gl[i] && news.length < MAX_NEWS) news.push(gl[i]);
  }
  if (!news.length) { console.error("수집된 기사가 없어 기존 데이터를 유지합니다."); process.exit(0); }

  const items = news.map(n => ({
    title: n.title, source: n.source, time: fmtTime(n.ts),
    published: n.ts ? new Date(n.ts).toISOString() : "", url: n.url, region: n.region,
  }));

  const raw = fs.existsSync(DATA) ? JSON.parse(fs.readFileSync(DATA, "utf8")) : { briefings: [] };
  raw.briefings = raw.briefings || [];
  let entry = raw.briefings.find(b => b.date === today);
  if (!entry) { entry = { date: today }; raw.briefings.unshift(entry); }
  const slot = entry[kind] || (entry[kind] = {
    market: { items: [], as_of: "시세 미입력" }, themes: [], watchlist: [],
  });
  slot.news = items;
  slot.updated_at = new Date().toISOString();
  delete slot.editor_note;

  const m = slot.market;
  if (!m || m.source === "auto" || !(m.items && m.items.length)) {
    const auto = await fetchMarket(kind);
    if (auto) slot.market = auto;
  }
  if (!(slot.themes && slot.themes.length) || slot.analysis_source === "auto") {
    const a = (await claudeAnalysis(items, slot.market, kind, today)) || keywordAnalysis(items, slot.market, kind);
    slot.themes = a.themes; slot.watchlist = a.watchlist; slot.analysis_source = "auto";
  }

  raw.briefings.sort((a, b) => b.date.localeCompare(a.date));
  raw.briefings = raw.briefings.slice(0, KEEP_DAYS);
  fs.writeFileSync(DATA, JSON.stringify(raw, null, 2) + "\n", "utf8");
  console.log(`${today} ${kind}: ${items.length}건 반영 (국내 ${items.filter(i => i.region === "kr").length} / 해외 ${items.filter(i => i.region === "global").length})`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
