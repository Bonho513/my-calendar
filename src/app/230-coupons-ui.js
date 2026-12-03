/* ---------- 優惠券：日曆、清單、概覽及編輯器 ---------- */
const TKT='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z"/><path d="M14.5 7.5v9" stroke-dasharray="2 2.2"/></svg>';
const NT_SUF=/(超級市場|超市|商場|百貨公司|百貨|茶餐廳|餐廳|酒樓|咖啡店|咖啡|書城|書店|便利店|藥房|分店|公司|集團|店)$/;
function ntKeys(n){
  const t=String(n.title||'').toLowerCase().trim(),k=new Set(),f=t.replace(/\s+/g,'');if(f.length>=2)k.add(f);
  for(const w of t.split(/[\s\/·,，、()（）\-]+/)){if(w.length>=2)k.add(w);const s=w.replace(NT_SUF,'');if(s.length>=2&&s!==w)k.add(s)}
  return [...k];
}
function ntMatchText(text){
  const t=String(text||'').replace(/\s+/g,'').toLowerCase();if(t.length<2)return [];
  return ntAll().filter(n=>n.kind==='coupon'&&!n.used&&!(ntDays(n)<0)&&ntKeys(n).some(k=>t.includes(k))).sort(ntByExp);
}
function ntMatches(e){return e.nt||e.cfg||e.done?[]:ntMatchText([e.title,e.location,e.notes].filter(Boolean).join(' '))}
const ntChip=m=>m.length?`<button class="ntchip" data-ntitem="${m[0].id}" aria-label="相關優惠券：${esc(m[0].title||'')}">${TKT}${esc(m[0].value||m[0].title||'優惠券')}${m.length>1?`　+${m.length-1}`:''}</button>`:'';
function ntSubLine(n){return `${ntBadge(n)}${n.code&&!n.used?`<button class="ntcode" data-ntcopy="${n.id}" aria-label="複製優惠碼">${esc(n.code)}${NT_COPY}</button>`:''}`}
function ntEvRow(e,n){
  return `<div class="ev ntev ${n.used?'done':''}" data-id="${e.id}" style="--c:${cv('#FF9E5E')}" tabindex="0"><div class="t"><span class="ad tkt">到期</span></div><div class="bar"></div><div class="b"><div class="ti">${esc(n.title||'優惠券')}${n.value?`<em class="ntv">${esc(n.value)}</em>`:''}</div><div class="sub ntsub">${ntSubLine(n)}</div></div><button class="chk ${n.used?'on':''}" data-done="${e.id}" aria-label="${n.used?'標記未使用':'標記已使用'}"></button></div>`;
}
function ntTdRow(e,n,o={}){
  const tm=o.showDate?`<div class="tm">${parseYmd(e.date).getDate()}日<small>${relLabel(e.date)}</small></div>`:'<div class="tm"><span class="ad tkt">優惠券</span></div>';
  return `<div class="td ntev ${n.used?'done':''}" data-id="${e.id}" style="--c:${cv('#FF9E5E')}" tabindex="0"><button class="chk ${n.used?'on':''}" data-done="${e.id}" aria-label="${n.used?'標記未使用':'標記已使用'}"></button>${tm}<div class="bar"></div><div class="b"><div class="ti">${esc(n.title||'優惠券')}${n.value?`<em class="ntv">${esc(n.value)}</em>`:''}</div><div class="meta ntsub">${ntSubLine(n)}</div></div>${o.act||''}</div>`;
}
function ntEdBox(){
  const el=$('#fCoupons');if(!el)return;
  const m=typeof editing!=='undefined'&&editing&&editing.nt?[]:ntMatchText([$('#fTitle').value,$('#fLoc').value,$('#fNotes').value].join(' '));
  el.innerHTML=m.length?`<div class="fcoup-h">${TKT}你有 ${m.length} 張相關優惠券</div>`+m.slice(0,2).map(ntCard).join(''):'';
}
['#fTitle','#fLoc','#fNotes'].forEach(s=>$(s).addEventListener('input',ntEdBox));
function ntSave(n){
  const v=String(n.value||'');const m=v.match(/減\s*\$?\s*(\d+(?:\.\d+)?)/)||v.match(/\$\s*(\d+(?:\.\d+)?)/)||v.match(/(\d+(?:\.\d+)?)\s*元/);
  return m?+m[1]:0;
}
const fmtMoney=x=>Number.isInteger(x)?String(x):x.toFixed(1);
function ntStatsCard(){
  const all=ntAll().filter(n=>n.kind==='coupon');if(!all.length)return '';
  const td=todayStr(),m0=td.slice(0,8)+'01',act=all.filter(n=>!n.used&&!(ntDays(n)<0)),soon=act.filter(n=>n.exp&&ntDays(n)<=7).sort(ntByExp);
  const usedM=all.filter(n=>n.used&&n.usedAt>1e6&&ymd(new Date(n.usedAt))>=m0),usedAll=all.filter(n=>n.used&&n.usedAt>1e6);
  if(!act.length&&!usedM.length)return '';
  const sm=usedM.reduce((a,n)=>a+ntSave(n),0),sa=usedAll.reduce((a,n)=>a+ntSave(n),0),missed=all.filter(n=>!n.used&&ntDays(n)<0&&n.exp>=m0).length;
  const f=soon[0],fd=f?ntDays(f):0;
  const line=(sa?`累計節省約 $${fmtMoney(sa)}。`:'')+(missed?`本月有 ${missed} 張過期未用。`:'')+(f?`最近到期：「${esc(f.title||f.value)}」${fd===0?'今日':fd===1?'明天':fd+' 天後'}。`:'');
  return `<section class="glass ntstat" data-ntopen role="button" tabindex="0" aria-label="查看所有優惠券"><div class="ptitle">優惠券<span>點選查看全部</span></div><div class="nts-g"><div><b>${act.length}</b><span>未使用</span></div><div class="${soon.length?'hot':''}"><b>${soon.length}</b><span>7 天內到期</span></div><div><b>${usedM.length}</b><span>本月已用</span></div><div><b>${sm?'$'+fmtMoney(sm):'—'}</b><span>本月節省</span></div></div><p class="nts-s">${line}</p></section>`;
}


