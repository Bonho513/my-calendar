/* ---------- 人生規劃 ---------- */
const LF_AREAS=[['事業','#4F7BFF'],['學習','#A98BFF'],['健康','#3FE0A5'],['財務','#FFC94D'],['家庭','#FF6F9C'],['人際','#FF9E5E'],['興趣','#3FD3F0'],['旅遊','#8FB4FF']];
const LF_HZ=[['y1','今年'],['y3','三年內'],['y5','五年內'],['life','人生']];
const LF_EX=['考取專業證書','存夠一筆儲蓄','完成半馬拉松','學一種新語言','同家人去旅行'];
const ICON_MTN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20l6.5-11 4 6.5 2.5-4L21 20z"/><path d="M14 4v5M14 4l4 1.5L14 7"/></svg>';
const ICON_LOCK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.5"/></svg>';
const TT_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M7 13h3M14 13h3M7 17h3"/></svg>';
const NT_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/></svg>';
const ICON_STAR='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
const lfLeft=g=>g.due?Math.round((parseYmd(g.due)-parseYmd(todayStr()))/864e5):null;
const ICON_COPY='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/></svg>';
const ICON_NOTE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h8l4 4v13H6z"/><path d="M9 12h6M9 16h4"/></svg>';
const lfGoals=()=>events.filter(e=>e.cfg==='goal'&&!e.deleted).sort((a,b)=>(a.order||0)-(b.order||0));
const lfAchs=()=>events.filter(e=>e.cfg==='ach'&&!e.deleted);
const lfC=i=>(LF_AREAS[i]||LF_AREAS[0])[1];
const lfN=i=>(LF_AREAS[i]||LF_AREAS[0])[0];
const lfProg=g=>{const s=g.steps||[];return g.status==='done'?1:s.length?s.filter(x=>x.done).length/s.length:0};
let lfTab='plan',lfCur=null,lfSteps=[],lfArea=0,lfHz='y1',acCur=null,acArea=0;
function lfFeed(){
  return [...lfAchs().map(a=>({k:'a',id:a.id,date:a.date||'',title:a.title,area:a.area||0,note:a.note||''})),
    ...lfGoals().filter(g=>g.status==='done').map(g=>({k:'g',id:g.id,date:g.doneAt||'',title:g.title,area:g.area||0,note:g.why||''}))]
    .sort((a,b)=>b.date.localeCompare(a.date));
}
function lfRerender(){if($('#ovLife').classList.contains('show'))renderLife();if(view==='todo'){const y=window.scrollY;render();window.scrollTo(0,y)}}
function spaceTiles(){
  const act=lfGoals().filter(g=>g.status!=='done'),feed=lfFeed(),h=vtHead(),all=ntAll();
  const near=act.filter(g=>g.due&&g.due>=todayStr()).sort((a,b)=>a.due.localeCompare(b.due))[0],nl=near?lfLeft(near):null;
  const ls=near&&nl<=60?(nl===0?`「${near.title}」今日到期`:`「${near.title}」尚餘 ${nl} 日`):act.length?`${act.length} 個目標進行中`:feed.length?`${feed.length} 項足跡`:'目標及足跡';
  const cps=all.filter(n=>n.kind==='coupon'&&!n.used&&!(ntDays(n)<0)).length;
  const row=(attr,ic,t,sub)=>`<button class="mrow" ${attr}><i>${ic}</i><b>${t}</b><span>${esc(sub)}</span><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button>`;
  return reviewBanner()+`<section class="grp more"><div class="gh"><b>更多</b></div><div class="gl">`+
    row('data-ttopen',TT_ICON,'上課時間表',ttSummary())+
    row('data-ntopen',NT_ICON,'記事',all.length?(cps?`${cps} 張優惠券未使用`:`${all.length} 項`):'優惠券、會員號碼')+
    row('data-lfopen',ICON_MTN,'人生規劃',ls)+
    row('data-vtopen',ICON_LOCK,'備忘錄',h?`已加密　${vtRecs().length} 項`:'加密保存密碼')+`</div></section>`;
}
function lfDue(g){
  if(!g.due)return '';const d=parseYmd(g.due),act=g.status!=='done',late=act&&g.due<todayStr(),n=lfLeft(g);
  const t=late?'已過目標日期':act&&n===0?'今日到期':act&&n<=30?`尚餘 ${n} 日`:`${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日前`;
  return `<span class="lf-due ${late?'late':''}">${t}</span>`;
}
function lfGoalCard(g){
  const s=g.steps||[],dn=s.filter(x=>x.done).length,nx=s.find(x=>!x.done),p=Math.round(lfProg(g)*100);
  return `<button class="lf-goal" data-lfgoal="${g.id}" style="--c:${cv(lfC(g.area))}"><div class="lf-gt"><span class="lf-area"><i></i>${lfN(g.area)}</span>${lfDue(g)}</div><b>${esc(g.title)}</b>`+
    `<div class="lf-prog"><i style="width:${p}%"></i></div><div class="lf-gs"><span>${s.length?`${dn} / ${s.length} 步`:'未加步驟'}</span>${nx?`<span class="nx">下一步：${esc(nx.t)}</span>`:''}</div></button>`;
}
function renderLife(){
  const now=new Date(),y=now.getFullYear(),y0=new Date(y,0,1),y1=new Date(y+1,0,1),yp=Math.floor((now-y0)/(y1-y0)*100);
  const goals=lfGoals(),act=goals.filter(g=>g.status!=='done'),done=goals.filter(g=>g.status==='done'),feed=lfFeed();
  const thisYear=feed.filter(f=>f.date.slice(0,4)===String(y)).length;
  let h=`<div class="lf-year"><div class="lf-yt"><b>${y}</b><span>今年已過 ${yp}%</span></div><div class="lf-ybar"><i style="width:${yp}%"></i></div>`+
    `<div class="lf-stats"><div><b>${thisYear}</b><span>今年完成</span></div><div><b>${act.length}</b><span>進行中目標</span></div><div><b>${feed.length}</b><span>累計足跡</span></div></div></div>`;
  h+=`<button class="rv-banner sm" data-rvopen=""><i>${ICON_REVIEW}</i><span><b>每週回顧</b><small>${rvRec(startOfWeekStr())?'已寫本週回顧':'看看這星期完成了甚麼'}</small></span></button>`;
  h+=`<div class="ntseg"><button data-lftab="plan" class="${lfTab==='plan'?'on':''}">規劃未來</button><button data-lftab="feed" class="${lfTab==='feed'?'on':''}">我的足跡</button></div>`;
  if(lfTab==='plan'){
    h+=`<div class="lf-act"><button class="btn primary" data-lfnew>＋ 新目標</button></div>`;
    if(!act.length)h+=`<div class="lf-empty">寫下想達成的目標，再拆成小步驟，逐步完成。<div class="lf-ex">${LF_EX.map(t=>`<button data-lfex="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>`;
    for(const [k,n] of LF_HZ){const gs=act.filter(g=>(g.hz||'y1')===k);if(!gs.length)continue;h+=`<div class="lf-grp"><h5>${n}<em>${gs.length}</em></h5>${gs.map(lfGoalCard).join('')}</div>`}
    if(done.length)h+=`<details class="lf-done"><summary>已達成 ${done.length} 個目標</summary>${done.map(lfGoalCard).join('')}</details>`;
  }else{
    h+=`<div class="lf-act"><button class="btn primary" data-lfachnew>＋ 記錄成就</button></div>`;
    if(!feed.length)h+=`<div class="lf-empty">記低完成過的事，無論大小，日後回望就是自己的足跡。達成的目標亦會自動加入。</div>`;
    let yr='';
    for(const f of feed){
      const fy=f.date.slice(0,4)||'未有日期';
      if(fy!==yr){if(yr)h+='</div>';yr=fy;h+=`<div class="lf-yr"><b>${fy}</b><span>${feed.filter(x=>(x.date.slice(0,4)||'未有日期')===fy).length} 項</span></div><div class="lf-yg">`}
      const d=f.date?parseYmd(f.date):null;
      h+=`<button class="lf-ach" ${f.k==='g'?`data-lfgoal="${f.id}"`:`data-lfach="${f.id}"`} style="--c:${cv(lfC(f.area))}"><div class="lf-dt">${d?`<b>${d.getDate()}</b><span>${d.getMonth()+1}月</span>`:'<b>—</b>'}</div>`+
        `<div class="lf-ab"><b>${esc(f.title)}</b><div class="tags"><span class="lf-area"><i></i>${lfN(f.area)}</span>${f.k==='g'?'<span class="lf-tag">目標達成</span>':''}</div>${f.note?`<p>${esc(f.note)}</p>`:''}</div></button>`;
    }
    if(yr)h+='</div>';
  }
  $('#lfBody').innerHTML=h;
}
function openLife(tab){if(tab)lfTab=tab;renderLife();openOv('#ovLife')}
function lfAreaBtns(sel,cur){$(sel).innerHTML=LF_AREAS.map(([n,c],i)=>`<button data-${sel==='#glArea'?'glarea':'acarea'}="${i}" class="${i===cur?'on':''}" style="--c:${cv(c)}"><i></i>${n}</button>`).join('')}
function glRenderSteps(){
  $('#glSteps').innerHTML=lfSteps.map((x,i)=>{const e=stepEv(x),d=e?parseYmd(e.date):null;
    const sch=x.done?'':e?`<button class="lf-sch on" data-glsch="${i}">${d.getMonth()+1}月${d.getDate()}日</button>`:`<button class="lf-sch" data-glsch="${i}">排期</button>`;
    return `<div class="lf-step ${x.done?'done':''}"><input type="checkbox" data-glstep="${i}" ${x.done?'checked':''} aria-label="完成"><span>${esc(x.t)}</span>${sch}<button data-gldel="${i}" aria-label="刪除步驟">✕</button></div>`}).join('');
}
function openGoal(id,preset){
  lfCur=id?events.find(e=>e.id===id):null;const g=lfCur||{};
  $('#glHead').textContent=lfCur?(g.status==='done'?'已達成的目標':'編輯目標'):'新目標';
  $('#glTitle').value=g.title||preset||'';$('#glDue').value=g.due||'';$('#glWhy').value=g.why||'';$('#glStepIn').value='';
  lfArea=g.area||0;lfHz=g.hz||'y1';lfSteps=(g.steps||[]).map(x=>({...x}));
  lfAreaBtns('#glArea',lfArea);
  $('#glHz').innerHTML=LF_HZ.map(([k,n])=>`<button data-glhz="${k}" class="${k===lfHz?'on':''}">${n}</button>`).join('');
  glRenderSteps();
  $('#glDel').style.display=lfCur?'':'none';
  $('#glDone').textContent=g.status==='done'?'重新進行':'標記達成';
  openOv('#ovGoal');
}
function glAddStep(){const t=$('#glStepIn').value.trim();if(!t)return;lfSteps.push({id:uid().slice(-6),t,done:false,doneAt:0});$('#glStepIn').value='';glRenderSteps()}
function saveGoal(toggleDone){
  const title=$('#glTitle').value.trim();if(!title){toast('請輸入目標');$('#glTitle').focus();return}
  if($('#glStepIn').value.trim())glAddStep();
  const now=Date.now();let g=lfCur;
  if(!g){g={id:'gl-'+uid().slice(-9),cfg:'goal',status:'active',created:now,order:now};events.push(g)}
  Object.assign(g,{title,area:lfArea,hz:lfHz,due:$('#glDue').value||'',why:$('#glWhy').value.trim(),steps:lfSteps,updatedAt:now});goalStepsToEvents(g);
  let msg='已儲存目標';
  if(toggleDone){if(g.status==='done'){g.status='active';g.doneAt='';msg='已重新進行'}else{g.status='done';g.doneAt=todayStr();msg='恭喜！已加入我的足跡'}}
  persist();scheduleSync();closeOv($('#ovGoal'));lfRerender();toast(msg);
}
function delGoal(){
  if(!lfCur||!confirm('刪除這個目標？'))return;
  const g=lfCur;for(const k of Object.keys(g))if(!['id','cfg'].includes(k))delete g[k];g.deleted=true;g.updatedAt=Date.now();
  persist();scheduleSync();closeOv($('#ovGoal'));lfRerender();toast('已刪除');
}
function openAch(id){
  acCur=id?events.find(e=>e.id===id):null;const a=acCur||{};
  $('#acHead').textContent=acCur?'編輯成就':'記錄成就';
  $('#acTitle').value=a.title||'';$('#acDate').value=a.date||todayStr();$('#acNote').value=a.note||'';
  acArea=a.area||0;lfAreaBtns('#acArea',acArea);
  $('#acDel').style.display=acCur?'':'none';
  openOv('#ovAch');
}
function saveAch(){
  const title=$('#acTitle').value.trim();if(!title){toast('請輸入完成了甚麼');$('#acTitle').focus();return}
  const now=Date.now();let a=acCur;
  if(!a){a={id:'ac-'+uid().slice(-9),cfg:'ach'};events.push(a)}
  Object.assign(a,{title,date:$('#acDate').value||todayStr(),area:acArea,note:$('#acNote').value.trim(),updatedAt:now});
  persist();scheduleSync();closeOv($('#ovAch'));lfTab='feed';lfRerender();toast(acCur?'已儲存':'已加入我的足跡');
}
function delAch(){
  if(!acCur||!confirm('刪除這項紀錄？'))return;
  const a=acCur;for(const k of Object.keys(a))if(!['id','cfg'].includes(k))delete a[k];a.deleted=true;a.updatedAt=Date.now();
  persist();scheduleSync();closeOv($('#ovAch'));lfRerender();toast('已刪除');
}
$('#glSave').onclick=()=>saveGoal(false);
$('#glDone').onclick=()=>saveGoal(true);
$('#glDel').onclick=delGoal;
$('#glStepAdd').onclick=glAddStep;
$('#glStepIn').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();glAddStep()}});
$('#acSave').onclick=saveAch;
$('#acDel').onclick=delAch;

