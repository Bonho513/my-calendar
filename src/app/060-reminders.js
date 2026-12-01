/* ---------- iPhone 提醒事項（經「捷徑」） ---------- */
const BELL='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
function dueStr(e){
  const d=parseYmd(e.date);let m=(e.allDay||!e.start)?9*60:toMin(e.start)-(+settings.remLead||0);
  const dt=new Date(d.getFullYear(),d.getMonth(),d.getDate(),0,m);
  return `${ymd(dt)} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}
function remCandidates(ds){
  const nm=ds===todayStr()?nowMin():-1;
  return eventsOn(ds).filter(e=>!e.done&&!e.reminded&&(e.allDay||!e.start||toMin(e.start)>nm));
}
function renderRemAll(ds){
  if(ds<todayStr())return '';
  const n=remCandidates(ds).length;if(!n)return '';
  return `<button class="remall" data-remday="${ds}">${BELL}將${ds===todayStr()?'今日':'當日'}未開始的 ${n} 項加入 iPhone 提醒事項</button>`;
}
function sendToReminders(list){
  if(!list.length){toast('沒有可加入的項目');return}
  if(!/iPhone|iPad|Macintosh/.test(navigator.userAgent)){toast('此功能僅支援 iPhone、iPad 或 Mac');return}
  const payload={items:list.map(e=>({title:e.title,due:dueStr(e),notes:[fmtDate(e.date)+'　'+fmtTime(e),e.location,e.notes].filter(Boolean).join('\n')}))};
  const url='shortcuts://run-shortcut?name='+encodeURIComponent(settings.remName||'加入提醒')+'&input=text&text='+encodeURIComponent(JSON.stringify(payload));
  const now=Date.now();list.forEach(e=>{e.reminded=now;e.updatedAt=now});persist();scheduleSync();
  try{window.location.href=url}catch(err){}
  setTimeout(()=>{if(view==='day'){const y=window.scrollY;render();window.scrollTo(0,y)}},400);
  toast(`正在開啟捷徑，加入 ${list.length} 項提醒`);
}
$('#remOne').onclick=()=>{if(editing){closeOv($('#ovEdit'));sendToReminders([editing])}};
$('#remHelp').onclick=()=>{readSettings();$('#helpName').textContent=settings.remName||'加入提醒';openOv('#ovHelp')};

