/* ---------- 清單 ---------- */
const lsLists=()=>events.filter(e=>e.cfg==='list'&&!e.deleted).sort((a,b)=>(a.order||0)-(b.order||0));
const lsItems=id=>events.filter(e=>e.cfg==='li'&&!e.deleted&&e.list===id).sort((a,b)=>(a.order||0)-(b.order||0));
const lsById=id=>events.find(e=>e.id===id&&!e.deleted);
let lsCur=null,liEditing=null,liDelArmed=false,lsDelArmed=false,lsFilt=-1,liCat=-1;
function autoCatOf(t){const k=classify(t);return k<0?6:k}
function itCat(it){return Number.isInteger(it.cat)&&it.cat>=0&&it.cat<CATS.length?it.cat:autoCatOf(it.text)}
const catTag=k=>`<i class="cat" style="--c:${COLORS[k]}">${CATS[k][0]}</i>`;
const lsActive=()=>{const L=lsLists();return L.find(l=>l.id===settings.activeList)||L[0]||null};
const lsRerender=()=>{const y=window.scrollY;render();window.scrollTo(0,y);if($('#ovList').classList.contains('show'))renderListSheet()};
function lsCtx(){return lsLists().map(l=>({list:l.name,items:lsItems(l.id).filter(x=>!x.done).slice(0,40).map(x=>({id:x.id,text:x.text}))})).filter(x=>x.items.length)}
function lsNew(name){
  const n=lsLists().length,l={id:'ls-'+uid().slice(-8),cfg:'list',name:n?`${name} ${n+1}`:name,created:Date.now(),order:Date.now(),updatedAt:Date.now()};
  events.push(l);settings.activeList=l.id;saveSettings();persist();scheduleSync();return l;
}
function lsAddItems(l,text){
  const its=lsItems(l.id),now=Date.now();let o=its.length?Math.max(...its.map(x=>x.order||0)):0,n=0;
  for(const raw of String(text).split(/\r?\n/)){
    const t=raw.replace(/^\s*(?:[-*•・●○□☐✓✔]|\d+[.)、]|[（(]\d+[）)])\s*/,'').trim().slice(0,100);if(!t)continue;
    events.push({id:'li-'+uid().slice(-9),cfg:'li',list:l.id,text:t,cat:autoCatOf(t),catSrc:'auto',done:false,doneAt:0,due:'',note:'',order:++o,updatedAt:now+n});n++;
  }
  if(n){persist();scheduleSync();aiClassifySoon()}return n;
}
function lsToggle(it){
  it.done=!it.done;it.doneAt=it.done?Date.now():0;it.updatedAt=Date.now();persist();scheduleSync();
  if(it.done){const left=lsItems(it.list).filter(x=>!x.done).length;toast(left?`已完成「${it.text}」，尚餘 ${left} 項`:'清單已全部完成')}
}
function lsMove(it,dir){
  const todo=lsItems(it.list).filter(x=>!x.done),i=todo.findIndex(x=>x.id===it.id),j=i+dir;if(i<0||j<0||j>=todo.length)return;
  const o=todo[j].order;todo[j].order=it.order;it.order=o;todo[j].updatedAt=it.updatedAt=Date.now();persist();scheduleSync();
}
function lsClick(e){
  if(e.target.closest('[data-ntitem],[data-ntcopy]'))return false;
  let b=e.target.closest('[data-lsdone]');if(b){const it=lsById(b.dataset.lsdone);if(it){lsToggle(it);lsRerender()}return true}
  b=e.target.closest('[data-lsskip]');if(b){const it=lsById(b.dataset.lsskip);if(it){it.order=Math.max(...lsItems(it.list).map(x=>x.order||0))+1;it.updatedAt=Date.now();persist();scheduleSync();lsRerender()}return true}
  b=e.target.closest('[data-lsitem]');if(b){openLi(b.dataset.lsitem);return true}
  b=e.target.closest('[data-lsmv]');if(b){const[id,d]=b.dataset.lsmv.split('|'),it=lsById(id);if(it){lsMove(it,+d);lsRerender()}return true}
  b=e.target.closest('[data-lsclear]');if(b){for(const x of lsItems(b.dataset.lsclear).filter(x=>x.done)){x.deleted=true;x.updatedAt=Date.now()}persist();scheduleSync();lsRerender();toast('已清除已完成事項');return true}
  b=e.target.closest('[data-lscat]');if(b){openList(b.dataset.lsl,+b.dataset.lscat);return true}
  return false;
}
function listReconcile(){
  let ch=false;const now=Date.now(),items=new Map(events.filter(e=>e.cfg==='li').map(e=>[e.id,e]));
  for(const ev of events){
    if(!ev.li||ev.cfg)continue;const it=items.get(ev.li);
    if(ev.deleted){if(it&&!it.deleted&&it.due===ev.date&&(ev.updatedAt||0)>(it.updatedAt||0)){it.due='';it.updatedAt=now;ch=true}continue}
    if(!it||it.deleted||!it.due){ev.deleted=true;ev.updatedAt=now;ch=true;continue}
    const col=COLORS[itCat(it)];
    if(!!ev.done!==!!it.done||ev.date!==it.due||ev.title!==it.text||ev.color!==col){
      if((ev.updatedAt||0)>(it.updatedAt||0)){
        it.done=!!ev.done;it.doneAt=ev.done?(it.doneAt||now):0;it.due=ev.date;it.text=ev.title;
        if(Number.isInteger(ev.licat)&&ev.color!==COLORS[ev.licat]&&COLORS.includes(ev.color)){it.cat=COLORS.indexOf(ev.color);it.catSrc='user';ev.licat=it.cat}
        it.updatedAt=now;
      }else{ev.done=!!it.done;ev.date=it.due;ev.title=it.text;ev.color=col;ev.licat=itCat(it);ev.updatedAt=now}
      ch=true;
    }
  }
  const linked=new Set(events.filter(e=>e.li&&!e.deleted&&!e.cfg).map(e=>e.li));
  for(const it of items.values()){
    if(it.deleted||!it.due||linked.has(it.id))continue;
    const l=lsById(it.list),k=itCat(it),data={title:it.text,date:it.due,allDay:true,start:'',end:'',location:'',notes:l?`來自清單「${l.name}」`:'',color:COLORS[k],licat:k,done:!!it.done,li:it.id,deleted:false,updatedAt:now};
    const old=events.find(e=>e.id==='ev-'+it.id);
    if(old)Object.assign(old,data);else events.push({id:'ev-'+it.id,...data});
    ch=true;
  }
  return ch;
}
function lsRow(x,manage){
  const k=itCat(x);
  return `<div class="lsrow ${x.done?'done':''}" style="--c:${COLORS[k]}"><button class="chk ${x.done?'on':''}" data-lsdone="${x.id}" aria-label="${x.done?'標記未完成':'標記完成'}"></button><div class="lb" data-lsitem="${x.id}"><span>${esc(x.text)}</span>${catTag(k)}${x.done?'':ntChip(ntMatchText(x.text))}${x.due?`<em class="due ${!x.done&&x.due<todayStr()?'late':''}">${relLabel(x.due)}</em>`:''}${x.note?`<small>${esc(x.note)}</small>`:''}</div>`+
    (manage&&!x.done&&lsFilt<0?`<div class="ls-mv"><button data-lsmv="${x.id}|-1" aria-label="上移"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg></button><button data-lsmv="${x.id}|1" aria-label="下移"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button></div>`:'')+`</div>`;
}
function catCounts(list){const c=CATS.map(()=>0);for(const x of list)c[itCat(x)]++;return c}
function listCard(){
  const l=lsActive();
  if(!l)return `<section class="glass sect lscard"><div class="sh"><b>清單</b><button class="r" data-lsnew>＋ 建立清單</button></div><div class="sempty">把未做的事列成清單，逐項完成。可以一次貼上多行，並會自動分類。</div></section>`;
  const its=lsItems(l.id),todo=its.filter(x=>!x.done),dn=its.length-todo.length,L=lsLists();
  let h=`<section class="glass sect lscard"><div class="sh"><b>清單</b><span class="cnt">${todo.length}</span><span class="sd">${esc(l.name)}</span><button class="r" data-lsopen="${l.id}">管理</button></div>`;
  if(L.length>1)h+=`<div class="ls-chips">${L.map(x=>`<button class="${x.id===l.id?'on':''}" data-lssw="${x.id}">${esc(x.name)}<em>${lsItems(x.id).filter(i=>!i.done).length}</em></button>`).join('')}</div>`;
  if(its.length){
    const dc=catCounts(its.filter(x=>x.done));
    h+=`<div class="ls-prog" role="img" aria-label="已完成 ${dn} / ${its.length} 項">${dc.map((n,k)=>n?`<i style="width:${(n/its.length*100).toFixed(2)}%;--c:${COLORS[k]}"></i>`:'').join('')}</div><div class="ls-pt">已完成 ${dn} / ${its.length} 項</div>`;
    const cc=catCounts(todo);
    if(cc.filter(Boolean).length>1)h+=`<div class="ls-cats">${cc.map((n,k)=>n?`<button data-lscat="${k}" data-lsl="${l.id}" style="--c:${COLORS[k]}"><i></i>${CATS[k][0]}<em>${n}</em></button>`:'').join('')}</div>`;
  }
  if(!its.length)h+=`<div class="sempty">清單暫無事項。點選「管理」加入。</div>`;
  else if(!todo.length)h+=`<div class="ls-alldone">清單已全部完成。</div>`;
  else{
    const[f,...rest]=todo,k=itCat(f);
    h+=`<div class="ls-next" style="--c:${COLORS[k]}"><button class="chk" data-lsdone="${f.id}" aria-label="完成「${esc(f.text)}」"></button><div class="lb" data-lsitem="${f.id}"><small>下一項</small><b>${esc(f.text)}</b><div class="nm">${catTag(k)}${ntChip(ntMatchText(f.text))}${f.due?`<span class="due ${f.due<todayStr()?'late':''}">${relLabel(f.due)}</span>`:''}</div></div>${rest.length?`<button class="ls-skip" data-lsskip="${f.id}">稍後</button>`:''}</div>`;
    h+=rest.slice(0,3).map(x=>lsRow(x)).join('');
    if(rest.length>3)h+=`<button class="more-btn" data-lsopen="${l.id}">查看其餘 ${rest.length-3} 項</button>`;
  }
  return h+`</section>`;
}
function openList(id,filt=-1){lsCur=id||(lsActive()&&lsActive().id);lsFilt=filt;lsDelArmed=false;$('#lsDel').textContent='刪除清單';$('#lsBulk').value='';renderListSheet();openOv('#ovList')}
function renderListSheet(){
  const L=lsLists(),l=lsById(lsCur)||lsActive();lsCur=l&&l.id;
  $('#lsTabs').innerHTML=L.map(x=>`<button class="${l&&x.id===l.id?'on':''}" data-lst="${x.id}">${esc(x.name)}</button>`).join('')+`<button class="add" data-lst="new">＋ 新清單</button>`;
  if(!l){$('#lsName').value='';$('#lsFilter').innerHTML='';$('#lsItems').innerHTML='<div class="sempty">尚未建立清單。</div>';return}
  if(document.activeElement!==$('#lsName'))$('#lsName').value=l.name;
  const its=lsItems(l.id),todo=its.filter(x=>!x.done),dn=its.filter(x=>x.done),cc=catCounts(todo);
  if(lsFilt>=0&&!cc[lsFilt])lsFilt=-1;
  $('#lsFilter').innerHTML=cc.filter(Boolean).length>1?`<button class="${lsFilt<0?'on':''}" data-lsf="-1" style="--c:#4FE3FF"><i></i>全部<em>${todo.length}</em></button>`+cc.map((n,k)=>n?`<button class="${lsFilt===k?'on':''}" data-lsf="${k}" style="--c:${COLORS[k]}"><i></i>${CATS[k][0]}<em>${n}</em></button>`:'').join(''):'';
  const shown=lsFilt<0?todo:todo.filter(x=>itCat(x)===lsFilt);
  $('#lsItems').innerHTML=(shown.length?shown.map(x=>lsRow(x,true)).join(''):'<div class="sempty">暫無未完成事項。</div>')+
    (dn.length&&lsFilt<0?`<details class="donefold"><summary>已完成 ${dn.length} 項</summary>${dn.map(x=>lsRow(x,true)).join('')}<button class="more-btn" data-lsclear="${l.id}">清除已完成事項</button></details>`:'');
}
$('#lsFilter').onclick=e=>{const b=e.target.closest('[data-lsf]');if(!b)return;lsFilt=+b.dataset.lsf;renderListSheet()};
$('#lsTabs').onclick=e=>{const b=e.target.closest('[data-lst]');if(!b)return;lsFilt=-1;
  if(b.dataset.lst==='new'){const l=lsNew('我的清單');lsCur=l.id;renderListSheet();lsRerender();setTimeout(()=>{$('#lsName').focus();$('#lsName').select()},50);return}
  lsCur=b.dataset.lst;settings.activeList=lsCur;saveSettings();renderListSheet();lsRerender()};
$('#lsName').onchange=()=>{const l=lsById(lsCur);const v=$('#lsName').value.trim().slice(0,30);if(l&&v&&v!==l.name){l.name=v;l.updatedAt=Date.now();persist();scheduleSync();renderListSheet();lsRerender()}};
$('#lsAddGo').onclick=()=>{
  let l=lsById(lsCur);if(!l){l=lsNew($('#lsName').value.trim()||'我的清單');lsCur=l.id}
  const n=lsAddItems(l,$('#lsBulk').value);if(!n){toast('請輸入事項，每行一項');$('#lsBulk').focus();return}
  $('#lsBulk').value='';lsFilt=-1;settings.activeList=l.id;saveSettings();renderListSheet();lsRerender();toast(`已加入 ${n} 項，並已自動分類`);
};
$('#lsItems').onclick=e=>{if(lsClick(e))return};
$('#lsDel').onclick=()=>{
  const l=lsById(lsCur);if(!l)return;
  if(!lsDelArmed){lsDelArmed=true;$('#lsDel').textContent='再按一次確認';setTimeout(()=>{lsDelArmed=false;$('#lsDel').textContent='刪除清單'},2500);return}
  const now=Date.now();l.deleted=true;l.updatedAt=now;for(const x of events.filter(e=>e.cfg==='li'&&e.list===l.id&&!e.deleted)){x.deleted=true;x.updatedAt=now}
  persist();scheduleSync();lsCur=null;settings.activeList='';saveSettings();closeOv($('#ovList'));lsRerender();toast('已刪除清單');
};
$('#liCats').innerHTML=`<button data-lc="-1" style="--c:#4FE3FF"><i></i>自動</button>`+CATS.map(([n,c],i)=>`<button data-lc="${i}" style="--c:${c}"><i></i>${n}</button>`).join('');
function paintLiCats(){
  const it=liEditing,txt=$('#liText').value.trim();
  const k=liCat>=0?liCat:(it&&it.catSrc==='ai'&&txt===it.text?itCat(it):autoCatOf(txt));
  document.querySelectorAll('#liCats button').forEach(b=>{const v=+b.dataset.lc;b.classList.toggle('on',v===liCat);b.classList.toggle('sug',liCat<0&&v===k)});
  $('#liAuto').textContent=liCat<0?`目前判斷為「${CATS[k][0]}」`:'';
}
$('#liCats').onclick=e=>{const b=e.target.closest('[data-lc]');if(!b)return;liCat=+b.dataset.lc;paintLiCats()};
$('#liText').addEventListener('input',paintLiCats);
function openLi(id){
  const it=lsById(id);if(!it)return;liEditing=it;liDelArmed=false;$('#liDel').textContent='刪除';
  liCat=it.catSrc==='user'?itCat(it):-1;
  $('#liText').value=it.text;$('#liDue').value=it.due||'';$('#liNote').value=it.note||'';paintLiCats();openOv('#ovLi');
}
$('#liSave').onclick=()=>{
  const it=liEditing;if(!it)return;const t=$('#liText').value.trim().slice(0,100);if(!t){toast('請填寫事項內容');return}
  const changed=t!==it.text;
  it.text=t;it.due=okDate($('#liDue').value)?$('#liDue').value:'';it.note=$('#liNote').value.trim().slice(0,300);
  if(liCat>=0){it.cat=liCat;it.catSrc='user'}
  else if(it.catSrc==='user'||changed||!Number.isInteger(it.cat)){it.cat=autoCatOf(t);it.catSrc='auto';aiClassifySoon()}
  it.updatedAt=Date.now();
  persist();scheduleSync();closeOv($('#ovLi'));lsRerender();toast(it.due?`已儲存，並安排到 ${md(it.due)}`:'已儲存');
};
$('#liTop').onclick=()=>{const it=liEditing;if(!it)return;it.order=Math.min(...lsItems(it.list).map(x=>x.order||0))-1;it.updatedAt=Date.now();persist();scheduleSync();closeOv($('#ovLi'));lsRerender();toast('已移到最前')};
$('#liDel').onclick=()=>{
  const it=liEditing;if(!it)return;
  if(!liDelArmed){liDelArmed=true;$('#liDel').textContent='再按一次確認';setTimeout(()=>{liDelArmed=false;$('#liDel').textContent='刪除'},2500);return}
  it.deleted=true;it.updatedAt=Date.now();persist();scheduleSync();closeOv($('#ovLi'));lsRerender();toast('已刪除');
};

