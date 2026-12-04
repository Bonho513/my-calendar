/* ---------- 全 App 搜尋：行程、清單、記事及優惠券、人生規劃 ----------
   只在本機搜尋，不經 AI。多個字詞以空格分隔，全部符合才算（不分大小寫）。
   重複事項每個系列只列一次（下一次；已完結則列最後一次）。 */
let sqT=0,sqMore={};
const sNorm=s=>String(s||'').toLowerCase();
const sTerms=q=>sNorm(q).split(/\s+/).filter(Boolean);
const sHit=(terms,...f)=>{const t=sNorm(f.filter(Boolean).join(' '));return terms.every(x=>t.includes(x))};
function sMark(text,terms){
  const s=String(text||''),low=s.toLowerCase(),on=new Array(s.length).fill(false);
  for(const t of terms){let i=0;while(t&&(i=low.indexOf(t,i))>=0){for(let k=i;k<i+t.length;k++)on[k]=true;i+=t.length}}
  let out='',m=false;
  for(let i=0;i<s.length;i++){if(on[i]!==m){out+=on[i]?'<mark>':'</mark>';m=on[i]}out+=esc(s[i])}
  return out+(m?'</mark>':'');
}
function searchAll(q){
  const terms=sTerms(q);if(!terms.length)return null;
  const t=todayStr(),out={ev:[],li:[],nt:[],lf:[]},bySr=new Map();
  for(const e of live()){
    if(e.nt||!sHit(terms,e.title,e.location,e.notes))continue;
    if(e.sr){const c=bySr.get(e.sr),up=e.date>=t;
      if(!c||(up?(c.date<t||e.date<c.date):(c.date<t&&e.date>c.date)))bySr.set(e.sr,e);continue}
    out.ev.push(e);
  }
  out.ev.push(...bySr.values());
  out.ev.sort((a,b)=>{const fa=a.date>=t,fb=b.date>=t;if(fa!==fb)return fa?-1:1;const x=a.date+sortKey(a),y=b.date+sortKey(b);return fa?x.localeCompare(y):y.localeCompare(x)});
  for(const x of events){
    if(x.deleted)continue;
    if(x.cfg==='li'&&sHit(terms,x.text,x.note))out.li.push(x);
    else if(x.cfg==='note'&&sHit(terms,x.title,x.value,x.code,x.body))out.nt.push(x);
    else if((x.cfg==='goal'||x.cfg==='ach')&&sHit(terms,x.title,x.why,x.note,...(x.steps||[]).map(s=>s.t)))out.lf.push(x);
  }
  out.li.sort((a,b)=>(a.done?1:0)-(b.done?1:0));
  out.nt.sort((a,b)=>((a.used||(a.exp&&a.exp<t))?1:0)-((b.used||(b.exp&&b.exp<t))?1:0));
  return out;
}
function sWhen(ds,t){
  const d=parseYmd(ds),n=Math.round((d-parseYmd(t))/864e5);
  if(n===0)return '今日';if(n===1)return '明日';if(n===-1)return '昨日';
  if(n>1&&n<7)return `${n} 日後`;if(n<-1&&n>-7)return `${-n} 日前`;
  return mdShort(ds)+(d.getFullYear()!==new Date().getFullYear()?`<br>${d.getFullYear()}`:'');
}
function renderSearch(){
  const q=$('#sq').value,r=searchAll(q),box=$('#sres');
  if(!r){box.innerHTML=`<div class="sres-empty">搜尋行程、清單、記事、優惠券及人生規劃。<br>例如輸入「牙科」，即可知道上次幾時睇牙。</div>`;return}
  const terms=sTerms(q),t=todayStr();
  const grp=(key,title,items,row)=>{if(!items.length)return '';const lim=sqMore[key]?items.length:6;
    return `<div class="sres-g"><b>${title}　${items.length}</b><div class="sres-l">${items.slice(0,lim).map(row).join('')}${items.length>lim?`<button class="sr-more" data-sqmore="${key}">顯示全部 ${items.length} 項</button>`:''}</div></div>`};
  let h='';
  h+=grp('ev','行程',r.ev,e=>{const s=e.sr&&srOf(e),meta=[s?srRuleText(s):fmtTime(e),e.location].filter(Boolean).join('　');
    return `<button class="sr-item" data-sqev="${e.id}" style="--c:${cv(e.color||COLORS[0])}"><i></i><span class="b"><span class="ti">${sMark(e.title,terms)}</span>${meta?`<span class="meta">${sMark(meta,terms)}</span>`:''}</span><span class="when ${e.date<t?'past':''}">${sWhen(e.date,t)}</span></button>`});
  h+=grp('li','清單',r.li,x=>{const l=lsById(x.list);
    return `<button class="sr-item" data-sqli="${x.id}" style="--c:${cv(COLORS[itCat(x)])}"><i></i><span class="b"><span class="ti">${sMark(x.text,terms)}</span><span class="meta">${esc(l?l.name:'清單')}${x.done?'　已完成':''}</span></span></button>`});
  h+=grp('nt','記事及優惠券',r.nt,n=>{const cp=n.kind==='coupon',meta=[cp?n.value:'',cp&&n.exp?'有效至 '+mdShort(n.exp):'',n.used?'已使用':''].filter(Boolean).join('　')||String(n.body||'').replace(/\s+/g,' ').slice(0,40);
    return `<button class="sr-item" data-sqnt="${n.id}" style="--c:${cv(cp?'#FF9E5E':'#4FE3FF')}"><i></i><span class="b"><span class="ti">${sMark(n.title||n.value||'記事',terms)}</span>${meta?`<span class="meta">${sMark(meta,terms)}</span>`:''}</span></button>`});
  h+=grp('lf','人生規劃',r.lf,g=>`<button class="sr-item" data-sqlf="${g.id}" style="--c:${cv(lfC(g.area))}"><i></i><span class="b"><span class="ti">${sMark(g.title,terms)}</span><span class="meta">${g.cfg==='goal'?'目標':'成就'}${g.date?'　'+mdShort(g.date):g.due?'　'+mdShort(g.due)+'前':''}</span></span></button>`);
  box.innerHTML=h||`<div class="sres-empty">找不到「${esc(q.trim())}」。</div>`;
}
function openSearch(){sqMore={};$('#sq').value='';renderSearch();openOv('#ovSearch');setTimeout(()=>$('#sq').focus(),250)}
$('#searchBtn').onclick=openSearch;
$('#sq').addEventListener('input',()=>{clearTimeout(sqT);sqMore={};sqT=setTimeout(renderSearch,120)});
$('#sq').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#sq').blur()}});
$('#sres').addEventListener('click',e=>{
  const m=e.target.closest('[data-sqmore]');if(m){sqMore[m.dataset.sqmore]=1;renderSearch();return}
  const close=()=>closeOv($('#ovSearch'));
  let b=e.target.closest('[data-sqev]');if(b){const ev=events.find(x=>x.id===b.dataset.sqev);if(ev){close();openEditor(ev)}return}
  b=e.target.closest('[data-sqli]');if(b){close();openLi(b.dataset.sqli);return}
  b=e.target.closest('[data-sqnt]');if(b){close();openNote(b.dataset.sqnt);return}
  b=e.target.closest('[data-sqlf]');if(b){const g=events.find(x=>x.id===b.dataset.sqlf);close();if(g&&g.cfg==='goal')openGoal(g.id);else if(g)openAch(g.id)}
});
