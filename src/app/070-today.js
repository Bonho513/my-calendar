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
  return `<div class="td ${e.done?'done':''} ${o.now?'now':''}" data-id="${e.id}" style="--c:${e.color||COLORS[0]}" tabindex="0"><button class="chk ${e.done?'on':''}" data-done="${e.id}" aria-label="標記完成"></button>${tm}<div class="bar"></div><div class="b"><div class="ti">${esc(e.title)}</div>${meta?`<div class="meta">${esc(meta)}</div>`:''}${ntChip(ntMatches(e))}</div>${o.act||''}</div>`;
}
function greetHTML(){
  const t=todayStr(),todo=eventsOn(t).filter(e=>!e.done),od=overdueList(),all=eventsOn(t);
  const line=todo.length?`今日共有 ${todo.length} 項待辦`:all.length?'今日待辦已全部完成':'今日暫無安排';
  const wd=parseYmd(t).getDay(),hs=holOn(t),nx=holNext(t,90);
  let tags=hs.map(x=>`<span class="daytag ${x.type==='own'?'leave':'hol'}">${HOL_T[x.type]||'公眾假期'}：${esc(x.name)}</span>`).join('');
  if(!hs.length&&(wd===0||wd===6))tags+=`<span class="daytag ${wd===6?'sat':'sun'}">週末</span>`;
  if(nx)tags+=`<span class="daytag">下個假期：${md(nx.ds).replace(/ 星期.$/,'')} ${esc(nx.hs.map(x=>x.name).join('、'))}（${Math.round((parseYmd(nx.ds)-parseYmd(t))/864e5)} 天後）</span>`;
  return `<div class="greet"><b>${greetWord()}，${line}</b><span>${md(t)}${od.length?`　另有 ${od.length} 項逾期事項`:''}</span>${tags?`<div class="tags">${tags}</div>`:''}</div>`;
}
function renderTodo(){
  const t=todayStr(),tm=ymd(addDays(new Date(),1)),evening=new Date().getHours()>=18;
  const today=eventsOn(t).filter(e=>!e.nt),todo=today.filter(e=>!e.done),done=today.filter(e=>e.done);
  const tmr=eventsOn(tm).filter(e=>!e.done&&!e.nt),od=overdueList(),{cur,next}=nowNext();
  const pct=today.length?Math.round(done.length/today.length*100):0,C=2*Math.PI*48;
  let nx;
  if(cur)nx=`<div class="nextup"><small>進行中<span class="tag">剩餘 ${durTxt(spanOf(cur)[1]-nowMin())}</span></small><b>${esc(cur.title)}</b>　${cur.start}${cur.end?'–'+cur.end:''}</div>`;
  else if(next)nx=`<div class="nextup"><small>下一項<span class="tag">${durTxt(toMin(next.start)-nowMin())}後開始</span></small><b>${esc(next.title)}</b>　${next.start}${next.location?'　'+esc(next.location):''}</div>`;
  else if(todo.length)nx=`<div class="nextup"><small>今日尚餘</small><b>${todo.length} 項待辦</b></div>`;
  else if(today.length)nx=`<div class="nextup"><small>已完成</small><b>今日待辦已全部完成</b></div>`;
  else nx=`<div class="nextup"><small>今日</small><b>暫無安排，可於上方新增</b></div>`;
  let h=`<div class="narrow stack-v">`;
  h+=`<div><div class="qadd"><input id="qIn" placeholder="新增待辦事項，例如：星期五前提交報告" enterkeyhint="send" autocomplete="off"><button class="send" id="qGo" aria-label="加入"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg></button></div><div class="qhint">${aiReady()?'AI 將自動辨識日期與時間，例如「明天下午三點開會」「下星期五提交報告」':'尚未設定 AI：事項將直接加入今日。於設定填入 DeepSeek API Key 後即可自動辨識日期'}</div></div>`;
  h+=cloudCard();
  h+=gymCard();
  h+=`<section class="glass todaycard"><div class="ring sm"><svg viewBox="0 0 120 120"><defs><linearGradient id="rg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3D6BFF"/><stop offset="1" stop-color="#4FE3FF"/></linearGradient></defs><circle cx="60" cy="60" r="48" fill="none" stroke="rgba(130,160,255,.12)" stroke-width="12"/><circle cx="60" cy="60" r="48" fill="none" stroke="url(#rg2)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${pct/100*C} ${C}" style="filter:drop-shadow(0 0 6px rgba(79,227,255,.6))"/></svg><div class="rv"><b>${today.length?pct:'—'}<small>${today.length?'%':''}</small></b></div></div><div class="tc-b"><div class="big">今日進度 <em>${done.length}</em> / ${today.length}</div>${nx}</div></section>`;
  h+=listCard();
  h+=noteCard();
  h+=spaceTiles();
  if(od.length)h+=`<section class="glass sect warn"><div class="sh"><b>逾期事項</b><span class="cnt">${od.length}</span><button class="r" data-moveall="${t}">全部改至今日</button></div>${od.map(e=>tdRow(e,{showDate:true,act:`<button class="act" data-move="${e.id}|${t}">改至今日</button>`})).join('')}</section>`;
  h+=`<section class="glass sect"><div class="sh"><b>今日待辦</b><span class="cnt">${todo.length}</span><span class="sd">${md(t)}</span><button class="r" data-add="${t}">＋ 新增</button></div>`+
    (todo.length?todo.map(e=>tdRow(e,{now:cur&&e.id===cur.id})).join(''):`<div class="sempty">${today.length?'今日待辦已全部完成。':'今日暫無待辦事項。'}</div>`)+
    (done.length?`<details class="donefold"><summary>已完成 ${done.length} 項（點選展開）</summary>${done.map(e=>tdRow(e)).join('')}</details>`:'')+
    (remCandidates(t).length?`<button class="more-btn" data-remday="${t}">${BELL}將今日未開始的事項加入 iPhone 提醒事項</button>`:'')+`</section>`;
  h+=`<section class="glass sect tmr"><div class="sh"><b>明日待辦</b><span class="cnt">${tmr.length}</span><span class="sd">${md(tm)}</span>${evening&&tmr.length?'<span class="badge">明日預告</span>':''}<button class="r" data-add="${tm}">＋ 新增</button></div>`+
    (tmr.length?tmr.map(e=>tdRow(e)).join(''):`<div class="sempty">明日暫無安排。</div>`)+
    (remCandidates(tm).length?`<button class="more-btn" data-remday="${tm}">${BELL}將明日事項加入 iPhone 提醒事項</button>`:'')+`</section>`;
  const from=ymd(addDays(new Date(),2)),to=ymd(addDays(new Date(),60));
  const fut=live().filter(e=>!e.done&&!e.nt&&e.date>=from&&e.date<=to).sort((a,b)=>(a.date+sortKey(a)).localeCompare(b.date+sortKey(b)));
  const shown=futExpanded?fut:fut.slice(0,12);
  h+=`<section class="glass sect"><div class="sh"><b>後續待辦</b><span class="cnt">${fut.length}</span><span class="sd">未來 60 日</span></div>`;
  if(!fut.length)h+=`<div class="sempty">暫無後續安排。事項將於前一日自動移至「明日待辦」。</div>`;
  let lastD='';
  for(const e of shown){if(e.date!==lastD){lastD=e.date;const hs=holOn(e.date);h+=`<div class="dgroup ${dayCls(e.date)}"><b>${relLabel(e.date)}</b>${md(e.date)}${hs.length?`<span class="dh">${esc(hs.map(x=>x.name).join('、'))}</span>`:''}</div>`}h+=tdRow(e)}
  if(fut.length>shown.length)h+=`<button class="more-btn" data-futmore>顯示全部 ${fut.length} 項</button>`;
  h+=`</section></div>`;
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
  const btn=$('#qGo');btn.disabled=true;btn.innerHTML='<span class="spin" style="margin:0;color:#061032"></span>';inp.disabled=true;
  ctxDate=null;
  const last=await send(text);
  const y=window.scrollY;render();window.scrollTo(0,y);
  if(!last)return;
  if(last.error){$('#qIn').value=text;toast(last.text,4500);return}
  const rs=(last.results||[]).filter(r=>r.type!=='delete');
  if(last.results&&last.results.length){const r=rs[0]||last.results[0];toast(`${{add:'已加入',update:'已修改',delete:'已刪除',todo:'已加入清單',tdone:'已完成',note:'已記低',nused:'已使用'}[r.type]}：${r.snap.title}${r.snap.date?`（${md(r.snap.date)}）`:''}${last.results.length>1?`等 ${last.results.length} 項`:''}`,3200)}
  else setView('ai');
}

