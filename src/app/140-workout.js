/* ---------- 健身紀錄 ---------- */
const DUMB='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/></svg>';
const WK_PRESET=['飛鳥','哈克','臥推','上斜臥推','深蹲','腿推','腿屈伸','腿彎舉','硬拉','羅馬尼亞硬拉','引體上升','高位下拉','坐姿划船','肩推','側平舉','面拉','二頭彎舉','三頭下壓','臀推','卷腹'];
const WK_BODY=/引體|卷腹|掌上壓|伏地挺身|平板|雙槓/;
let wkId=null,wkDraft={},wkArm='',wkArmT=null,wkTimer=null,geoMissAt=0;
const wkSets=e=>(e&&e.wk||[]).reduce((a,x)=>a+x.s.length,0);
const wkVol=e=>(e&&e.wk||[]).reduce((a,x)=>a+x.s.reduce((b,s)=>b+(+s.w||0)*(+s.r||0),0),0);
const fmtW=w=>+w?`${+(+w).toFixed(2)}kg`:'自重';
const fmtSet=s=>`${fmtW(s.w)} × ${s.r}`;
const mdShort=ds=>{const d=parseYmd(ds);return `${d.getMonth()+1}月${d.getDate()}日`};
const mmss=ms=>{const s=Math.max(0,Math.floor(ms/1000));return Math.floor(s/60)+':'+pad(s%60)};
function wkSummary(e){return e&&e.wk?e.wk.filter(x=>x.s.length).map(x=>`${x.n} ${x.s.length} 組`).join('、'):''}
function wkLast(name,exceptId){let b=null;for(const e of live()){if(e.id===exceptId||!e.wk)continue;const x=e.wk.find(y=>y.n===name&&y.s.length);if(x&&(!b||(e.date+e.start)>(b.e.date+b.e.start)))b={e,x}}return b}
function wkUsage(){const c={};for(const e of live())for(const x of e.wk||[])c[x.n]=(c[x.n]||0)+x.s.length;return c}
const wkEvent=()=>events.find(e=>e.id===wkId&&!e.deleted);
function wkTouch(e){e.wkAt=Date.now();e.updatedAt=e.wkAt;persist();scheduleSync()}
function wkDef(e,x){
  if(wkDraft[x.n])return wkDraft[x.n];
  const s=x.s[x.s.length-1]||(()=>{const h=wkLast(x.n,e.id);return h&&h.x.s[h.x.s.length-1]})();
  return wkDraft[x.n]=s?{w:+s.w||0,r:+s.r||10}:{w:WK_BODY.test(x.n)?0:20,r:10};
}
function wkStart(){
  const d=new Date(),s=hmNow(d);
  if(geoActive()[0]){openWk(geoActive()[0].id);return}
  const ev={id:`wk-${todayStr()}-${s.replace(':','')}`,title:'健身',date:todayStr(),allDay:false,start:s,end:s,location:gymName(),notes:'',
    color:COLORS[3],done:false,wkLive:true,wk:[],updatedAt:+d};
  geoFixEnd(ev);events.push(ev);persist();scheduleSync();geoMissAt=0;render();store.set('cal.wkPrompted',ev.id);toast(`已開始記錄：${gymName()}　${s}`);openWk(ev.id);
}
function maybeWkPrompt(){
  if(DEMO||document.visibilityState!=='visible')return;
  const a=geoActive()[0];if(!a||store.get('cal.wkPrompted','')===a.id)return;
  const o=document.querySelector('.overlay.show');if(o&&o.id!=='ovBrief')return;if(o)closeOv(o);
  store.set('cal.wkPrompted',a.id);openWk(a.id);
}
function openWk(id){
  wkId=id;wkDraft={};wkArm='';if(!wkEvent())return;
  renderWk();openOv('#ovWk');clearInterval(wkTimer);
  wkTimer=setInterval(()=>{if(!$('#ovWk').classList.contains('show')){clearInterval(wkTimer);return}wkClock()},1000);
}
function wkClock(){
  const e=wkEvent(),el=document.getElementById('wkClock');if(!e||!el)return;
  const on=(e.geo||e.wkLive)&&!e.geoOut;
  if(!on){el.textContent=`${fmtTime(e)}${e.location?'　'+e.location:''}`;return}
  const last=Math.max(0,...(e.wk||[]).flatMap(x=>x.s.map(s=>s.t||0)));
  el.textContent=`已進行 ${durTxt(geoElapsed(e))}`+(last&&Date.now()-last<3*3600e3?`　距上一組 ${mmss(Date.now()-last)}`:'');
}
function renderWk(){
  const e=wkEvent();if(!e){closeOv($('#ovWk'));return}
  const on=(e.geo||e.wkLive)&&!e.geoOut,list=e.wk||[],vol=wkVol(e);
  let h=`<div class="wk-head"><div class="wh"><b>${on?esc(e.title)+'中':esc(e.title)+'　'+mdShort(e.date)}</b><span id="wkClock"></span></div><div class="wk-tot"><b>${wkSets(e)}</b><span>組</span></div><div class="wk-tot"><b>${vol>=10000?(vol/1000).toFixed(1)+'k':Math.round(vol)}</b><span>總重量 kg</span></div></div>`;
  if(!list.length)h+=`<div class="wk-empty">從下方選擇動作開始記錄。每做完一組，按一下「記錄」即可。</div>`;
  list.forEach((x,i)=>{
    const d=wkDef(e,x),best=x.s.reduce((p,q)=>(+q.w||0)>(+p.w||0)?q:p,x.s[0]),last=wkLast(x.n,e.id);
    h+=`<div class="wkx" data-i="${i}"><div class="wkx-h"><b>${esc(x.n)}</b><span>${x.s.length?`${x.s.length} 組　最重 ${fmtSet(best)}`:'未有紀錄'}</span>${x.s.length?'':`<button class="wkx-rm" data-wkrm="${i}">移除</button>`}</div>`+
      (last?`<div class="wkx-last">上次 ${mdShort(last.e.date)}：${last.x.s.map(s=>fmtSet(s)).slice(0,4).join('、')}${last.x.s.length>4?' …':''}</div>`:'')+
      `<div class="wkx-sets">${x.s.map((s,j)=>`<button class="${wkArm===i+'|'+j?'arm':''}" data-wkdel="${i}|${j}" aria-label="第 ${j+1} 組，點兩下刪除">${wkArm===i+'|'+j?'再按刪除':`<i>${j+1}</i>${fmtSet(s)}`}</button>`).join('')}</div>`+
      `<div class="wkx-ctl"><div class="stp"><button data-wkstep="${i}|w|-1" aria-label="減重量">−</button><input data-wkin="${i}|w" inputmode="decimal" value="${d.w}" aria-label="重量"><small>kg</small><button data-wkstep="${i}|w|1" aria-label="加重量">＋</button></div>`+
      `<div class="stp"><button data-wkstep="${i}|r|-1" aria-label="減次數">−</button><input data-wkin="${i}|r" inputmode="numeric" value="${d.r}" aria-label="次數"><small>次</small><button data-wkstep="${i}|r|1" aria-label="加次數">＋</button></div>`+
      `<button class="wkx-go" data-wkadd="${i}">記錄第 ${x.s.length+1} 組</button></div></div>`;
  });
  const have=new Set(list.map(x=>x.n)),use=wkUsage();
  const opts=[...new Set([...Object.keys(use).sort((a,b)=>use[b]-use[a]),...WK_PRESET])].filter(n=>!have.has(n)).slice(0,14);
  h+=`<div class="wk-lbl">加入動作</div><div class="wk-chips">${opts.map(n=>`<button class="${use[n]?'used':''}" data-wkp="${esc(n)}">${esc(n)}</button>`).join('')}</div>`+
    `<div class="wk-cus"><input id="wkCustom" placeholder="其他動作，例如：器械划船" enterkeyhint="done" autocomplete="off"><button id="wkCustomGo" aria-label="加入動作">＋</button></div>`;
  $('#wkBody').innerHTML=h;$('#wkEnd').style.display=on?'':'none';wkClock();
}
function wkAddEx(name){
  const e=wkEvent();name=String(name||'').trim().slice(0,30);if(!e||!name)return;
  e.wk=e.wk||[];let i=e.wk.findIndex(x=>x.n===name);
  if(i<0){e.wk.push({n:name,s:[]});i=e.wk.length-1;wkTouch(e)}
  renderWk();const b=document.querySelector(`#wkBody .wkx[data-i="${i}"]`);if(b)b.scrollIntoView({behavior:'smooth',block:'center'});
}
$('#wkBody').addEventListener('click',ev=>{
  const e=wkEvent();if(!e)return;const T=s=>ev.target.closest(s);let b;
  if(b=T('[data-wkp]')){wkAddEx(b.dataset.wkp);return}
  if(T('#wkCustomGo')){wkAddEx($('#wkCustom').value);return}
  if(b=T('[data-wkstep]')){const[i,k,dir]=b.dataset.wkstep.split('|'),x=e.wk[+i],d=wkDef(e,x);
    d[k]=k==='w'?Math.max(0,Math.round((+d[k]+dir*2.5)*100)/100):Math.max(1,+d[k]+ +dir);
    const inp=document.querySelector(`[data-wkin="${i}|${k}"]`);if(inp)inp.value=d[k];return}
  if(b=T('[data-wkadd]')){const i=+b.dataset.wkadd,x=e.wk[i],d=wkDef(e,x);
    x.s.push({w:+d.w||0,r:Math.max(1,Math.round(+d.r||1)),t:Date.now()});wkTouch(e);wkArm='';renderWk();
    try{navigator.vibrate&&navigator.vibrate(12)}catch(_){}
    if(view==='todo'){const y=window.scrollY;render();window.scrollTo(0,y)}return}
  if(b=T('[data-wkdel]')){const k=b.dataset.wkdel;
    if(wkArm===k){const[i,j]=k.split('|').map(Number);e.wk[i].s.splice(j,1);wkArm='';wkTouch(e);renderWk();if(view==='todo')render();return}
    wkArm=k;renderWk();clearTimeout(wkArmT);wkArmT=setTimeout(()=>{if(wkArm===k){wkArm='';renderWk()}},2500);return}
  if(b=T('[data-wkrm]')){e.wk.splice(+b.dataset.wkrm,1);wkTouch(e);renderWk();return}
});
$('#wkBody').addEventListener('input',ev=>{
  const t=ev.target.closest('[data-wkin]');if(!t)return;const e=wkEvent();if(!e)return;
  const[i,k]=t.dataset.wkin.split('|'),d=wkDef(e,e.wk[+i]),v=parseFloat(t.value);if(!isNaN(v))d[k]=v;
});
$('#wkBody').addEventListener('keydown',ev=>{if(ev.key==='Enter'&&ev.target.id==='wkCustom'){ev.preventDefault();wkAddEx(ev.target.value)}});
$('#wkEnd').onclick=()=>{const id=wkId;closeOv($('#ovWk'));geoEnd(id)};
$('#wkOpenEd').onclick=()=>{const ev=editing;if(!ev)return;closeOv($('#ovEdit'));openWk(ev.id)};
function trainCard(s){
  const W=[];for(let i=7;i>=0;i--)W.push([ymd(addDays(s,-7*i)),ymd(addDays(s,-7*i+6))]);
  const m={};
  for(const e of live()){
    if(!e.wk||e.date<W[0][0]||e.date>W[7][1])continue;const wi=W.findIndex(([a,b])=>e.date>=a&&e.date<=b);
    for(const x of e.wk){if(!x.s.length)continue;
      const o=m[x.n]=m[x.n]||{n:x.n,w:Array(8).fill(0),best:0,last:null};o.w[wi]+=x.s.length;
      for(const st of x.s)o.best=Math.max(o.best,+st.w||0);
      if(!o.last||(e.date+e.start)>o.last.k)o.last={k:e.date+e.start,date:e.date,top:x.s.reduce((p,q)=>(+q.w||0)>(+p.w||0)?q:p,x.s[0]),n:x.s.length};
    }
  }
  const sum=o=>o.w.reduce((a,b)=>a+b,0),rows=Object.values(m).sort((a,b)=>b.w[7]-a.w[7]||sum(b)-sum(a));
  if(!rows.length)return '';
  const tot=rows.reduce((a,o)=>a+o.w[7],0),mx=Math.max(1,...rows.flatMap(o=>o.w));
  return `<section class="glass"><div class="ptitle">訓練統計<span>本週共 ${tot} 組</span></div><div class="trn"><div class="trn-h"><span>動作</span><span>最近 8 週組數</span><span>本週</span><span>最重</span></div>`+
    rows.slice(0,10).map(o=>`<div class="trn-r"><b>${esc(o.n)}</b><span class="spk" aria-label="最近 8 週：${o.w.join('、')} 組">${o.w.map((v,i)=>`<i class="${i===7?'cur':''}" style="height:${v?Math.max(16,v/mx*100):8}%;opacity:${v?1:.25}"></i>`).join('')}</span><em>${o.w[7]} 組</em><small>${o.best?fmtW(o.best):'自重'}</small></div><div class="trn-l">上次 ${mdShort(o.last.date)}：${o.last.n} 組，最重 ${fmtSet(o.last.top)}</div>`).join('')+
    `</div></section>`;
}

