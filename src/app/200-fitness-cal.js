/* ---------- 健身日曆 ---------- */
const FITB=`<button class="gy-ic" data-fitcal aria-label="健身日曆"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8.6 15.4l2.2 2.1 4.6-4.6"/></svg></button>`;
let fitMonth=null,fitSel=null;
const fitIsGym=e=>catIdx(e.color)===3;
function fitLevel(list){const sets=list.reduce((a,e)=>a+wkSets(e),0),h=list.reduce((a,e)=>a+hoursOf(e),0);return sets>=16||h>=1.25?3:sets>=8||h>=.75?2:1}
function fitLastIn(f,l){return live().filter(e=>isWorkout(e)&&e.date>=f&&e.date<=l).map(e=>e.date).sort().pop()}
function openFit(ds){const d=parseYmd(ds||todayStr());fitMonth=new Date(d.getFullYear(),d.getMonth(),1);fitSel=ds||todayStr();renderFit();openOv('#ovFit')}
function fitClick(e){if(e.target.closest('[data-fitcal]')){openFit();return true}return false}
function renderFit(){
  const td=todayStr(),y=fitMonth.getFullYear(),mo=fitMonth.getMonth(),first=ymd(fitMonth),last=ymd(new Date(y,mo+1,0));
  const gs=live().filter(fitIsGym),wo=gs.filter(isWorkout),by={};
  for(const e of wo)(by[e.date]=by[e.date]||[]).push(e);
  const plan=new Set(gs.filter(e=>!isWorkout(e)&&e.date>=td).map(e=>e.date));
  const ms=wo.filter(e=>e.date>=first&&e.date<=last),pn=wo.filter(e=>e.date>=ymd(new Date(y,mo-1,1))&&e.date<=ymd(new Date(y,mo,0))).length;
  const n=ms.length,days=new Set(ms.map(e=>e.date)).size,hrs=ms.reduce((a,e)=>a+hoursOf(e),0),sets=ms.reduce((a,e)=>a+wkSets(e),0);
  let s=n?`本月健身 <b>${n}</b> 次${days!==n?`（${days} 天）`:''}${hrs?`，共 <b>${fmtH(hrs)}</b> 小時`:''}${sets?`${hrs?'、':'，共 '}<b>${sets}</b> 組`:''}。`:(first>td?'這個月尚未開始。':'本月尚未有健身紀錄。');
  if(first<=td&&(n||pn)&&n!==pn)s+=`比上月${n>pn?'多':'少'} <b>${Math.abs(n-pn)}</b> 次。`;
  if(first<=td&&last>=td){
    const lw=wo.filter(e=>e.date<=td).sort((a,b)=>(b.date+(b.start||'')).localeCompare(a.date+(a.start||'')))[0];
    if(lw){const r=relLabel(lw.date);s+=`上一次是${/^\d/.test(r)?' ':''}<b>${r}</b>（${mdShort(lw.date)}）。`}
    let st=0;const w0=startOfWeek(new Date());for(let i=0;i<104;i++){if(weekWorkouts(addDays(w0,-7*i)).length)st++;else if(i===0)continue;else break}
    if(st>=2)s+=`已連續 <b>${st}</b> 週保持運動。`;
  }
  const g0=startOfWeek(fitMonth);let cells='';
  for(let w=0;w<6;w++){
    const ws=addDays(g0,7*w);if(w>0&&ymd(ws)>last)break;
    for(let i=0;i<7;i++){
      const d=addDays(ws,i),ds=ymd(d),l=by[ds]||[],lv=l.length?fitLevel(l):0,pl=!lv&&plan.has(ds);
      const cls=['fd',lv?'w'+lv:'',ds<first||ds>last?'out':'',ds===td?'today':'',ds===fitSel?'sel':'',pl?'plan':''].filter(Boolean).join(' ');
      cells+=`<button class="${cls}" data-fitd="${ds}" aria-label="${mdShort(ds)}${lv?`，健身 ${l.length} 次`:pl?'，已安排健身':''}">${d.getDate()}${l.length>1?`<sup>${l.length}</sup>`:''}</button>`;
    }
    const k=weekWorkouts(ws).length;cells+=`<span class="fit-wk ${k?'on':''}" aria-label="該週 ${k} 次">${k||'–'}</span>`;
  }
  const sel=fitSel,sl=gs.filter(e=>e.date===sel).sort((a,b)=>sortKey(a).localeCompare(sortKey(b)));
  let day=`<div class="fit-day"><h4>${md(sel)}<span>${relLabel(sel)}</span></h4>`;
  if(sl.length)day+=sl.map(e=>{
    const ok=isWorkout(e),h=hoursOf(e),ex=(e.wk||[]).filter(x=>x.s.length);
    const st=ok?'':(e.date>=td?'已安排':'未完成');
    return `<div class="fs ${ok?'':'pending'}"><div class="t"><b>${esc(e.title)}</b><span>${fmtTime(e)}${h?'　'+durTxt(Math.round(h*60)):''}</span></div>${st||e.location?`<div class="loc">${[st,esc(e.location||'')].filter(Boolean).join('　')}</div>`:''}`+
      (ex.length?`<ul>${ex.map(x=>{const top=x.s.reduce((p,q)=>(+q.w||0)>(+p.w||0)?q:p,x.s[0]);return `<li><span>${esc(x.n)}</span><em>${x.s.length} 組　最重 ${fmtSet(top)}</em></li>`}).join('')}</ul>`:'')+
      `<div class="acts"><button class="gy-go" data-fitwk="${e.id}">${ex.length?'查看紀錄':'記錄動作'}</button></div></div>`}).join('');
  else day+=sel>td?`<p class="fit-empty">這天未有安排健身。</p><button class="gy-go" data-fitplan="${sel}">安排健身</button>`:`<p class="fit-empty">這天沒有健身紀錄。</p><button class="gy-go" data-fitlog="${sel}">補記這天的健身</button>`;
  day+='</div>';
  const m={};for(const e of ms)for(const x of e.wk||[]){if(!x.s.length)continue;const o=m[x.n]=m[x.n]||{n:x.n,ses:0,sets:0,best:0};o.ses++;o.sets+=x.s.length;for(const q of x.s)o.best=Math.max(o.best,+q.w||0)}
  const rows=Object.values(m).sort((a,b)=>b.sets-a.sets),mx=Math.max(1,...rows.map(o=>o.sets));
  const ex=rows.length?`<div class="fit-ex"><div class="h">本月動作</div>${rows.map(o=>`<div class="fx" style="--w:${(o.sets/mx*100).toFixed(1)}%"><b>${esc(o.n)}</b><span>${o.ses} 次　${o.sets} 組　${o.best?'最重 '+fmtW(o.best):'自重'}</span><i></i></div>`).join('')}</div>`:'';
  const arrow=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  $('#fitBody').innerHTML=`<div class="fit-nav"><button data-fitm="-1" aria-label="上一個月">${arrow('M15 6l-6 6 6 6')}</button><b>${y}年${mo+1}月</b><button data-fitm="1" aria-label="下一個月">${arrow('M9 6l6 6-6 6')}</button></div>
<p class="fit-sum">${s}</p>
<div class="fit-grid">${['一','二','三','四','五','六','日'].map((w,i)=>`<span class="wh ${i===5?'sat':i===6?'sun':''}">${w}</span>`).join('')}<span class="wh">次</span>${cells}</div>
<div class="fit-leg"><span>較少</span><i class="fd w1"></i><i class="fd w2"></i><i class="fd w3"></i><span>較多</span><i class="fd plan"></i><span>已安排</span></div>
${day}${ex}`;
}
$('#fitBody').onclick=e=>{
  let b=e.target.closest('[data-fitm]');
  if(b){fitMonth=new Date(fitMonth.getFullYear(),fitMonth.getMonth()+(+b.dataset.fitm),1);const td=todayStr(),f=ymd(fitMonth),l=ymd(new Date(fitMonth.getFullYear(),fitMonth.getMonth()+1,0));fitSel=td>=f&&td<=l?td:(fitLastIn(f,l)||f);renderFit();return}
  b=e.target.closest('[data-fitd]');
  if(b){fitSel=b.dataset.fitd;const d=parseYmd(fitSel);if(d.getMonth()!==fitMonth.getMonth()||d.getFullYear()!==fitMonth.getFullYear())fitMonth=new Date(d.getFullYear(),d.getMonth(),1);renderFit();return}
  b=e.target.closest('[data-fitwk]');if(b){closeOv($('#ovFit'));openWk(b.dataset.fitwk);return}
  b=e.target.closest('[data-fitlog]');
  if(b){const pl=(settings.places||[])[0],ev={id:uid(),title:pl&&pl.act||'健身',date:b.dataset.fitlog,allDay:true,start:'',end:'',location:pl?pl.name:'',notes:'補記',done:true,color:COLORS[3],updatedAt:Date.now()};
    events.push(ev);persist();scheduleSync();closeOv($('#ovFit'));const y=window.scrollY;render();window.scrollTo(0,y);openWk(ev.id);toast('已補記，可在此記錄動作');return}
  b=e.target.closest('[data-fitplan]');if(b){closeOv($('#ovFit'));openEditor(null,b.dataset.fitplan,{title:'健身',color:COLORS[3]});return}
};
