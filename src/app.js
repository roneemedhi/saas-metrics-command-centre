
import {CONFIG,compute,clamp} from "./logic.js";
import {escapeHtml as escHtml,sanitizeState,migrateStored,serializeState,safeStore,exportId,parseFeatureFlags,CircuitBreaker,fetchWithResilience,validateField} from "./engineering.js";
const FLAGS=parseFeatureFlags(location.search);const healthBreaker=new CircuitBreaker();
import {CATEGORIES,TERMS,conceptDetail,searchConcepts} from "./concepts.js";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const I18N={en:{dashboard:"Dashboard",atlas:"AI Concept Atlas",export:"Export report",sample:"Load sample",reset:"Reset",search:"Search 700+ AI terms",verdict:"Verdict",recs:"Recommendations"},
hi:{dashboard:"डैशबोर्ड",atlas:"AI कॉन्सेप्ट एटलस",export:"रिपोर्ट निर्यात करें",sample:"नमूना लोड करें",reset:"रीसेट",search:"700+ AI शब्द खोजें",verdict:"निर्णय",recs:"सिफ़ारिशें"},
es:{dashboard:"Panel",atlas:"Atlas de conceptos de IA",export:"Exportar informe",sample:"Cargar ejemplo",reset:"Restablecer",search:"Buscar más de 700 términos de IA",verdict:"Veredicto",recs:"Recomendaciones"}};
let state;try{state=migrateStored(localStorage.getItem(CONFIG.repo),CONFIG).state}catch(e){state={...CONFIG.defaults}}
let page=0;const PAGE=24;
const esc=escHtml;
function render(){
  const r=compute(state);
  const scoreEl=$("#score");const from=Number(scoreEl.textContent)||0;const t0=performance.now();
  const tick=t=>{const p=Math.min(1,(t-t0)/450);scoreEl.textContent=Math.round(from+(r.score-from)*p);if(p<1&&!matchMedia("(prefers-reduced-motion: reduce)").matches)requestAnimationFrame(tick);else scoreEl.textContent=r.score};
  requestAnimationFrame(tick);$("#verdict").textContent=r.verdict;
  $("#kpis").innerHTML=r.kpis.map(k=>`<div class="kpi"><span class="muted">${esc(k[0])}</span><b>${esc(k[1])}</b></div>`).join("");
  $("#chart").innerHTML=r.series.map(s=>`<div class="bar-row"><span>${esc(s[0])}</span><div class="bar" role="img" aria-label="${esc(s[0])} ${Math.round(clamp(s[1],0,100))} of 100"><i style="width:${clamp(s[1],0,100)}%"></i></div><b>${Math.round(clamp(s[1],0,100))}/100</b></div>`).join("");
  $("#rows").innerHTML=r.rows.map(row=>`<tr>${row.map(c=>`<td>${esc(c)}</td>`).join("")}</tr>`).join("");
  $("#recs").innerHTML=r.recs.map(x=>`<li>${esc(x)}</li>`).join("");
  safeStore(localStorage,CONFIG.repo,serializeState(state));
  window.__result=r;document.dispatchEvent(new CustomEvent("app:result",{detail:r}));
}
function buildFields(){
  $("#fields").innerHTML=CONFIG.fields.map(f=>{
    const v=state[f.k];
    if(f.t==="select")return `<div class="field"><label for="f-${f.k}">${esc(f.l)}</label><select id="f-${f.k}" data-k="${f.k}">${f.o.map(o=>`<option ${o===v?"selected":""}>${esc(o)}</option>`).join("")}</select></div>`;
    if(f.t==="number")return `<div class="field"><label for="f-${f.k}">${esc(f.l)} <span>${esc(v)}${typeof f.u==='string'?esc(f.u):''}</span></label><input type="number" id="f-${f.k}" data-k="${f.k}" min="${f.mn}" max="${f.mx}" step="${f.st}" value="${v}"></div>`;
    return `<div class="field"><label for="f-${f.k}">${esc(f.l)} <span id="v-${f.k}">${esc(v)}${typeof f.u==='string'?esc(f.u):''}</span></label><input type="range" id="f-${f.k}" data-k="${f.k}" min="${f.mn}" max="${f.mx}" step="${f.st}" value="${v}"></div>`;
  }).join("");
  $$("#fields [data-k]").forEach(el=>el.addEventListener("input",()=>{
    const f=CONFIG.fields.find(x=>x.k===el.dataset.k);
    state[el.dataset.k]=validateField(f,el.value);
    const limited=Number(el.value)!==state[el.dataset.k]&&f.t!=="select";
    el.setAttribute("aria-invalid",String(limited));
    const note=$("#clamp-note");
    if(note)note.textContent=limited
      ? `${f.l} was limited to ${f.mn} to ${f.mx.toLocaleString()} for this planner, so the result uses ${state[el.dataset.k].toLocaleString()}.`
      : "MRR is limited to 0 to 1,000,000 USD and each percentage to its stated range in this planner, anything outside is limited to that range and explained here.";
    const lab=$("#v-"+el.dataset.k);if(lab)lab.textContent=state[el.dataset.k]+(typeof f.u==='string'?f.u:'');
    render();
  }));
}
function renderAtlas(){
  const q=$("#atlas-search").value, cat=Number($("#atlas-cat").value);
  const found=searchConcepts(q,cat);
  const pages=Math.max(1,Math.ceil(found.length/PAGE));page=Math.min(page,pages-1);
  const slice=found.slice(page*PAGE,page*PAGE+PAGE);
  $("#atlas-count").textContent=`${TERMS.length} terms · ${CATEGORIES.length} categories · ${found.length} matching · page ${page+1} of ${pages}`;
  $("#terms").innerHTML=slice.length?slice.map(([t,c])=>`<button class="term" data-term="${esc(t)}" data-cat="${c}"><b>${esc(t)}</b><small>${esc(CATEGORIES[c])}</small></button>`).join(""):`<p class="muted">No terms match. Try a shorter search or clear the category filter.</p>`;
  $$(".term").forEach(b=>b.addEventListener("click",()=>openConcept(b.dataset.term,Number(b.dataset.cat))));
}
function openConcept(term,cat){
  const d=conceptDetail(term,cat,TERMS);
  $("#concept-body").innerHTML=`<span class="badge">${esc(d.category)}</span><h2 style="margin-top:12px">${esc(d.term)}</h2><p>${esc(d.definition)}</p><p><b>Why it matters.</b> ${esc(d.why)}</p><p>${esc(d.example)}</p><p><b>Risk.</b> ${esc(d.risk)}</p><p class="muted">Related: ${d.related.map(esc).join(", ")}</p>`;
  const dlg=$("#concept");if(!dlg.open)dlg.showModal();
}
function reportText(){
  const r=window.__result;
  return `${CONFIG.name} report\n${CONFIG.tag}\nExport ID: ${exportId(state,CONFIG)} (same inputs, same ID)\n\nScore: ${r.score}/100\nVerdict: ${r.verdict}\n\nInputs:\n${CONFIG.fields.map(f=>`- ${f.l}: ${state[f.k]}${f.u}`).join("\n")}\n\nRecommendations:\n${r.recs.map(x=>"- "+x).join("\n")}\n\nContextual AI concepts: ${CONFIG.chips.join(", ")}\nAI Concept Atlas coverage: ${TERMS.length} terms across ${CATEGORIES.length} categories.\nLive: ${CONFIG.live}\nFree tool. Premium help is enquiry-only via https://productbyronee.me\n`;
}
function init(){
  buildFields();render();
  $("#atlas-cat").innerHTML=`<option value="-1">All categories</option>`+CATEGORIES.map((c,i)=>`<option value="${i}">${esc(c)}</option>`).join("");
  $("#atlas-search").addEventListener("input",()=>{page=0;renderAtlas()});
  $("#atlas-cat").addEventListener("change",()=>{page=0;renderAtlas()});
  $("#prev").addEventListener("click",()=>{page=Math.max(0,page-1);renderAtlas()});
  $("#next").addEventListener("click",()=>{page++;renderAtlas()});
  renderAtlas();
  $("#chips").innerHTML=CONFIG.chips.map(ch=>{
    const hit=TERMS.find(([t])=>t.toLowerCase()===ch.toLowerCase())||TERMS.find(([t])=>t.toLowerCase().includes(ch.toLowerCase()));
    return hit?`<button class="chip" data-term="${esc(hit[0])}" data-cat="${hit[1]}" title="Open concept">${esc(ch)}</button>`:`<span class="chip">${esc(ch)}</span>`;
  }).join("");
  $$("#chips .chip[data-term]").forEach(b=>b.addEventListener("click",()=>openConcept(b.dataset.term,Number(b.dataset.cat))));
  let exporting=false;
  $("#export").addEventListener("click",()=>{
    if(exporting||!FLAGS.export)return;exporting=true;
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([reportText()],{type:"text/plain"}));a.download=CONFIG.repo+"-"+exportId(state,CONFIG)+".txt";a.click();URL.revokeObjectURL(a.href);
    $("#app-status").textContent="Report exported, "+exportId(state,CONFIG);
    setTimeout(()=>{exporting=false},300);
  });
  $("#copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(reportText());$("#copy").textContent="Copied"}catch(e){$("#copy").textContent="Copy failed"}});
  $("#sample").addEventListener("click",()=>{state={...CONFIG.defaults};buildFields();render()});
  $("#reset").addEventListener("click",()=>{state={...CONFIG.defaults};localStorage.removeItem(CONFIG.repo);buildFields();render()});
  const syncTheme=()=>{const dark=document.documentElement.dataset.theme==="dark";const b=$("#theme");
    b.textContent=dark?"Light":"Dark";b.setAttribute("aria-pressed",String(dark));
    b.setAttribute("aria-label",dark?"Switch to light theme":"Switch to dark theme")};
  $("#theme").addEventListener("click",()=>{
    const cur=document.documentElement.dataset.theme==="dark"?"light":"dark";
    document.documentElement.dataset.theme=cur;document.documentElement.style.colorScheme=cur;
    try{localStorage.setItem(CONFIG.repo+":theme",cur);localStorage.setItem(CONFIG.repo+"-theme",cur)}catch(e){}
    syncTheme();
  });
  syncTheme();
  $("#lang").addEventListener("change",e=>{
    const d=I18N[e.target.value]||I18N.en;
    $$("[data-i18n]").forEach(el=>{const k=el.dataset.i18n;if(d[k])el.textContent=d[k]});
    $("#atlas-search").placeholder=d.search;document.documentElement.lang=e.target.value;
  });
  window.addEventListener("admin-unlocked",()=>{const b=$("#admin-badge");if(b){b.hidden=false;b.textContent="Admin full access"}});
  drawHero();
}
function drawHero(){
  const cv=$("#hero-canvas");if(!cv)return;const ctx=cv.getContext("2d");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let t=0;
  function frame(){
    const w=cv.width=cv.offsetWidth*2,h=cv.height=cv.offsetHeight*2;ctx.clearRect(0,0,w,h);
    const accent=getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    for(let i=0;i<70;i++){
      const a=i*2.399+t*.004,r=30+i*7,x=w*.62+Math.cos(a)*r,y=h*.46+Math.sin(a)*r*.62;
      ctx.beginPath();ctx.arc(x,y,3+(i%5),0,7);ctx.fillStyle=i%7===0?accent:"rgba(255,255,255,.55)";ctx.fill();
    }
    ctx.strokeStyle="rgba(255,255,255,.25)";for(let i=1;i<6;i++){ctx.beginPath();ctx.ellipse(w*.62,h*.46,i*90,i*55,0,0,7);ctx.stroke()}
    if(!reduced){t++;requestAnimationFrame(frame)}
  }
  frame();
}
function showError(msg){const b=$("#app-error");if(b){b.hidden=false;
  b.textContent=msg+" ";const btn=document.createElement("button");btn.className="btn";
  btn.type="button";btn.textContent="Reload";btn.addEventListener("click",()=>location.reload());b.appendChild(btn)}}
window.addEventListener("error",()=>showError("Something went wrong in the page. Your on-device data is safe."));
window.addEventListener("unhandledrejection",()=>showError("A background check failed. The dashboard still works."));
function syncOnline(){const b=$("#offline-banner");if(b)b.hidden=navigator.onLine}
window.addEventListener("online",syncOnline);window.addEventListener("offline",syncOnline);
try{
  if(!FLAGS.atlas){const a=$("#atlas");if(a)a.hidden=true}
  init();syncOnline();
  if(FLAGS.healthCheck)fetchWithResilience("./health.json",{breaker:healthBreaker})
    .then(r=>{document.documentElement.dataset.health=r.ok?"ok":"degraded"})
    .catch(()=>{document.documentElement.dataset.health="unreachable"});
}catch(e){showError("The dashboard could not start. Your on-device data is safe.")}
