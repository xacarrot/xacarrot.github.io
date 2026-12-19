const $ = s => document.querySelector(s);
let allBriefings = [];
let currentKind = "morning";
let currentIndex = 0;

function fmtDate(d){return d ? d.replaceAll("-",".") : "날짜 미정";}
function esc(x){return String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function safeUrl(u){return /^https?:\/\//i.test(u||"") ? u : "";}
function fmtUpdated(v){
  if(!v) return "기록 없음";
  const t=new Date(v); if(isNaN(t)) return v;
  return t.toLocaleString("ko-KR",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false})+" KST";
}
const KIND_LABEL={morning:"오전 브리핑",closing:"장 마감 브리핑"};

function render(day, kind){
  if(!day){$("#news").innerHTML='<div class="empty">선택한 날짜의 브리핑이 없습니다.</div>';return;}
  const b=day[kind];
  $("#today").textContent=fmtDate(day.date)+" "+KIND_LABEL[kind];
  if(!b){
    $("#updated").textContent="업데이트: 없음";
    $("#market-stats").innerHTML="";
    $("#news-count").textContent="0 ARTICLES";
    $("#news").innerHTML='<div class="empty">이 날짜의 '+KIND_LABEL[kind]+'은 아직 등록되지 않았습니다.</div>';
    $("#themes").innerHTML='<div class="empty">주도 테마 분석이 아직 등록되지 않았습니다.</div>';
    $("#watchlist").innerHTML="<li>다음 브리핑 업데이트를 기다려 주세요.</li>";
    return;
  }
  $("#updated").textContent="업데이트: "+fmtUpdated(b.updated_at);
  const m=b.market||{};
  const items=m.items||[];
  $("#market-stats").innerHTML=items.map(it=>`<div class="stat"><small>${esc(it.label)}</small><strong>${esc(it.value??"—")}</strong><span>${esc(m.as_of||"데이터 기준시각 미표기")}</span></div>`).join("");
  const news=b.news||[];
  $("#news-count").textContent=news.length+" ARTICLES";
  $("#news").innerHTML=news.length?news.map((n,i)=>{
    const u=safeUrl(n.url);
    return `<a class="news-item" href="${esc(u||"#")}" target="_blank" rel="noopener noreferrer"><span class="news-no">${String(i+1).padStart(2,"0")}</span><span class="news-copy"><strong>${esc(n.title)}</strong><small>${esc(n.source||"출처 미표기")} · ${esc(n.time||"")}</small></span><span class="news-arrow">↗</span></a>`;
  }).join(""):'<div class="empty">아직 등록된 뉴스가 없습니다.</div>';
  const themes=b.themes||[];
  $("#themes").innerHTML=themes.length?themes.map(t=>`<article class="theme-card"><div class="theme-top"><h3>${esc(t.name)}</h3><span class="theme-tag">${esc(t.status||"관찰")}</span></div><p>${esc(t.reason||"분석 내용 준비 중")}</p><small>관련 종목: ${esc((t.stocks||[]).join(" · ")||"자료 없음")}</small></article>`).join(""):'<div class="empty">주도 테마 분석이 아직 등록되지 않았습니다.</div>';
  const wl=(b.watchlist&&b.watchlist.length)?b.watchlist:["다음 브리핑 업데이트를 기다려 주세요."];
  $("#watchlist").innerHTML=wl.map(x=>`<li>${esc(x)}</li>`).join("");
}

function setTab(kind){
  currentKind=kind;
  document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x.dataset.kind===kind));
}
function latestKind(day){
  // 해당 날짜에서 가장 최근에 갱신된 브리핑 종류를 기본 선택
  const ks=["morning","closing"].filter(k=>day&&day[k]);
  if(!ks.length) return currentKind;
  return ks.sort((a,b)=>String(day[b].updated_at||"").localeCompare(String(day[a].updated_at||"")))[0];
}

async function init(){
  try{
    const r=await fetch("data/briefings.json?ts="+Date.now()); const data=await r.json();
    allBriefings=data.briefings||[];
    if(!allBriefings.length){render(null);return;}
    currentIndex=0; setTab(latestKind(allBriefings[0])); render(allBriefings[0],currentKind);
    $("#archive-list").innerHTML=allBriefings.map((x,i)=>`<button class="archive-chip ${i===0?"active":""}" data-index="${i}">${fmtDate(x.date)}</button>`).join("");
    document.querySelectorAll(".archive-chip").forEach(btn=>btn.addEventListener("click",()=>{
      document.querySelectorAll(".archive-chip").forEach(x=>x.classList.remove("active"));btn.classList.add("active");
      currentIndex=Number(btn.dataset.index); const day=allBriefings[currentIndex];
      setTab(latestKind(day)); render(day,currentKind);
    }));
  }catch(e){$("#news").innerHTML='<div class="empty">브리핑 파일을 불러오지 못했습니다. 잠시 후 다시 접속해 주세요.</div>';}
}
document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>{
  setTab(btn.dataset.kind);
  if(allBriefings.length) render(allBriefings[currentIndex],currentKind);
}));
init();
