/* ---------- 假期 ---------- */
const HOL_T={ph:'公眾假期',comp:'補假',own:'自訂假期'};
const holCfg=()=>events.find(e=>e.id==='cfg-holidays'&&!e.deleted);
function holList(){const c=holCfg();return c&&Array.isArray(c.list)?c.list:[]}
function holSave(list){
  let c=events.find(e=>e.id==='cfg-holidays');
  if(!c){c={id:'cfg-holidays',cfg:'holidays',list:[]};events.push(c)}
  c.deleted=false;c.list=list;c.updatedAt=Date.now();persist();scheduleSync();
}
const holEnd=h=>h.end&&h.end>=h.date?h.end:h.date;
function holOn(ds){
  const out=[],md_=ds.slice(5);
  for(const h of holList()){
    if(!h||!okDate(h.date))continue;const a=h.date,b=holEnd(h);
    if(h.yearly){const am=a.slice(5),bm=b.slice(5);if(am<=bm?(md_>=am&&md_<=bm):(md_>=am||md_<=bm))out.push(h)}
    else if(ds>=a&&ds<=b)out.push(h);
  }
  return out;
}
function dayCls(ds){
  const w=parseYmd(ds).getDay(),hs=holOn(ds),c=[];
  if(w===6)c.push('sat');if(w===0)c.push('sun');
  if(hs.some(x=>x.type!=='own'))c.push('hol');else if(hs.length)c.push('leave');
  return c.join(' ');
}
function holNext(from,days){for(let i=1;i<=days;i++){const ds=ymd(addDays(parseYmd(from),i)),hs=holOn(ds);if(hs.length)return{ds,hs}}return null}
function holUpcoming(days){const out=[],t=new Date();for(let i=0;i<=days;i++){const ds=ymd(addDays(t,i)),hs=holOn(ds);if(hs.length)out.push({ds,names:hs.map(x=>x.name).join('、')})}return out}
function holNextOcc(h){
  const t=todayStr();if(!h.yearly)return{s:h.date,e:holEnd(h)};
  const len=Math.round((parseYmd(holEnd(h))-parseYmd(h.date))/864e5);
  for(let y=+t.slice(0,4)-1;y<=+t.slice(0,4)+1;y++){const s=y+h.date.slice(4),e=ymd(addDays(parseYmd(s),len));if(e>=t)return{s,e}}
  return{s:h.date,e:holEnd(h)};
}
function renderHolList(){
  const el=$('#holList');if(!el)return;const t=todayStr();
  const rows=holList().map(h=>({h,...holNextOcc(h)})).sort((a,b)=>a.s.localeCompare(b.s));
  const up=rows.filter(r=>r.e>=t),past=rows.filter(r=>r.e<t).reverse();
  const row=r=>{const d=parseYmd(r.s),span=r.e!==r.s?`至 ${mdShort(r.e)}　`:'';
    return `<button class="hol-row ${r.h.type==='own'?'leave':''} ${r.e<t?'past':''}" data-holid="${r.h.id}"><div class="hd"><b>${d.getMonth()+1}/${d.getDate()}</b><small>星期${WK[d.getDay()]}</small></div><div class="hb"><b>${esc(r.h.name)}</b><span>${HOL_T[r.h.type]||'公眾假期'}　${span}${r.h.yearly?'每年重複':r.s.slice(0,4)+' 年'}</span></div></button>`};
  let h='',yr='';
  for(const r of up){const y=r.s.slice(0,4);if(y!==yr){yr=y;h+=`<div class="hol-yr">${y} 年</div>`}h+=row(r)}
  if(past.length)h+=`<details class="donefold"><summary>已過去的假期 ${past.length} 項</summary>${past.map(row).join('')}</details>`;
  el.innerHTML=h||'<p class="hint" style="margin:0 0 12px">尚未加入假期。</p>';
}
$('#holList').onclick=e=>{const b=e.target.closest('[data-holid]');if(b)openHol(holList().find(x=>x.id===b.dataset.holid))};
let hlEditing=null,hlType='ph',hlDelArmed=false;
const paintHlType=()=>document.querySelectorAll('#hlType button').forEach(b=>b.classList.toggle('on',b.dataset.t===hlType));
$('#hlType').onclick=e=>{const b=e.target.closest('[data-t]');if(b){hlType=b.dataset.t;paintHlType()}};
function openHol(h,ds){
  hlEditing=h||null;hlType=h?h.type||'ph':'ph';hlDelArmed=false;
  $('#hlTitle').textContent=h?'編輯假期':'新增假期';$('#hlName').value=h?h.name:'';
  $('#hlDate').value=h?holNextOcc(h).s:(ds||selected||todayStr());$('#hlEnd').value=h&&h.end&&h.end!==h.date?holNextOcc(h).e:'';
  $('#hlYearly').checked=!!(h&&h.yearly);$('#hlDel').style.display=h?'':'none';$('#hlDel').textContent='刪除';
  paintHlType();openOv('#ovHol');if(!h)setTimeout(()=>$('#hlName').focus(),260);
}
$('#holAdd').onclick=()=>openHol(null,todayStr());
$('#hlSave').onclick=()=>{
  const name=$('#hlName').value.trim().slice(0,30),date=$('#hlDate').value;let end=$('#hlEnd').value;
  if(!name){toast('請填寫假期名稱');$('#hlName').focus();return}
  if(!okDate(date)){toast('請選擇開始日期');return}
  if(end&&end<date){toast('結束日期不可早於開始日期');return}
  if(end===date)end='';
  const rec={name,date,type:hlType,yearly:$('#hlYearly').checked};if(end)rec.end=end;
  const list=holList().slice();
  if(hlEditing){const i=list.findIndex(x=>x.id===hlEditing.id);list[i>=0?i:list.length]={id:hlEditing.id,...rec}}
  else list.push({id:'h'+uid().slice(-7),...rec});
  holSave(list);closeOv($('#ovHol'));renderHolList();const y=window.scrollY;render();window.scrollTo(0,y);toast('已儲存假期');
};
$('#hlDel').onclick=()=>{
  if(!hlEditing)return;
  if(!hlDelArmed){hlDelArmed=true;$('#hlDel').textContent='再按一次確認';setTimeout(()=>{hlDelArmed=false;$('#hlDel').textContent='刪除'},2500);return}
  holSave(holList().filter(x=>x.id!==hlEditing.id));closeOv($('#ovHol'));renderHolList();render();toast('已刪除假期');
};
function parseHolLines(txt){
  const D=String.raw`(?:(\d{4})\s*[-/.年]\s*)?(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?`;
  const re=new RegExp(String.raw`^\s*`+D+String.raw`(?:\s*(?:[（(][^）)]*[）)])?\s*(?:至|到|~|～|–|—|-)\s*`+D+String.raw`)?\s*(?:[（(][^）)]*[）)])?[\s,，、:：]*(.+?)\s*$`);
  const cy=new Date().getFullYear(),ok=[],bad=[];
  for(const raw of String(txt).split(/\r?\n/)){
    const line=raw.trim();if(!line)continue;const m=line.match(re);
    if(!m){bad.push(line);continue}
    const yearly=!m[1],y=+(m[1]||cy),date=`${y}-${pad(+m[2])}-${pad(+m[3])}`;
    let end='';if(m[5]){let y2=+(m[4]||y);end=`${y2}-${pad(+m[5])}-${pad(+m[6])}`;if(end<date&&!m[4])end=`${y2+1}-${pad(+m[5])}-${pad(+m[6])}`}
    const name=m[7].replace(/^[（(][^）)]*[）)]\s*/,'').trim().slice(0,30);
    const valid=s=>{const[a,b,c]=s.split('-').map(Number),dt=new Date(a,b-1,c);return dt.getMonth()===b-1&&dt.getDate()===c};
    if(!name||!valid(date)||(end&&!valid(end))){bad.push(line);continue}
    const type=/補假/.test(name)?'comp':/年假|休假|請假|私人|自訂/.test(name)?'own':'ph';
    const rec={name,date,type,yearly};if(end&&end>date)rec.end=end;ok.push(rec);
  }
  return{ok,bad};
}
$('#holBulk').onclick=()=>{$('#hbText').value='';openOv('#ovHolBulk');setTimeout(()=>$('#hbText').focus(),260)};
$('#hbGo').onclick=()=>{
  const{ok,bad}=parseHolLines($('#hbText').value);
  if(!ok.length){toast(bad.length?'未能辨識日期，請以「2026-12-25 聖誕節」格式輸入':'請輸入假期',3500);return}
  const list=holList().slice();let n=0;
  for(const r of ok){if(list.some(x=>x.date===r.date&&x.name===r.name))continue;list.push({id:'h'+uid().slice(-7),...r});n++}
  holSave(list);closeOv($('#ovHolBulk'));renderHolList();render();
  toast(`已加入 ${n} 項假期${bad.length?`，${bad.length} 行未能辨識`:''}`,3500);
};

