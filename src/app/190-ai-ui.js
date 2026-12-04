/* ---------- AI 助手介面 ---------- */
function aiOn(){return !!settings.apiKey||!!(window.claude&&typeof window.claude.use==='function')}
function aiHead(){
  const ok=aiOn(),prov=settings.apiKey?(/deepseek/i.test(settings.baseUrl||'')?'DeepSeek':(settings.model||'AI 服務')):'';
  return `<div class="ai-head"><b>AI 助手</b><button class="aistat ${ok?'ok':'off'}" ${ok?'tabindex="-1"':'data-aiset'}><i></i>${ok?(prov?prov+' 已連接':'已連接'):'未設定 API Key，按此設定'}</button></div>`;
}
const AIC={add:['新增','#3FE0A5','<path d="M12 5v14M5 12h14"/>'],edit:['修改','#4FE3FF','<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'],
  done:['完成','#A98BFF','<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.4 2.4 4.6-4.9"/>'],ask:['查詢','#4F7BFF','<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'],
  note:['記事','#FF9E5E','<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z"/><path d="M14.5 7.5v9" stroke-dasharray="2 2.2"/>'],
  list:['清單','#FFC94D','<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.5" cy="6.5" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="17.5" r="1"/>']};
const shortT=(s,n=14)=>{s=String(s);return s.length>n?s.slice(0,n)+'…':s};
function aiSuggest(){
  const td=todayStr(),tu=eventsOn(td).find(e=>!e.done&&!e.gcRec);
  const up=live().filter(e=>e.date>td&&!e.done&&!e.gcRec&&!e.nt&&!e.li).sort((a,b)=>(a.date+sortKey(a)).localeCompare(b.date+sortKey(b)))[0];
  return [['add','明天下午三點與教授開會'],['edit',up?`把「${shortT(up.title)}」改到下星期一`:'把明天的會議改到下午四點'],
    ['list','把「買文具」和「覆電郵」加入清單'],['note',ntAll().some(n=>n.kind==='coupon'&&!n.used&&!(ntDays(n)<0))?'我有邊啲優惠券就快到期？':'記低：新苗超市滿$200減$30，月底到期'],['ask','本星期有甚麼安排？']];
}
function aiWelcome(){
  const n=new Date(),td=todayStr(),all=eventsOn(td),todays=all.filter(e=>!e.done),nm=nowMin();
  const next=todays.find(e=>!e.allDay&&e.start&&toMin(e.start)>=nm);
  const l=lsActive(),left=l?lsItems(l.id).filter(x=>!x.done).length:0;
  let s=todays.length?`今日尚有 <b>${todays.length}</b> 項行程未完成`:all.length?'今日的行程已全部完成':'今日沒有行程';
  if(next)s+=`，下一項是 <b>${next.start}</b>「${esc(next.title)}」`;
  s+='。';if(left)s+=`清單「${esc(l.name)}」尚餘 <b>${left}</b> 項。`;
  const cs=ntAll().filter(n=>n.kind==='coupon'&&!n.used&&n.exp).map(n=>[n,ntDays(n)]).filter(([,d])=>d>=0&&d<=3).sort((a,b)=>a[1]-b[1]);
  if(cs.length)s+=`優惠券「${esc(cs[0][0].title||cs[0][0].value)}」${cs[0][1]===0?'今日':cs[0][1]===1?'明天':cs[0][1]+' 天後'}到期${cs.length>1?`，另有 <b>${cs.length-1}</b> 張快將到期`:''}。`;
  return `<div class="aiw"><div class="aiw-hi"><span class="aiw-orb"><span class="orb"></span></span><div><b>${greetWord()}</b><small>${n.getMonth()+1}月${n.getDate()}日　星期${WK[n.getDay()]}</small></div></div>
<p class="aiw-sum">${s}</p>
<div class="aiw-list">${aiSuggest().map(([k,t])=>`<button data-sug="${esc(t)}" style="--c:${cv(AIC[k][1])}"><span class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${AIC[k][2]}</svg></span><span class="tx"><small>${AIC[k][0]}</small>${esc(t)}</span></button>`).join('')}</div>
<p class="aiw-tip">亦可使用 iPhone 鍵盤的語音輸入。</p></div>`;
}
function resCard(r,i,j){
  const und=r.undone?'':`<button data-undo="${i}:${j}">撤銷</button>`;
  if(r.type==='ach'||r.type==='goal'){
    const s=r.snap,c=lfC(s.area),isA=r.type==='ach',lab=r.undone?'已撤銷':isA?'已加入我的足跡':'已加入人生規劃';
    const hz=(LF_HZ.find(x=>x[0]===s.hz)||[])[1]||'',meta=isA?(s.date?mdShort(s.date):''):[hz,s.date?mdShort(s.date)+'前':''].filter(Boolean).join('　');
    return `<div class="tk ${r.type} ${r.undone?'undone':''}" style="--c:${cv(c)}"><div class="dt">${isA?ICON_STAR:ICON_MTN}<span>${isA?'成就':'目標'}</span></div><div class="b"><div class="tg"><span class="st">${lab}</span><span class="cn">${lfN(s.area)}</span></div><div class="ti">${esc(s.title)}</div>${meta?`<div class="meta">${meta}</div>`:''}`+
      `${!isA&&s.steps&&s.steps.length?`<ul class="lis">${s.steps.map(t=>`<li style="--c:${cv(c)}">${esc(t)}</li>`).join('')}</ul>`:''}<div class="ta">${r.undone?'':`<button ${isA?`data-lfach="${r.id}"`:`data-lfgoal="${r.id}"`}>查看</button>`}${und}</div></div></div>`;
  }
  if(r.type==='note'||r.type==='nused'){
    const s=r.snap,cp=s.kind==='coupon',lab=r.undone?'已撤銷':r.type==='note'?(cp?'已記低優惠券':'已記低'):'已標記使用';
    const meta=[s.date?'有效至 '+mdShort(s.date):'',s.code?'優惠碼 '+esc(s.code):''].filter(Boolean).join('　')||(s.body?esc(String(s.body).slice(0,40)):'');
    return `<div class="tk ${r.type} ${r.undone?'undone':''}" style="--c:${cv('#FF9E5E')}"><div class="dt">${cp&&s.value?`<b class="${s.value.length>3?'sm':''}">${esc(s.value)}</b>`:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${AIC.note[2]}</svg>`}<span>${cp?'優惠券':'記事'}</span></div><div class="b"><div class="tg"><span class="st">${lab}</span></div><div class="ti">${esc(s.title||s.value||'')}</div>${meta?`<div class="meta">${meta}</div>`:''}<div class="ta">${r.undone?'':`<button data-ntitem="${r.id}">查看</button>`}${und}</div></div></div>`;
  }
  if(r.type==='todo'||r.type==='tdone'){
    const lab=r.undone?'已撤銷':r.type==='todo'?'已加入清單':'清單事項已完成';
    return `<div class="tk ${r.type} ${r.undone?'undone':''}" style="--c:${cv('#FFC94D')}"><div class="dt"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${AIC.list[2]}</svg><span>${r.type==='todo'?(r.items||[]).length+' 項':'清單'}</span></div><div class="b"><div class="tg"><span class="st">${lab}</span>${r.list?`<span class="cn">${esc(r.list)}</span>`:''}</div><ul class="lis">${(r.items||[]).map(x=>`<li style="--c:${cv(COLORS[x.cat]||COLORS[6])}">${esc(x.text)}</li>`).join('')}</ul><div class="ta">${r.undone?'':`<button data-lsopen="${r.lid||''}">查看清單</button>`}${und}</div></div></div>`;
  }
  const e=r.snap,k=catIdx(e.color),d=parseYmd(e.date);
  const lab=r.undone?'已撤銷':{add:'已新增',update:'已修改',delete:'已刪除',repeat:'已新增重複事項'}[r.type];
  let was='';
  if(r.type==='repeat'&&r.rule)was=`<div class="was">${esc(r.rule)}</div>`;
  if(r.type==='update'&&r.before&&!r.undone){
    const b=r.before,c=[];
    if(b.date!==e.date||fmtTime(b)!==fmtTime(e))c.push(`原定 ${md(b.date)} ${fmtTime(b)}`);
    if(b.title!==e.title)c.push(`原名「${esc(b.title)}」`);
    if(!b.done&&e.done)c.push('已標記完成');
    if(c.length)was=`<div class="was">${c.join('；')}</div>`;
  }
  return `<div class="tk ${r.type} ${r.undone?'undone':''}" style="--c:${cv(e.color||COLORS[0])}"><div class="dt"><b>${d.getDate()}</b><span>${d.getMonth()+1}月 週${WK[d.getDay()]}</span></div><div class="b"><div class="tg"><span class="st">${lab}</span><span class="cn">${CATS[k][0]}</span></div><div class="ti">${esc(e.title)}</div><div class="meta">${fmtTime(e)}${e.location?'　'+esc(e.location):''}</div>${was}<div class="ta">${r.type!=='delete'&&!r.undone?`<button data-goto="${e.date}">查看</button><button data-remid="${r.id}">提醒</button>`:''}${und}</div></div></div>`;
}
function aiClick(e){
  const rt=e.target.closest('[data-retry]');if(rt){const i=+rt.dataset.retry,u=chat[i-1];if(chat[i]&&chat[i].error&&u&&u.role==='user'){chat.splice(i-1,2);saveChat();send(u.text)}return true}
  return false;
}
document.addEventListener('click',e=>{if(e.target.closest('[data-aiset]')){e.preventDefault();$('#openSettings').click()}});

