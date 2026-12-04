/* ---------- 每週回顧：純邏輯（無 DOM，可於 Node 單元測試） ---------- */
const RV_STUCK_DAYS=14;
const rvPad=n=>String(n).padStart(2,'0');
const rvYmd=d=>`${d.getFullYear()}-${rvPad(d.getMonth()+1)}-${rvPad(d.getDate())}`;
const rvParse=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const rvAdd=(s,n)=>{const d=rvParse(s);d.setDate(d.getDate()+n);return rvYmd(d)};
const rvMonday=s=>{const d=rvParse(s);return rvAdd(s,-((d.getDay()+6)%7))};
const rvMin=t=>{const[h,m]=String(t||'0:0').split(':').map(Number);return h*60+(m||0)};
const rvDay=ts=>ts?rvYmd(new Date(ts)):'';
/* 本週一至日的統計；cats 為 [[名稱, 顏色], …] */
function reviewStats(list,mon,now,cats){
  now=now||Date.now();cats=cats||[];
  const sun=rvAdd(mon,6),nMon=rvAdd(mon,7),nSun=rvAdd(mon,13),inW=d=>d>=mon&&d<=sun,inN=d=>d>=nMon&&d<=nSun;
  const live=(list||[]).filter(e=>e&&!e.deleted);
  const plain=live.filter(e=>!e.cfg&&e.date&&!e.nt);
  const wk=plain.filter(e=>inW(e.date)),nx=plain.filter(e=>inN(e.date));
  const hrs=e=>!e.allDay&&e.start&&e.end&&rvMin(e.end)>rvMin(e.start)?(rvMin(e.end)-rvMin(e.start))/60:0;
  const byCat={};for(const e of wk){const c=(cats.find(x=>x[1]===e.color)||['其他'])[0],h=hrs(e);if(h)byCat[c]=(byCat[c]||0)+h}
  const busiest=l=>{const m={};for(const e of l)m[e.date]=(m[e.date]||0)+1;const b=Object.entries(m).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];return b?{date:b[0],count:b[1]}:null};
  const sportColor=(cats.find(x=>x[0]==='運動')||[])[1];
  const goals=live.filter(e=>e.cfg==='goal');
  const steps=[];for(const g of goals)for(const s of g.steps||[])if(s.done&&inW(rvDay(s.doneAt)))steps.push({goal:g.title,step:s.t,gid:g.id});
  const today=rvDay(now);
  const stuck=goals.filter(g=>g.status!=='done').map(g=>{
    const ss=g.steps||[],last=Math.max(g.created||0,...ss.map(s=>s.doneAt||0)),next=ss.find(s=>!s.done);
    return {id:g.id,title:g.title,days:Math.floor((now-last)/864e5),next:next?next.t:'',nextId:next?next.id:''};
  }).filter(x=>x.days>=RV_STUCK_DAYS&&x.next).sort((a,b)=>b.days-a.days).slice(0,3);
  const dueSoon=goals.filter(g=>g.status!=='done'&&g.due&&g.due>=today&&g.due<=rvAdd(today,30))
    .map(g=>({id:g.id,title:g.title,due:g.due,left:Math.round((rvParse(g.due)-rvParse(today))/864e5)})).sort((a,b)=>a.left-b.left);
  const isDl=e=>e.color===(cats.find(x=>x[0]==='截止')||[])[1]||/考試|測驗|考核|筆試|面試|截止|限期|deadline|exam/i.test(e.title||'');
  const cps=live.filter(n=>n.cfg==='note'&&n.kind==='coupon');
  return {
    week:{start:mon,end:sun},
    ev:{total:wk.filter(e=>!e.tt).length,done:wk.filter(e=>e.done&&!e.tt).length,hours:Math.round(wk.reduce((a,e)=>a+hrs(e),0)*10)/10,
      byCat:Object.entries(byCat).map(([k,v])=>[k,Math.round(v*10)/10]).sort((a,b)=>b[1]-a[1]),busiest:busiest(wk)},
    sport:wk.filter(e=>(e.geo||e.color===sportColor)&&(e.done||e.geo||e.date<today)).length,
    lists:live.filter(e=>e.cfg==='li'&&e.done&&inW(rvDay(e.doneAt))).length,
    life:{achs:live.filter(a=>a.cfg==='ach'&&inW(a.date||'')).map(a=>a.title),steps,
      goalsDone:goals.filter(g=>g.status==='done'&&inW(g.doneAt||'')).map(g=>g.title),stuck,dueSoon},
    coupons:{used:cps.filter(n=>n.used&&inW(rvDay(n.usedAt))).length,expiring:cps.filter(n=>!n.used&&n.exp&&inN(n.exp)).map(n=>n.title||n.value)},
    next:{total:nx.length,busiest:busiest(nx),deadlines:nx.filter(isDl).map(e=>({title:e.title,date:e.date})).slice(0,5)},
  };
}
/* 選擇最適合排入目標步驟的日子：由明天起 7 日內，行程最少、而且不是最忙的一天 */
function rvPickDay(list,from){
  let best=null;
  for(let i=1;i<=7;i++){
    const d=rvAdd(from,i),n=(list||[]).filter(e=>e&&!e.deleted&&!e.cfg&&e.date===d).length;
    if(!best||n<best.n)best={d,n};
  }
  return best.d;
}
/* 決定今日應否提示寫回顧：星期日 18 時後提示本週；星期一、二提示上週 */
function rvDueWeek(now,hasReview){
  const d=new Date(now),dow=d.getDay(),today=rvYmd(d);
  let w=null;
  if(dow===0&&d.getHours()>=18)w=rvMonday(today);
  else if(dow===1||dow===2)w=rvAdd(rvMonday(today),-7);
  return w&&!hasReview(w)?w:null;
}
