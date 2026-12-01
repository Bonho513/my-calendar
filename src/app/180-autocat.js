/* ---------- 自動分類 ---------- */
let catAuto=false,aiClsT=0,aiClsBusy=false;
function autoCat(){
  if(!catAuto)return;const k=classify($('#fTitle').value+' '+$('#fNotes').value);
  editColor=COLORS[k<0?6:k];paintCats();$('#fAuto').textContent=k<0?'自動判斷':`已自動分類為「${CATS[k][0]}」`;
}
$('#fTitle').addEventListener('input',autoCat);$('#fNotes').addEventListener('input',autoCat);
function aiClassifySoon(ms=1800){clearTimeout(aiClsT);aiClsT=setTimeout(aiClassify,ms)}
async function aiClassify(){
  if(aiClsBusy||!aiOn())return;
  const its=events.filter(e=>e.cfg==='li'&&!e.deleted&&!e.done&&e.catSrc!=='ai'&&e.catSrc!=='user').slice(0,30);
  const evs=events.filter(e=>e.cq&&!e.deleted&&!e.cfg).slice(0,15);
  const q=[...its.map(e=>({id:e.id,text:e.text+(e.note?'（'+e.note+'）':'')})),...evs.map(e=>({id:e.id,text:e.title+(e.notes?'（'+e.notes+'）':'')+(e.location?'＠'+e.location:'')}))];
  if(!q.length)return;
  aiClsBusy=true;
  try{
    const sys=`把每個事項分類。分類只可以是：${CATS.map(c=>c[0]).join('、')}。工作任務、會議、電郵、公司文件 → 工作；有期限要交、要報名或考試 → 截止；溫習、上課、練習、閱讀 → 學習；購物、家務、飲食、聚會、個人雜務、繳費 → 生活；運動、健身 → 運動；睇醫生、覆診、藥物 → 健康；無法判斷 → 其他。只輸出 JSON：{"items":[{"id":"","category":""}]}`;
    const out=parseJSON(await askAI([{role:'system',content:sys},{role:'user',content:JSON.stringify(q)}]));
    const now=Date.now();let n=0;
    for(const r of Array.isArray(out.items)?out.items:[]){
      let k=CATS.findIndex(c=>c[0]===r.category);if(k<0)continue;
      const e=events.find(x=>x.id===r.id&&!x.deleted);if(!e)continue;
      if(k===6&&e.cfg==='li'&&classify(e.text)>=0)k=classify(e.text);
      if(e.cfg==='li'){if(e.catSrc==='user')continue;if(e.cat!==k)n++;e.cat=k;e.catSrc='ai';e.updatedAt=now}
      else if(e.cq){if(e.color!==COLORS[k]){e.color=COLORS[k];n++}delete e.cq;e.updatedAt=now}
    }
    persist();scheduleSync();if(n)lsRerender();
  }catch(e){}
  aiClsBusy=false;
}
setTimeout(aiClassify,5000);

