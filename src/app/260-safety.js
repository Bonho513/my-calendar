/* ---------- 資料安全網：純邏輯（無 DOM，可於 Node 單元測試） ----------
   快照 = 某一刻的 events 陣列。還原 = 以「新修改」形式寫回（updatedAt 設為現在），
   所以會經正常同步傳到雲端及其他裝置；還原前會先另存快照，可以再還原返。
   備忘錄（cfg:'vault'／'vaultkey'）及 Google 日曆連接設定永遠不受還原影響，以免主密碼與內容錯配或觸發大量日曆改動；
   假期設定只會在快照有記錄時還原，不會因快照沒有而刪除。 */
const SF_KEEP_DAILY=14,SF_KEEP_OP=10,SF_MASS_DELETE=10,AI_DEL_CONFIRM=3;
const SF_SKIP=e=>e&&['vault','vaultkey','gcal','prefs'].includes(e.cfg);
const SF_BOOK=['updatedAt','gcId','gcKey','gcAt','gcPushed','gcRec'];
function sfKind(e){
  if(!e||!e.cfg)return '行程';
  return ({sr:'行程',list:'清單',li:'清單',note:'記事',goal:'人生規劃',ach:'人生規劃',review:'人生規劃',holidays:'設定',gcal:'設定',prefs:'設定',vault:'備忘錄',vaultkey:'備忘錄'})[e.cfg]||'其他';
}
function sfTitle(e){
  if(!e)return '';
  const t=e.title||e.text||e.name||'';
  return String(t||sfKind(e)).slice(0,40);
}
function sfSummary(list){
  const c={};let n=0;
  for(const e of list||[]){if(!e||e.deleted||SF_SKIP(e)||sfKind(e)==='設定')continue;const k=sfKind(e);c[k]=(c[k]||0)+1;n++}
  return {total:n,byKind:c,text:Object.entries(c).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k} ${v}`).join('　')||'沒有內容'};
}
const sfFresh=(s,now)=>{const n={...s,updatedAt:now};delete n.deleted;for(const k of SF_BOOK.slice(1))delete n[k];return n};
function sfSame(a,b){
  const strip=o=>{const x={...o};for(const k of SF_BOOK)delete x[k];return JSON.stringify(Object.keys(x).sort().map(k=>[k,x[k]]))};
  return strip(a)===strip(b);
}
/* 計劃還原：回傳新 events 及統計；不改動傳入的陣列 */
function planRestore(cur,snap,now){
  now=now||Date.now();
  const cm=new Map((cur||[]).map(e=>[e.id,e])),sm=new Map((snap||[]).filter(e=>e&&e.id).map(e=>[e.id,e]));
  const out=[],added=[],removed=[],changed=[];
  for(const c of cur||[]){
    if(!c||!c.id)continue;
    if(SF_SKIP(c)){out.push(c);continue}
    const s=sm.get(c.id);
    if(!s){
      if(c.deleted||sfKind(c)==='設定'){out.push(c);continue}
      out.push({...c,deleted:true,updatedAt:now});removed.push(c);continue;
    }
    if(s.deleted){
      if(c.deleted){out.push(c);continue}
      out.push({...c,deleted:true,updatedAt:now});removed.push(c);continue;
    }
    if(c.deleted){out.push(sfFresh(s,now));added.push(s);continue}
    if(sfSame(c,s)){out.push(c);continue}
    const n={...s,updatedAt:now};
    for(const k of SF_BOOK.slice(1))if(k in c)n[k]=c[k];else delete n[k];
    out.push(n);changed.push(s);
  }
  for(const s of sm.values()){
    if(cm.has(s.id)||s.deleted||SF_SKIP(s))continue;
    out.push(sfFresh(s,now));added.push(s);
  }
  return {events:out,added,removed,changed,count:added.length+removed.length+changed.length};
}
/* 合併後新增了多少個刪除（用於偵測大量刪除） */
function countNewDeletes(before,after){
  const live=new Set((before||[]).filter(e=>e&&!e.deleted&&!SF_SKIP(e)).map(e=>e.id));
  /* 重複事項的每一次由系列產生及清理，不計入大量刪除 */
  let n=0;for(const e of after||[])if(e&&e.deleted&&!e.sr&&live.has(e.id))n++;
  return n;
}
/* AI 動作：分開需要確認的大量刪除 */
function aiSplitDeletes(acts,list){
  const all=Array.isArray(acts)?acts:[];
  const dels=all.filter(a=>a&&a.type==='delete'&&(list||[]).some(x=>x.id===a.id&&!x.deleted&&!x.cfg));
  if(dels.length<AI_DEL_CONFIRM)return {now:all,hold:[]};
  return {now:all.filter(a=>!(a&&a.type==='delete')),hold:[...new Set(dels.map(a=>a.id))]};
}
/* 決定要保留哪些快照 */
function sfPrune(snaps){
  const d=snaps.filter(s=>s.kind==='daily').sort((a,b)=>b.at-a.at),o=snaps.filter(s=>s.kind!=='daily').sort((a,b)=>b.at-a.at);
  const keep=new Set([...d.slice(0,SF_KEEP_DAILY),...o.slice(0,SF_KEEP_OP)].map(s=>s.id));
  return snaps.filter(s=>!keep.has(s.id)).map(s=>s.id);
}
