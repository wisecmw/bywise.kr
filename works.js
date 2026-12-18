import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
const configured = SUPABASE_URL && SUPABASE_ANON_KEY && !SUPABASE_URL.includes("PASTE_") && !SUPABASE_ANON_KEY.includes("PASTE_");
const supabase = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
const esc = (v = "") => String(v ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
const txt = v => String(v ?? "").trim();
const category = v => { const s = txt(v).toUpperCase(); return s.includes("COMMERCIAL") ? "COMMERCIAL FILM" : s.includes("BRAND") ? "BRAND FILM" : s.includes("DIGITAL") ? "DIGITAL CONTENTS" : ""; };
const brand = p => txt(p.brand_name) || txt(p.title);
const campaign = p => [txt(p.campaign_name), txt(p.episode_name)].filter(Boolean).join(" · ");
const label = p => [brand(p), campaign(p)].filter(Boolean).join(" — ");
const typeLabel = p => category(p.type) || txt(p.type).toUpperCase();
const rank = v => v !== null && v !== undefined && v !== "" && Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : Infinity;
function httpUrl(value, relative = false) { try { const raw = txt(value); if (!raw) return ""; const u = relative ? new URL(raw, location.href) : new URL(raw); return ["https:","http:"].includes(u.protocol) ? u.href : ""; } catch { return ""; } }
async function loadProjects() {
  if (supabase) { try { const {data,error} = await supabase.from("projects").select("*").order("sort_order",{ascending:true}).order("created_at",{ascending:false}); if (!error) return data || []; console.error(error); } catch(e) { console.error(e); } }
  try { const res = await fetch("projects.txt",{cache:"no-store"}); if (!res.ok) throw Error("projects.txt"); return (await res.text()).split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!x.startsWith("#")).map((x,i)=>{const [title,type,img,video_url,home]=x.split("|").map(v=>v.trim()); return {id:`text-${i}`,title,type,thumbnail_url:img?`images/${img}`:"",video_url,featured:home?.toLowerCase()==="home",sort_order:i};}); } catch { return []; }
}
function imageMarkup(p, eager=false) {
  const url = httpUrl(p.thumbnail_url,true);
  const pos = /^(0|25|50|75|100)% (0|25|50|75|100)%$/.test(p.mobile_position||"") ? p.mobile_position : "50% 50%";
  return url ? `<img src="${esc(url)}" alt="${esc(label(p))}" loading="${eager?"eager":"lazy"}" style="--mobile-position:${pos}">` : '<div class="work-empty">THUMBNAIL</div>';
}
function playMark(p) { return httpUrl(p.video_url) ? '<span class="project-play" aria-hidden="true"><svg viewBox="0 0 20 20" width="18" height="18"><path fill="currentColor" d="M6 3.5 16 10 6 16.5Z"/></svg></span>' : ''; }
function mediaMarkup(p) { return `<div class="project-media">${imageMarkup(p)}${playMark(p)}</div>`; }
function bindOpen(el, list) {
  el.tabIndex=0; el.setAttribute("role","button"); el.setAttribute("aria-label",`${label(list[0])} 상세 보기`);
  el.addEventListener("click",()=>openProject(list)); el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openProject(list);}});
}
function groupProjects(list) {
  const groups=[]; const byKey=new Map();
  for (const p of list) { const key=txt(p.campaign_group); if (!key) {groups.push([p]);continue;} const k=[brand(p).toLowerCase(),typeLabel(p),key.toLowerCase()].join("\u001f"); if (!byKey.has(k)) {const g=[];byKey.set(k,g);groups.push(g);} byKey.get(k).push(p); }
  return groups;
}
function getPlayer(value) {
  const raw=httpUrl(value); if(!raw)return null; const u=new URL(raw), h=u.hostname.toLowerCase().replace(/^www\./,""); let id="";
  if(h==="youtu.be")id=u.pathname.split("/")[1];
  if(["youtube.com","m.youtube.com","youtube-nocookie.com"].includes(h))id=u.searchParams.get("v")||u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]||"";
  if(/^[A-Za-z0-9_-]{11}$/.test(id))return {kind:"iframe",url:`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`};
  if(h==="vimeo.com"||h==="player.vimeo.com") {const m=u.pathname.match(/(?:^|\/)(\d+)(?:\/([a-zA-Z0-9]+))?\/?$/); if(m){const hash=u.searchParams.get("h")||m[2];return {kind:"iframe",url:`https://player.vimeo.com/video/${m[1]}?autoplay=1${hash?`&h=${encodeURIComponent(hash)}`:""}`};}}
  if(/\.(mp4|webm|ogg|m4v)$/i.test(u.pathname))return {kind:"video",url:raw};
  return null;
}
let dialog;
function getDialog(){
  if(dialog)return dialog; dialog=document.createElement("dialog"); dialog.className="project-dialog"; dialog.setAttribute("aria-labelledby","project-dialog-title"); dialog.innerHTML='<div class="project-dialog-inner"><div class="project-dialog-top"><span>WISE / WORK</span><button type="button" class="dialog-close" aria-label="닫기">닫기 ×</button></div><div class="dialog-content"></div></div>'; document.body.append(dialog);
  dialog.querySelector(".dialog-close").onclick=()=>dialog.close(); dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close();}); dialog.addEventListener("close",()=>{dialog.querySelector(".dialog-content").replaceChildren();document.body.classList.remove("project-dialog-open");}); return dialog;
}
function openProject(list){const d=getDialog(),content=d.querySelector(".dialog-content");
  const render=i=>{const p=list[i], player=getPlayer(p.video_url), original=httpUrl(p.video_url); const fields=[["브랜드",brand(p)],["캠페인",txt(p.campaign_name)],["편명",txt(p.episode_name)],["제작 연도",txt(p.production_year)],["제작 분야",typeLabel(p)],["담당 범위",txt(p.production_scope)]].filter(([,v])=>v);
    content.innerHTML=`${list.length>1?`<div class="episode-picker" aria-label="캠페인 영상 선택">${list.map((v,n)=>`<button type="button" data-episode="${n}" aria-pressed="${n===i}">${esc(txt(v.episode_name)||txt(v.campaign_name)||`영상 ${n+1}`)}</button>`).join("")}</div>`:""}<div class="dialog-player">${player?.kind==="iframe"?`<iframe src="${esc(player.url)}" title="${esc(label(p))}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`:player?.kind==="video"?`<video src="${esc(player.url)}" controls autoplay playsinline></video>`:`${imageMarkup(p)}<span class="player-message">${original?"외부 플레이어에서 영상 보기":"등록된 영상이 없습니다."}</span>`}</div><div class="dialog-details"><h2 id="project-dialog-title">${esc(brand(p))}</h2>${campaign(p)?`<p class="dialog-campaign">${esc(campaign(p))}</p>`:""}<dl>${fields.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>${txt(p.project_description)?`<p class="dialog-description">${esc(p.project_description)}</p>`:""}<div class="dialog-actions"><a href="contact.html" class="dialog-inquiry">프로젝트 문의 ↗</a>${original?`<a href="${esc(original)}" target="_blank" rel="noopener noreferrer">원본 영상 링크 ↗</a>`:""}</div></div>`;
    content.querySelectorAll("[data-episode]").forEach(b=>b.onclick=()=>render(Number(b.dataset.episode)));
  }; render(0); if(!d.open){d.showModal();document.body.classList.add("project-dialog-open");}
}
function renderHome(projects){
  const slider=document.querySelector("#home-slider"); if(slider){let featured=projects.filter(p=>p.featured).sort((a,b)=>rank(a.hero_order)-rank(b.hero_order)); if(!featured.length)featured=projects.slice(0,1); featured=featured.slice(0,6);
    slider.innerHTML=""; if(!featured.length)slider.innerHTML='<div class="work-empty">등록된 작품이 없습니다.</div>';
    featured.forEach((p,i)=>{const el=document.createElement("article");el.className=`slide${i===0?" active":""}`;el.innerHTML=`${imageMarkup(p,i===0)}${playMark(p)}<div class="slide-info"><div class="slide-copy"><h2>${esc(brand(p))}</h2><p>${esc(campaign(p)||typeLabel(p))}</p></div><span class="slide-number">${String(i+1).padStart(2,"0")} / ${String(featured.length).padStart(2,"0")}</span></div>`;bindOpen(el,[p]);el.inert=i!==0;slider.append(el);});
    const slides = [...slider.querySelectorAll(".slide")];
    if (slides.length > 1) {
      let i = 0, timer;
      const motion = matchMedia("(prefers-reduced-motion: reduce)");
      const controls = document.createElement("div");
      controls.className = "hero-controls";
      controls.innerHTML = slides.map((_, n) => `<button type="button" aria-label="대표작 ${n+1}" aria-pressed="${n===0}"></button>`).join("");
      const buttons = [...controls.querySelectorAll("button")];
      const go = n => {
        slides[i].classList.remove("active");
        slides[i].inert = true;
        i = n;
        slides[i].classList.add("active");
        slides[i].inert = false;
        buttons.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
      };
      const schedule = () => {
        clearTimeout(timer);
        if (motion.matches || document.hidden) return;
        timer = setTimeout(() => {
          // Do not switch while a visitor is watching a project or using keyboard focus.
          if (!document.body.classList.contains("project-dialog-open") && !slides[i].matches(":focus-visible") && !document.hidden) {
            go((i+1) % slides.length);
          }
          schedule();
        }, 3000);
      };
      buttons.forEach((b,n) => b.onclick = () => { go(n); schedule(); });
      slider.append(controls);
      document.addEventListener("visibilitychange", schedule);
      motion.addEventListener("change", schedule);
      schedule();
    }
  }
  const grid=document.querySelector("#home-work-grid");if(grid){const ranked=projects.filter(p=>rank(p.selected_order)!==Infinity).sort((a,b)=>rank(a.selected_order)-rank(b.selected_order));const selected=(ranked.length?ranked:projects).slice(0,6);grid.innerHTML="";selected.forEach(p=>grid.append(makeCard([p],true)));}
}
function makeCard(group,home=false){const p=group[0],card=document.createElement("article");card.className=home?"home-work-card":"work-card";const sub=group.length>1?(txt(p.campaign_name)||"캠페인") : campaign(p);card.innerHTML=`${mediaMarkup(p)}<div class="${home?"home-card-meta":"work-meta"}"><div><${home?"h3":"h2"}>${esc(brand(p))}</${home?"h3":"h2"}>${sub?`<p class="project-campaign">${esc(sub)}</p>`:""}<p class="project-category">${esc(typeLabel(p))}${p.production_year?` · ${esc(p.production_year)}`:""}</p></div>${group.length>1?`<span class="project-episodes">${group.length}편 ↗</span>`:'<span class="project-episodes" aria-hidden="true">↗</span>'}</div>`;bindOpen(card,group);return card;}
function renderWork(projects){const grid=document.querySelector("#work-grid"),filters=document.querySelector("#work-filters"),count=document.querySelector("#work-count");if(!grid||!filters)return;const types=[["ALL","All"],["COMMERCIAL FILM","Commercial Film"],["BRAND FILM","Brand Film"],["DIGITAL CONTENTS","Digital Contents"]];filters.innerHTML=types.map(([k,v])=>`<button type="button" class="filter-button" data-filter="${k}" aria-pressed="false">${v}</button>`).join("");const draw=key=>{const visible=key==="ALL"?projects:projects.filter(p=>category(p.type)===key),groups=groupProjects(visible);if(count)count.textContent=`${groups.length}개 프로젝트${groups.length!==visible.length?` · ${visible.length}편`:""}`;filters.querySelectorAll("button").forEach(b=>{const on=b.dataset.filter===key;b.classList.toggle("active",on);b.setAttribute("aria-pressed",on);});grid.replaceChildren();groups.forEach(g=>grid.append(makeCard(g)));if(!groups.length)grid.innerHTML='<p class="empty-projects">등록된 작품이 없습니다.</p>';};filters.addEventListener("click",e=>{const b=e.target.closest("button[data-filter]");if(b)draw(b.dataset.filter);});draw(category(new URLSearchParams(location.search).get("type"))||"ALL");}
function setup(){document.querySelectorAll("[data-filter-link]").forEach(a=>a.href=`work.html?type=${encodeURIComponent(a.dataset.filterLink)}`);document.querySelectorAll(".reveal").forEach(el=>el.classList.add("is-visible"));}
setup();if(document.querySelector("#home-slider,#work-grid")){const projects=await loadProjects();renderHome(projects);renderWork(projects);}
