"use strict";
/* 画面と操作の流れ。ゲームの計算は logic.js に任せる。
   流れ：結党 → 本部（報告を読む → 行動枠2つを使う → 月を締める）→ 選挙速報 → 次の月 */

/* ---------- 小道具 ---------- */
const root=document.getElementById("root");
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=n=>Math.round(n).toLocaleString("ja-JP");
const money=n=>{n=Math.round(n);if(n>=10000){const r=n%10000;return `${Math.floor(n/10000)}億${r?r.toLocaleString("ja-JP")+"万":""}`;}return n.toLocaleString("ja-JP")+"万";};
const sgn=(n,d=0)=>(n>0?"+":n<0?"−":"±")+Math.abs(n).toFixed(d);
const pct=(v,max)=>Math.round(clamp(v/max,0,1)*100);
const monthsSinceStart=()=>(S.year-2026)*12+(S.month-12);

const AXES=[
 {name:"経済",lo:"暮らしを守る再分配",hi:"成長と市場"},
 {name:"社会",lo:"多様性と変化",hi:"伝統と秩序"},
 {name:"安全保障",lo:"抑制",hi:"強化"},{name:"対外姿勢",lo:"国際協調",hi:"自国優先"},
 {name:"組織",lo:"労組・団体",hi:"個人・ネット"},
];
const TYPE_GROUPS=[
 {title:"既成政党の流れ",keys:["minsha","center","conservative","progressive"]},
 {title:"新興政党の型",keys:["tisza","reform","afd","africa","independent"]}];
const TYPE_LINE={
 minsha:"労組と組織票を軸に、堅実に積む",center:"どの層にも少しずつ届く。突出はしない",conservative:"高齢層に強く、若年層に弱い",
 progressive:"若年・子育て層に強い",tisza:"SNSと地方行脚で無党派を直接つかむ",reform:"支持は伸びやすいが、信頼が低い",
 afd:"支部とネットで伸ばす。反発も強い",africa:"集会で若者を動員する",independent:"組織に頼らない。信頼が高い"};

const SHORT={"自由民主党":"自民","立憲民主党":"立憲","日本維新の会":"維新","国民民主党":"国民","公明党":"公明","れいわ新選組":"れいわ","日本共産党":"共産","参政党":"参政","日本保守党":"保守","チームみらい":"みらい","無所属・その他":"無他"};
const PCOLOR={"自由民主党":"#5b6b82","立憲民主党":"#3a78c2","日本維新の会":"#2f9b78","国民民主党":"#d6a622","公明党":"#8c6bb1","れいわ新選組":"#d9709b","日本共産党":"#8a5a44","参政党":"#b9a46b","日本保守党":"#4f5f3d","チームみらい":"#43b5c9","無所属・その他":"#b7b2a5"};
const FALLBACK=["#7b8f6a","#a8777a","#6f8fa8","#a99468","#8a7aa8"];
const sn=n=>SHORT[n]||n;
const pcol=n=>PCOLOR[n]||FALLBACK[[...n].reduce((a,c)=>a+c.charCodeAt(0),0)%FALLBACK.length];
const ME="#df3f26";

/* ---------- 行動の分類と効果の表示 ---------- */
const CATS=[
 {id:"org",name:"組織",sub:"人と足場"},
 {id:"voice",name:"発信",sub:"注目と支持"},
 {id:"money",name:"資金・信頼",sub:"お金と評判"},
 {id:"ally",name:"他党",sub:"協議"},
 {id:"law",name:"選挙制度",sub:"法案と訴え"}];
const BILL={reformPR:"pr",reformMid:"mid",reformRenyo:"renyo",reformRunoff:"runoff",reformHeiyo:"heiyo",reformSainte:"sainte",reformUnified:"unified",reformGoku:"goku",reformNationwide:"nationwide",reformRevert:"parallel",
 quotaUp:"quotaUp",quotaDown:"quotaDown",quotaPop:"quotaPop",quotaDownSMD:"quotaDownSMD",quotaDownPR:"quotaDownPR",abolishSMD:"abolishSMD",abolishPR:"abolishPR",restoreParallel:"restoreParallel",restoreRenyo:"restoreRenyo",restoreHeiyo:"restoreHeiyo",prRatioUp:"prRatioUp",prRatioDown:"prRatioDown",quotaDown10:"quotaDown10"};
const META={
 union:{c:"org",fx:["労組+","党員+"]},branch:{c:"org",fx:["支部+","党員+"]},tour:{c:"org",fx:["支部+","高齢層+","支持+","党員+"]},
 candidates:{c:"org",fx:["候補者+"]},recruit:{c:"org",fx:["注目+","党員+","信頼+"]},
 speech:{c:"voice",fx:["注目+","支持+","党員+"]},sns:{c:"voice",fx:["注目+","若年層+","支持+","信頼±"]},rally:{c:"voice",fx:["注目+","若年層+","支持+","信頼±"]},
 policy:{c:"voice",fx:["若年層+","支持+","高齢層−"]},sovereignty:{c:"voice",fx:["支持+","高齢層+","信頼−","若年層−"]},
 fund:{c:"money",fx:["資金+"]},transparency:{c:"money",fx:["信頼+","注目+"]},
 dpp:{c:"ally",fx:["協議+","労組+","信頼±"]},
 appeal:{c:"voice",fx:["支持+"]},leverBill:{c:"law",s:"appeal",fx:[]},customBill:{c:"law",s:"appeal",fx:[]},negotiate:{c:"ally",fx:[]},
 referendum:{c:"voice",fx:[]},amendment:{c:"law",s:"appeal",fx:[]},localNominate:{c:"org",fx:[]},mobilize:{c:"org",fx:[]},
 dissolve:{c:"ally",fx:[]},trialBalloon:{c:"voice",fx:[]},reshuffle:{c:"ally",fx:[]},budget:{c:"money",fx:[]},
 reformPR:{c:"law",s:"form",fx:["信頼+","支持+"]},reformMid:{c:"law",s:"form",fx:["信頼+","支持+"]},reformRenyo:{c:"law",s:"form",fx:["信頼+","支持+"]},
 reformRunoff:{c:"law",s:"form",fx:["信頼+","支持+"]},reformHeiyo:{c:"law",s:"form",fx:["信頼+","支持+"]},reformRevert:{c:"law",s:"form",fx:[]},
 restoreParallel:{c:"law",s:"form",fx:[]},restoreRenyo:{c:"law",s:"form",fx:[]},restoreHeiyo:{c:"law",s:"form",fx:[]},abolishSMD:{c:"law",s:"form",fx:[]},abolishPR:{c:"law",s:"form",fx:[]},
 reformSainte:{c:"law",s:"alloc",fx:["支持+"]},reformUnified:{c:"law",s:"alloc",fx:["協議+","支持+"]},reformNationwide:{c:"law",s:"alloc",fx:["支持+"]},reformGoku:{c:"law",s:"alloc",fx:["支部+","支持+"]},
 quotaUp:{c:"law",s:"quota",fx:[]},quotaDown:{c:"law",s:"quota",fx:[]},quotaPop:{c:"law",s:"quota",fx:[]},quotaDownSMD:{c:"law",s:"quota",fx:[]},quotaDownPR:{c:"law",s:"quota",fx:[]},quotaDown10:{c:"law",s:"quota",fx:[]},prRatioUp:{c:"law",s:"quota",fx:[]},prRatioDown:{c:"law",s:"quota",fx:[]},
 reformDeposit:{c:"law",s:"appeal",fx:["候補者+","信頼+"]},reformAge:{c:"law",s:"appeal",fx:["若年層+","支持+"]},reformCampaign:{c:"law",s:"appeal",fx:["注目+","支持+"]},reformEVote:{c:"law",s:"appeal",fx:["信頼+","投票率+"]}
};
const SUBS=[["form","制度の型"],["alloc","配分・名簿"],["quota","定数・比例割合"],["appeal","訴え（すぐ効く）"]];
// 効果が出ない行動（stanceMulti/stanceTwo）は META に入れない＝画面に出さない。
const BILLFX={
 pr:()=>`比例の割合が65%になる（いま${Math.round(S.election.prRatio*100)}%）`,mid:()=>"選挙区が中選挙区になる",renyo:()=>"並立制から連用制になる",runoff:()=>"小選挙区が決選投票制になる",
 heiyo:()=>"並用制になり、比例が47%になる",sainte:()=>"比例の配分が修正サンラグ方式になる",unified:()=>`比例統一名簿が「${S.election.unifiedList?"不可":"可"}」になる`,
 goku:()=>"参院の合区を解消する（議席への直接の影響はない）",nationwide:()=>"衆院比例が全国一区になる",parallel:()=>"小選挙区比例代表並立制（比例38%）に戻る",
 quotaUp:()=>"衆院の定数が5〜15増える",quotaDown:()=>"衆院の定数が5〜15減る",quotaPop:()=>"衆院の定数が約4%減る",quotaDownSMD:()=>"選挙区が5〜12減り、定数も同じだけ減る",
 quotaDownPR:()=>"比例が5〜12減り、定数も同じだけ減る",quotaDown10:()=>"衆院の定数が約1割減る",abolishSMD:()=>"全議席が比例代表になる",abolishPR:()=>"全議席が小選挙区になる",
 restoreParallel:()=>"選挙区と比例が戻り、並立制になる",restoreRenyo:()=>"選挙区と比例が戻り、連用制になる",restoreHeiyo:()=>"選挙区と比例が戻り、並用制になる",
 prRatioUp:()=>"比例の割合が3〜18ポイント上がる",prRatioDown:()=>"比例の割合が3〜18ポイント下がる"};

function actionById(id){return actions.find(a=>a.id===id);}
function actionIndex(id){return actions.findIndex(a=>a.id===id);}
function isBill(id){return id in BILL;}
// 行動できない理由。なければ null。
function lockReason(a){
 const e=S.election,pr=e.prRatio;
 if(S.ap<=0)return "今月の行動枠を使い切りました";
 if(S.funds<a.cost)return `資金があと${fmt(a.cost-S.funds)}万円足りません`;
 const k=BILL[a.id];
 const same={renyo:e.linkage==="renyo",heiyo:e.linkage==="heiyo",runoff:e.ballot==="runoff",mid:e.district==="multi",nationwide:e.district==="nationwide",sainte:e.allocation==="sainte",
  parallel:e.district==="single"&&e.linkage==="parallel"&&e.ballot==="single"&&Math.abs(pr-176/465)<.01,pr:pr>=.65,abolishSMD:pr>=1,abolishPR:pr<=0,prRatioUp:pr>=1,prRatioDown:pr<=0};
 if(k&&same[k])return {renyo:"すでに連用制です",heiyo:"すでに並用制です",runoff:"すでに決選投票制です",mid:"すでに中選挙区制です",nationwide:"すでに全国一区です",sainte:"すでに修正サンラグ方式です",
  parallel:"すでに並立制です",pr:"すでに比例が65%以上です",abolishSMD:"すでに選挙区がありません",abolishPR:"すでに比例代表がありません",prRatioUp:"比例はすでに100%です",prRatioDown:"比例はすでに0%です"}[k];
 if(/^restore/.test(a.id)&&pr>0&&pr<1)return "選挙区も比例も残っているので、復活させる対象がありません";
 if(/^(quotaUp)$/.test(a.id)&&S.quota>=600)return "定数は上限の600です";
 if(/^quotaDown|^quotaPop/.test(a.id)&&S.quota<=300)return "定数は下限の300です";
 return null;
}

/* ---------- 状態 ---------- */
const SAVE_KEY="seito-sim-save-v2"; // 仕様 25.7
const V={screen:"setup",tab:"desk",cat:"org",sub:"form",sel:null,form:null,dispatch:null,fresh:-1,confirmEnd:false,confirmReset:false,
 elec:null,laws:[],results:{},compass:{x:0,y:1},flash:{}};

function initForm(type="minsha"){
 const p=type==="custom"?customPreset(V.form?.axes||[50,50,50,50,50]):presets[type];
 V.form={type,name:V.form?.touchedName?V.form.name:p.name,short:V.form?.touchedShort?V.form.short:p.short,leader:V.form?.leader||"",
  axes:V.form?.axes||[50,50,50,50,50],touchedName:V.form?.touchedName,touchedShort:V.form?.touchedShort,mode:V.form?.mode||"founding",difficulty:V.form?.difficulty||"easy"};
}
function save(){
 try{if(S&&!S.over)localStorage.setItem(SAVE_KEY,serialize());else localStorage.removeItem(SAVE_KEY);}catch(e){}
}
function loadSave(){
 try{const raw=localStorage.getItem(SAVE_KEY);if(!raw){if(localStorage.getItem("seito-sim-save-v1"))return {legacy:true};return null;}
  const d=migrate(JSON.parse(raw));return {S:d.state,segments:d.segments};}catch(e){return {legacy:true};}
}
function snap(){return {support:S.support,attention:S.attention,trust:S.trust,members:S.members,funds:S.funds,union:S.union,youth:S.youth,elder:S.elder,branches:S.branches,candidates:S.candidates,local:S.local,upper:S.upper,lower:S.lower};}
const MET=[["support","支持率",2,"pt"],["attention","注目",0,""],["trust","信頼",1,""],["members","党員",0,"人"],["funds","資金",0,"万円"],["union","労組",0,""],["youth","若年層",0,""],["elder","高齢層",0,""],["branches","支部",0,""],["candidates","候補者",0,"人"],["local","地方議員",0,"人"],["upper","参院",0,"議席"],["lower","衆院",0,"議席"]];
function diffSnap(a,b){const d={};for(const [k,,dg] of MET){const v=b[k]-a[k];if(Math.abs(v)>=Math.pow(10,-dg)/2)d[k]=v;}return d;}
function chipsHTML(d,{costFunds=false}={}){
 const out=MET.filter(([k])=>k in d).map(([k,label,dg,unit])=>{
  const v=d[k];const cls=k==="funds"&&v<0&&costFunds?"cost":v>0?"up":"down";
  const txt=k==="funds"&&costFunds&&v<0?`${label} ${fmt(-v)}万円`:`${label} ${Math.abs(dg?+v.toFixed(dg):Math.round(v)).toLocaleString("ja-JP",{minimumFractionDigits:dg,maximumFractionDigits:dg})}${unit}`;
  return `<span class="chip ${cls}">${txt}</span>`;}).join("");
 return out?`<div class="chips">${out}</div>`:"";
}

/* ---------- 全体の描画 ---------- */
function draw(){
 if(V.screen==="setup")root.innerHTML=setupHTML();
 else if(V.screen==="election")root.innerHTML=electionHTML();
 else root.innerHTML=gameHTML();
 document.title=V.screen==="game"||V.screen==="election"?`${S.short} ${S.year}年${S.month}月 | 政党シミュレーション`:"政党シミュレーション";
 if(V.screen==="election")animateCounts();
 V.enter=false;V.fresh=-1;
}

/* ====================== 結党画面 ====================== */
function typeProfile(){
 const f=V.form;const p=f.type==="custom"?customPreset(f.axes):presets[f.type];
 const axes=p.axes;
 const near=baseRivals().map(r=>({name:r.name,d:Math.round(vecDist(axes,r.axes)/2.2)})).sort((a,b)=>a.d-b.d).slice(0,2);
 return {p,axes,near};
}
function statsSetupHTML(){
 const {p,near}=typeProfile();
 return `<div><span>初期の支持率</span><b>${p.support.toFixed(1)}%</b></div>
 <div><span>信頼</span><b>${Math.round(p.trust)}</b></div>
 <div><span>労組・若年・高齢</span><b>${Math.round(p.union)}・${Math.round(p.youth)}・${Math.round(p.elder)}</b></div>
 <div class="near"><span>政策が近い党</span><b>${near.map(n=>`${esc(sn(n.name))}（${n.d}）`).join("<br>")}</b></div>`;
}
function setupHTML(){
 if(!V.form)initForm("minsha");
 const f=V.form;const custom=f.type==="custom";const {axes}=typeProfile();
 const sv=loadSave();
 const typeBtn=k=>{const p=presets[k];return `<button class="type" data-act="pickType" data-k="${k}" aria-pressed="${f.type===k}"><b>${esc(p.name)}</b><span>${esc(TYPE_LINE[k])}</span></button>`;};
 return `<main class="setup">
 <header class="setup-head"><div class="vert" aria-hidden="true">結党</div>
  <div><h1>党を立ち上げる</h1><p>2026年12月。既存の政党から離れた議員と新党を結成するか、議席0から始めるかを選べる。</p></div></header>
 ${sv?.legacy?`<div class="resume"><div>以前の版の保存データは読み込めません。新しく始めてください。</div></div>`:sv?`<div class="resume"><div><small class="mut">前回の続き</small><br><b>${esc(sv.S.party)}</b>　${sv.S.year}年${sv.S.month}月　支持率${sv.S.support.toFixed(1)}%</div><button class="btn" data-act="resume">続きから遊ぶ</button></div>`:""}
 <div class="rules">
  <div><b>2<small>回</small></b><span>月に動ける回数。使い切ったら月を締める</span></div>
  <div><b>毎年</b><span>12月に年次決算。2037年12月に総決算し、その後も続けられる</span></div>
  <div><b>連立</b><span>政権入りは固定の議席数ではなく、連立交渉で決まる</span></div>
 </div>
 <div class="setup-body">
  <section class="types" aria-label="党の型">
   ${TYPE_GROUPS.map(g=>`<h2>${g.title}</h2>${g.keys.map(typeBtn).join("")}`).join("")}
   <h2>自分で決める</h2>
   <button class="type" data-act="pickType" data-k="custom" aria-pressed="${custom}"><b>ゼロから作る</b><span>5つの路線を自分で決める</span></button>
  </section>
  <section class="sheet" aria-label="結党届">
   <div class="sheet-t"><h2>結党届</h2></div>
   <p class="sheet-sub">${custom?"路線のつまみを動かして、党の立ち位置を決める。":esc(presets[f.type].desc)}</p>
   <div class="fields">
    <div class="field f1"><label for="fName">政党名</label><input id="fName" data-in="name" value="${esc(f.name)}" maxlength="16" autocomplete="off"></div>
    <div class="field"><label for="fShort">略称</label><input id="fShort" data-in="short" value="${esc(f.short)}" maxlength="6" autocomplete="off"></div>
    <div class="field"><label for="fLeader">党首名</label><input id="fLeader" data-in="leader" value="${esc(f.leader)}" placeholder="党首" maxlength="10" autocomplete="off"></div>
   </div>
   <div class="axes"><h3>路線${custom?"":"（型で決まっている）"}</h3>
    ${AXES.map((a,i)=>`<div class="axis"><b>${a.name}</b><div class="poles"><span>${a.lo}</span><span>${a.hi}</span></div><input type="range" min="0" max="100" step="12.5" value="${axes[i]}" data-in="axis" data-i="${i}" ${custom?"":"disabled"} aria-label="${a.name}"></div>`).join("")}
   </div>
   <div class="start-stats" id="setupStats">${statsSetupHTML()}</div>
   <div class="fields">
    <div class="field"><label>開始の形</label><button class="type" data-act="pickMode" data-k="founding" aria-pressed="${f.mode==="founding"}"><b>新党結成</b><span>衆院6・参院3で始める</span></button><button class="type" data-act="pickMode" data-k="zero" aria-pressed="${f.mode==="zero"}"><b>ゼロから</b><span>議席0で始める</span></button></div>
    <div class="field"><label>難易度</label><button class="type" data-act="pickDiff" data-k="easy" aria-pressed="${f.difficulty==="easy"}"><b>易しい</b><span>2024年衆院選の議席</span></button><button class="type" data-act="pickDiff" data-k="hard" aria-pressed="${f.difficulty==="hard"}"><b>難しい</b><span>2026年衆院選の議席</span></button></div>
   </div>
   <div class="sheet-foot"><button class="btn primary" data-act="start">結党する</button><p>結党後は、月ごとに報告を読み、行動を2つ選び、月を締める。</p></div>
  </section>
 </div></main>`;
}

/* ====================== ゲーム画面 ====================== */
function numHTML(key,label,val,unit,opt=false){
 const fl=V.flash[key]?"flash":"";
 return `<div class="${opt?"opt":""}"><dt>${label}</dt><dd class="${fl}">${val}${unit?`<small>${unit}</small>`:""}</dd></div>`;
}
function barHTML(){
 return `<header class="bar"><div class="bar-in">
  <div class="bar-id"><span class="seal" aria-hidden="true">${esc([...S.short][0]||"党")}</span><div><b>${esc(S.party)}</b><small>${S.leader==="党首"?"党首":"党首 "+esc(S.leader)}</small></div></div>
  <div class="bar-date"><b>${S.year}年${S.month}月</b><small>${esc(nextElection())}</small></div>
  <dl class="bar-nums">${numHTML("funds","資金",money(S.funds),"円")}${numHTML("support","支持率",S.support.toFixed(1),"%")}${numHTML("lower","衆院",S.lower,"",true)}${numHTML("upper","参院",S.upper,"",true)}</dl>
 </div></header>`;
}
function timelineHTML(){
 const N=35,cur=monthsSinceStart();
 const idx=e=>(e.year-2026)*12+(e.month-12);
 const cells=[...Array(N)].map((_,i)=>`<i class="${i<cur?"past":i===cur?"now":""} ${i>=13&&i<=33?"dissolve":""}" title="${2026+Math.floor((i+11)/12)}年${(i+11)%12+1}月"></i>`).join("");
 const tagText={bye:"補選",local:"地方選",upper:"参院選",lower:"衆院選"};
 const flags=electionSchedule.map((e,k)=>{
  const i=idx(e),done=i<=cur,r=V.results[e.kind];
  let t=e.kind==="bye"?`<b class="lg">補選</b><b class="sm">補選・地方</b>`:tagText[e.kind];
  if(done&&r){t+=e.kind==="bye"?(r.won?" 当選":" 惜敗"):e.kind==="local"?` +${r.won}`:` +${r.won}`;}
  return `<div class="tl-flag ${e.kind==="local"?"l2":""} ${done?"done":""} ${e.kind==="lower"?"last":""}" style="left:${(i+.5)/N*100}%"><span>${t}</span></div>`;}).join("");
 const years=[[0,"2026"],[1,"2027"],[13,"2028"],[25,"2029"]].map(([i,y])=>`<span class="${y==="2026"?"y0":""}" style="left:${i/N*100}%">${y}</span>`).join("");
 return `<div class="tlwrap" aria-label="選挙までの年表"><div class="tl"><div class="tl-cells">${cells}</div>${flags}</div><div class="tl-years">${years}</div>
 ${S.year>=2028||cur>=10?`<p class="tl-note">点線の期間は、解散で衆院選が前倒しになることがある（毎月3〜4%）。衆院選のあとは連立交渉で政権が決まり、政権に入ってもゲームは続く。</p>`:""}</div>`;
}
function tabsHTML(){
 const T=[["desk","本部"],["party","党勢"],["diet","国会・他党"],["system","選挙制度"]];
 return `<nav class="tabs" role="tablist">${T.map(([k,n])=>`<button class="tab" role="tab" data-act="tab" data-k="${k}" aria-selected="${V.tab===k}">${n}${k==="system"&&S.bills?.length?"<small>審議中</small>":""}</button>`).join("")}<span class="sp"></span>
 <button class="tab reset" data-act="reset">${V.confirmReset?"本当に最初から？もう一度押すと消えます":"最初から"}</button></nav>`;
}
function gameHTML(){
 const body={desk:deskHTML,party:partyHTML,diet:dietHTML,system:systemHTML}[V.tab]();
 return `<div class="game">${barHTML()}${timelineHTML()}${tabsHTML()}<div class="stage"><main class="main">${body}</main><aside class="rail">${dockHTML()}${nextCardHTML()}${billCardHTML()}${vitalsHTML()}</aside></div></div>`;
}

/* ---------- 右の列：行動枠、次の選挙、法案、数字 ---------- */
function dockHTML(){
 const pips=[0,1].map(i=>{const used=i>=S.ap;return `<span class="pip ${used?"used":""} ${used&&V.fresh===i?"fresh":""}" title="${used?"使用済み":"未使用"}">${used?"済":""}</span>`;}).join("");
 const hint=S.ap===2?"行動を2つ選べる。本部で選んで実行する。":S.ap===1?"あと1つ行動できる。":"行動枠を使い切った。月を締めて進める。";
 const label=S.ap===0?"今月を締める":V.confirmEnd?`枠が${S.ap}つ残っています。締める？`:S.ap===2?"行動せずに月を締める":"今月を締める";
 return `<div class="dock"><div class="dock-h"><span>今月の行動枠 <span class="long">${S.ap}/2</span></span><div class="pips" aria-label="行動枠 残り${S.ap}">${pips}</div></div>
 <p class="dock-hint">${hint}</p><button class="btn ${S.ap===0?"ready":V.confirmEnd?"warn":""}" data-act="close">${label}${S.ap===0?" →":""}</button></div>`;
}
function nextCardHTML(){
 const e=upcomingElection();const lf=forecast("lower");
 const goalGauge=(v)=>{const max=Math.floor(S.quota/2)+1;
  return `<div class="gauge"><div class="meter me"><i style="width:${pct(v,max)}%"></i></div><div class="cap"><span>0</span><span>過半数 ${max}</span></div></div>`;};
 let main="";
 if(!e){main=`<p class="verdict-sm">選挙の予定はありません。</p>`;}
 else{
  const k=e.kind;let rows="",ver="";
  if(k==="bye"){const f=forecast("bye");const p=Math.round(f.chance*100);
   rows=`<dt>当選の見込み</dt><dd>${p}%</dd><dt>得点</dt><dd>${f.base.toFixed(0)} / ${f.line}</dd>`;
   ver=p===0?`いまの得点では届かない。運が最大でも${(f.base+10).toFixed(0)}点で、当選には${f.line}点が要る。支持率と注目度が得点の中心になる。`:p<50?"当選は厳しいが、支持率を伸ばせば届く。":"当選圏内にいる。";}
  else if(k==="local"){const f=forecast("local");rows=`<dt>当選の見込み</dt><dd>約${f.seats}人</dd><dt>現在の地方議員</dt><dd>${S.local}人</dd>`;ver="当選者数は、地域支部の数と支持率で決まる。";}
  else if(k==="upper"){const f=forecast("upper");rows=`<dt>獲得の見込み</dt><dd>約${f.seats}議席</dd><dt>現在の参院</dt><dd>${S.upper}議席</dd>`;ver="議席は支持率でほぼ決まる。";}
  else{rows=`<dt>見込み</dt><dd>約${lf.seats}議席</dd>`;ver="";}
  main=`<div class="big"><b>${e.months}</b><span>か月後に ${esc(e.name)}</span></div><dl>${rows}</dl>${ver?`<p class="verdict-sm">${ver}</p>`:""}`;
 }
 const goalLine="政権入りは連立交渉で決まります。";
 const lower=(!e||e.kind!=="lower")?`<div style="margin-top:13px;border-top:1px solid var(--paper-3);padding-top:9px"><b style="font-size:13px">いま衆院選なら 約${lf.seats}議席</b>${goalGauge(lf.seats)}<p class="verdict-sm">${goalLine}　内訳は選挙区${lf.smd}・比例${lf.pr}。選挙区は擁立できた候補者数（${S.candidates}人）が上限になる。</p></div>`:`<div style="margin-top:6px"><b style="font-size:13px">衆院選の見込み 約${lf.seats}議席</b>${goalGauge(lf.seats)}<p class="verdict-sm">${goalLine}　内訳は選挙区${lf.smd}・比例${lf.pr}。選挙区は擁立できた候補者数（${S.candidates}人）が上限になる。</p></div>`;
 return `<section class="card next"><div class="sec-h" style="border-top:0;padding-top:0;margin-bottom:4px"><h3>次の選挙</h3></div>${main}${lower}</section>`;
}
function paceVerdict(kind){
 const pace=billPace(kind),rest=upcomingElectionOf("lower");
 if(pace<=0)return {t:"廃案になる見込みが高い",c:"bad",pace};
 const need=Math.ceil(85/pace);
 if(pace<3)return {t:`成立まで約${need}か月。途中で廃案になりやすい`,c:"bad",pace};
 if(rest&&need>rest)return {t:`成立まで約${need}か月。衆院選に間に合わない`,c:"bad",pace};
 if(pace<6)return {t:`成立まで約${need}か月。時間はかかるが通せる`,c:"mid",pace};
 return {t:`成立まで約${need}か月。順調に進む見込み`,c:"good",pace};
}
function upcomingElectionOf(kind){const e=electionSchedule.find(x=>x.kind===kind);if(!e)return null;const m=(e.year-S.year)*12+(e.month-S.month);return m>=1?m:null;}
function billCardHTML(){
 const bills=S.bills||[],offers=S.offers||[];
 if(!bills.length&&!offers.length)return "";
 const name=b=>esc(b.name||b.changes?.map(c=>LEVER_DEFS[c.lever].name).join("・")||"法案");
 return `<section class="card billbox"><div class="sec-h" style="border-top:0;padding-top:0;margin-bottom:6px"><h3>審議中の法案・申し入れ</h3></div>
 ${offers.map(o=>`<p>${esc(o.from)}から${o.type==="cosponsor"?"連名の誘い":"申し入れ"}${o.needPlayer?"（連名がなければ出せない）":""} <button class="btn" data-act="offer" data-id="${o.id}" data-k="1">受ける</button> <button class="btn" data-act="offer" data-id="${o.id}" data-k="0">断る</button></p>`).join("")}
 ${bills.map(b=>`<h3>${name(b)}</h3><p>${esc(b.sponsor==="player"?S.party:b.sponsor)}提出${b.cosponsors?.length?"・連名 "+esc(b.cosponsors.join("・")):""}／${b.stage==="upper"?"参院審議":b.stage==="override"?"再可決":"委員会・衆院審議"}（採決まであと${Math.max(0,b.voteAt-S.t)}か月）</p>
 <p>自党の投票：${["yes","no","abstain"].map(v=>`<button class="btn" data-act="vote" data-id="${b.id}" data-k="${v}" aria-pressed="${b.playerVote===v}">${{yes:"賛成",no:"反対",abstain:"棄権"}[v]}</button>`).join(" ")}${b.playerVote==null?" <b>未定（決めるまで月を締められない）</b>":""}</p>`).join("")}
 </section>`;}
function vitalsHTML(){
 const ranked=[{n:"me",s:S.support},...S.rivals.map(r=>({n:r.name,s:r.support}))].sort((a,b)=>b.s-a.s);
 const rank=ranked.findIndex(x=>x.n==="me")+1;
 const h=S.history,w=300,hh=46,max=Math.max(2,...h)*1.15;
 const px=i=>h.length<2?8:6+(i/(h.length-1))*(w-12),py=v=>hh-4-(v/max)*(hh-10);
 const pts=h.map((v,i)=>`${px(i)},${py(v)}`).join(" ");
 const last=[px(h.length-1),py(h[h.length-1])];
 const row=(k,label,val,show,max,cls="")=>`<div class="vit"><span>${label}</span><div class="meter ${cls}"><i style="width:${pct(val,max)}%"></i></div><b class="${V.flash[k]?"flash":""}">${show}</b></div>`;
 return `<section class="card"><div class="sec-h" style="border-top:0;padding-top:0;margin-bottom:2px"><h3>党の数字</h3><span class="meta">政党支持率 ${rank}位</span></div>
 <svg class="spark" viewBox="0 0 ${w} ${hh}" preserveAspectRatio="none" aria-label="支持率の推移"><line x1="0" x2="${w}" y1="${hh-1}" y2="${hh-1}" stroke="#d3c9b2"/><polyline points="${pts}" fill="none" stroke="#1d1b17" stroke-width="2" vector-effect="non-scaling-stroke"/><circle cx="${last[0]}" cy="${last[1]}" r="3.5" fill="${ME}"/></svg>
 <div class="vitals">
 ${row("members","党員",S.members,fmt(S.members)+"人",Math.max(10000,S.members*1.2))}
 ${row("trust","信頼",S.trust,Math.round(S.trust),100,"me")}
 ${row("attention","注目",S.attention,Math.round(S.attention),100)}
 ${row("branches","支部",S.branches,S.branches+"/47",47)}
 ${row("candidates","候補者",S.candidates,S.candidates+"/289",289)}
 </div></section>`;
}

/* ---------- 本部 ---------- */
function memoItems(){
 const out=[],e=upcomingElection();
 if(S.ap===0){return [{t:"今月の行動は使い切った。月を締めて、結果を見よう。"}];}
 if(S.funds<150)out.push({t:"資金が乏しい。個人寄付は費用0で、支持率と信頼に応じた額が集まる。",go:"fund"});
 if(e&&e.months<=3){
  if(e.kind==="bye"){const f=forecast("bye");if(f.chance<.5)out.push({t:`補欠選挙まで${e.months}か月。当選の見込みは${Math.round(f.chance*100)}%。得点は支持率が中心で、注目・労組・若年層も効く。`,go:"speech"});}
  if(e.kind==="local")out.push({t:"統一地方選の当選数は、地域支部の数と支持率で決まる。",go:"branch"});
  if(e.kind==="upper")out.push({t:"参院選の議席は支持率でほぼ決まる。",go:"speech"});
 }
 const lm=upcomingElectionOf("lower");
 if(S.candidates<150&&lm&&lm<=30)out.push({t:`候補者は${S.candidates}人。小選挙区の議席は、擁立できた人数が上限になる。`,go:"candidates"});
 if(S.dpp<2&&lm&&lm<=24)out.push({t:"他党協議を2回以上重ねると、小選挙区で票割りが効く。法案の推進力も1回あたり+18される。",go:"dpp"});
 if(S.trust<40&&!S.transparency)out.push({t:"信頼が低い。政治資金を公開すると信頼が+10される。",go:"transparency"});
 if(!out.length)out.push({t:"資金に余裕があれば、支部と候補者を増やして衆院選に備える。",go:"branch"});
 return out.slice(0,2);
}
function deskHTML(){
 const d=V.dispatch||{tag:"結党",text:S.log,events:[],chips:""};
 const memo=memoItems();
 const cat=CATS.find(c=>c.id===V.cat);
 return `<section class="dispatch ${V.enter?"enter":""}" id="dispatch"><div class="dispatch-h"><span class="tag me">${esc(d.tag)}</span><span>${S.year}年${S.month}月</span></div>
  <p class="dispatch-b">${esc(d.text)}</p>${S.review&&S.month===12?`<p>${S.review.final?"総決算":"年次決算"}：${S.review.score}点。その後も続けられます。</p>`:""}${d.events?.length?`<ul>${d.events.map(t=>`<li>${esc(t)}</li>`).join("")}</ul>`:""}${d.chips||""}
  <div class="memo"><h3>幹事長メモ</h3>${memo.map(m=>`<p><span>${m.t}</span>${m.go?`<button class="go" data-act="goto" data-id="${m.go}">${esc(actionById(m.go).name)} →</button>`:""}</p>`).join("")}</div></section>
 <div class="sec"><div class="sec-h"><h2>行動を選ぶ</h2><span class="meta">${S.ap>0?`あと${S.ap}回`:"今月は終わり"}</span></div>
 <div class="board"><div class="cats" role="tablist">${CATS.map((c,i)=>`<button class="cat" role="tab" data-act="cat" data-k="${c.id}" aria-selected="${V.cat===c.id}"><span class="k">${i+1}</span>${c.name}<small>${c.sub}</small></button>`).join("")}</div>
 <div class="acts">${actsHTML()}</div></div>
 <div class="keys"><span><kbd>1</kbd><kbd>5</kbd>分類</span><span><kbd>↑</kbd><kbd>↓</kbd>選択</span><span><kbd>Enter</kbd>実行</span><span><kbd>N</kbd>月を締める</span></div></div>`;
}
function fxHTML(a){
 const m=META[a.id];const k=BILL[a.id];const tags=[];
 for(const f of m.fx){const s=f.slice(-1);const cls=s==="+"?"up":s==="−"?"down":"";tags.push(`<span class="fx ${cls}">${f}</span>`);}
 if(k)tags.push(`<span class="fx law">法案</span>`);
 else if(m.s==="appeal")tags.push(`<span class="fx now">すぐ効く</span>`);
 return tags.join("");
}
// 制度の状態で意味がなくなった法案（すでにその制度など）は、一覧の最後に回す。
function stateLocked(a){const r=lockReason({...a,cost:0});return !!r&&!/行動枠/.test(r);}
function visibleActs(){
 let list=actions.filter(a=>META[a.id]&&META[a.id].c===V.cat);
 if(V.cat==="law")list=list.filter(a=>META[a.id].s===V.sub);
 const free=list.filter(a=>!stateLocked(a)),dead=list.filter(stateLocked);
 return [...free,...dead];
}
function actsHTML(){
 const list=visibleActs();
 const subs=V.cat==="law"?`<div class="subs">${SUBS.map(([k,n])=>`<button class="sub" data-act="sub" data-k="${k}" aria-pressed="${V.sub===k}">${n}</button>`).join("")}</div>`:"";
 if(!list.length)return subs+`<div class="empty">この分類で選べる行動はありません。</div>`;
 return subs+list.map(a=>{
  const why=lockReason(a),open=V.sel===a.id;
  let extra="";
  if(isBill(a.id)){const v=paceVerdict(BILL[a.id]);extra=`<span class="fx ${v.c==="good"?"up":v.c==="bad"?"down":""}">見通し ${v.c==="good"?"順調":v.c==="mid"?"長引く":"厳しい"}</span>`;}
  return `<div class="act ${why?"locked":""} ${open?"open":""}" data-id="${a.id}">
   <button class="act-row" data-act="sel" data-id="${a.id}" aria-expanded="${open}"><span class="act-n">${esc(a.name)}</span><span class="act-c">${a.cost?`${fmt(a.cost)}<small>万円</small>`:"無料"}</span><span class="act-fx">${fxHTML(a)}${extra}</span></button>
   ${open?detailHTML(a,why):""}</div>`;}).join("");
}
function detailHTML(a,why){
 const k=BILL[a.id];let info="";
 if(k){
  const v=paceVerdict(k),opp=billOpposition(k),pow=billPower();
  info=`<div class="info"><b class="k">成立したとき</b>${BILLFX[k]()}</div>
  <div class="info"><b class="k">審議の見通し（目安）</b>
   <div class="row"><span>こちらの推進力</span><span>${pow.toFixed(0)}</span></div>
   <div class="row"><span>反対の圧力（反対${opp}議席分×0.55）</span><span>−${(opp*.55).toFixed(0)}</span></div>
   <div style="margin-top:4px"><b class="${v.c==="good"?"":"warn"}">${v.t}</b></div>
   <div class="mut" style="font-size:12px;margin-top:3px">推進力は、衆院議席・参院議席×1.5・支持率×4・信頼×0.6・他党協議×18の合計。</div></div>`;
  if(S.bill)info+=`<div class="info"><span class="warn">審議中の「${esc(S.bill.name)}」（${Math.round(S.bill.progress)}%）は取り下げになります。</span></div>`;
 }else if(a.id==="dpp"){
  const r=bestPartner(),fav=favorability(r);
  info=`<div class="info"><b class="k">協議の相手（好感度が最も高い党）</b><div class="row"><span>${esc(r.name)}</span><span>好感度 ${fav}</span></div>
  <div style="margin-top:3px">${fav>=60?"協力に前向き。信頼と支持が上がる。":fav>=45?"政策ごとの協力なら可能。数字は動かない。":"協力は難しい。信頼が1下がる。"}</div><div class="mut" style="font-size:12px">協議は今まで${S.dpp}回。</div></div>`;
 }else if(a.id==="fund"){
  const m=S.support*260+S.trust*8;
  info=`<div class="info"><b class="k">見込み</b>約${fmt(m*.7)}〜${fmt(m*1.3)}万円。支持率と信頼が高いほど増える。</div>`;
 }else if(a.id==="candidates"){
  info=`<div class="info"><div class="row"><span>いまの候補者</span><span>${S.candidates}人 / 289</span></div><div class="mut" style="font-size:12px">1回で8〜20人増える。</div></div>`;
 }else if(a.id==="branch"){
  info=`<div class="info"><div class="row"><span>いまの支部</span><span>${S.branches} / 47都府県</span></div><div class="mut" style="font-size:12px">1回で1〜3つ増える。</div></div>`;
 }
 return `<div class="act-d"><p>${esc(a.desc)}</p>${info}<div class="go-row"><button class="stampbtn" data-act="exec" data-id="${a.id}" ${why?"disabled":""}>${S.bill&&k?"取り下げて実行":"実行する"}<small>${a.cost?fmt(a.cost)+"万円":"無料"}</small></button>${why?`<span class="why">${why}</span>`:""}</div></div>`;
}

/* ---------- 党勢 ---------- */
function historyChart(){
 const h=S.history,w=640,hh=210,L=34,Rr=14,T=14,B=26;
 const max=Math.max(3,Math.ceil(Math.max(...h)*1.2));
 const X=i=>L+(i/Math.max(34,h.length-1))*(w-L-Rr),Y=v=>hh-B-(v/max)*(hh-B-T);
 const grid=[0,.25,.5,.75,1].map(t=>{const v=max*t;return `<line x1="${L}" x2="${w-Rr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d3c9b2"/><text x="${L-6}" y="${Y(v)+4}" text-anchor="end" font-size="11" fill="#857e6c">${v.toFixed(v%1?1:0)}</text>`;}).join("");
 const ev=[[3,"補選・地方"],[19,"参院選"],[34,"衆院選"]].map(([i,t])=>`<line x1="${X(i)}" x2="${X(i)}" y1="${T}" y2="${hh-B}" stroke="#1d1b17" stroke-dasharray="3 3" opacity=".5"/><text x="${X(i)}" y="${hh-8}" text-anchor="${i===34?"end":i===3?"start":"middle"}" font-size="11" fill="#4b463c" font-weight="700">${t}</text>`).join("");
 const pts=h.map((v,i)=>`${X(i)},${Y(v)}`).join(" ");
 const area=`${X(0)},${Y(0)} ${pts} ${X(h.length-1)},${Y(0)}`;
 return `<svg class="chart" viewBox="0 0 ${w} ${hh}" role="img" aria-label="支持率の推移">${grid}${ev}<polygon points="${area}" fill="${ME}" opacity=".12"/><polyline points="${pts}" fill="none" stroke="${ME}" stroke-width="3" stroke-linejoin="round"/><circle cx="${X(h.length-1)}" cy="${Y(h[h.length-1])}" r="5" fill="${ME}" stroke="#f8f4ea" stroke-width="2"/><text x="${Math.min(X(h.length-1),w-Rr-4)}" y="${Y(h[h.length-1])-11}" text-anchor="end" font-size="14" font-weight="800" fill="#1d1b17">${S.support.toFixed(1)}%</text></svg>`;
}
function partyHTML(){
 const rows=[{name:S.short,support:S.support,me:true},...S.rivals].sort((a,b)=>b.support-a.support);
 const maxS=Math.max(...rows.map(r=>r.support));
 const rank=`<div class="rank">${rows.map((r,i)=>`<div class="r ${r.me?"me":""}"><em>${i+1}</em><span>${esc(r.me?r.name:sn(r.name))}</span><div class="meter"><i style="width:${pct(r.support,maxS)}%;${r.me?"":`background:${pcol(r.name)}`}"></i></div><b>${r.support.toFixed(1)}%</b></div>`).join("")}</div>`;
 const tot=segments.reduce((a,s)=>a+s.w*s.turnout,0);
 const seg=segments.map(s=>{const fit=Math.round(Math.max(0,1-vecDist(S.axes,s.v)/130)*100);const share=Math.round(s.w*s.turnout/tot*100);
  return `<div class="seg"><span>${s.name}</span><div class="meter me"><i style="width:${fit}%"></i></div><b>${fit}</b><small>投票者の${share}%。${s.trait}</small></div>`;}).join("");
 const kv=(l,v)=>`<div><dt>${l}</dt><dd>${v}</dd></div>`;
 const g=(l,v)=>`<div class="vit wide"><span>${l}</span><div class="meter"><i style="width:${pct(v,100)}%"></i></div><b>${Math.round(clamp(v,0,100))}</b></div>`;
 return `<div class="sec"><div class="sec-h"><h2>支持率の推移</h2><span class="meta">月ごと</span></div>${historyChart()}</div>
 <div class="grid2 sec"><div><div class="sec-h"><h2>政党支持率</h2></div><p class="note">議席は選挙のときだけ動く。支持率は毎月動く。</p>${rank}</div>
 <div><div class="sec-h"><h2>年代ごとの近さ</h2></div><p class="note">党の路線が、各年代の好みにどれだけ近いか（0〜100）。</p>${seg}</div></div>
 <div class="grid2 sec"><div><div class="sec-h"><h2>支持層</h2></div><div class="vitals">${g("労組",S.union)}${g("若年・子育て",S.youth)}${g("高齢",S.elder)}</div></div>
 <div><div class="sec-h"><h2>政党の姿</h2></div><p class="note">自分では直接決められない。選挙などの結果で決まる。</p><dl class="kv">${kv("候補者数",S.candidates+"人")}${kv("衆院の内訳",S.lower>0?`選挙区 ${S.lowerSMD}／比例 ${S.lowerPR}`:"議席なし")}${kv("女性議員比率",Math.round(S.female)+"%")}${kv("議員の平均年齢",S.avgAge.toFixed(1)+"歳")}${kv("現職比率",Math.round(S.incumbent)+"%")}${kv("地方議員",S.local+"人")}</dl></div></div>`;
}

/* ---------- 国会・他党 ---------- */
function hemicycle(parties,{w=640,h=330,anim=false}={}){
 const total=parties.reduce((a,p)=>a+p.seats,0);
 if(!total)return "";
 const R=clamp(Math.round(Math.sqrt(total)/2.2),3,12);
 const cx=w/2,cy=h-12,ro=w/2-10,ri=ro*.4,dr=R>1?(ro-ri)/(R-1):0;
 const radii=[...Array(R)].map((_,i)=>ri+dr*i),rs=radii.reduce((a,b)=>a+b,0);
 const counts=radii.map(r=>Math.round(total*r/rs));
 let diff=total-counts.reduce((a,b)=>a+b,0);
 for(let i=R-1;diff!==0;i=(i-1+R)%R){const s=Math.sign(diff);counts[i]+=s;diff-=s;}
 const pts=[];
 radii.forEach((r,i)=>{const n=counts[i];for(let k=0;k<n;k++){const th=Math.PI-(n===1?.5:k/(n-1))*Math.PI;pts.push({x:cx+Math.cos(th)*r,y:cy-Math.sin(th)*r,th,r});}});
 pts.sort((a,b)=>b.th-a.th||a.r-b.r);
 const dot=Math.max(1.8,Math.min(dr||99,Math.PI*ri/Math.max(1,counts[0]))*.4);
 const owner=[];parties.forEach((p,i)=>{for(let k=0;k<p.seats;k++)owner.push(i);});
 const circles=pts.map((pt,i)=>{const p=parties[owner[i]];
  return `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${dot.toFixed(1)}" fill="${p.color}"${anim?` class="dot-in" style="animation-delay:${(i/pts.length*1.6).toFixed(2)}s"`:""}><title>${esc(p.name)}</title></circle>`;}).join("");
 return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="議席の配置">${circles}</svg>`;
}
function dietParties(house="lower"){
 const upper=house==="upper";
 const list=[{name:S.short,seats:upper?(S.upperA+S.upperB):S.lower,color:ME,me:true,x:S.axes[0]},
  ...S.rivals.map(r=>({name:r.name,seats:upper?(r.upperSeats??((r.upperA||0)+(r.upperB||0))):r.seats,color:pcol(r.name),x:r.axes[0]}))].filter(p=>p.seats>0);
 return list.sort((a,b)=>a.x-b.x);
}
function upperParties(){return dietParties("upper");}
function legendHTML(list,dark){
 return `<div class="legend">${[...list].sort((a,b)=>b.seats-a.seats).map(p=>`<span class="${p.me?"me":""}"><i style="background:${p.color}"></i>${esc(p.me?p.name:sn(p.name))} ${p.seats}</span>`).join("")}</div>`;
}
function seatbarHTML(list,total){
 const half=Math.floor(total/2)+1;
 return `<div class="seatbar">${list.map(p=>`<i style="width:${p.seats/total*100}%;background:${p.color}" title="${esc(p.name)} ${p.seats}"></i>`).join("")}<u></u></div><div class="seatbar-cap"><span>左 = 再分配寄り</span><span>中央 = 過半数 ${half}</span><span>右 = 市場寄り</span></div>`;
}
function compassSVG(){
 const {x,y}=V.compass;const w=520,h=380,L=40,Rr=20,T=22,B=40;
 const X=v=>L+v/100*(w-L-Rr),Y=v=>h-B-v/100*(h-B-T);
 const partner=bestPartner();
 const pts=[...S.rivals.map(r=>({n:sn(r.name),x:r.axes[x],y:r.axes[y],s:r.support,c:pcol(r.name),r})),];
 const dots=pts.map(p=>{const rad=4+Math.sqrt(p.s)*2.6;return `<g><circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${rad}" fill="${p.c}" opacity=".85"><title>${esc(p.r.name)} 支持率${p.s.toFixed(1)}%</title></circle><text x="${X(p.x)+rad+3}" y="${Y(p.y)+4}" font-size="11.5" font-weight="700" fill="#1d1b17" stroke="#f8f4ea" stroke-width="3" paint-order="stroke">${esc(p.n)}</text></g>`;}).join("");
 const me=`<line x1="${X(S.axes[x])}" y1="${Y(S.axes[y])}" x2="${X(partner.axes[x])}" y2="${Y(partner.axes[y])}" stroke="#1d1b17" stroke-dasharray="4 4"/>
 <g><circle cx="${X(S.axes[x])}" cy="${Y(S.axes[y])}" r="9" fill="${ME}" stroke="#1d1b17" stroke-width="2.5"/><text x="${X(S.axes[x])+13}" y="${Y(S.axes[y])-9}" font-size="13" font-weight="900" fill="#1d1b17" stroke="#f8f4ea" stroke-width="3.5" paint-order="stroke">${esc(S.short)}</text></g>`;
 return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="政党の位置">
 <rect x="${L}" y="${T}" width="${w-L-Rr}" height="${h-B-T}" fill="#f8f4ea" stroke="#1d1b17" stroke-width="1.5"/>
 <line x1="${X(50)}" x2="${X(50)}" y1="${T}" y2="${h-B}" stroke="#d3c9b2"/><line x1="${L}" x2="${w-Rr}" y1="${Y(50)}" y2="${Y(50)}" stroke="#d3c9b2"/>
 <text x="${L}" y="${h-22}" font-size="11.5" fill="#4b463c" font-weight="700">← ${AXES[x].lo}</text><text x="${w-Rr}" y="${h-22}" font-size="11.5" fill="#4b463c" text-anchor="end" font-weight="700">${AXES[x].hi} →</text>
 <text x="${(L+w-Rr)/2}" y="${h-6}" font-size="12" text-anchor="middle" font-weight="900" fill="#1d1b17">横：${AXES[x].name}</text>
 <text transform="translate(12 ${h-B}) rotate(-90)" font-size="11.5" fill="#4b463c" font-weight="700">← ${AXES[y].lo}</text><text transform="translate(12 ${T}) rotate(-90)" text-anchor="end" font-size="11.5" fill="#4b463c" font-weight="700">${AXES[y].hi} →</text>
 <text x="${w-Rr-6}" y="${T+16}" text-anchor="end" font-size="12" font-weight="900">縦：${AXES[y].name}</text>
 ${dots}${me}</svg>`;
}
function dietHTML(){
 const list=dietParties("lower");const total=list.reduce((a,p)=>a+p.seats,0);
 const ulist=upperParties();const utotal=ulist.reduce((a,p)=>a+p.seats,0);
 const partner=bestPartner();
 const rows=S.rivals.map(r=>({r,d:partyDistance(r),fav:favorability(r),aff:affinityBonus(r)})).sort((a,b)=>a.d-b.d);
 const opt=sel=>AXES.map((a,i)=>`<option value="${i}" ${i===sel?"selected":""}>${a.name}</option>`).join("");
 return `<div class="sec"><div class="sec-h"><h2>衆院の勢力図</h2><span class="meta">現在 ${total}議席${S.lower===0?"（自党は議席なし）":""}</span></div>
 ${hemicycle(list)}${legendHTML(list)}${seatbarHTML(list,total)}</div>
 <div class="sec"><div class="sec-h"><h2>参院の勢力図</h2><span class="meta">現在 ${utotal}議席（自党 ${S.upperA+S.upperB}議席）</span></div>
 ${hemicycle(ulist)}${legendHTML(ulist)}${seatbarHTML(ulist,utotal)}</div>
 <div class="sec"><div class="sec-h"><h2>政党の位置</h2><span class="meta">円の大きさ = 支持率</span></div>
 <div class="compass-ctl"><label>横軸<select data-in="cx">${opt(V.compass.x)}</select></label><label>縦軸<select data-in="cy">${opt(V.compass.y)}</select></label></div>
 <div class="grid2" style="align-items:start"><div>${compassSVG()}<p class="note">点線は、他党協議で話し合う相手（${esc(sn(partner.name))}）への距離。</p></div>
 <div><table class="ptable"><thead><tr><th>政党</th><th>衆院</th><th>参院</th><th>支持</th><th>距離</th><th>好感度</th></tr></thead><tbody>
 ${rows.map(({r,d,fav,aff})=>`<tr><td><span class="dot" style="background:${pcol(r.name)}"></span>${esc(sn(r.name))}${r===partner?'<span class="rel next">協議の相手</span>':aff>=8?'<span class="rel near">近い</span>':aff<=-8?'<span class="rel far">反発</span>':""}</td><td>${r.seats}</td><td>${r.upperSeats??((r.upperA||0)+(r.upperB||0))}</td><td>${r.support.toFixed(1)}%</td><td>${d}</td><td>${fav}</td></tr>`).join("")}</tbody></table>
 <p class="note" style="margin-top:8px">距離が近いほど、票を取り合いやすく、協力もしやすい。好感度は、その党の支持層が自党をどう見るか。</p></div></div></div>`;
}

/* ---------- 選挙制度 ---------- */
function systemHTML(){
 const e=S.election,pr=Math.round(e.prRatio*100);
 const prSeats=Math.round(S.quota*e.prRatio),smd=S.quota-prSeats;
 const rows=[["定数",`${S.quota}議席`,"衆院の議席の総数。"],
  ["選挙区",{single:"小選挙区",multi:"中選挙区",nationwide:"全国一区"}[e.district],"1つの選挙区から何人当選するか。"],
  ["投票",{single:"単記",runoff:"決選投票"}[e.ballot],"決選投票は、過半数の候補者が出るまで投票を重ねる。"],
  ["比例の配分",{dhondt:"ドント式",sainte:"修正サンラグ"}[e.allocation],"修正サンラグは、小政党に議席が配られやすい。"],
  ["つなぎ方",{parallel:"並立制",renyo:"連用制",heiyo:"並用制"}[e.linkage],"並立は選挙区と比例を別々に数える。連用は選挙区の結果を比例の配分に反映する。"],
  ["統一名簿",e.unifiedList?"可":"不可","近い政党が比例名簿を1つにまとめられるか。"]];
 return `<div class="sec"><div class="sec-h"><h2>いまの選挙制度</h2><span class="meta">法案が成立すると変わる</span></div>
 <div class="sysbar" role="img" aria-label="選挙区${smd}、比例${prSeats}"><div class="smd" style="width:${smd/S.quota*100}%">${smd>0?`選挙区 ${smd}`:""}</div><div class="pr" style="width:${prSeats/S.quota*100}%">${prSeats>0?`比例 ${prSeats}（${pr}%）`:""}</div></div>
 <dl class="sys">${rows.map(([k,v,d])=>`<div class="row"><dt>${k}</dt><dd>${v}</dd><dd>${d}</dd></div>`).join("")}</dl></div>
 <div class="sec"><div class="sec-h"><h2>審議中の法案</h2></div>${S.bill?`<div class="card billbox"><h3>${esc(S.bill.name)}</h3><div class="meter me" style="margin:8px 0"><i style="width:${clamp(S.bill.progress,0,100)}%"></i></div><p>進み具合 ${Math.round(S.bill.progress)}%。反対は約${S.bill.opposition}議席分。<b>${paceVerdict(S.bill.kind).t}</b></p></div>`:`<p class="note">審議中の法案はありません。「行動を選ぶ」の「選挙制度」から法案を出せる。法案は同時に1本しか審議できない。</p>`}</div>
 <div class="sec"><div class="sec-h"><h2>これまでの法案</h2></div>${V.laws.length?`<ul class="laws">${V.laws.map(l=>`<li><span class="tag ${l.ok?"":"line"}">${l.ok?"成立":"廃案"}</span><span>${esc(l.name)}</span><span>${l.date}</span></li>`).join("")}</ul>`:`<p class="note">まだありません。</p>`}</div>`;
}

/* ====================== 選挙速報・結果 ====================== */
function electionHTML(){
 const E=V.elec,r=E.res;const names={bye:"補欠選挙",local:"統一地方選",upper:"参院選",lower:"衆院選"};
 const head=`<div class="ev-banner"><span class="live">開票速報</span><h1>${names[r.kind]}</h1><span class="date">${r.year}年${r.month}月</span></div>`;
 let body="";
 if(r.kind==="bye"){
  const f=42,sc=r.score,mx=Math.max(60,sc*1.1);
  body=`<div class="ev-stamp ${r.won?"":"lose"}">${r.won?"当選確実":"惜敗"}</div><p>${esc(r.msg)}</p>
  <div class="gauge late" style="max-width:520px"><span class="tick" style="left:${pct(f,mx)}%">当選ライン ${f}</span><div class="meter"><i style="width:${pct(sc,mx)}%"></i></div><div class="cap"><span>0</span><span>あなたの得点 ${sc.toFixed(0)}</span></div></div>`;
 }else if(r.kind==="local"){
  body=`<div class="ev-big"><b data-count="${r.won}">0</b><span>人が当選</span></div><p>${esc(r.msg)}</p>`;
 }else if(r.kind==="upper"){
  body=`<div class="ev-big"><b data-count="${r.won}">0</b><span>議席を獲得</span></div><p>${esc(r.msg)}</p>`;
 }else{
  const list=dietParties();const total=list.reduce((a,p)=>a+p.seats,0);
  const rank=[...list].sort((a,b)=>b.seats-a.seats).findIndex(p=>p.me)+1;
  const tier={gov:["政権樹立","政権の中心に立った"],coalition:["連立入り","連立の要として政権に入った"],opposition:["国会に残る","政権には届かなかった"]}[r.ending];
  body=`${hemicycle(list,{anim:true})}
  <div class="ev-big" style="margin-top:6px"><b data-count="${r.seats}">0</b><span>議席（選挙区 ${r.smd}／比例 ${r.pr}）</span></div>
  <div class="late">${legendHTML(list)}${seatbarHTML(list,total)}</div>
  <div class="later"><div class="ev-stamp ${r.ending==="opposition"?"lose":""}">${tier[0]}</div><p>${esc(r.msg)}</p>
  <div class="end-grid"><div><span>議席の順位</span><b>第${rank}党</b></div><div><span>活動した期間</span><b>${monthsSinceStart()}か月</b></div><div><span>党員</span><b>${fmt(S.members)}人</b></div><div><span>地方議員</span><b>${S.local}人</b></div><div><span>参院</span><b>${S.upper}議席</b></div><div><span>成立した法案</span><b>${V.laws.filter(l=>l.ok).length}本</b></div></div></div>`;
 }
 const foot=`<div class="ev-foot later"><button class="btn" data-act="elecNext" autofocus>つづける</button></div>`;
 return `<main class="ev"><div class="ev-in" style="${r.kind==="lower"?"--d1:1.9s;--d2:2.7s":"--d1:.9s;--d2:1.2s"}">${head}${body}${r.kind!=="lower"?`<div class="late" style="margin-top:18px">${chipsHTML(E.delta,{costFunds:true})}</div>`:""}${foot}</div></main>`;
}
function animateCounts(){
 document.querySelectorAll("[data-count]").forEach(el=>{
  const to=+el.dataset.count,t0=performance.now(),dur=to?Math.min(1500,500+to*8):0;
  const step=t=>{const k=dur?Math.min(1,(t-t0)/dur):1;el.textContent=Math.round(to*(1-Math.pow(1-k,3)));if(k<1)requestAnimationFrame(step);};
  requestAnimationFrame(step);
 });
}

/* ====================== 操作 ====================== */
function flashFrom(d){V.flash={};for(const k in d)V.flash[k]=1;if(d.funds!==undefined&&S)V.flash.funds=1;setTimeout(()=>{V.flash={};},1200);}
function exec(id){
 const i=actionIndex(id),a=actions[i];if(!a||lockReason(a))return;
 const before=snap(),usedBefore=S.ap;
 doAction(i);
 const d=diffSnap(before,snap());
 V.fresh=usedBefore===2?0:1;V.enter=true;V.sel=null;V.confirmEnd=false;
 V.dispatch={tag:"行動の結果",text:S.log,events:[],chips:`<div class="mut" style="margin-top:10px;font-size:12.5px;font-weight:700">${esc(a.name)}</div>${chipsHTML(d,{costFunds:true})}`};
 flashFrom(d);save();draw();
 document.getElementById("dispatch")?.scrollIntoView({block:"nearest",behavior:"smooth"});
}
function closeMonth(){
 if(pendingVotes().length){V.dispatch={tag:"採決",text:"未定の採決がある。自党の投票（賛成・反対・棄権）を決めてから月を締めてください。",events:[],chips:""};V.tab="desk";draw();return;}
 if(S.ap>0&&!V.confirmEnd){V.confirmEnd=true;draw();clearTimeout(closeMonth.t);closeMonth.t=setTimeout(()=>{V.confirmEnd=false;if(V.screen==="game")draw();},3500);return;}
 clearTimeout(closeMonth.t);
 const before=snap(),fromY=S.year,fromM=S.month;
 nextMonth();
 const d=diffSnap(before,snap()),ev=S.events||[];
 V.fresh=-1;V.enter=true;V.confirmEnd=false;V.sel=null;
 if(S.lastBill){V.laws.push({name:S.lastBill.name,ok:S.lastBill.result==="passed",date:`${S.year}年${S.month}月`});}
 flipMonth();
 if(S.lastElection){
  const r=S.lastElection;V.results[r.kind]=r;
  V.elec={res:r,delta:d};V.screen="election";
  if(r.kind==="lower")save();else save();
  draw();window.scrollTo(0,0);return;
 }
 V.dispatch={tag:"月末の報告",text:S.log,events:ev.map(e=>e.text).filter(t=>t!==S.log),chips:chipsHTML(d,{costFunds:true})};
 flashFrom(d);save();draw();window.scrollTo({top:0,behavior:"smooth"});
}
function flipMonth(){
 if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 const el=document.createElement("div");el.className="flip";el.innerHTML=`<div><small>${S.year}年</small><b>${S.month}月</b></div>`;
 document.body.appendChild(el);setTimeout(()=>el.remove(),1000);
}
function startGame(){
 const f=V.form;
 newGame(f.type,{name:f.name,short:f.short,leader:f.leader,axes:f.axes,mode:f.mode,difficulty:f.difficulty,seed:Math.floor(Math.random()*1e9)});
 V.screen="game";V.tab="desk";V.cat="org";V.sel=null;V.laws=[];V.results={};V.elec=null;V.confirmReset=false;V.confirmEnd=false;V.fresh=-1;V.flash={};
 V.dispatch={tag:"結党",text:S.log,events:[],chips:""};
 save();draw();window.scrollTo(0,0);
}
function gotoAction(id){
 const m=META[id];V.tab="desk";V.cat=m.c;if(m.s)V.sub=m.s;V.sel=id;draw();
 document.querySelector(`.act[data-id="${id}"]`)?.scrollIntoView({block:"center",behavior:"smooth"});
}
const H={
 pickType(d){const k=d.k;initForm(k);V.form.type=k;
  if(k==="custom"){const p=customPreset(V.form.axes);if(!V.form.touchedName)V.form.name=p.name;if(!V.form.touchedShort)V.form.short=p.short;}
  draw();if(matchMedia("(max-width:700px)").matches)document.querySelector(".sheet")?.scrollIntoView({behavior:"smooth"});},
 pickMode(d){V.form.mode=d.k;draw();},
 pickDiff(d){V.form.difficulty=d.k;draw();},
 start:startGame,
 resume(){const d=loadSave();if(!d||d.legacy)return;deserialize(localStorage.getItem(SAVE_KEY));V.laws=[];V.results={};V.screen="game";V.tab="desk";V.dispatch={tag:"再開",text:S.log,events:[],chips:""};draw();window.scrollTo(0,0);},
 tab(d){V.tab=d.k;V.confirmEnd=false;draw();},
 cat(d){V.cat=d.k;V.sel=null;draw();},
 sub(d){V.sub=d.k;V.sel=null;draw();},
 sel(d){V.sel=V.sel===d.id?null:d.id;draw();if(V.sel)document.querySelector(`.act[data-id="${V.sel}"]`)?.scrollIntoView({block:"nearest",behavior:"smooth"});},
 goto(d){gotoAction(d.id);},
 exec(d){exec(d.id);},
 close:closeMonth,
 reset(){if(!V.confirmReset){V.confirmReset=true;draw();setTimeout(()=>{V.confirmReset=false;if(V.screen==="game")draw();},4000);return;}toSetup();},
 vote(d){setPlayerVote(d.id,d.k);save();draw();},
 offer(d){respondOffer(d.id,d.k==="1");save();draw();},
 elecNext(){
  const r=V.elec.res;
  V.dispatch={tag:{bye:"補欠選挙",local:"統一地方選",upper:"参院選"}[r.kind],text:r.msg,events:[],chips:chipsHTML(V.elec.delta,{costFunds:true})};
  V.screen="game";V.tab="desk";draw();window.scrollTo(0,0);},
 again(){toSetup();},
 retry(){startGame();}
};
function toSetup(){
 V.form=null;
 S=null;V.screen="setup";V.confirmReset=false;V.elec=null;
 try{localStorage.removeItem(SAVE_KEY);}catch(e){}
 draw();window.scrollTo(0,0);
}
root.addEventListener("click",e=>{const t=e.target.closest("[data-act]");if(!t)return;const f=H[t.dataset.act];if(f)f(t.dataset,e);});
root.addEventListener("input",e=>{
 const t=e.target,k=t.dataset.in;if(!k)return;
 if(k==="name"){V.form.name=t.value;V.form.touchedName=true;}
 else if(k==="short"){V.form.short=t.value;V.form.touchedShort=true;}
 else if(k==="leader")V.form.leader=t.value;
 else if(k==="axis"){V.form.axes[+t.dataset.i]=+t.value;const s=document.getElementById("setupStats");if(s)s.innerHTML=statsSetupHTML();}
 else if(k==="cx"){V.compass.x=+t.value;draw();}
 else if(k==="cy"){V.compass.y=+t.value;draw();}
});
document.addEventListener("keydown",e=>{
 if(V.screen!=="game"||e.metaKey||e.ctrlKey||e.altKey)return;
 const tag=(e.target.tagName||"").toLowerCase();if(tag==="input"||tag==="select"||tag==="textarea")return;
 if(V.tab==="desk"&&/^[1-5]$/.test(e.key)){V.cat=CATS[+e.key-1].id;V.sel=null;draw();return;}
 if(V.tab==="desk"&&(e.key==="ArrowDown"||e.key==="ArrowUp")){
  const ids=visibleActs().map(a=>a.id);if(!ids.length)return;e.preventDefault();
  let i=ids.indexOf(V.sel);i=e.key==="ArrowDown"?(i+1)%ids.length:(i<=0?ids.length-1:i-1);V.sel=ids[i];draw();
  document.querySelector(`.act[data-id="${V.sel}"]`)?.scrollIntoView({block:"nearest"});return;}
 if(V.tab==="desk"&&e.key==="Enter"&&V.sel&&tag!=="button"){exec(V.sel);return;}
 if((e.key==="n"||e.key==="N")&&!e.repeat){closeMonth();}
});

/* ---------- 起動 ---------- */
initForm("minsha");
draw();
