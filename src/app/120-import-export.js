/* ---------- import / export ---------- */
function download(name,text,type){
  const blob=new Blob([text],{type});const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);
}
const icsEsc=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/([,;])/g,'\\$1');
const icsD=ds=>ds.replace(/-/g,'');
function toICS(list){
  const n=new Date(),stamp=`${n.getUTCFullYear()}${pad(n.getUTCMonth()+1)}${pad(n.getUTCDate())}T${pad(n.getUTCHours())}${pad(n.getUTCMinutes())}00Z`;
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MyCalendar//ZH','CALSCALE:GREGORIAN','X-WR-CALNAME:我的日曆'];
  for(const e of list){
    L.push('BEGIN:VEVENT',`UID:${e.id}@my-calendar`,`DTSTAMP:${stamp}`);
    if(e.allDay){L.push(`DTSTART;VALUE=DATE:${icsD(e.date)}`,`DTEND;VALUE=DATE:${icsD(ymd(addDays(parseYmd(e.date),1)))}`)}
    else{
      let end=e.end;
      if(!end||end<=e.start){const[h,m]=e.start.split(':').map(Number);end=h>=23?'23:59':pad(h+1)+':'+pad(m)}
      L.push(`DTSTART:${icsD(e.date)}T${e.start.replace(':','')}00`,`DTEND:${icsD(e.date)}T${end.replace(':','')}00`);
    }
    L.push('SUMMARY:'+icsEsc(e.title),'CATEGORIES:'+icsEsc(CATS[catIdx(e.color)][0]));
    if(e.location)L.push('LOCATION:'+icsEsc(e.location));
    if(e.notes)L.push('DESCRIPTION:'+icsEsc(e.notes));
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');return L.join('\r\n');
}
function parseICS(txt){
  txt=txt.replace(/\r?\n[ \t]/g,'');const out=[];let cur=null;
  const un=s=>s.replace(/\\n/gi,'\n').replace(/\\([,;\\])/g,'$1');
  const dt=v=>{const m=v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);if(!m)return null;
    if(!m[4])return{date:`${m[1]}-${m[2]}-${m[3]}`,time:''};
    const d=m[7]?new Date(Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5])):new Date(+m[1],m[2]-1,+m[3],+m[4],+m[5]);
    return{date:ymd(d),time:pad(d.getHours())+':'+pad(d.getMinutes())}};
  for(const line of txt.split(/\r?\n/)){
    if(line==='BEGIN:VEVENT'){cur={};continue}
    if(line==='END:VEVENT'){
      if(cur&&cur.DTSTART){const s=dt(cur.DTSTART),e=cur.DTEND?dt(cur.DTEND):null;
        const title=un(cur.SUMMARY||'(無標題)'),cat=un(cur.CATEGORIES||'').split(',')[0];
        if(s)out.push({id:(cur.UID||uid()).replace(/@my-calendar$/,''),title,date:s.date,
          allDay:!s.time,start:s.time,end:s.time&&e&&e.date===s.date?e.time:'',location:un(cur.LOCATION||''),
          notes:un(cur.DESCRIPTION||''),color:colorFor(cat,title),updatedAt:Date.now()})}
      cur=null;continue}
    if(!cur)continue;const i=line.indexOf(':');if(i<0)continue;
    cur[line.slice(0,i).split(';')[0]]=line.slice(i+1);
  }
  return out;
}
$('#expIcs').onclick=()=>{download(`calendar-${todayStr()}.ics`,toICS(live()),'text/calendar');toast('已匯出 .ics')};
$('#expJson').onclick=()=>{download(`calendar-backup-${todayStr()}.json`,JSON.stringify({events},null,1),'application/json');toast('已備份 JSON')};
$('#impBtn').onclick=()=>$('#impFile').click();
$('#impFile').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  try{const t=await f.text();let list;
    if(/BEGIN:VCALENDAR/.test(t))list=parseICS(t);else{const j=JSON.parse(t);list=(j.events||j).filter(x=>x&&x.id&&(x.date||x.cfg))}
    await snapTake('匯入前',events);events=merge(events,list);persist();render();toast(`已匯入 ${list.length} 個行程`);scheduleSync();
  }catch(err){toast('匯入失敗：'+err.message,3500)}
  e.target.value='';
};



