/* ---------- AI 助手 ---------- */
let aiBusy=false;
const SUGGEST=['明天下午三點與教授開會','下星期五提交報告','逢星期一上午九點上統計課，為期兩星期','今日的電郵已處理完畢','本星期有甚麼安排？'];
function renderChat(){
  const el=$('#chat');if(!el)return;
  updateCtx();
  if(!chat.length&&!aiBusy){el.innerHTML=aiWelcome();return}
  const who=`<div class="who"><span class="mini"><span class="orb"></span></span>AI 助手</div>`;
  el.innerHTML=chat.map((m,i)=>{
    if(m.role==='user')return `<div class="msg user"><div class="bubble">${esc(m.text)}</div></div>`;
    const cards=(m.results||[]).map((r,j)=>resCard(r,i,j));
    const tk=cards.length?`<div class="tickets">${cards.slice(0,3).join('')}${cards.length>3?`<details><summary>顯示其餘 ${cards.length-3} 項</summary><div>${cards.slice(3).join('')}</div></details>`:''}</div>`:'';
    const ea=m.error?`<div class="erracts">${chat[i-1]&&chat[i-1].role==='user'?`<button data-retry="${i}">重試</button>`:''}${/API Key|設定/.test(m.text)?'<button data-aiset>前往設定</button>':''}</div>`:'';
    return `<div class="msg ai ${m.error?'err':''}">${who}<div class="say">${esc(m.text)}</div>${ea}${tk}${aiDelBlock(m,i)}</div>`;
  }).join('')+(aiBusy?`<div class="msg ai">${who}<div class="thinking" role="status">正在理解並安排<i></i><i></i><i></i></div></div>`:'');
}
function scrollChat(smooth=true){requestAnimationFrame(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:smooth?'smooth':'auto'}))}
function updateCtx(){
  const d=ctxDate||todayStr();const dd=parseYmd(d);
  $('#ctxDate').textContent=(d===todayStr()?'今天 ':'')+`${dd.getMonth()+1}月${dd.getDate()}日`;
  $('#ctxInput').value=d;
}
$('#ctxInput').onchange=e=>{ctxDate=e.target.value||null;updateCtx()};
$('#clearChat').onclick=()=>{if(!chat.length)return;const b=$('#clearChat');if(b.dataset.armed){chat=[];saveChat();renderChat();b.textContent='清除對話';delete b.dataset.armed;return}
  b.dataset.armed=1;b.textContent='再按一次確認清除';setTimeout(()=>{delete b.dataset.armed;b.textContent='清除對話'},2500)};
const chatIn=$('#chatIn');
function autosize(){chatIn.style.height='auto';if(chatIn.value)chatIn.style.height=Math.min(chatIn.scrollHeight,140)+'px';$('#sendBtn').disabled=!chatIn.value.trim()||aiBusy}
chatIn.addEventListener('input',autosize);
chatIn.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send(chatIn.value)}});
chatIn.addEventListener('focus',()=>{document.body.classList.add('typing');scrollChat()});
chatIn.addEventListener('blur',()=>setTimeout(()=>document.body.classList.remove('typing'),120));
$('#sendBtn').onclick=()=>send(chatIn.value);

function chatPrompt(){
  const n=new Date(),def=ctxDate||todayStr();
  const from=ymd(addDays(n,-14)),to=ymd(addDays(n,120));
  /* 重複事項只放最近兩星期，避免課堂佔滿清單 */
  const srTo=ymd(addDays(n,14)),srFrom=ymd(addDays(n,-2));
  const list=live().filter(e=>e.date>=from&&e.date<=to&&(!e.sr||(e.date>=srFrom&&e.date<=srTo))).sort((a,b)=>(a.date+sortKey(a)).localeCompare(b.date+sortKey(b))).slice(0,220)
    .map(e=>({id:e.id,title:e.title,date:e.date,start:e.allDay?null:e.start||null,end:e.allDay?null:e.end||null,allDay:!!e.allDay,location:e.location||'',category:CATS[catIdx(e.color)][0],done:!!e.done,...(e.sr?{repeat:srRuleText(srOf(e))||'重複'}:{}),...(e.tt?{class:true}:{})}));
  return `你是「我的日曆」App 內的 AI 助手，負責理解使用者的指示（繁體中文、廣東話、普通話或英文），並直接管理行事曆。
現在：${ymd(n)} ${pad(n.getHours())}:${pad(n.getMinutes())}，星期${WK[n.getDay()]}。一週由星期一開始。
預設日期：${def}（星期${WK[parseYmd(def).getDay()]}）。使用者沒有提到任何日期時，用這個日期。
假期（未來 120 日）：${holUpcoming(120).map(x=>x.ds+' '+x.names).join('；')||'無'}。
分類只可以是：${CATS.map(c=>c[0]).join('、')}。
現有行程（id 用來修改或刪除）：
${JSON.stringify(list)}
清單的未完成事項（id 用來標記完成）：
${JSON.stringify(lsCtx())}
優惠券及記事（id 用來標記已使用）：
${JSON.stringify(ntCtx())}

可用動作：
- 新增：{"type":"add","event":{"title":"","date":"YYYY-MM-DD","start":"HH:MM"|null,"end":"HH:MM"|null,"allDay":false,"location":"","notes":"","category":"工作"}}
- 修改：{"type":"update","id":"現有 id","changes":{只放要改的欄位，欄位同上，另可用 "done":true/false}}
- 刪除：{"type":"delete","id":"現有 id"}
- 停止重複（這次及之後全部刪除）：{"type":"repeat_stop","id":"有 repeat 欄位的行程 id"}
- 重複事項：{"type":"repeat","event":{同新增的 event，date 為第一次的日期},"freq":"daily|weekdays|weekly|biweekly|monthly","days":["一","三"],"until":"YYYY-MM-DD"|null,"skipHolidays":true|false,"class":true|false}
- 加入清單：{"type":"todo","items":["事項一","事項二"],"list":"清單名稱（可省略，省略即加入目前清單）"}
- 完成清單事項：{"type":"todo_done","id":"清單事項 id"}
- 記低資料或優惠券：{"type":"note","kind":"coupon 或 note","title":"商戶或標題","value":"優惠內容，例如 滿$200減$30","code":"優惠碼，沒有則空","exp":"到期日 YYYY-MM-DD，沒有則空","body":"使用條件或內容"}
- 優惠券已使用：{"type":"note_used","id":"記事 id"}
- 記錄成就：{"type":"achieve","title":"完成了甚麼","date":"YYYY-MM-DD","area":"事業|學習|健康|財務|家庭|人際|興趣|旅遊","note":"感想，沒有則空"}
- 新增人生目標：{"type":"goal","title":"目標","area":"事業|學習|健康|財務|家庭|人際|興趣|旅遊","horizon":"今年|三年內|五年內|人生","due":"YYYY-MM-DD，沒有則空","why":"動機，沒有則空","steps":["步驟一","步驟二"]}
規則：
- 「聽日/明天、後日/後天、下星期三、月尾、15號」等換算成實際日期；只講日子未講月份時取最近的未來日期。「下星期X」= 下一個日曆週的星期X；「今個星期X/這星期X」= 本週。
- 時間用 24 小時制：「下午3點/3pm」=15:00，「晚上7點半」=19:30，「中午」=12:00。沒有具體時間 → allDay=true，start/end 為 null。只有開始時間時，按事情性質估計合理的結束時間（例如會議 1 小時、溫習 2 小時）。
- category：交功課、考試、報名、deadline → 截止；會議、工作任務 → 工作；溫習、上課、讀書 → 學習；食飯、聚會、生日 → 生活；運動 → 運動；睇醫生 → 健康；其他 → 其他。
- 重複事件（例如「逢星期一」「每日」「每兩週」「每月 5 號」）用 repeat，不要展開成多個 add；有講結束日或次數就填 until（例如「下兩個星期」→ 第二週的最後一日）。上課、課堂、班別（例如高一戊、初三己）→ class:true。有 repeat 欄位的行程是重複事項：只改或刪一次用 update／delete；要取消之後全部用 repeat_stop。
- 使用者說「做完、完成、搞掂」某件事 → 若是現有行程，update 該行程 "done":true；若是清單事項，用 todo_done。
- 使用者要求「加入清單」「待辦」「要做」而沒有具體日期或時間 → 用 todo；有具體日期或時間 → 用 add。
- 使用者要求記低資料（例如優惠券、會員號碼、地址、尺寸）→ 用 note；優惠券用 kind coupon 並盡量填 value、code、exp。查詢優惠券或記事時，直接在 reply 回答。
- 使用者想記低人生里程碑或成就（例如「記低我今日考到車牌」「我完成咗第一次半馬」），而不是現有行程或清單事項 → achieve，date 預設今日。
- 使用者講長遠目標、願望或人生計劃（例如「我想三年內學好日文」「今年目標係存夠三萬」）→ goal，horizon 按所講時間；合適時拆成 2 至 5 個具體步驟。你看不到使用者已有的人生規劃內容，不要假裝知道。
- title 精簡（15 字內）；地點放 location；要帶的東西、聯絡人、連結等放 notes。
- 修改或刪除時，根據標題、日期、時間在現有行程中找出最符合的 id；有多個可能或找不到時，不要動作，在 reply 問清楚。
- 只是查詢（例如「聽日有咩做」「這星期有甚麼安排」）時，actions 留空，在 reply 用簡短條列回答。
- 與日曆無關的問題，簡短回應並提醒你是日曆助手。
- reply 以正式、簡潔的書面繁體中文回覆（使用者以英文輸入時以英文回覆），一至兩句；已改動的內容 App 會用卡片顯示，不必重複所有細節。
只輸出 JSON，不要其他文字：{"reply":"...","actions":[...]}`;
}
async function callAPI(messages){
  const base=(settings.baseUrl||'https://api.deepseek.com').trim().replace(/\/+$/,'');
  const url=/\/chat\/completions$/.test(base)?base:base+'/chat/completions';
  const body={model:settings.model||'deepseek-chat',messages,temperature:0.2,response_format:{type:'json_object'}};
  const go=b=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+settings.apiKey},body:JSON.stringify(b)});
  let r=await go(body);
  if(r.status===400){delete body.response_format;r=await go(body)}
  if(!r.ok){let t='';try{t=(await r.json()).error?.message||''}catch(e){}
    throw new Error(`AI 服務回應錯誤 ${r.status}${r.status===401?'：API Key 不正確，請到設定檢查':r.status===402?'：帳戶餘額不足':t?'：'+t:''}`)}
  const j=await r.json();return j.choices?.[0]?.message?.content||'';
}
let samplePromise=null;
function claudeSample(){if(!window.claude||typeof window.claude.use!=='function')return Promise.resolve(null);return samplePromise??=window.claude.use('sample').catch(()=>null)}
async function askAI(messages){
  if(settings.apiKey)return callAPI(messages);
  const sample=await claudeSample();
  if(sample){
    const sys=messages[0].content,conv=messages.slice(1).map(m=>({...m}));
    conv[conv.length-1].content=sys+'\n\n使用者最新訊息：'+conv[conv.length-1].content;
    const r=await sample(conv,{cache:false,modelTier:'quick'});return r.text||'';
  }
  throw new Error('未設定 AI。請按右上角設定，選擇 DeepSeek 並填入 API Key。');
}
function parseJSON(txt){
  txt=String(txt).replace(/```(?:json)?/gi,'').trim();
  const a=txt.indexOf('{'),b=txt.lastIndexOf('}');
  if(a<0||b<0)throw new Error('無法解析 AI 回覆，請重新輸入');
  return JSON.parse(txt.slice(a,b+1));
}
const okDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'');
const okTime=s=>/^\d{1,2}:\d{2}$/.test(s||'')?s.padStart(5,'0'):'';
function classify(text){
  const R=classify.R||(classify.R=[
    [1,/截止|deadline|限期|到期|遞交|提交|submit|報名|\bdue\b|考試|測驗|exam|\btest\b|交.{0,4}?(?:功課|報告|報表|表格|稿|論文|卷)|交(?:費|稅|錢|貨)|續期|續牌|renew|繳/i],
    [5,/醫|牙|診|體檢|身體檢查|藥|打針|疫苗|驗血|物理治療|針灸|眼科|看病|血壓|維他命|復康/i],
    [3,/健身|gym|行山|跑步|緩跑|跑山|游水|游泳|運動|打波|籃球|足球|羽毛球|網球|乒乓|瑜伽|yoga|飛鳥|哈克|深蹲|臥推|硬拉|單車|拉筋|伸展|重訓|有氧|workout|普拉提|馬拉松/i],
    [4,/溫習|讀書|study|上堂|上課|課程|課堂|功課|作業|開考|筆試|試題|歷屆|練習|筆記|閱讀|學習|lecture|tutorial|論文|thesis|kaggle|網課|英文|數學|公文|模擬試/i],
    [0,/會議|開會|meeting|報告|匯報|簡報|presentation|電郵|email|郵件|回覆|覆核|客戶|老闆|上司|同事|項目|專案|project|審批|批核|預算|公司|返工|加班|提案|合約|發票|invoice|部門|主任|經理|系統|伺服器|server|部署|deploy|bug|程式|開發|上線|面試|interview|文件/i],
    [2,/食|飯|早餐|午餐|晚餐|lunch|dinner|飲茶|聚|約|生日|party|買|購物|超市|街市|餸|煮|洗衫|執屋|打掃|清潔|屋企|搬屋|裝修|維修|快遞|速遞|取件|寄|銀行|交租|水費|電費|煤氣|剪髮|飛髮|執房|房間|旅行|機票|酒店|睇戲|演唱會|朋友|家人|拍拖|寵物|驗車|保險|墨盒|文具|雜貨|報稅/i]]);
  const t=String(text||'');for(const[i,r]of R)if(r.test(t))return i;return -1;
}
function colorFor(cat,text){
  const i=CATS.findIndex(c=>c[0]===cat);if(i>=0)return COLORS[i];
  const k=classify(text);return COLORS[k<0?0:k];
}
function normEvent(e){
  if(!e||!e.title||!okDate(e.date))return null;
  const start=okTime(e.start),end=okTime(e.end);
  return {title:String(e.title).trim().slice(0,60),date:e.date,start,end:start?end:'',allDay:!start,location:String(e.location||'').trim(),notes:String(e.notes||'').trim(),
    color:colorFor(e.category,e.title+' '+(e.notes||'')),done:false};
}
function normChanges(c){
  const o={};if(!c)return o;
  if(c.title)o.title=String(c.title).trim();
  if(okDate(c.date))o.date=c.date;
  if('location' in c)o.location=String(c.location||'');
  if('notes' in c)o.notes=String(c.notes||'');
  if(c.allDay===true){o.allDay=true;o.start='';o.end=''}
  if(okTime(c.start)){o.start=okTime(c.start);o.allDay=false}
  if('end' in c)o.end=okTime(c.end);
  if(typeof c.done==='boolean')o.done=c.done;
  if(c.category){const i=CATS.findIndex(x=>x[0]===c.category);if(i>=0)o.color=COLORS[i]}
  return o;
}
function applyActions(acts){
  const res=[],now=Date.now();
  for(const a of (Array.isArray(acts)?acts:[]).slice(0,25)){
    if(a.type==='add'){const e=normEvent(a.event);if(!e)continue;const ev={id:uid(),...e,updatedAt:now};events.push(ev);res.push({type:'add',id:ev.id,snap:{...ev}})}
    else if(a.type==='update'){const ev=events.find(x=>x.id===a.id&&!x.deleted&&!x.cfg);if(!ev)continue;const before={...ev};Object.assign(ev,normChanges(a.changes),{updatedAt:now});if(ev.sr)ev.srx=1;res.push({type:'update',id:ev.id,before,snap:{...ev}})}
    else if(a.type==='delete'){const ev=events.find(x=>x.id===a.id&&!x.deleted&&!x.cfg);if(!ev)continue;const before={...ev};if(ev.sr)srDeleteOne(ev);else{ev.deleted=true;ev.updatedAt=now}res.push({type:'delete',id:ev.id,before,snap:before})}
    else if(a.type==='repeat_stop'){const ev=events.find(x=>x.id===a.id&&!x.deleted&&x.sr);const s=ev&&srOf(ev);if(!s)continue;const before={...ev},sstop={id:s.id,until:s.until||'',del:!!s.deleted};srDeleteFrom(s,ev.date);res.push({type:'delete',id:ev.id,before,sstop,snap:{...before,title:before.title+'（之後不再重複）'}})}
    else if(a.type==='repeat'){
      const e=normEvent(a.event);if(!e)continue;
      const fq=String(a.freq||'weekly'),WD='日一二三四五六',days=(Array.isArray(a.days)?a.days:[]).map(x=>WD.indexOf(String(x).replace(/星期|週|周/g,'').trim())).filter(x=>x>=0);
      const rule={freq:fq==='daily'?'d':fq==='weekdays'?'wd':fq==='monthly'?'m':'w',iv:fq==='biweekly'?2:1,days:/weekly/.test(fq)?(days.length?days:[parseYmd(e.date).getDay()]):[],from:e.date,until:/^\d{4}-\d{2}-\d{2}$/.test(String(a.until||''))?a.until:'',skipHol:a.skipHolidays!==false&&(a.skipHolidays===true||!!a.class)};
      const s=srCreate({...e,tt:a.class?1:0},rule);res.push({type:'repeat',id:s.id,rule:srRuleText(s),snap:{...e,date:e.date}});
    }
    else if(a.type==='todo'){
      const texts=(Array.isArray(a.items)?a.items:[a.text]).map(x=>String(x||'').replace(/\n/g,' ').trim()).filter(Boolean).slice(0,20);if(!texts.length)continue;
      const nm=String(a.list||'').trim();let l=(nm&&lsLists().find(x=>x.name===nm))||lsActive();if(!l)l=lsNew(nm?nm.slice(0,30):'我的清單');
      const had=new Set(lsItems(l.id).map(x=>x.id));lsAddItems(l,texts.join('\n'));
      const added=lsItems(l.id).filter(x=>!had.has(x.id));if(!added.length)continue;
      res.push({type:'todo',ids:added.map(x=>x.id),lid:l.id,list:l.name,items:added.map(x=>({text:x.text,cat:itCat(x)})),snap:{title:added.map(x=>x.text).join('、'),date:''}});
    }
    else if(a.type==='note'){const n=ntMake(a,now);if(!n)continue;events.push(n);res.push({type:'note',id:n.id,snap:{title:n.title,date:n.exp,kind:n.kind,value:n.value,code:n.code,body:n.body}})}
    else if(a.type==='note_used'){const n=events.find(x=>x.id===a.id&&x.cfg==='note'&&!x.deleted);if(!n)continue;const was=!!n.used;n.used=true;n.usedAt=now;n.updatedAt=now;res.push({type:'nused',id:n.id,was,snap:{title:n.title,date:'',kind:n.kind,value:n.value,code:n.code}})}
    else if(a.type==='achieve'||a.type==='goal'){
      const t=String(a.title||'').replace(/\n/g,' ').trim().slice(0,60);if(!t)continue;
      const ai=LF_AREAS.findIndex(x=>x[0]===String(a.area||'').trim()),area=ai<0?0:ai,okd=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''));
      if(a.type==='achieve'){
        const x={id:'ac-'+uid().slice(-9),cfg:'ach',title:t,date:okd(a.date)?a.date:todayStr(),area,note:String(a.note||'').trim().slice(0,300),updatedAt:now};
        events.push(x);res.push({type:'ach',id:x.id,snap:{title:t,date:x.date,area}});
      }else{
        const hz=({'今年':'y1','三年內':'y3','五年內':'y5','人生':'life'})[String(a.horizon||'').trim()]||'y1';
        const steps=(Array.isArray(a.steps)?a.steps:[]).map(x=>String(x||'').replace(/\n/g,' ').trim()).filter(Boolean).slice(0,10).map(x=>({id:uid().slice(-6),t:x.slice(0,60),done:false,doneAt:0}));
        const g={id:'gl-'+uid().slice(-9),cfg:'goal',title:t,area,hz,due:okd(a.due)?a.due:'',why:String(a.why||'').trim().slice(0,300),steps,status:'active',created:now,order:now,updatedAt:now};
        events.push(g);res.push({type:'goal',id:g.id,snap:{title:t,date:g.due,area,hz,steps:steps.map(x=>x.t)}});
      }
    }
    else if(a.type==='todo_done'){
      const it=events.find(x=>x.id===a.id&&x.cfg==='li'&&!x.deleted);if(!it)continue;
      const was=!!it.done;it.done=a.done!==false;it.doneAt=it.done?now:0;it.updatedAt=now;
      res.push({type:'tdone',id:it.id,was,lid:it.list,list:(lsById(it.list)||{}).name||'',items:[{text:it.text,cat:itCat(it)}],snap:{title:it.text,date:''}});
    }
  }
  if(res.length){persist();scheduleSync()}
  return res;
}
function undo(key){
  const[i,j]=key.split(':').map(Number);const r=chat[i]?.results?.[j];if(!r||r.undone)return;
  const now=Date.now();
  if(r.type==='note'||r.type==='ach'||r.type==='goal'){const x=events.find(e=>e.id===r.id);if(x){x.deleted=true;x.updatedAt=now}}
  else if(r.type==='nused'){const x=events.find(e=>e.id===r.id);if(x){x.used=r.was;if(!r.was)x.usedAt=0;x.updatedAt=now}}
  else if(r.type==='todo'){for(const id of r.ids||[]){const x=events.find(e=>e.id===id);if(x){x.deleted=true;x.updatedAt=now}}}
  else if(r.type==='tdone'){const x=events.find(e=>e.id===r.id);if(x){x.done=r.was;if(!r.was)x.doneAt=0;x.updatedAt=now}}
  else{const ev=events.find(e=>e.id===r.id);
    if(r.type==='repeat'){const s=srById(r.id);if(s)srDeleteFrom(s,s.from)}
    else if(r.type==='add'){if(ev){ev.deleted=true;ev.updatedAt=now}}
    else if(r.sstop){const s=srById(r.sstop.id);if(s){s.until=r.sstop.until;s.deleted=r.sstop.del;s.rv=s.updatedAt=now;srKey=''}}
    else if(r.type==='delete'&&ev&&ev.sr){const s=srOf(ev);if(s){s.ex=(s.ex||[]).filter(x=>x!==ev.date);s.updatedAt=now}Object.assign(ev,r.before,{deleted:false,updatedAt:now})}
    else if(ev){Object.assign(ev,r.before,{deleted:false,updatedAt:now})}}
  r.undone=true;persist();saveChat();scheduleSync();renderChat();toast('已撤銷');
}
const netErr=m=>m==='Failed to fetch'||/NetworkError|Load failed/.test(m)?'無法連線至 AI 服務，請檢查網絡或於設定中更換服務商。':m;
async function send(text){
  text=String(text||'').trim();if(!text||aiBusy)return null;
  if(chatIn.value.trim()===text)chatIn.value='';autosize();
  chat.push({role:'user',text,t:Date.now()});aiBusy=true;autosize();if(view==='ai'){renderChat();scrollChat()}
  try{
    const msgs=[{role:'system',content:chatPrompt()}];
    const hist=chat.slice(-9,-1).filter(m=>!m.error);
    while(hist.length&&hist[0].role!=='user')hist.shift();
    for(const m of hist)msgs.push(m.role==='user'?{role:'user',content:m.text}:{role:'assistant',content:JSON.stringify({reply:m.text,done:(m.results||[]).map(r=>({type:r.type,id:r.id,title:r.snap.title,date:r.snap.date,undone:!!r.undone}))})});
    msgs.push({role:'user',content:text});
    const out=parseJSON(await askAI(msgs));
    const sp=aiSplitDeletes(out.actions,events),results=applyActions(sp.now);
    chat.push({role:'ai',text:String(out.reply||(results.length||sp.hold.length?'完成。':'未能理解您的指示，請補充更多細節。')),results,...(sp.hold.length?{hold:sp.hold}:{}),t:Date.now()});
    {const r=results.find(x=>x.type==='add'||x.type==='update')||results.find(x=>x.type==='delete');if(r)selected=r.snap.date}
  }catch(e){chat.push({role:'ai',text:netErr(e.message||String(e)),error:true,t:Date.now()})}
  aiBusy=false;saveChat();autosize();if(view==='ai'){renderChat();scrollChat()}
  return chat[chat.length-1];
}

