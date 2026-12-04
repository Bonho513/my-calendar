/* ---------- render ---------- */
let slideDir='';
function render(){
  if(view==='month')srEnsure(ymd(new Date(cursor.getFullYear(),cursor.getMonth()+1,7)));
  else if(view!=='todo'&&view!=='ai')srEnsure(ymd(addDays(view==='day'?parseYmd(selected):startOfWeek(cursor),13)));
  if(listReconcile()|ntReconcile()|prefsReconcile()|srReconcile()){persist();scheduleSync()}
  document.body.classList.toggle('ai',view==='ai');
  document.body.classList.toggle('todo',view==='todo');
  document.body.classList.toggle('cal',view==='day'||view==='week');
  const isOn=v=>v===view||(v==='cal'&&(view==='day'||view==='week'));
  document.querySelectorAll('.dock [data-v]').forEach(b=>{b.classList.toggle('on',isOn(b.dataset.v));b.setAttribute('aria-current',isOn(b.dataset.v)?'page':'false')});
  document.querySelectorAll('.segv [data-sv]').forEach(b=>b.classList.toggle('on',b.dataset.sv===view));
  const m=$('#main'),t=$('#mtitle');
  if(view==='todo'){
    t.innerHTML=greetHTML();
    m.innerHTML=renderTodo();
  }else if(view==='day'){
    const d=parseYmd(selected);
    t.innerHTML=`<span class="mnum">${d.getDate()}</span><span class="munit">日</span><span class="myear">${d.getMonth()+1}月　星期${WK[d.getDay()]}</span>`;
    m.innerHTML=`<div class="narrow stack-v ${slideDir}">${renderStrip()}${renderDayMetrics(selected)}${renderRemAll(selected)}${renderTimeline(selected)}</div>`;
    if(scrollToNow){scrollToNow=false;requestAnimationFrame(()=>{const el=document.querySelector('.nowline')||document.querySelector('.blk');if(el){const y=el.getBoundingClientRect().top+window.scrollY-window.innerHeight*0.38;window.scrollTo({top:Math.max(0,y)})}})}
  }else if(view==='month'){
    t.innerHTML=`<span class="mnum">${cursor.getMonth()+1}</span><span class="munit">月</span><span class="myear">${cursor.getFullYear()}</span>`;
    m.innerHTML=`<div class="split"><section class="glass month ${slideDir}">${renderMonth()}</section>${renderAgenda(selected)}</div>`;
  }else if(view==='week'){
    const s=startOfWeek(cursor),e=addDays(s,6);
    t.innerHTML=`<span class="mnum">${s.getMonth()+1}</span><span class="munit">月</span><span class="myear">${s.getFullYear()}</span><div class="mrange">${rangeText(s)}</div>`;
    m.innerHTML=`<div class="narrow stack-v ${slideDir}"><section class="glass"><div class="ptitle">每日安排時數<span>按分類堆疊</span></div>${renderBars(s)}</section><section class="glass week">${renderWeek(s)}</section></div>`;
  }else if(view==='stats'){
    const s=startOfWeek(cursor);
    t.innerHTML=`<div class="ai-head"><b>本週概覽</b><span>${rangeText(s)}</span></div>`;
    m.innerHTML=`<div class="${slideDir}">${renderStats(s)}</div>`;
  }else{
    t.innerHTML=aiHead();
    m.innerHTML=`<section class="chat" id="chat"></section>`;
    renderChat();
  }
  slideDir='';
  renderSyncStatus();
}
const rangeText=s=>{const e=addDays(s,6);return `${s.getMonth()+1}月${s.getDate()}日 至 ${e.getMonth()!==s.getMonth()?(e.getMonth()+1)+'月':''}${e.getDate()}日`};

/* --- 日：週條 + 指標 + 時間軸 --- */
function renderStrip(){
  const s=startOfWeek(parseYmd(selected)),today=todayStr();
  let h='<section class="glass strip">';
  for(let i=0;i<7;i++){
    const d=addDays(s,i),ds=ymd(d),load=loadOf(ds);
    h+=`<div class="pill ${dayCls(ds)} ${ds===today?'today':''} ${ds===selected?'sel':''}" data-pick="${ds}" role="button" tabindex="0" aria-label="${d.getMonth()+1}月${d.getDate()}日，約 ${fmtH(load)} 小時"><small>${WK[d.getDay()]}</small><b>${d.getDate()}</b><span class="load"><i style="width:${Math.min(100,load/8*100)}%"></i></span></div>`;
  }
  return h+'</section>';
}
function freeSlots(ds){
  const today=todayStr();if(ds<today)return[];
  let from=8*60;const to=22*60;
  if(ds===today)from=Math.max(from,Math.ceil(nowMin()/15)*15);
  const busy=eventsOn(ds).map(spanOf).filter(Boolean).sort((a,b)=>a[0]-b[0]);
  const out=[];let cur=from;
  for(const[s,e]of busy){if(s-cur>=60&&cur<to)out.push([cur,Math.min(s,to)]);cur=Math.max(cur,e)}
  if(to-cur>=60)out.push([cur,to]);
  return out.filter(([a,b])=>b-a>=60);
}
function renderDayMetrics(ds){
  const evs=eventsOn(ds),timed=evs.filter(e=>!e.allDay);
  const hrs=timed.reduce((a,e)=>a+hoursOf(e),0),tasks=evs.filter(isTask),done=tasks.filter(e=>e.done).length;
  const slots=freeSlots(ds),longest=slots.reduce((a,[x,y])=>Math.max(a,y-x),0)/60;
  return `<div class="metrics">
    <div class="metric"><b>${done}<small>/ ${tasks.length}</small></b><span>已完成</span></div>
    <div class="metric"><b>${fmtH(hrs)}<small>小時</small></b><span>已排時間</span></div>
    <div class="metric"><b>${slots.length?fmtH(longest):'0'}<small>小時</small></b><span>最長空檔</span></div></div>`;
}
function layoutCols(items){
  items.sort((a,b)=>a.s-b.s||b.e-a.e);
  const clusters=[];let cur=[],end=-1;
  for(const it of items){if(cur.length&&it.s>=end){clusters.push(cur);cur=[];end=-1}cur.push(it);end=Math.max(end,it.e)}
  if(cur.length)clusters.push(cur);
  for(const cl of clusters){const cols=[];for(const it of cl){let i=cols.findIndex(x=>x<=it.s);if(i<0){i=cols.length;cols.push(0)}cols[i]=it.e;it.col=i}cl.forEach(it=>it.n=cols.length)}
  return items;
}
function renderTimeline(ds){
  const H=60,evs=eventsOn(ds),allday=evs.filter(e=>e.allDay);
  const items=evs.filter(e=>!e.allDay).map(ev=>{const[s,en]=spanOf(ev);return{ev,s,e:en}});
  const minS=items.length?Math.min(...items.map(i=>i.s)):480,maxE=items.length?Math.max(...items.map(i=>i.e)):1320;
  const sh=Math.min(7,Math.floor(minS/60)),eh=Math.max(23,Math.min(24,Math.ceil(maxE/60)));
  const y=m=>(m-sh*60)/60*H;
  let h='<section class="glass tlwrap">';
  const hsd=holOn(ds);
  if(allday.length||hsd.length)h+=`<div class="allday" style="position:relative"><span class="lbl">全日</span>${hsd.map(x=>`<span class="holtag ${x.type==='own'?'leave':''}" data-holedit="${x.id}">${esc(x.name)}</span>`).join('')}${allday.map(e=>`<span class="adchip ${e.done?'done':''} ${e.nt?'tkt':''}" data-id="${e.id}" style="--c:${cv(e.nt?'#FF9E5E':e.color||COLORS[0])}">${esc(e.title)}</span>`).join('')}</div>`;
  h+=`<div class="tl" style="height:${(eh-sh)*H+8}px">`;
  const nmk=ds===todayStr()?nowMin():-999;
  for(let k=sh;k<=eh;k++){h+=`<div class="hr" style="top:${y(k*60)}px"><span>${Math.abs(k*60-nmk)<18?'':pad(k)+':00'}</span></div>`;if(k<eh)h+=`<div class="hr half" style="top:${y(k*60+30)}px"></div>`}
  for(const[a,b]of freeSlots(ds)){h+=`<div class="free" data-free="${ds}|${fromMin(a)}|${fromMin(b)}" role="button" tabindex="0" style="top:${y(a)+3}px;height:${y(b)-y(a)-6}px">${ICON_PLUS}空檔 ${fmtH((b-a)/60)} 小時　${fromMin(a)}–${fromMin(b)}</div>`}
  for(const it of layoutCols(items)){
    const e=it.ev,top=y(it.s)+1,ht=Math.max(y(it.e)-y(it.s)-3,22),short=ht<44;
    h+=`<div class="blk ${short?'short':''} ${e.done?'done':''} ${e.tt?'tt':''}" data-id="${e.id}" tabindex="0" style="--c:${cv(e.color||COLORS[0])};top:${top}px;height:${ht}px;left:calc(56px + (100% - 64px) * ${it.col/it.n});width:calc((100% - 64px) / ${it.n} - 4px)">
      <button class="bchk ${e.done?'on':''}" data-done="${e.id}" aria-label="標記完成"></button>
      <div class="bt">${esc(e.title)}</div><div class="bm">${fmtTime(e)}${e.location?'　'+esc(e.location):''}</div></div>`;
  }
  if(ds===todayStr()){const nm=nowMin();if(nm>=sh*60&&nm<=eh*60)h+=`<div class="nowline" style="top:${y(nm)}px"><span>${fromMin(nm)}</span></div>`}
  return h+'</div></section>';
}

/* --- 月：熱力圖 --- */
function renderMonth(){
  const first=new Date(cursor.getFullYear(),cursor.getMonth(),1);
  const start=startOfWeek(first),today=todayStr();
  const rows=addDays(start,35).getMonth()===cursor.getMonth()?6:5;
  let h='<div class="dow">'+['一','二','三','四','五','六','日'].map((x,i)=>`<div class="${['','','','','','we sat','we sun'][i]}">${x}</div>`).join('')+'</div><div class="grid">';
  for(let i=0;i<rows*7;i++){
    const d=addDays(start,i),ds=ymd(d),evs=eventsOn(ds),lv=heatLevel(loadOf(ds));
    const hs=holOn(ds),cls=['cell',dayCls(ds),d.getMonth()!==cursor.getMonth()?'out':'',ds===today?'today':'',ds===selected?'sel':''].join(' ');
    h+=`<div class="${cls}" data-day="${ds}" role="button" tabindex="0" style="--heat:${HEAT[lv]}" aria-label="${d.getMonth()+1}月${d.getDate()}日${hs.length?'，'+hs.map(x=>x.name).join('、'):''}，${evs.length} 個行程"><div class="n">${d.getDate()}</div>${hs.length?`<div class="hn ${hs.every(x=>x.type==='own')?'leave':''}">${esc(hs[0].name)}</div>`:''}`;
    /* 月曆格只顯示圓點（最多 4 個），詳情看下方當日清單 */
    if(evs.length)h+=`<div class="dots">${evs.slice(0,4).map(e=>{const n=e.nt&&ntById(e.nt);return `<i class="${e.done?'done':''}" style="--c:${cv(n?'#FF9E5E':e.color||COLORS[0])}"></i>`}).join('')}${evs.length>4?'<em>+</em>':''}</div>`;
    h+='</div>';
  }
  h+='</div>';
  return h;
}
function timeCol(e){
  if(e.allDay)return '<div class="t"><span class="ad">全日</span></div>';
  return `<div class="t"><b>${e.start||''}</b>${e.end||''}</div>`;
}
function evRow(e){
  const ntn=e.nt&&ntById(e.nt);if(ntn)return ntEvRow(e,ntn);
  const parts=[];
  if(e.location)parts.push(`<span>${ICON_PIN}${esc(e.location)}</span>`);
  if(e.notes)parts.push(esc(e.notes));
  return `<div class="ev ${e.done?'done':''} ${e.tt?'tt':''}" data-id="${e.id}" style="--c:${cv(e.color||COLORS[0])}" tabindex="0">${timeCol(e)}<div class="bar"></div><div class="b"><div class="ti">${esc(e.title)}</div>${parts.length?`<div class="sub">${parts.join('\n')}</div>`:''}${ntChip(ntMatches(e))}</div><button class="chk ${e.done?'on':''}" data-done="${e.id}" aria-label="標記完成"></button></div>`;
}
function relLabel(ds){
  const diff=Math.round((parseYmd(ds)-parseYmd(todayStr()))/864e5);
  return {0:'今天','1':'明天','2':'後天','-1':'昨天'}[diff]??(diff>0?`${diff} 天後`:`${-diff} 天前`);
}
function renderAgenda(ds){
  const d=parseYmd(ds),evs=eventsOn(ds);
  return `<section class="glass agenda"><div class="dayhead"><div class="bignum ${dayCls(ds)}">${d.getDate()}</div><div class="daymeta"><b class="${dayCls(ds)}">星期${WK[d.getDay()]}</b><span>${d.getMonth()+1}月<span class="rel">${relLabel(ds)}</span></span>${holOn(ds).length?'':`<button class="hlink" data-holnew="${ds}">設為假期</button>`}</div><button class="addc" data-add="${ds}" aria-label="在當日新增">${ICON_PLUS}</button></div>`+
    holOn(ds).map(x=>`<button class="holbar ${x.type==='own'?'leave':''}" data-holedit="${x.id}"><b>${esc(x.name)}</b><small>${HOL_T[x.type]||'公眾假期'}</small></button>`).join('')+
    (evs.length?evs.map(evRow).join(''):`<div class="empty"><p>當日暫無安排</p><button class="linkbtn" data-askai="${ds}">${ICON_SPARK}交由 AI 安排</button></div>`)+'</section>';
}

/* --- 週：堆疊柱狀圖 + 列表 --- */
function dayCatHours(ds){const a=Array(CATS.length).fill(0);for(const e of eventsOn(ds))a[catIdx(e.color)]+=e.allDay?0:hoursOf(e);return a}
function renderBars(s,maxPx=110){
  const days=[...Array(7)].map((_,i)=>{const ds=ymd(addDays(s,i));return{ds,cats:dayCatHours(ds)}});
  const scale=Math.max(6,...days.map(d=>d.cats.reduce((a,b)=>a+b,0)));
  const today=todayStr();
  return '<div class="bars">'+days.map(({ds,cats})=>{
    const tot=cats.reduce((a,b)=>a+b,0),d=parseYmd(ds);
    const segs=cats.map((h,i)=>h>0?`<i style="height:${h/scale*maxPx}px;background:${COLORS[i]}"></i>`:'').join('');
    return `<div class="bcol ${dayCls(ds)} ${ds===today?'today':''}" data-pick="${ds}" role="button" tabindex="0" aria-label="${d.getMonth()+1}月${d.getDate()}日 ${fmtH(tot)} 小時"><span class="hv">${tot?fmtH(tot)+'h':''}</span><div class="bstack" style="height:${Math.max(4,tot/scale*maxPx)}px">${segs}</div><small>${WK[d.getDay()]}</small></div>`;
  }).join('')+'</div>';
}
function renderWeek(s){
  const today=todayStr();let h='';
  for(let i=0;i<7;i++){
    const d=addDays(s,i),ds=ymd(d),evs=eventsOn(ds);
    const hs=holOn(ds);
    h+=`<div class="wrow ${dayCls(ds)} ${ds===today?'today':''}"><div class="wd" data-pick="${ds}" role="button" tabindex="0" aria-label="開啟${d.getMonth()+1}月${d.getDate()}日時間軸"><small>星期${WK[d.getDay()]}</small><div class="num">${d.getDate()}</div></div><div class="wevs">`+hs.map(x=>`<span class="holtag ${x.type==='own'?'leave':''}" data-holedit="${x.id}">${esc(x.name)}</span>`).join('')+
      (evs.length?evs.map(evRow).join(''):`<div class="wnone" data-add="${ds}"></div>`)+'</div></div>';
  }
  return h;
}

/* --- 概覽 --- */
function rangeEvents(s,n=7){const a=ymd(s),b=ymd(addDays(s,n-1));return live().filter(e=>e.date>=a&&e.date<=b)}
function renderStats(s){
  const evs=rangeEvents(s),prev=rangeEvents(addDays(s,-7));
  const today0=todayStr(),dueEvs=evs.filter(e=>e.date<=today0&&isTask(e)),total=evs.filter(isTask).length,due=dueEvs.length,done=dueEvs.filter(e=>e.done).length,pct=due?Math.round(done/due*100):0;
  const hrs=evs.reduce((a,e)=>a+hoursOf(e),0),phrs=prev.reduce((a,e)=>a+hoursOf(e),0),delta=hrs-phrs;
  let busiest=null,bh=0;for(let i=0;i<7;i++){const ds=ymd(addDays(s,i)),h=eventsOn(ds).reduce((a,e)=>a+hoursOf(e),0);if(h>bh){bh=h;busiest=ds}}
  const C=2*Math.PI*48,dash=pct/100*C;
  const ring=`<section class="glass ringcard"><div class="ring"><svg viewBox="0 0 120 120">
    <circle cx="60" cy="60" r="48" fill="none" stroke="var(--line)" stroke-width="11" style="stroke:var(--surface-2)"/>
    <circle cx="60" cy="60" r="48" fill="none" stroke-width="11" stroke-linecap="round" stroke-dasharray="${dash} ${C}" style="stroke:var(--accent)"/></svg>
    <div class="rv"><b>${due?pct:'—'}<small>${due?'%':''}</small></b><span>截至今日完成率</span></div></div>
    <div class="kv"><div><span>已完成</span><b>${done} / ${due}</b></div><div><span>本週行程</span><b>${total} 個</b></div>
    <div><span>已排時間</span><b>${fmtH(hrs)} 小時${phrs||hrs?`<em class="${delta>=0?'up':'down'}">${delta>=0?'+':''}${fmtH(delta)}</em>`:''}</b></div>
    <div><span>最繁忙的一天</span><b>${busiest?`星期${WK[parseYmd(busiest).getDay()]}`:'—'}</b></div></div></section>`;
  const byCat=Array(CATS.length).fill(0);evs.forEach(e=>byCat[catIdx(e.color)]+=hoursOf(e));
  const order=byCat.map((h,i)=>[h,i]).filter(x=>x[0]>0).sort((a,b)=>b[0]-a[0]);
  const cats=`<section class="glass"><div class="ptitle">時間分配<span>共 ${fmtH(hrs)} 小時</span></div>`+
    (order.length?`<div class="catbar">${order.map(([h,i])=>`<i style="width:${h/hrs*100}%;background:${COLORS[i]}"></i>`).join('')}</div><div class="catlist">${order.map(([h,i])=>`<div class="catrow" style="--c:${cv(COLORS[i])}"><span class="dot"></span><span class="nm">${CATS[i][0]}</span><span class="hv">${fmtH(h)} 小時</span><span class="pc">${Math.round(h/hrs*100)}%</span></div>`).join('')}</div>`:'<div class="none">本週暫無已排定時間的行程。</div>')+'</section>';
  const bars=`<section class="glass"><div class="ptitle">每日負荷<span>點選查看時間軸</span></div>${renderBars(s,96)}</section>`;
  const today=todayStr(),lim=ymd(addDays(new Date(),30)),back=ymd(addDays(new Date(),-30));
  const dues=live().filter(e=>!e.done&&catIdx(e.color)===1&&e.date>=back&&e.date<=lim).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,8);
  const dl=`<section class="glass"><div class="ptitle">截止及考試<span>未來 30 日</span></div>`+(dues.length?dues.map(e=>{
    const diff=Math.round((parseYmd(e.date)-parseYmd(today))/864e5),over=diff<0;
    return `<div class="dl ${over?'overdue':''}" data-goto="${e.date}" style="--c:${cv(e.color)}" role="button" tabindex="0"><div class="cd"><b>${over?-diff:diff}</b><span>${over?'天前':diff===0?'今天':'天後'}</span></div><div class="b"><div class="ti">${esc(e.title)}</div><div class="meta">${fmtDate(e.date)}　${fmtTime(e)}${over?'　已逾期':''}</div></div><button class="chk" data-done="${e.id}" style="--c:${cv(e.color)}" aria-label="標記完成"></button></div>`}).join(''):'<div class="none">未來 30 日沒有截止事項。把行程分類設為「截止」就會顯示在這裡。</div>')+'</section>';
  return `<div class="stats">${ring}${habitCard(s)}${trainCard(s)}${ntStatsCard()}${bars}${cats}${dl}</div>`;
}
function renderSyncStatus(){
  const el=$('#syncStatus');el.classList.toggle('err',!!syncError);el.classList.toggle('busy',!!syncing);document.body.classList.toggle('syncerr',!!syncError&&syncReady());
  if(!syncReady()){el.textContent='';return}
  if(syncing){el.textContent='同步中…';return}
  if(syncError){el.textContent='同步失敗';el.title=syncError;return}
  el.textContent=settings.lastSync?'已同步 '+new Date(settings.lastSync).toLocaleTimeString('zh-HK',{hour:'2-digit',minute:'2-digit'}):'';
}

