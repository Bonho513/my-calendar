/* ---------- 今日：待辦總覽 ---------- */
const md=ds=>{const d=parseYmd(ds);return `${d.getMonth()+1}月${d.getDate()}日 星期${WK[d.getDay()]}`};
const durTxt=m=>m<60?`${Math.max(1,m)} 分鐘`:`${Math.floor(m/60)} 小時${m%60?` ${m%60} 分`:''}`;
const aiReady=()=>!!settings.apiKey||!!(window.claude&&typeof window.claude.use==='function');
function greetWord(){const h=new Date().getHours();return h<5?'晚安':h<12?'早安':h<18?'午安':'晚安'}
function overdueList(){const t=todayStr(),back=ymd(addDays(new Date(),-30));return live().filter(e=>!e.done&&e.src!=='gcal'&&!e.nt&&e.date<t&&e.date>=back&&(e.allDay||!e.start||catIdx(e.color)===1)).sort((a,b)=>(a.date+sortKey(a)).localeCompare(b.date+sortKey(b)))}
function nowNext(){
  const nm=nowMin();let cur=null,next=null;
  for(const e of eventsOn(todayStr())){if(e.done||e.allDay||!e.start||(e.geo&&!e.geoOut))continue;const[s,en]=spanOf(e);
    if(s<=nm&&nm<en){if(!cur)cur=e}else if(s>nm&&!next)next=e}
  return{cur,next};
}
function tdRow(e,o={}){
  const ntn=e.nt&&ntById(e.nt);if(ntn)return ntTdRow(e,ntn,o);
  const tm=o.showDate?`<div class="tm">${parseYmd(e.date).getDate()}日<small>${relLabel(e.date)}</small></div>`
    :e.allDay?`<div class="tm"><span class="ad">全日</span></div>`:`<div class="tm">${e.start||''}<small>${e.end||''}</small></div>`;
  const meta=[o.showDate?fmtTime(e):'',e.location,wkSummary(e)||e.notes].filter(Boolean).join('　');
  return `<div class="td ${e.done?'done':''} ${o.now?'now':''}" data-id="${e.id}" style="--c:${cv(e.color||COLORS[0])}" tabindex="0"><button class="chk ${e.done?'on':''}" data-done="${e.id}" aria-label="標記完成"></button>${tm}<div class="bar"></div><div class="b"><div class="ti">${esc(e.title)}</div>${meta?`<div class="meta">${esc(meta)}</div>`:''}${ntChip(ntMatches(e))}</div>${o.act||''}</div>`;
}
function greetHTML(){
  const t=todayStr(),d=parseYmd(t),hs=holOn(t);
  const tag=hs.length?esc(hs.map(x=>x.name).join('、')):'';
  return `<div class="tdh"><span class="mnum">${d.getDate()}</span><span class="tdh-b"><b>星期${WK[d.getDay()]}</b><span>${d.getMonth()+1}月${tag?`　<em>${tag}</em>`:''}</span></span></div>`;
}
/* 今日頁分組：標題在外、內容在一個圓角組內 */
const grp=(title,{cnt='',act='',cls='',body=''}={})=>`<section class="grp ${cls}"><div class="gh"><b>${title}</b>${cnt!==''?`<span class="cnt">${cnt}</span>`:''}${act}</div><div class="gl">${body}</div></section>`;
function renderTodo(){
  const t=todayStr(),tm=ymd(addDays(new Date(),1)),evening=new Date().getHours()>=18;
  const today=eventsOn(t).filter(e=>!e.nt),todo=today.filter(e=>!e.done),done=today.filter(e=>e.done);
  const tmr=eventsOn(tm).filter(e=>!e.done&&!e.nt),od=overdueList(),{cur,next}=nowNext();
  const pct=today.length?Math.round(done.length/today.length*100):0;
  const nxt=cur?`<span class="nx now">進行中　<b>${esc(cur.title)}</b>　尚餘 ${durTxt(spanOf(cur)[1]-nowMin())}</span>`
    :next?`<span class="nx">下一項　<b>${esc(next.title)}</b>　${next.start}（${durTxt(toMin(next.start)-nowMin())}後）</span>`:'';
  const hn=holNext(t,90),hol=!holOn(t).length&&hn?`<span class="hol">下個假期：${md(hn.ds).replace(/ 星期.$/,'')} ${esc(hn.hs.map(x=>x.name).join('、'))}（${Math.round((parseYmd(hn.ds)-parseYmd(t))/864e5)} 天後）</span>`:'';
  let h=`<div class="narrow tdpage">`;
  h+=`<div class="qadd"><input id="qIn" placeholder="${aiReady()?'新增事項，例如：星期五前交報告':'新增今日待辦'}" enterkeyhint="send" autocomplete="off" aria-label="新增事項"><button class="send" id="qGo" aria-label="加入"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg></button></div>`;
  h+=`<div class="tdsum"><div class="tds-t"><b>${today.length?(todo.length?`今日 ${today.length} 項，已完成 ${done.length} 項`:`今日 ${today.length} 項已全部完成`):'今日暫無安排'}</b>${od.length?`<span class="od">${od.length} 項逾期</span>`:''}</div>`+
    (today.length?`<div class="prog" role="img" aria-label="已完成 ${pct}%"><i style="width:${pct}%"></i></div>`:'')+nxt+hol+`</div>`;
  h+=cloudCard();
  if(od.length)h+=grp('逾期',{cnt:od.length,cls:'warn',act:`<button class="r" data-moveall="${t}">全部改至今日</button>`,body:od.map(e=>tdRow(e,{showDate:true,act:`<button class="act" data-move="${e.id}|${t}">改至今日</button>`})).join('')});
  h+=grp('今日',{cnt:todo.length||'',act:`<button class="r" data-add="${t}">新增</button>`,body:
    (todo.length?todo.map(e=>tdRow(e,{now:cur&&e.id===cur.id})).join(''):`<div class="sempty">${today.length?'全部完成。':'今日暫無待辦。'}</div>`)+
    (done.length?`<details class="donefold"><summary>已完成 ${done.length} 項</summary>${done.map(e=>tdRow(e)).join('')}</details>`:'')});
  if(remCandidates(t).length)h+=`<button class="lnk" data-remday="${t}">將今日未開始的事項加入 iPhone 提醒事項</button>`;
  h+=gymCard(); /* 健身放在今日事項之後，不佔頁頂 */
  h+=listCard();
  h+=grp('明日',{cnt:tmr.length||'',cls:'tmr',act:`<button class="r" data-add="${tm}">新增</button>`,body:
    tmr.length?tmr.map(e=>tdRow(e)).join(''):`<div class="sempty">明日暫無安排。</div>`});
  if(remCandidates(tm).length&&evening)h+=`<button class="lnk" data-remday="${tm}">將明日事項加入 iPhone 提醒事項</button>`;
  const from=ymd(addDays(new Date(),2)),to=ymd(addDays(new Date(),60));
  const fut=live().filter(e=>!e.done&&!e.nt&&e.date>=from&&e.date<=to).sort((a,b)=>(a.date+sortKey(a)).localeCompare(b.date+sortKey(b)));
  if(fut.length){
    const shown=futExpanded?fut:fut.slice(0,6);let body='',lastD='';
    for(const e of shown){if(e.date!==lastD){lastD=e.date;const hs=holOn(e.date);body+=`<div class="dgroup ${dayCls(e.date)}"><b>${relLabel(e.date)}</b>${md(e.date)}${hs.length?`<span class="dh">${esc(hs.map(x=>x.name).join('、'))}</span>`:''}</div>`}body+=tdRow(e)}
    if(fut.length>shown.length)body+=`<button class="more-btn" data-futmore>顯示全部 ${fut.length} 項</button>`;
    h+=grp('之後',{cnt:fut.length,body});
  }
  h+=noteCard();
  h+=spaceTiles();
  h+=`</div>`;
  return h;
}
function moveTo(ids,ds){
  const now=Date.now();let n=0;
  for(const id of ids){const ev=events.find(e=>e.id===id);if(ev){ev.date=ds;ev.updatedAt=now;n++}}
  if(!n)return;persist();scheduleSync();const y=window.scrollY;render();window.scrollTo(0,y);
  if($('#ovBrief').classList.contains('show'))$('#briefBody').innerHTML=briefHTML(briefKind);
  toast(`已將 ${n} 項改至${ds===todayStr()?'今日':md(ds)}`);
}
async function quickAdd(){
  const inp=$('#qIn');if(!inp)return;const text=inp.value.trim();if(!text){inp.focus();return}
  const sample=settings.apiKey?null:await claudeSample();
  if(!settings.apiKey&&!sample){
    events.push({id:uid(),title:text.slice(0,60),date:todayStr(),allDay:true,start:'',end:'',location:'',notes:'',color:colorFor('',text),done:false,updatedAt:Date.now()});
    persist();scheduleSync();render();toast('已加入今日');return;
  }
  const btn=$('#qGo');btn.disabled=true;btn.innerHTML='<span class="spin" style="margin:0;color:var(--on-color)"></span>';inp.disabled=true;
  ctxDate=null;
  const last=await send(text);
  const y=window.scrollY;render();window.scrollTo(0,y);
  if(!last)return;
  if(last.error){$('#qIn').value=text;toast(last.text,4500);return}
  const rs=(last.results||[]).filter(r=>r.type!=='delete');
  if(last.results&&last.results.length){const r=rs[0]||last.results[0];toast(`${{add:'已加入',update:'已修改',delete:'已刪除',todo:'已加入清單',tdone:'已完成',note:'已記低',nused:'已使用'}[r.type]}：${r.snap.title}${r.snap.date?`（${md(r.snap.date)}）`:''}${last.results.length>1?`等 ${last.results.length} 項`:''}`,3200)}
  else setView('ai');
}

