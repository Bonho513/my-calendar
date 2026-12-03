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
  openOv('#ovEdit');
  if(!ev)setTimeout(()=>$('#fTitle').focus(),260);
}
$('#saveBtn').onclick=()=>{
  const title=$('#fTitle').value.trim();
  if(!title){toast('請填寫行程名稱');$('#fTitle').focus();return}
  if(!$('#fDate').value){toast('請選擇日期');return}
  const allDay=$('#fAll').checked||!$('#fStart').value;
  const data={title,date:$('#fDate').value,allDay,start:allDay?'':$('#fStart').value,end:allDay?'':$('#fEnd').value,
    location:$('#fLoc').value.trim(),notes:$('#fNotes').value.trim(),color:editColor,done:editing?$('#fDone').checked:false,updatedAt:Date.now()};
  if(editing){Object.assign(editing,data);delete editing.cq;goalLinkDone(editing)}
  else{events.push({id:uid(),...data,...(catAuto&&classify(data.title+' '+data.notes)<0?{cq:1}:{})});if(catAuto)aiClassifySoon(2500)}
  persist();selected=data.date;const d=parseYmd(data.date);
  cursor=view==='month'?new Date(d.getFullYear(),d.getMonth(),1):d;
  closeOv($('#ovEdit'));const y=window.scrollY;render();window.scrollTo(0,y);toast('已儲存');scheduleSync();
};
let delArmed=false;
$('#delBtn').onclick=()=>{
  if(!editing)return;
  if(!delArmed){delArmed=true;$('#delBtn').textContent='再按一次確認刪除';setTimeout(()=>{delArmed=false;$('#delBtn').textContent='刪除'},2500);return}
  delArmed=false;$('#delBtn').textContent='刪除';
  editing.deleted=true;editing.updatedAt=Date.now();persist();closeOv($('#ovEdit'));render();toast('已刪除');scheduleSync();
};

