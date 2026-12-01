/* ---------- navigation ---------- */
function setView(v){if(v==='cal')v=calSub;if(v==='day'||v==='week'){calSub=v;store.set('cal.sub',v)}view=v;store.set('cal.view',v);if(v!=='ai')cursor=parseYmd(selected);if(v==='day')scrollToNow=true;render();if(v!=='day')window.scrollTo(0,0);if(v==='ai')scrollChat(false)}
function pickDay(ds){selected=ds;cursor=parseYmd(ds);if(view==='day'){render()}else setView('day')}
function shift(n){
  if(view==='ai'||view==='todo')return;
  slideDir=n>0?'slide-l':'slide-r';
  if(view==='day'){selected=ymd(addDays(parseYmd(selected),n));cursor=parseYmd(selected);scrollToNow=true}
  else if(view==='month'){cursor=new Date(cursor.getFullYear(),cursor.getMonth()+n,1);
    const sd=parseYmd(selected);if(sd.getMonth()!==cursor.getMonth()||sd.getFullYear()!==cursor.getFullYear())selected=ymd(cursor);}
  else cursor=addDays(cursor,7*n);
  render();
}
$('#prev').onclick=()=>shift(-1);
$('#next').onclick=()=>shift(1);
$('#todayBtn').onclick=()=>{cursor=new Date();selected=todayStr();scrollToNow=true;render()};
$('#addBtn').onclick=()=>openEditor(null,selected);
document.querySelectorAll('.dock [data-v]').forEach(b=>b.onclick=()=>setView(b.dataset.v));
document.querySelectorAll('.segv [data-sv]').forEach(b=>b.onclick=()=>setView(b.dataset.sv));
let tx=null,ty=null;
$('#main').addEventListener('touchstart',e=>{tx=e.touches[0].clientX;ty=e.touches[0].clientY},{passive:true});
$('#main').addEventListener('touchend',e=>{if(tx==null)return;const dx=e.changedTouches[0].clientX-tx,dy=e.changedTouches[0].clientY-ty;
  if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.5)shift(dx<0?1:-1);tx=null},{passive:true});
function toggleDone(id){const ev=events.find(e=>e.id===id);if(!ev)return;ev.done=!ev.done;ev.updatedAt=Date.now();goalLinkDone(ev);persist();scheduleSync();
  const y=window.scrollY;render();window.scrollTo(0,y);toast(ev.done?'已完成：'+ev.title:'已取消完成標記')}
let lastTap=null,lastTapT=0;
$('#main').addEventListener('click',e=>{
  const dn=e.target.closest('[data-done]');if(dn){e.stopPropagation();toggleDone(dn.dataset.done);return}
  if(e.target.closest('#qGo')){quickAdd();return}
  const ge=e.target.closest('[data-gyend]');if(ge){geoEnd(ge.dataset.gyend);return}
  if(e.target.closest('[data-gycheck]')){geoCheck(true);return}
  if(e.target.closest('[data-ntitem],[data-ntcopy],[data-ntuse],[data-ntopen],[data-ntnew],[data-lfopen],[data-vtopen]'))return;
  if(lsClick(e)||aiClick(e)||fitClick(e))return;
  const lsw=e.target.closest('[data-lssw]');if(lsw){settings.activeList=lsw.dataset.lssw;saveSettings();lsRerender();return}
  const lso=e.target.closest('[data-lsopen]');if(lso){openList(lso.dataset.lsopen);return}
  if(e.target.closest('[data-lsnew]')){const l=lsNew('我的清單');openList(l.id);setTimeout(()=>$('#lsBulk').focus(),300);return}
  const he=e.target.closest('[data-holedit]');if(he){openHol(holList().find(x=>x.id===he.dataset.holedit));return}
  const hn=e.target.closest('[data-holnew]');if(hn){openHol(null,hn.dataset.holnew);return}
  const wo=e.target.closest('[data-wkopen]');if(wo){openWk(wo.dataset.wkopen);return}
  if(e.target.closest('[data-wkstart]')){wkStart();return}
  const mv=e.target.closest('[data-move]');if(mv){const[id,ds]=mv.dataset.move.split('|');moveTo([id],ds);return}
  const ma=e.target.closest('[data-moveall]');if(ma){moveTo(overdueList().map(x=>x.id),ma.dataset.moveall);return}
  if(e.target.closest('[data-futmore]')){futExpanded=true;const y=window.scrollY;render();window.scrollTo(0,y);return}
  const ra=e.target.closest('[data-remday]');if(ra){sendToReminders(remCandidates(ra.dataset.remday));return}
  const ri=e.target.closest('[data-remid]');if(ri){const ev=events.find(x=>x.id===ri.dataset.remid&&!x.deleted);if(ev)sendToReminders([ev]);return}
  const ask=e.target.closest('[data-askai]');if(ask){ctxDate=ask.dataset.askai;setView('ai');setTimeout(()=>$('#chatIn').focus(),50);return}
  const sug=e.target.closest('[data-sug]');if(sug){send(sug.dataset.sug);return}
  const go=e.target.closest('[data-goto]');if(go){pickDay(go.dataset.goto);return}
  const un=e.target.closest('[data-undo]');if(un){undo(un.dataset.undo);return}
  const pk=e.target.closest('[data-pick]');if(pk){slideDir='';pickDay(pk.dataset.pick);return}
  const fr=e.target.closest('[data-free]');if(fr){const[ds,a,b]=fr.dataset.free.split('|');openEditor(null,ds,{start:a,end:fromMin(Math.min(toMin(a)+60,toMin(b)))});return}
  const add=e.target.closest('[data-add]');if(add){openEditor(null,add.dataset.add);return}
  const ev=e.target.closest('.ev,.blk,.adchip,.td');if(ev){const x=events.find(x=>x.id===ev.dataset.id);if(x&&x.nt&&ntById(x.nt)){openNote(x.nt);return}openEditor(x);return}
  const c=e.target.closest('[data-day]');
  if(c){
    const ds=c.dataset.day;
    if(lastTap===ds&&Date.now()-lastTapT<380){lastTap=null;pickDay(ds);return}
    lastTap=ds;lastTapT=Date.now();selected=ds;
    const d=parseYmd(ds);if(d.getMonth()!==cursor.getMonth()){slideDir=d>cursor?'slide-l':'slide-r';cursor=new Date(d.getFullYear(),d.getMonth(),1)}
    render();
  }
});
$('#main').addEventListener('keydown',e=>{
  if(e.target.id==='qIn'){if(e.key==='Enter'&&!e.isComposing){e.preventDefault();quickAdd()}return}
  if(e.key==='Enter'&&e.target.matches('.ev,.blk,.adchip,.td,[data-day],[data-add],[data-pick],[data-free],[data-goto]'))e.target.click()});
document.addEventListener('keydown',e=>{
  if(document.querySelector('.overlay.show')){if(e.key==='Escape')document.querySelectorAll('.overlay.show').forEach(closeOv);return}
  if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName))return;
  if(e.key==='ArrowLeft')shift(-1);if(e.key==='ArrowRight')shift(1);
});
setInterval(()=>{if(view==='day'&&!document.querySelector('.overlay.show')){const nl=document.querySelector('.nowline');if(nl){const y=window.scrollY;render();window.scrollTo(0,y)}}},60000);

