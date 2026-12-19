const $ = s => document.querySelector(s);
let allBriefings = [];
let currentKind = "morning";
let currentDate = null;

function fmtDate(d){return d ? d.replaceAll("-",".") : "날짜 미정";}
function render(b){
  if(!b){$("#news").innerHTML='<div class="empty">선택한 날짜의 브리핑이 없습니다.</div>';return;}
  currentDate=b.date; $("#today").textContent=fmtDate(b.date)+" 브리핑";
  $("#updated").textContent="업데이트: "+(b.updated_at||"기록 없음");
  const m=b.market||{};
  $("#market-stats").innerHTML=[["KOSPI",m.kospi],["KOSDAQ",m.kosdaq],["USD/KRW",m.usdkrw]].map(([k,v])=>`<div class="stat"><small>${k}</small><strong>${v??"—"}</strong><span>${m.as_of||"데이터 기준시각 미표기"}</span></div>`).join("");
  const news=b.news||[];
  $("#news-count").textContent=news.length+" ARTICLES";
  $("#news").innerHTML=news.length?news.map((n,i)=>`<a class="news-item" href="${n.url||"#"}" target="_blank" rel="noopener"><span class="news-no">${String(i+1).padStart(2,"0")}</span><span class="news-copy"><strong>${esc(n.title)}</strong><small>${esc(n.source||"출처 미표기")} · ${esc(n.time||"")}</small></span><span class="news-arrow">↗</span></a>`).join(""):'<div class="empty">아직 등록된 뉴스가 없습니다.</div>';
  const themes=b.themes||[];
  $("#themes").innerHTML=themes.length?themes.map(t=>`<article class="theme-card"><div class="theme-top"><h3>${esc(t.name)}</h3><span class="theme-tag">${esc(t.status||"관찰")}</span></div><p>${esc(t.reason||"분석 내용 준비 중")}</p><small>관련 종목: ${esc((t.stocks||[]).join(" · ")||"자료 없음")}</small></article>`).join(""):'<div class="empty">주도 테마 분석이 아직 등록되지 않았습니다.</div>';
  $("#watchlist").innerHTML=(b.watchlist||["다음 브리핑 업데이트를 기다려 주세요."]).map(x=>`<li>${esc(x)}</li>`).join("");
  $("#editor-note").textContent=b.editor_note||"뉴스보다 자금의 이동과 수급의 지속성을 중심으로 살펴봅니다.";
}
function esc(x){return String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function init(){
  try{
    const r=await fetch("data/briefings.json?ts="+Date.now()); const data=await r.json();
    allBriefings=data.briefings||[];
    if(!allBriefings.length){render(null);return;}
    const first=allBriefings[0]; render(first[currentKind]||first.morning||first.closing);
    $("#archive-list").innerHTML=allBriefings.map((x,i)=>`<button class="archive-chip ${i===0?"active":""}" data-index="${i}">${fmtDate(x.date)}</button>`).join("");
    document.querySelectorAll(".archive-chip").forEach(btn=>btn.addEventListener("click",()=>{
      document.querySelectorAll(".archive-chip").forEach(x=>x.classList.remove("active"));btn.classList.add("active");
      const b=allBriefings[Number(btn.dataset.index)];render(b[currentKind]||b.morning||b.closing);
    }));
  }catch(e){$("#news").innerHTML='<div class="empty">브리핑 파일을 불러오지 못했습니다. 잠시 후 다시 접속해 주세요.</div>';}
}
document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>{
  document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));btn.classList.add("active");currentKind=btn.dataset.kind;
  const b=allBriefings.find(x=>x.date===currentDate)||allBriefings[0]; if(b)render(b[currentKind]||b.morning||b.closing);
}));
init();
