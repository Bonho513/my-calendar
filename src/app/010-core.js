const DEMO=false;
const APP_VERSION='@@VERSION@@';
const $=s=>document.querySelector(s);
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseYmd=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(d,n)=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()+n);return x};
const startOfWeek=d=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());return addDays(x,-((x.getDay()+6)%7))};
const todayStr=()=>ymd(new Date());
const toMin=t=>{const[h,m]=String(t).split(':').map(Number);return h*60+(m||0)};
const fromMin=m=>pad(Math.floor(m/60)%24)+':'+pad(m%60);
const nowMin=()=>{const n=new Date();return n.getHours()*60+n.getMinutes()};
const fmtH=h=>(Math.round(h*10)/10).toString().replace(/\.0$/,'');
const WK=['日','一','二','三','四','五','六'];
/* 分類（澳門夜色）：工作=鈷藍、截止=議事亭金、生活=玫瑰粉、運動=青瓷綠、學習=主教山紫、健康=海港青、其他=石板灰 */
const CATS=[['工作','#4F7BFF'],['截止','#FFC94D'],['生活','#FF6F9C'],['運動','#3FE0A5'],['學習','#A98BFF'],['健康','#3FD3F0'],['其他','#8C97B8']];
const COLORS=CATS.map(c=>c[1]);
/* 畫面顯示用：資料仍儲存原色碼，顯示時轉成跟隨淺色／深色主題的 CSS 變數 */
const CV={'#FF9E5E':'var(--tkt)','#4FE3FF':'var(--accent)','#8FB4FF':'var(--accent)','#A98BFF':'var(--violet)'};COLORS.forEach((c,i)=>CV[c]=`var(--k${i})`);
const cv=c=>CV[String(c||'').toUpperCase()]||c||'var(--k0)';
const catIdx=color=>{const i=COLORS.indexOf(color);return i<0?6:i};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const ICON_PIN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
const ICON_PLUS='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const ICON_SPARK='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c.5 4.6 2.9 7 7.5 7.5-4.6.5-7 2.9-7.5 7.5-.5-4.6-2.9-7-7.5-7.5 4.6-.5 7-2.9 7.5-7.5z"/></svg>';

const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},
             set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

let events=store.get('cal.events',null);
let chat=store.get('cal.chat',null);
if(!events){events=DEMO?demoEvents():[]}
if(!chat){chat=DEMO?demoChat():[]}
let settings=Object.assign({baseUrl:'https://api.deepseek.com',model:'deepseek-chat',apiKey:'',ghToken:'',gistId:'',autoSync:true,lastSync:0,remName:'加入提醒',remLead:15,brief:true,eve:true,syncMode:'',gdUrl:'',gdKey:'',places:[],geoAuto:true,geoOk:false,gdServer:0},store.get('cal.settings',{}));
if(!settings.syncMode)settings.syncMode=settings.ghToken?'gist':'none';
if(!Array.isArray(settings.places))settings.places=[];
/* 健身改為自己打卡：不再讀取位置，預設健身室為耀晉健身房 */
const GYM_DEFAULT='耀晉健身房';
if(!settings.gymName)settings.gymName=GYM_DEFAULT;
settings.geoAuto=false;
const gymName=()=>String(settings.gymName||GYM_DEFAULT).trim()||GYM_DEFAULT;
if(DEMO&&!settings.places.length)settings.places=[{id:'gym',name:'健身室',act:'健身',r:150,lat:22.1935,lng:113.539}];
let view=store.get('cal.view','todo');
if(!['todo','day','week','month','ai','stats'].includes(view))view='todo';
let calSub=store.get('cal.sub','day')==='week'?'week':'day';
let futExpanded=false;
let cursor=new Date();
let selected=todayStr();
let ctxDate=null;
let scrollToNow=true;

function demoEvents(){
  const t=new Date(),d=n=>ymd(addDays(t,n));
  const C=i=>COLORS[i];
  const list=[
    [-3,'讀書會','14:00','16:00',4,'','',1],[-2,'健身','18:30','19:30',3,'','',1],[-1,'提交實驗報告','','',1,'','網上提交',1],
    [-1,'溫習筆記','20:00','22:00',4,'','',1],[-2,'回覆導師電郵','','',0,'','',0],[-1,'報銷單據','','',1,'','交去財務部',0],
    [0,'晨跑','07:00','07:45',3,'西灣湖','',1],[0,'部門例會','09:30','10:30',0,'三樓會議室','',1],[0,'處理電郵與文件','10:45','12:00',0,'','',0],
    [0,'午餐','12:30','13:30',2,'新馬路','',0],[0,'專題組會','15:00','16:30',0,'圖書館三樓','記得帶期中報告',0],[0,'與阿明晚餐','19:00','21:00',2,'官也街','',0],
    [1,'系統設計文件','09:30','12:00',0,'','',0],[1,'健身','18:30','19:30',3,'','',0],[1,'溫習筆記','20:30','22:00',4,'','',0],
    [2,'牙科覆診','10:00','11:00',5,'新馬路','',0],[2,'客戶視像會議','14:00','15:00',0,'','',0],[2,'代碼審查','14:30','15:30',0,'','',0],[2,'專案進度匯報','16:00','17:00',0,'','',0],
    [3,'提交作業','','',1,'','網上提交，23:59 截止',0],[3,'讀書會','19:30','21:00',4,'','',0],
    [4,'遠足','08:00','11:00',3,'路環石排灣','',0],[5,'媽媽生日','','',2,'','訂蛋糕',0],[5,'家庭晚餐','18:30','20:30',2,'','',0],
    [8,'期中考','09:30','11:30',1,'教學樓 A201','',0],[10,'報名截止','','',1,'','',0],[12,'部門例會','09:30','10:30',0,'三樓會議室','',0],
  ];
  const out=list.map(([o,title,s,e,c,loc,notes,done],i)=>({id:'demo'+i,title,date:d(o),start:s,end:e,allDay:!s,color:C(c),location:loc,notes,done:!!done,updatedAt:1}));
  const dw=i=>{const lv=Math.floor((18-i)/6)*2.5,g=(n,b,inc,k)=>({n,s:Array.from({length:k},(_,j)=>({w:b+lv*(b>50?4:1)+inc*Math.min(j,2),r:12-j,t:1}))});return i%2?[g('哈克',60,10,4),g('腿推',100,20,3)]:[g('飛鳥',15,2.5,4),g('臥推',40,5,4)]};
  [4,6,9,11,13,16,18,20,23,27,30,32,34,37,41,44,46,48,51].forEach((o,i)=>{const st=['18:20','18:45','19:05','07:30'][i%4],len=[62,75,55,80][i%3];out.push({id:'demogym'+i,title:'健身',date:d(-o),start:st,end:fromMin(toMin(st)+len),allDay:false,color:C(3),location:'健身室',notes:'到達地點時自動記錄',done:true,geo:'gym',geoOut:true,wk:dw(i),updatedAt:1})});
  const gs=Math.max(0,nowMin()-42);out.push({id:'demogymlive',title:'健身',date:d(0),start:fromMin(gs),end:fromMin(Math.min(1439,gs+40)),allDay:false,color:C(3),location:'健身室',notes:'到達地點時自動記錄',done:false,geo:'gym',geoSeen:Date.now(),wk:[{n:'飛鳥',s:[{w:20,r:12,t:Date.now()-900000},{w:22.5,r:10,t:Date.now()-500000}]},{n:'哈克',s:[]}],updatedAt:1});
  /* 示範上課時間表：今日稍後有一節，方便看到「下一節」 */
  const mon=ymd(addDays(t,-((t.getDay()+6)%7))),later=fromMin(Math.min(22*60,Math.ceil((nowMin()+50)/15)*15));
  [[1,'08:00','08:45','高一戊 物聯網','B201'],[1,'10:00','10:45','初三己 資訊科技','電腦室一'],[2,'08:50','09:35','高一丙 物聯網','B201'],[3,'08:00','08:45','高一戊 物聯網','B201'],
   [4,'14:00','14:45','高二丙 編程','電腦室二'],[5,'09:40','10:25','初三己 資訊科技','電腦室一'],[t.getDay(),later,fromMin(Math.min(1439,toMin(later)+45)),'高一戊 專題','B201']]
   .forEach(([wd,st,en,ti,loc],i)=>out.push({id:'sr-demo'+i,cfg:'sr',title:ti,allDay:false,start:st,end:en,location:loc,notes:'',color:C(0),tt:1,freq:'w',iv:1,days:[wd],from:mon,until:'',skipHol:true,ex:[],rv:1,updatedAt:1}));
  out.push({id:'ls-demo',cfg:'list',name:'本週要做',created:1,order:1,updatedAt:1});
  const st=a=>a.map(([t,dn],i)=>({id:'s'+i,t,done:!!dn,doneAt:dn?1:0}));
  [['考取 IT 專業認證',1,'y1',d(30),'為轉職及升級打好基礎',st([['報名考試',1],['完成模擬試題 3 份',1],['溫習網絡安全章節',0],['正式應考',0]])],
   ['存夠旅行基金 $30,000',3,'y1',d(39),'',st([['每月自動轉帳 $2,500',1],['減少外出用餐',0],['檢視保險開支',0]])],
   ['完成半馬拉松',2,'y3','','證明自己做得到',st([['每週跑 3 次',1],['完成 10 公里賽',1],['報名半馬',0],['完成半馬',0]])],
   ['同家人去日本旅行',7,'y3','','',[]],
   ['擁有自己的物業',3,'life','','',st([['了解首置計劃',0]])]].forEach(([t,a,hz,due,why,steps],i)=>out.push({id:'gl-demo'+i,cfg:'goal',title:t,area:a,hz,due,why,steps,status:'active',created:1,order:i,updatedAt:1}));
  out.push({id:'gl-demo9',cfg:'goal',title:'學會游泳',area:2,hz:'y1',due:'',why:'',steps:st([['報名成人泳班',1],['游到 25 米',1]]),status:'done',doneAt:d(-96),created:1,order:9,updatedAt:1});
  [['完成第一次 10 公里跑',2,-21,'用了 58 分鐘，比預期快。'],['升職為高級主任',0,-210,''],['第一次獨自去台灣旅行',7,-320,'九份、台南都好難忘。'],['考到車牌',1,-410,'']].forEach(([t,a,o,n],i)=>out.push({id:'ac-demo'+i,cfg:'ach',title:t,area:a,date:d(o),note:n,updatedAt:1}));
  ['覆核年度預算表','回覆陳主任電郵','預約汽車驗車','整理報稅文件','買打印機墨盒','預備開考公文練習'].forEach((t,i)=>out.push({id:'li-demo'+i,cfg:'li',list:'ls-demo',text:t,done:i<2,doneAt:i<2?1:0,due:i===3?d(2):'',note:i===2?'需攜帶行車證':'',order:i+1,updatedAt:1}));
  [['coupon','新苗超市','滿$200減$30','',2,'限星期一至五使用，每張單據限用一張。',1,0,0],['coupon','澳門通 MPay','8折','MPAY80',9,'適用於指定餐廳，最多折 $50。',1,0,0],['coupon','書城','$50現金券','BOOK50',25,'',0,0,0],
   ['note','健身室會員資料','','','','會員號碼：GM-20481\n儲物櫃：B12',0,1,0],['coupon','咖啡店','買一送一','',-3,'',0,0,1]].forEach(([k,t,v,c,o,b,cal,pin,used],i)=>out.push({id:'nt-demo'+i,cfg:'note',kind:k,title:t,value:v,code:c,exp:o===''?'':d(o),body:b,cal:!!cal,pin:!!pin,used:!!used,usedAt:used?Date.now()-2*864e5:0,created:1,updatedAt:1}));
  out.push({id:'ev-demo-shop',title:'去新苗超市買餸',date:d(1),start:'18:30',end:'19:15',allDay:false,location:'新苗超市',notes:'',color:'#FF6F9C',done:false,updatedAt:1});
  out.push({id:'cfg-holidays',cfg:'holidays',list:[{id:'hd1',name:'元旦',date:'2026-01-01',yearly:true,type:'ph'},{id:'hd2',name:'澳門特別行政區成立紀念日',date:'2026-12-20',yearly:true,type:'ph'},{id:'hd3',name:'聖誕節',date:'2026-12-25',yearly:true,type:'ph'},{id:'hd4',name:'年假',date:d(9),end:d(10),type:'own'}],updatedAt:1});
  return out;
}
function demoChat(){
  const ev=events.find(e=>e.title==='專題組會');if(!ev)return[];
  const a=events.find(e=>e.id==='li-demo4'),b=events.find(e=>e.id==='li-demo5');
  const out=[{role:'user',text:'今日下午三點在圖書館三樓召開專題組會，記得帶期中報告',t:1},
          {role:'ai',text:'已為您新增，請記得攜帶期中報告。',results:[{type:'add',id:ev.id,snap:{...ev}}],t:2}];
  if(a&&b)out.push({role:'user',text:'把買打印機墨盒同預備開考公文練習加入清單',t:3},
    {role:'ai',text:'已加入清單「本週要做」，並按內容自動分類。',results:[{type:'todo',ids:[],lid:'ls-demo',list:'本週要做',items:[{text:a.text,cat:2},{text:b.text,cat:4}],snap:{title:a.text+'、'+b.text,date:''}}],t:4});
  return out;
}

const persist=()=>store.set('cal.events',events);
const saveChat=()=>{if(chat.length>60)chat=chat.slice(-60);store.set('cal.chat',chat)};
const saveSettings=()=>store.set('cal.settings',settings);
const live=()=>events.filter(e=>!e.deleted&&!e.cfg);
const sortKey=e=>e.allDay?'00:00':(e.start||'23:59');
const eventsOn=ds=>live().filter(e=>e.date===ds).sort((a,b)=>sortKey(a).localeCompare(sortKey(b)));
const fmtDate=ds=>{const d=parseYmd(ds);return `${d.getMonth()+1}月${d.getDate()}日 星期${WK[d.getDay()]}`};
const fmtTime=e=>e.allDay?'全日':(e.start||'')+(e.end?'–'+e.end:'');
const spanOf=e=>{if(e.allDay||!e.start)return null;const s=toMin(e.start);let en=e.end?toMin(e.end):s+60;if(en<=s)en=s+60;return[s,Math.min(en,1440)]};
const hoursOf=e=>{const sp=spanOf(e);return sp?(sp[1]-sp[0])/60:0};
const loadOf=ds=>eventsOn(ds).reduce((a,e)=>a+(e.allDay?1:hoursOf(e)),0);
const heatLevel=h=>h<=0?0:h<=1.5?1:h<=3.5?2:h<=6?3:4;
const HEAT=[0,.10,.2,.32,.46];

function toast(msg,ms=2200){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),ms)}

