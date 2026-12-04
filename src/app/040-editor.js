/* ---------- sheets ---------- */
function openOv(id){$(id).classList.add('show')}
function closeOv(el){el.classList.remove('show')}
document.querySelectorAll('.overlay').forEach(o=>o.addEventListener('click',e=>{if(e.target===o||e.target.closest('[data-close]'))closeOv(o)}));

/* ---------- editor ---------- */
let editing=null,editColor=COLORS[0];
$('#fCats').innerHTML=CATS.map(([n,c])=>`<button data-c="${c}" style="--c:${cv(c)}"><i></i>${n}</button>`).join('');
$('#fCats').onclick=e=>{const b=e.target.closest('[data-c]');if(!b)return;editColor=b.dataset.c;catAuto=false;$('#fAuto').textContent='';paintCats()};
function paintCats(){document.querySelectorAll('#fCats button').forEach(b=>b.classList.toggle('on',b.dataset.c===editColor))}
$('#fAll').onchange=()=>$('#timeRow').style.display=$('#fAll').checked?'none':'flex';
function openEditor(ev,date,preset){
  editing=ev||null;
  const src=ev||{date:date||selected,allDay:false,start:'',end:'',...(preset||{})};
  $('#edTitle').textContent=ev?'編輯行程':'新行程';
  $('#fTitle').value=src.title||'';$('#fDate').value=src.date||selected;
  $('#fAll').checked=!!src.allDay;$('#fStart').value=src.start||'';$('#fEnd').value=src.end||'';
  $('#fLoc').value=src.location||'';$('#fNotes').value=src.notes||'';$('#fDone').checked=!!src.done;
  catAuto=!ev&&!(preset&&preset.color);editColor=COLORS.includes(src.color)?src.color:COLORS[catAuto?6:0];paintCats();$('#fAuto').textContent=catAuto?'自動判斷':'';if(catAuto&&src.title)autoCat();ntEdBox();
  $('#timeRow').style.display=src.allDay?'none':'flex';
  $('#delBtn').style.display=ev?'block':'none';$('#doneRow').style.display=ev?'block':'none';
  $('#remOne').style.display=ev?'flex':'none';$('#wkOpenEd').style.display=ev&&catIdx(src.color)===3?'flex':'none';
  const ro=!!(ev&&ev.gcRec);$('#gcNote').style.display=ro?'':'none';$('#gcNote').textContent=ro?'這是 Google 日曆的重複活動，請在 Google 日曆修改。':'';
  $('#saveBtn').style.display=ro?'none':'';if(ro)$('#delBtn').style.display='none';
  /* 重複：清單、優惠券、目標、健身打卡及 Google 重複活動不適用 */
  $('#repRow').style.display=ev&&(ev.li||ev.nt||ev.gl||ev.wkLive||ev.geo||ev.gcRec)?'none':'';srEdFill(ev);
  openOv('#ovEdit');
  if(!ev)setTimeout(()=>$('#fTitle').focus(),260);
}
$('#saveBtn').onclick=async()=>{
  const title=$('#fTitle').value.trim();
  if(!title){toast('請填寫行程名稱');$('#fTitle').focus();return}
  if(!$('#fDate').value){toast('請選擇日期');return}
  const allDay=$('#fAll').checked||!$('#fStart').value;
  const data={title,date:$('#fDate').value,allDay,start:allDay?'':$('#fStart').value,end:allDay?'':$('#fEnd').value,
    location:$('#fLoc').value.trim(),notes:$('#fNotes').value.trim(),color:editColor,done:editing?$('#fDone').checked:false,updatedAt:Date.now()};
  const rule=$('#repRow').style.display==='none'?null:srEdRule(data.date),s0=editing&&srOf(editing);
  const fields={title,allDay,start:data.start,end:data.end,location:data.location,notes:data.notes,color:editColor};
  let msg='已儲存';
  if(s0){
    const ans=await srAsk('edit');if(!ans)return;
    if(ans==='one'){Object.assign(editing,data,{srx:1});goalLinkDone(editing)}
    else if(!rule){Object.assign(editing,data,{srx:1});srDeleteFrom(s0,ymd(addDays(parseYmd(editing.date),1)));msg='已儲存，之後不再重複'}
    else{
      const n=srEditFrom(s0,editing.date,{...fields,freq:rule.freq,iv:rule.iv,days:rule.days,until:rule.until,skipHol:rule.skipHol});
      const occ=events.find(x=>x.id===srOccId(n,editing.date)&&!x.deleted),now=Date.now();
      if(occ!==editing&&!editing.deleted){editing.deleted=true;editing.updatedAt=now}
      if(occ){Object.assign(occ,fields,{srv:n.rv,updatedAt:now});if(!!occ.done!==data.done){occ.done=data.done;goalLinkDone(occ)}}
      msg='已更新這次及之後';
    }
  }else if(rule){
    if(editing){editing.deleted=true;editing.updatedAt=Date.now()}
    const s=srCreate(fields,{...rule,from:data.date});msg=`已加入重複事項（${srRuleText(s)}）`;
  }else if(editing){Object.assign(editing,data);delete editing.cq;goalLinkDone(editing)}
  else{events.push({id:uid(),...data,...(catAuto&&classify(data.title+' '+data.notes)<0?{cq:1}:{})});if(catAuto)aiClassifySoon(2500)}
  persist();selected=data.date;const d=parseYmd(data.date);
  cursor=view==='month'?new Date(d.getFullYear(),d.getMonth(),1):d;
  closeOv($('#ovEdit'));const y=window.scrollY;render();window.scrollTo(0,y);toast(msg,msg.length>12?3200:2200);scheduleSync();
};
let delArmed=false;
$('#delBtn').onclick=async()=>{
  if(!editing)return;
  const s0=srOf(editing);
  if(s0){const ans=await srAsk('del');if(!ans)return;if(ans==='one')srDeleteOne(editing);else srDeleteFrom(s0,editing.date);persist();closeOv($('#ovEdit'));render();toast(ans==='one'?'已刪除這一次':'已刪除這次及之後');scheduleSync();return}
  if(!delArmed){delArmed=true;$('#delBtn').textContent='再按一次確認刪除';setTimeout(()=>{delArmed=false;$('#delBtn').textContent='刪除'},2500);return}
  delArmed=false;$('#delBtn').textContent='刪除';
  editing.deleted=true;editing.updatedAt=Date.now();persist();closeOv($('#ovEdit'));render();toast('已刪除');scheduleSync();
};

