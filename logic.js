
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// 仕様 25.5 mulberry32。状態は S.rng に持つ。
function rngNext(){if(!S)return Math.random();S.rng=(S.rng+0x6D2B79F5)>>>0;let t=S.rng;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;}
const rnd=(a,b)=>a+rngNext()*(b-a);
const TUNING={VOTE_POLICY_WEIGHT:0.60,VOTE_SYSTEM_WEIGHT:0.25,VOTE_FAV_WEIGHT:0.15,SUPPORT_REVERSION:0.10,SUPPORT_GAIN_SCALE:0.85,RIVAL_REVERSION:0.04}; // 仕様 9.3, 18.3, 25.8
// 仕様 7.2 政策の水準。v/w は [経済,社会,安全保障,対外姿勢,組織]。
const LEVER_DEFS={
 minWage:{name:"最低賃金",value:1121,min:900,max:2000,step:50,v:[20,45,50,50,50],w:[1,.1,0,0,0],budget:0,salience:.6},
 vatStd:{name:"消費税率（標準）",value:10,min:0,max:20,step:1,v:[65,55,50,50,50],w:[.9,.1,0,0,0],budget:2.5,salience:.7},
 vatFood:{name:"消費税率（食料品）",value:8,min:0,max:10,step:2,v:[65,55,50,50,50],w:[.9,.1,0,0,0],budget:1.2,salience:.6},
 taxWall:{name:"年収の壁",value:160,min:103,max:250,step:10,v:[60,50,50,50,50],w:[.9,.1,0,0,0],budget:-.7,salience:.6}, // 仮
 gasTax:{name:"ガソリン税の上乗せ",value:0,min:0,max:25.1,step:25.1,v:[55,55,50,50,50],w:[.7,.1,0,0,0],budget:1,salience:.5}, // 仮
 socialIns:{name:"社会保険料率",value:30,min:20,max:35,step:1,v:[30,55,50,50,50],w:[.9,.1,0,0,0],budget:2,salience:.5}, // 仮
 childBen:{name:"子育て給付",value:3,min:0,max:10,step:.5,v:[30,55,50,50,50],w:[.8,.3,0,0,0],budget:-.5,salience:.6},
 eduFree:{name:"教育無償化の範囲",value:1,min:0,max:3,step:1,v:[35,40,50,50,50],w:[.8,.3,0,0,0],budget:-1.5,salience:.5},
 defense:{name:"防衛費（GDP比）",value:2,min:1,max:3.5,step:.1,v:[60,60,85,50,50],w:[.3,.2,.9,0,0],budget:-.6,salience:.5}, // 仮
 immigrant:{name:"外国人労働者の受け入れ枠",value:100,min:50,max:200,step:10,v:[70,30,50,25,50],w:[.6,.5,0,.8,0],budget:0,salience:.6},
 nuclear:{name:"原発の稼働基数",value:14,min:0,max:33,step:2,v:[65,60,50,50,50],w:[.8,.3,0,0,0],budget:0,salience:.5}, // 仮
 donation:{name:"企業・団体献金の規制",value:0,min:0,max:2,step:1,v:[45,45,50,50,90],w:[.2,.1,0,0,.9],budget:0,salience:.5},
 surname:{name:"選択的夫婦別姓",value:0,min:0,max:1,step:1,v:[50,15,50,50,50],w:[0,1,0,0,0],budget:0,salience:.4},
 samesex:{name:"同性婚",value:0,min:0,max:1,step:1,v:[50,10,50,50,50],w:[0,1,0,0,0],budget:0,salience:.4},
 spyLaw:{name:"防諜法制",value:0,min:0,max:1,step:1,v:[50,80,85,65,50],w:[0,.5,.9,.4,0],budget:0,salience:.4},
 oda:{name:"政府開発援助（GNI比）",value:.4,min:.1,max:.7,step:.05,v:[45,45,40,15,50],w:[.1,0,.2,.9,0],budget:-.3,salience:.4}, // 仮
 landReg:{name:"外国人の土地取得規制",value:0,min:0,max:2,step:1,v:[50,70,75,85,50],w:[0,.3,.5,.8,0],budget:0,salience:.5},
 digital:{name:"行政のデジタル化",value:1,min:0,max:3,step:1,v:[60,35,50,50,85],w:[.3,.3,0,0,.6],budget:-.2,salience:.4}
};
// 仕様 4.3 制度観 base / 7.3 制度効果 e
const PARTY_BASE={"自由民主党":.85,"日本維新の会":.75,"立憲民主党":.55,"国民民主党":.35,"公明党":.15,"れいわ新選組":.15,"日本共産党":.05,"参政党":.2,"日本保守党":.2,"チームみらい":.25,"無所属・その他":.7,"無所属":.7,"減税日本・ゆうこく連合":.45,"社会民主党":.05};
const SYSTEM_E={pr:-.8,mid:-.5,renyo:-.6,runoff:.3,heiyo:-.5,sainte:-.6,unified:-.4,nationwide:-.5,parallel:.6,quotaUp:-.3,quotaDown:.3,quotaPop:0,quotaDownSMD:-.4,quotaDownPR:.7,quotaDown10:.5,abolishSMD:-1,abolishPR:1,restoreParallel:.3,restoreRenyo:-.3,restoreHeiyo:-.3,prRatioUp:-.5,prRatioDown:.5,submitRelax:-.6,submitStrict:.6};
function weightedDistance(p,v,w){let num=0,den=0;for(let i=0;i<5;i++){if(!w[i])continue;num+=w[i]*(p[i]-v[i])**2;den+=w[i];}return den?Math.sqrt(num/den):0;}
function agreement(p,v,w){return 1-weightedDistance(p,v,w)/100;} // 仕様 9.1
function allocate(votes,seats,method){ // 仕様 12.2 ドント式/修正サンラグ式
 const out=votes.map(()=>0);const div=n=>method==="sainte"?(n===0?1.4:2*n+1):n+1;
 for(let s=0;s<seats;s++){let best=0,bv=-1;votes.forEach((v,i)=>{const q=v/div(out[i]);if(q>bv){bv=q;best=i;}});out[best]++;}
 return out;}
function fiscalHealth(f){ // 仕様 8.4
 const spend=Object.values(f.spend).reduce((a,v)=>a+v,0),rev=f.revenue.income+f.revenue.corp+f.revenue.vat+f.revenue.otherTax;
 const pb=(rev+f.revenue.nonTax-(spend-f.spend.debtService))/f.gdp*100,debtRatio=f.debt/f.gdp*100,serviceRatio=f.spend.debtService/rev*100;
 return clamp(60+8*pb-.15*(debtRatio-180)-.8*Math.max(0,serviceRatio-30),0,100);}
function defaultFiscal(){return {spend:{social:38.3,child:5.6,defense:8.7,public:6.1,industry:3,localTax:19,other:6.6,debtService:28.2},revenue:{income:22.7,corp:19.2,vat:24.9,otherTax:11.6,nonTax:8.7,bonds:28.6},gdp:620,debt:1130,avgRate:.8,confidence:55,health:55,draftBudget:null};} // 仕様 8.1 仮
function defaultIndicators(){return {tfr:1.15,growth:.8,realWage:-.5,inflation:2.5,unemployment:2.5,longRate:1.5,turnout:55};} // 仕様 15.1 仮

let S=null;
// 仕様 4.5 結党プリセット。axes=[経済,社会,安全保障,対外姿勢,組織]、style=活動の傾向の初期値（4.6）。
const presets={
 minsha:{axes:[40,45,80,35,25],name:"民主社会党",short:"民社党",desc:"民主社会主義。左右の全体主義を排し、現場で働く人から豊かになる。",support:0.8,trust:55,union:35,youth:30,elder:25,style:45},
 center:{axes:[50,50,50,45,45],name:"中道改革党",short:"中道党",desc:"分断を避け、政策ごとに協力する包括政党。",support:1.0,trust:50,union:20,youth:35,elder:30,style:55},
 conservative:{axes:[65,75,75,60,55],name:"保守国民党",short:"保守党",desc:"伝統と安全保障を重視し、経済成長を掲げる。",support:1.2,trust:45,union:10,youth:20,elder:45,style:45},
 progressive:{axes:[30,30,30,35,45],name:"市民進歩党",short:"進歩党",desc:"格差是正と子育て支援を前面に出す革新政党。",support:1.1,trust:48,union:25,youth:45,elder:20,style:65},
 tisza:{axes:[55,45,50,35,80],name:"尊重と自由の党",short:"自由党",desc:"ティサ型。既存野党に頼らず、地方行脚とSNSで無党派を直接つかむ。",support:1.4,trust:52,union:5,youth:50,elder:25,style:85},
 reform:{axes:[70,80,70,90,75],name:"日本改革党",short:"改革党",desc:"Reform UK型。主権・移民・減税を掲げ、既存政党への怒りを票に変える。",support:1.5,trust:38,union:5,youth:35,elder:40,style:80},
 afd:{axes:[45,85,65,90,65],name:"国民同盟",short:"同盟",desc:"AfD型。地域支部とネット動員で、特定地域から全国へ広げる。反発も強い。",support:1.3,trust:30,union:8,youth:30,elder:38,style:85},
 africa:{axes:[35,40,40,65,60],name:"青年連合",short:"青年党",desc:"アフリカ諸国の青年動員型。音楽・集会・地域ネットワークで若者を組織する。",support:1.2,trust:46,union:12,youth:65,elder:15,style:75},
 independent:{axes:[50,45,50,45,90],name:"無党派連合",short:"無党派",desc:"労組にも団体にも依存しない。個人寄付とボランティアだけで戦う。",support:1.0,trust:58,union:0,youth:42,elder:28,style:80}
};
// opts: {name, short, leader, axes, style}。axes/style は key==="custom" のときだけ使う（style はプリセットでも上書きできる）。DOM には触れない。
function newGame(key,opts={}){
 segments=defaultSegments();
 const p=key==="custom"?customPreset(opts.axes,opts.style):presets[key];
 const party=(opts.name||"").trim()||p.name;
 const short=(opts.short||"").trim()||p.short;
 const leader=(opts.leader||"").trim()||"党首";
 const difficulty=opts.difficulty||"easy",mode=opts.mode||"founding";
 const rivals=baseRivals(difficulty);
 const axes=p.axes||[50,50,50,50,50];
 let lower=0,upperA=0,upperB=0;
 if(mode==="founding"){ // 仕様 2.1 離党元は路線に最も近い党
  const from=[...rivals].sort((a,b)=>vecDist(axes,a.axes)-vecDist(axes,b.axes))[0];
  lower=6;upperA=2;upperB=1;from.seats-=6;from.upperA-=2;from.upperB-=1;from.upperSeats-=3;}
 S={version:2,key,party,short,leader,axes:[...axes],manifesto:[...axes],difficulty,mode,seed:opts.seed??1,rng:(opts.seed??1)>>>0,t:0,year:2026,month:12,ap:2,style:clamp(opts.style??p.style??50,0,100),styleActions:[],support:p.support,trust:p.trust,members:2400,funds:difficulty==="hard"?2000:3000,branches:3,attention:20,
 lower,lowerSMD:lower,lowerPR:0,upper:upperA+upperB,upperA,upperB,local:0,governors:0,mayors:0,localPower:10,candidates:10,female:32,avgAge:48,incumbent:12,
 election:{district:"single",ballot:"single",allocation:"dhondt",linkage:"parallel",unifiedList:false,districtCount:289,magnitude:1,prRatio:176/465},quota:465,
 upperElection:{districtSeats:74,prSeats:50,goku:true,specialFrame:true,system:"standard",allocation:"dhondt"},
 upperElections:0,bill:null,bills:[],billHistory:[],dealsList:[],offers:[],systemStance:"multi",history:[p.support],rivals,union:p.union,youth:p.youth,elder:p.elder,policy:0,transparency:false,transparencyAt:-99,dpp:0,deals:0,flags:{},
 levers:Object.fromEntries(Object.entries(LEVER_DEFS).map(([k,d])=>[k,{value:d.value,salience:d.salience,lastChanged:null,pendingFx:[]}])),
 fiscal:defaultFiscal(),indicators:defaultIndicators(),government:{pm:"自由民主党",coalition:difficulty==="hard"?["自由民主党","日本維新の会"]:["自由民主党","公明党"],satisfaction:{},posts:{}},
 courts:{gapLower:2.06,gapUpper:3.13,pending:[],correction:null},constitution:{amended:[],pending:null,cooldown:{}},
 segBonus:{},ties:{},actionHistory:{},cabinet:null,review:null,prefAssembly:0,muniAssembly:0,dissolutionMood:0,dissolutionWind:0,trialBalloonAt:-99,pmMonths:0,coalitionMonths:0,budget:null,supplementary:null,pendingElection:null,schedule:{lastLowerAt:difficulty==="hard"?-10:-26,lastLowerSupport:28.5,lowerElection:difficulty==="hard"?38:22},mobilizedFor:null,customDraft:null,dealSeq:0,billSeq:0,offerSeq:0,lastDealWith:{},indicatorFx:[],log:"結党宣言を行った。政権を目指して、組織と支持を広げていく。",over:false};
 S.fiscal.health=fiscalHealth(S.fiscal);
 S.flagship=Object.entries(LEVER_DEFS).map(([k,d])=>({lever:k,dir:agreement(axes,d.v,d.w)>=.5?1:-1,score:Math.abs(agreement(axes,d.v,d.w)-.5)})).sort((a,b)=>b.score-a.score).slice(0,2).map(({lever,dir})=>({lever,dir}));
}
function enrichRival(r){
 r.base=PARTY_BASE[r.name]??0.3;r.smdShare=r.seats?clamp(r.base,0,1):0;r.upperSmdShare=.6;
 r.stance=clamp(.7*r.base+.3*r.smdShare,r.base-.15,r.base+.15);
 r.upperA=r.upperA||0;r.upperB=r.upperB||0;r.upperSeats=r.upperA+r.upperB;
 r.favDelta=0;r.trustInUs=.7;r.flagship=r.flagship||[];r.coalitionSat=60;
 r.local=r.local||{prefAssembly:Math.round(r.seats*2),muniAssembly:Math.round(r.seats*25),governors:0,mayors:Math.round(r.seats),localPower:clamp(r.seats/4,0,80)}; // 仮
 return r;}
// 仕様 4.5 他党の路線の初期値。axes=[経済,社会,安全保障,対外姿勢,組織]。
function baseRivals(difficulty="easy"){
 const easy=[
 {name:"自由民主党",axes:[65,70,75,40,45],support:28.5,seats:196,upperA:56,upperB:57,ruling:true},
 {name:"立憲民主党",axes:[35,30,35,30,40],support:11.5,seats:148,upperA:21,upperB:21},
 {name:"日本維新の会",axes:[75,55,70,45,65],support:8.5,seats:38,upperA:10,upperB:10},
 {name:"国民民主党",axes:[50,45,70,35,35],support:7.5,seats:28,upperA:6,upperB:6},
 {name:"公明党",axes:[45,55,40,30,20],support:4.5,seats:24,upperA:13,upperB:14,ruling:true},
 {name:"れいわ新選組",axes:[15,20,15,65,70],support:3.5,seats:9,upperA:3,upperB:3},
 {name:"日本共産党",axes:[10,15,10,70,30],support:3,seats:8,upperA:5,upperB:6},
 {name:"参政党",axes:[45,85,80,90,70],support:3.2,seats:3,upperA:1,upperB:2},
 {name:"日本保守党",axes:[60,90,90,85,75],support:1.8,seats:3,upperA:0,upperB:1},
 {name:"チームみらい",axes:[60,35,50,30,90],support:1.2,seats:1,upperA:0,upperB:1},
 {name:"無所属・その他",axes:[50,50,50,50,50],support:1.5,seats:7,upperA:4,upperB:4}];
 const hard=[
 {name:"自由民主党",axes:[65,70,75,40,45],support:34,seats:316,upperA:50,upperB:50,ruling:true},
 {name:"公明党",axes:[45,55,40,30,20],support:6,seats:27,upperA:10,upperB:11},
 {name:"立憲民主党",axes:[35,30,35,30,40],support:8,seats:22,upperA:19,upperB:20},
 {name:"日本維新の会",axes:[75,55,70,45,65],support:8,seats:36,upperA:9,upperB:10,ruling:true},
 {name:"国民民主党",axes:[50,45,70,35,35],support:7,seats:28,upperA:12,upperB:13},
 {name:"参政党",axes:[45,85,80,90,70],support:5,seats:15,upperA:7,upperB:8},
 {name:"チームみらい",axes:[60,35,50,30,90],support:3,seats:11,upperA:1,upperB:1},
 {name:"日本共産党",axes:[10,15,10,70,30],support:2,seats:4,upperA:3,upperB:4},
 {name:"れいわ新選組",axes:[15,20,15,65,70],support:1.5,seats:1,upperA:2,upperB:3},
 {name:"減税日本・ゆうこく連合",axes:[55,65,60,75,60],support:1,seats:1,upperA:0,upperB:0},
 {name:"無所属",axes:[50,50,50,50,50],support:1.5,seats:4,upperA:3,upperB:4}];
 return (difficulty==="hard"?hard:easy).map(enrichRival);
}
// axes=[経済,社会,安全保障,対外姿勢,組織]。0〜100。
function customPreset(axes=[50,50,50,50,50],style=50){
 const [econ,soc,sec,ext,org]=axes;const st=clamp(style??50,0,100);
 return {name:"新党",short:"新党",axes:[econ,soc,sec,ext,org],style:st,support:0.7+st/90,trust:42+Math.abs(50-econ)/4,union:clamp(80-org,0,80),youth:clamp(20+st*.45+(100-soc)*.15,0,90),elder:clamp(15+soc*.4,0,85)};
}
function dateStr(){return `${S.year}年${S.month}月`}
// 選挙は「その月になった瞬間」に行われる。今月がその月なら、もう終わっている。
const electionSchedule=[{kind:"bye",name:"補欠選挙",year:2027,month:3},{kind:"local",name:"統一地方選",year:2027,month:4},{kind:"upper",name:"参院選",year:2028,month:7},{kind:"lower",name:"衆院選",year:2029,month:10}];
function upcomingElection(){
 for(const e of electionSchedule){const m=(e.year-S.year)*12+(e.month-S.month);if(m>=1)return {...e,months:m}}
 return null;
}
function nextElection(){
 const e=upcomingElection();
 return e?`${e.kind==="lower"?"衆院選（任期満了）":e.name}まで${e.months}か月`:"政権交渉";
}
const vecDist=(a,b)=>Math.sqrt(a.reduce((s,v,i)=>s+(v-b[i])**2,0));
function rivalStance(r){const score=r.axes[4]+(r.seats<40?12:-8);return score>=52?"multi":"two";} // 組織軸（個人・ネット寄りほど多党制志向）
function partyDistance(r){return Math.round(vecDist(S.axes,r.axes||[50,50,50,50,50])/2.2);}
// 仕様 4.5 年代。v=[経済,社会,安全保障,対外姿勢,組織]、sns=SNSへの反応（4.6）。
function defaultSegments(){return [
 {name:"18〜29歳",v:[35,25,50,40,85],sns:1,w:.14,turnout:.42,volatility:1.5,trait:"SNSで動きやすく、投票率は低め"},
 {name:"30〜44歳",v:[35,35,50,45,70],sns:0.6,w:.20,turnout:.55,volatility:1.1,trait:"子育てと家計に敏感"},
 {name:"45〜59歳",v:[45,50,55,50,50],sns:0,w:.24,turnout:.65,volatility:.8,trait:"賃金と雇用を重視"},
 {name:"60〜74歳",v:[50,65,55,50,35],sns:-0.6,w:.24,turnout:.75,volatility:.6,trait:"年金・医療と安定を重視"},
 {name:"75歳以上",v:[42,72,50,50,25],sns:-1,w:.18,turnout:.68,volatility:.45,trait:"地域と対面の信頼が効く"}
];}
let segments=defaultSegments();
function segmentFit(){const style=S.style??50;return segments.reduce((a,seg)=>a+seg.w*seg.turnout*Math.max(0,1-vecDist(S.axes,seg.v)/130)*(1+0.25*(style-50)/50*(seg.sns||0)),0)/segments.reduce((a,seg)=>a+seg.w*seg.turnout,0);} // 仕様 4.6 年代ごとの届き方
// 支持層同士の親和性。ベクトルの距離だけでは表れない組み合わせを、政党の型ごとに置く。
// 例：民社党型と公明党・国民民主党、進歩党型とれいわ・共産党。負の値は歴史的な反発。
function affinityBonus(r){return clamp(Math.round(18-partyDistance(r)*.45),-14,14);}
function favorability(r){return clamp(Math.round(72-partyDistance(r)*1.15+(S.trust-50)*.25+affinityBonus(r)+(r.favDelta||0)),0,95);}
function shiftFavorability(r,delta){r.favDelta=clamp((r.favDelta||0)+delta,-35,35);}
function bestPartner(){return [...S.rivals].sort((a,b)=>favorability(b)-favorability(a))[0];}
const members=[
 {name:"青山 葵",house:"衆院",desc:"元保育士。補欠選挙で当選し、子育て政策を担う。",work:68,pop:61,debate:58,risk:12,age:38,wins:1,field:"子育て"},
 {name:"森田 健",house:"参院",desc:"旧同盟系労組出身。組織と選挙実務を担う。",work:78,pop:44,debate:66,risk:18,age:57,wins:3,field:"労働"},
 {name:"中村 亮",house:"衆院",desc:"元会社員。財政とSNS発信を担う。",work:72,pop:55,debate:70,risk:15,age:44,wins:1,field:"財政"}
];
// 仕様 4.6 活動の傾向。行動ごとの値。表にない行動は数えない。
const ACTION_STYLE={sns:100,rally:85,recruit:80,tour:60,fund:60,speech:30,candidates:30,branch:10,localNominate:10,mobilize:10,union:0};
const actions=[
 {id:"speech",name:"街頭演説",desc:"注目度と支持率を上げる。",cost:80,run(){S.attention+=8;S.support+=rnd(.05,.18);S.members+=Math.round(rnd(80,260));return "駅前で演説した。くらしの不安をなくす訴えに、足を止める人が増えた。"}},
 {id:"union",name:"労組回り",desc:"民間労組の現役世代と関係を作る。",cost:50,run(){S.union+=7;S.members+=Math.round(rnd(60,180));return "民間労組を回った。働く人の声を聞く姿勢が評価された。"}},
 {id:"policy",name:"看板政策を発表",desc:"自分の看板政策を打ち出す。",cost:120,run(){S.policy++;S.youth+=8;S.support+=rnd(.1,.25);S.elder-=2;return "看板政策を発表した。関心が高まったが、財源や実現可能性への疑問も出た。"}},
 {id:"fund",name:"個人寄付を募る",desc:"ネットで小口寄付を集める。",cost:0,run(){const g=Math.round((S.support*260+S.trust*8)*rnd(.7,1.3));S.funds+=g;return `個人寄付サイトで${g.toLocaleString()}万円が集まった。`}},
 {id:"branch",name:"地域支部を作る",desc:"労組現役世代を中心に組織を広げる。",cost:300,run(){S.branches=clamp(S.branches+1,0,47);S.members+=Math.round(rnd(200,500));return "地域支部を増やした。地方選と国政選の足場が広がった。"}},
 {id:"transparency",name:"政治資金を丸見えにする",desc:"寄付と支出を公開し、不信感を排除する。",cost:150,run(){const first=!S.transparency;S.transparency=true;S.trust+=first?10:2;S.attention+=5;return "政治資金の公開を進めた。透明性が信頼につながった。"}},
 {id:"candidates",name:"候補者を増やす",desc:"小選挙区に立てる候補者を増やす。擁立が少ないと議席は伸びない。",cost:400,run(){const n=Math.round(rnd(4,10));S.candidates=clamp(S.candidates+n,0,Math.min(289,S.branches*10));return `候補者を${n}人増やし、合計${S.candidates}人になった。`}},
 {id:"recruit",name:"候補者をネット公募",desc:"国政候補を募集し、落ちた人にもフォローを入れる。",cost:200,run(){S.attention+=6;S.members+=Math.round(rnd(150,420));S.trust+=3;return "候補者公募を行った。応募者への連絡と地域活動への案内も行った。"}},
 {id:"sns",name:"SNSで直接訴える",desc:"既存メディアを通さず、動画とライブ配信で支持を広げる。",cost:60,run(){S.attention+=12;S.youth+=5;S.support+=rnd(.08,.28);S.trust+=rnd(-2,2);return "SNSで直接訴えた。既存政党に飽きた無党派層に届いた。"}},
 {id:"tour",name:"全国行脚",desc:"地方を回り、集会と対話で地域の信頼を作る。ティサ型の戦い方。",cost:250,run(){S.branches=clamp(S.branches+1,0,47);S.elder+=4;S.support+=rnd(.08,.2);S.members+=Math.round(rnd(200,520));return "全国行脚を行った。地方の集会で、直接話を聞く姿勢が評価された。"}},
 {id:"rally",name:"大規模集会",desc:"青年・地域ネットワークを動員し、勢いを見せる。",cost:350,run(){S.attention+=15;S.youth+=7;S.support+=rnd(.1,.3);S.trust+=rnd(-3,1);return "大規模集会を開いた。音楽と演説で青年層が集まり、勢いが報じられた。"}},
 {id:"sovereignty",name:"主権と移民を訴える",desc:"既存政党への怒りを票に変える。支持は伸びるが反発も強い。",cost:80,run(){S.support+=rnd(.12,.35);S.elder+=5;S.trust-=4;S.youth-=2;return "主権と移民政策を訴えた。既存政党への不満層が動き、同時に批判も強まった。"}},
 {id:"reformPR",name:"比例代表中心の改革を訴える",desc:"小政党の票が議席に反映されやすくなる。既存の大政党は反発する。",cost:150,run(){startBill("pr");S.trust+=3;S.support+=rnd(.05,.18);return "比例代表中心の選挙制度改革を訴えた。小政党の票を死票にしない主張が広がった。"}},
 {id:"reformMid",name:"中選挙区制への改革を訴える",desc:"1選挙区から複数当選する。地域の多様な声が残りやすい。",cost:150,run(){startBill("mid");S.trust+=2;S.support+=rnd(.03,.14);return "中選挙区制への改革を訴えた。地域ごとの競争が強まる見通しになった。"}},
 {id:"reformRenyo",name:"連用制を訴える",desc:"小選挙区の得票を比例にも活かす。日本で検討されてきた制度。",cost:150,run(){startBill("renyo");S.trust+=2;S.support+=rnd(.03,.14);return "連用制を訴えた。小選挙区で敗れても、得票が比例議席につながる形になった。"}},
 {id:"reformRunoff",name:"決選投票制を訴える",desc:"過半数の支持を得た候補だけが勝つ。協力と票の集約が重要になる。",cost:150,run(){startBill("runoff");S.trust+=2;S.support+=rnd(.03,.14);return "決選投票制を訴えた。他党との協力関係が選挙結果を左右するようになった。"}},
 {id:"reformHeiyo",name:"比例代表並用制を訴える",desc:"小選挙区と比例を切り離し、比例の比重を高める。",cost:150,run(){startBill("heiyo");S.trust+=2;S.support+=rnd(.03,.14);return "比例代表並用制を訴えた。死票を減らす主張が広がった。"}},
 {id:"reformSainte",name:"修正サンラグ方式を訴える",desc:"比例議席の配分方法を変え、小政党の票が議席に反映されやすくする。",cost:150,run(){startBill("sainte");S.support+=rnd(.03,.14);return "修正サンラグ方式を訴えた。比例配分の公平さが争点になった。"}},
 {id:"reformUnified",name:"比例統一名簿を訴える",desc:"近い政党と比例名簿を統一し、票の分散を防ぐ。",cost:150,run(){startBill("unified");S.dpp+=1;S.support+=rnd(.03,.14);return "比例統一名簿を訴えた。近い政党との協力が進んだ。"}},
 {id:"reformGoku",name:"参院の合区解消を訴える",desc:"地方の声を国会に届ける。地方支部が強いほど効く。",cost:150,run(){startBill("goku");S.branches=clamp(S.branches+1,0,47);S.support+=rnd(.03,.14);return "参院の合区解消を訴えた。地方の支持が広がった。"}},
 {id:"reformDeposit",name:"供託金引き下げを訴える",desc:"候補者を立てやすくし、新しい政党の参入を促す。",cost:100,run(){S.candidates=clamp(S.candidates+12,0,289);S.trust+=3;return "供託金引き下げを訴えた。候補者を立てやすくなった。"}},
 {id:"reformAge",name:"被選挙権年齢引き下げを訴える",desc:"若い世代が国政に挑戦しやすくなる。",cost:100,run(){S.youth+=8;S.support+=rnd(.05,.16);return "被選挙権年齢引き下げを訴えた。若年層の関心が高まった。"}},
 {id:"reformCampaign",name:"選挙運動の規制緩和を訴える",desc:"ネット選挙や戸別訪問など、訴え方の自由を広げる。",cost:100,run(){S.attention+=10;S.support+=rnd(.05,.16);return "選挙運動の規制緩和を訴えた。訴え方の自由が広がった。"}},
 {id:"reformNationwide",name:"衆院比例の全国一区化を訴える",desc:"比例ブロックをやめ、全国の票をそのまま議席に反映する。",cost:150,run(){startBill("nationwide");S.support+=rnd(.03,.14);return "衆院比例の全国一区化を訴えた。地域による票の偏りが減る見通しになった。"}},
 {id:"reformEVote",name:"電子投票・記号式投票を訴える",desc:"投票しやすくし、投票率を上げる。",cost:150,run(){S.trust+=4;for(const seg of segments)seg.turnout=clamp(seg.turnout+.02,0,.9);return "電子投票と記号式投票を訴えた。投票率が上がる見通しになった。"}},
 {id:"stanceMulti",name:"多党制志向を掲げる",desc:"選挙制度や議席定数の法案で、多様な政党が議席を持つ形を推す。",cost:0,run(){S.systemStance="multi";return "多党制志向を掲げた。選挙制度や議席定数の法案にだけ影響する。"}},
 {id:"stanceTwo",name:"二大政党制志向を掲げる",desc:"選挙制度や議席定数の法案で、政権交代可能な二大政党の形を推す。",cost:0,run(){S.systemStance="two";return "二大政党制志向を掲げた。選挙制度や議席定数の法案にだけ影響する。"}},
 {id:"reformRevert",name:"並立制の法案を出す",desc:"小選挙区と比例代表を組み合わせる並立制にする。制度を変えるときは法案として審議される。",cost:150,run(){startBill("parallel");return "並立制の法案を出した。";}},
 {id:"quotaUp",name:"議員定数を増やす法案を出す",desc:"衆院の定数を増やす。次の選挙から枠が変わる。",cost:150,run(){startBill("quotaUp");return "議員定数を増やす法案を出した。";}},
 {id:"quotaDown",name:"議員定数を機械的に減らす法案を出す",desc:"衆院の定数を一律に減らす。",cost:150,run(){startBill("quotaDown");return "議員定数を機械的に減らす法案を出した。";}},
 {id:"quotaPop",name:"人口比で定数を見直す法案を出す",desc:"議員1人あたり人口に合わせて定数を決める。",cost:150,run(){startBill("quotaPop");return "人口比で定数を見直す法案を出した。";}},
 {id:"quotaDownSMD",name:"選挙区の定数を減らす法案を出す",desc:"小選挙区の枠を減らす。大政党の反発が強い。",cost:150,run(){startBill("quotaDownSMD");return "選挙区の定数を減らす法案を出した。";}},
 {id:"quotaDownPR",name:"比例の定数を減らす法案を出す",desc:"比例代表の枠を減らす。小政党の反発が強い。",cost:150,run(){startBill("quotaDownPR");return "比例の定数を減らす法案を出した。";}},
 {id:"abolishSMD",name:"選挙区を廃止する法案を出す",desc:"全議席を比例代表にする。",cost:200,run(){startBill("abolishSMD");return "選挙区を廃止する法案を出した。";}},
 {id:"abolishPR",name:"比例代表を廃止する法案を出す",desc:"全議席を選挙区にする。",cost:200,run(){startBill("abolishPR");return "比例代表を廃止する法案を出した。";}},
 {id:"restoreParallel",name:"並立制で復活させる法案を出す",desc:"選挙区と比例を戻し、並立制にする。",cost:200,run(){startBill("restoreParallel");return "並立制で復活させる法案を出した。";}},
 {id:"restoreRenyo",name:"連用制で復活させる法案を出す",desc:"選挙区と比例を戻し、連用制にする。",cost:200,run(){startBill("restoreRenyo");return "連用制で復活させる法案を出した。";}},
 {id:"restoreHeiyo",name:"並用制で復活させる法案を出す",desc:"選挙区と比例を戻し、並用制にする。",cost:200,run(){startBill("restoreHeiyo");return "並用制で復活させる法案を出した。";}},
 {id:"prRatioUp",name:"比例の割合を増やす法案を出す",desc:"比例代表の枠を増やす。審議で割合が調整される。",cost:150,run(){startBill("prRatioUp");return "比例の割合を増やす法案を出した。";}},
 {id:"prRatioDown",name:"比例の割合を減らす法案を出す",desc:"比例代表の枠を減らす。審議で割合が調整される。",cost:150,run(){startBill("prRatioDown");return "比例の割合を減らす法案を出した。";}},
 {id:"quotaDown10",name:"議員定数を1割減らす法案を出す",desc:"身を切る改革として訴える。他党の反発は強い。",cost:200,run(){startBill("quotaDown10");return "議員定数を1割減らす法案を出した。";}},
 {id:"dpp",name:"他党と協議",desc:"支持層の好感度が高い政党と、選挙協力や票割りを話し合う。",cost:40,run(){const r=bestPartner();const fav=favorability(r);S.dpp++;S.deals=S.dpp;S.union+=3;shiftFavorability(r,6);for(const o of S.rivals)if(o!==r&&partyDistance(o)>55)shiftFavorability(o,-1);
  if(fav>=60){S.trust+=2;S.support+=rnd(.03,.1);return `${r.name}と協議した。支持層の好感度${fav}で、党幹部も協力に前向きだった。票割りの話が進んだ。`;}
  if(fav>=45)return `${r.name}と協議した。支持層の好感度${fav}で、政策ごとの協力なら可能という感触だった。`;
  S.trust-=1;return `${r.name}と協議したが、支持層の好感度${fav}と低く、協力は難しかった。まず信頼と支持層への訴えが必要だ。`;}},
 {id:"appeal",name:"政策を訴える",desc:"看板政策の注目度を上げる。議席がなくても行える。",cost:100,run(){const f=S.flagship[0];if(f)S.levers[f.lever].salience=clamp(S.levers[f.lever].salience+.15,0,1);S.attention+=4;return "看板政策を訴えた。争点としての注目度が上がった。";}}, // 仕様 6.1
 {id:"leverBill",name:"政策法案を出す",desc:"看板政策の水準を1段階動かす法案を出す。提出要件が要る。",cost:150,run(){const f=S.flagship[0];return submitLeverBill(f.lever,f.dir,1);}}, // 仕様 7.4
 {id:"customBill",name:"自由な法案を作って出す",desc:"水準を組み合わせ、財源を付けて出す。",cost:200,run(){const f=S.flagship;return submitCustomBill(f.map(x=>({lever:x.lever,steps:x.dir})),"bonds");}},
 {id:"negotiate",name:"他党と交渉する",desc:"条件付き賛成や連名を交渉する。",cost:40,run(){return negotiate();}},
 {id:"referendum",name:"国民投票運動",desc:"憲法改正の国民投票で賛成を訴える。",cost:300,run(){if(!S.constitution.pending)return "国民投票の予定はない。";S.constitution.pending.campaign=clamp((S.constitution.pending.campaign||0)+1,-5,5);return "国民投票運動を行った。";}},
 {id:"amendment",name:"憲法改正を発議する",desc:"参院の構成について発議する。",cost:200,run(){return proposeAmendment("upperSystem");}},
 {id:"localNominate",name:"地方選挙に擁立する",desc:"統一地方選へ向けて擁立を進める。",cost:200,run(){S.branches=clamp(S.branches+1,0,47);return runLocalElection();}},
 {id:"mobilize",name:"後援会の動員",desc:"次の国政選挙へ向けて動員する。",cost:100,run(){S.mobilizedFor="next";S.attention+=5;return "後援会の動員を行った。";}},
 {id:"dissolve",name:"解散する",desc:"与党の主軸のときだけ。翌月に衆院選。",cost:0,run(){if(S.government.pm!==S.short)return "解散できるのは与党の主軸だけ。";S.pendingElection="lower";return "衆院を解散した。";}},
 {id:"trialBalloon",name:"観測気球を上げる",desc:"解散の意向を報道に流す。",cost:0,run(){S.trialBalloonAt=S.t;S.dissolutionWind=1;return "解散の意向が報じられた。野党が準備を始めた。";}},
 {id:"reshuffle",name:"内閣改造",desc:"閣僚ポストを配り直す。",cost:0,run(){for(const n of S.government.coalition)S.government.satisfaction[n]=clamp((S.government.satisfaction[n]||60)+3,0,100);return "内閣改造を行った。";}},
 {id:"budget",name:"予算を組む",desc:"来年度予算案を作る。",cost:0,run(){makeBudget({social:1,child:2,public:0,industry:1});return "予算案を組んだ。審議は2か月かかる。";}}
];
// 仕様 7.3 選挙制度法案のベクトル [経済,社会,安全保障,対外姿勢,組織]。安全保障・対外姿勢は50、参院の法案（goku）と提出要件の改正は経済・社会・組織も50。
const billVectors={pr:[35,40,50,50,70],mid:[45,50,50,50,45],renyo:[40,45,50,50,60],runoff:[55,55,50,50,45],heiyo:[40,45,50,50,65],sainte:[35,40,50,50,70],unified:[40,45,50,50,65],goku:[50,50,50,50,50],nationwide:[45,40,50,50,80],parallel:[55,55,50,50,40],quotaUp:[40,45,50,50,55],quotaDown:[65,55,50,50,60],quotaPop:[55,50,50,50,55],quotaDownSMD:[40,45,50,50,65],quotaDownPR:[65,60,50,50,40],quotaDown10:[75,55,50,50,70],abolishSMD:[35,40,50,50,75],abolishPR:[65,65,50,50,35],restoreParallel:[55,55,50,50,40],restoreRenyo:[40,45,50,50,60],restoreHeiyo:[40,45,50,50,65],prRatioUp:[35,40,50,50,70],prRatioDown:[65,60,50,50,40],submitRelax:[50,50,50,50,50],submitStrict:[50,50,50,50,50]};
const BILL_WEIGHTS=[.2,.2,0,0,.6]; // 仕様 7.3 経済・社会0.2、安全保障・対外姿勢0、組織0.6
function billAlignment(r,kind){const v=billVectors[kind]||[50,50,50,50,50];return agreement(r.axes,v,BILL_WEIGHTS);} // 仕様 7.3, 9.1 重み付き距離
const billNames={pr:"比例代表中心",mid:"中選挙区制",renyo:"連用制",runoff:"決選投票制",heiyo:"比例代表並用制",sainte:"修正サンラグ方式",unified:"比例統一名簿",goku:"参院合区解消",nationwide:"衆院比例全国一区化",parallel:"小選挙区比例代表並立制",quotaUp:"議員定数増",quotaDown:"議員定数減",quotaPop:"人口比の定数見直し",quotaDownSMD:"選挙区定数減",quotaDownPR:"比例定数減",abolishSMD:"選挙区廃止",abolishPR:"比例代表廃止",restoreParallel:"並立制で復活",restoreRenyo:"連用制で復活",restoreHeiyo:"並用制で復活",prRatioUp:"比例割合増",prRatioDown:"比例割合減",quotaDown10:"議員定数1割減",submitRelax:"提出要件の緩和",submitStrict:"提出要件の厳格化"};
// 反対勢力の大きさ（議席換算）。法案を出す前に見積もれるよう、状態を変えずに計算する。
function billOpposition(kind){
 const sorted=[...S.rivals].sort((a,b)=>b.seats-a.seats);const top2=sorted.slice(0,2).reduce((a,r)=>a+r.seats,0);const twoParty=top2/S.quota;
 return Math.round(S.rivals.reduce((a,r)=>{
  const multiFav=["pr","mid","renyo","sainte","unified","nationwide","heiyo"];
  const rivalMulti=rivalStance(r)==="multi"; const systemFit=rivalMulti===multiFav.includes(kind);
  const base=(partyDistance(r)>45?r.seats*.7:r.seats*.25)*(1-clamp((favorability(r)-50)/180,-.3,.35))*(systemFit?.75:1.25)*(1.35-billAlignment(r,kind)*.7)*(kind==="quotaDownPR"?(rivalStance(r)==="multi"?1.5:.8):kind==="quotaDownSMD"?(rivalStance(r)==="two"?1.5:.8):kind==="quotaPop"?.9:kind==="quotaDown10"?1.6:1);
  const rivalTerm=(twoParty>.55&&sorted.indexOf(r)<2?r.seats*.45:0);
  return a+base+rivalTerm;},0));}
// 与党側の推進力。毎月の審議の進みに使う。
function billPower(){return S.lower+S.upper*1.5+S.support*4+S.trust*.6+S.dpp*18;}
// 1か月あたりの審議の進みの平均（rnd(-4,7)の平均は+1.5）。
function billPace(kind){return clamp((billPower()-billOpposition(kind)*.55)/8+1.5,-8,22);}
function startBill(kind){S.bill={kind,name:billNames[kind]||kind,progress:15,opposition:billOpposition(kind)};}
function applyElectionBill(kind){
 const e=S.election;
 if(kind==="pr"){e.prRatio=.65;e.linkage="parallel";}
 else if(kind==="mid"){e.district="multi";}
 else if(kind==="renyo"){e.linkage="renyo";}
 else if(kind==="runoff"){e.ballot="runoff";}
 else if(kind==="heiyo"){e.linkage="heiyo";e.prRatio=.47;}
 else if(kind==="sainte"){e.allocation="sainte";}
 else if(kind==="unified"){e.unifiedList=!e.unifiedList;}
 else if(kind==="nationwide"){e.district="nationwide";}
 else if(kind==="parallel"){e.district="single";e.ballot="single";e.linkage="parallel";e.prRatio=176/465;}
 else if(kind==="abolishSMD"){e.prRatio=1;}
 else if(kind==="abolishPR"){e.prRatio=0;}
 else if(kind==="restoreParallel"){e.prRatio=176/465;e.linkage="parallel";}
 else if(kind==="restoreRenyo"){e.prRatio=176/465;e.linkage="renyo";}
 else if(kind==="restoreHeiyo"){e.prRatio=.47;e.linkage="heiyo";}
 else if(kind==="prRatioUp"||kind==="prRatioDown"){
  const small=S.rivals.filter(r=>rivalStance(r)==="multi").reduce((a,r)=>a+r.seats,0);
  const large=S.rivals.filter(r=>rivalStance(r)==="two").reduce((a,r)=>a+r.seats,0);
  const push=clamp(.05+(small-large)/4000+rnd(-.02,.02),.03,.18);
  e.prRatio=clamp(e.prRatio+(kind==="prRatioUp"?push:-push),0,1);
 }
 else if(kind==="goku"){}
}
function advanceBill(){
 if(!S.bill)return null; const b=S.bill;
 const power=billPower();
 b.progress+=clamp((power-b.opposition*.55)/8+rnd(-4,7),-8,22);
 if(b.progress>=100){for(const r of S.rivals)shiftFavorability(r,favorability(r)>=55?3:-3);if(b.kind==="quotaUp")S.quota=clamp(S.quota+Math.round(rnd(5,15)),300,600);else if(b.kind==="quotaDown")S.quota=clamp(S.quota-Math.round(rnd(5,15)),300,600);else if(b.kind==="quotaDown10")S.quota=clamp(Math.round(S.quota*.9),300,600);else if(b.kind==="quotaPop")S.quota=clamp(Math.round(S.quota*.96),300,600);else if(b.kind==="quotaDownSMD"){S.election.districtCount=Math.max(47,S.election.districtCount-Math.round(rnd(5,12)));S.quota=clamp(S.quota-Math.round(rnd(5,12)),300,600);}else if(b.kind==="quotaDownPR")S.quota=clamp(S.quota-Math.round(rnd(5,12)),300,600);else applyElectionBill(b.kind);S.lastBill={name:b.name,result:"passed"};S.passedBills=(S.passedBills||0)+1;S.bill=null;S.trust+=5;return `法案「${b.name}」が成立した。反発を押し切って、選挙制度が変わる。`;}
 if(b.progress<=0){const ruling=[...S.rivals].sort((a,b)=>b.seats-a.seats)[0];for(const r of S.rivals)shiftFavorability(r,r===ruling?-4:favorability(r)>=55?3:-1);S.lastBill={name:b.name,result:"failed"};S.bill=null;S.trust-=4;return `法案「${b.name}」は廃案になった。反発が強く、押し切れなかった。`;}
 return `法案「${b.name}」は審議中。進み具合${Math.round(b.progress)}%。反発する勢力は約${b.opposition}議席分。`;
}
function submissionRequirement(budget){return {lower:budget?50:20,upper:budget?20:10};} // 仕様 7.6
function canSubmit(budget,cosponsors=[]){const req=submissionRequirement(budget);
 const lower=S.lower+cosponsors.reduce((a,r)=>a+r.seats,0),upper=S.upper+cosponsors.reduce((a,r)=>a+(r.upperSeats||0),0);
 return {ok:lower>=req.lower||upper>=req.upper,lower,upper,req};}
function billScore(r,bill){ // 仕様 9.3
 const A=agreement(r.axes,bill.vector,bill.weights);
 let score=TUNING.VOTE_POLICY_WEIGHT*(A-.5)*2;
 if(bill.systemKey)score+=TUNING.VOTE_SYSTEM_WEIGHT*(SYSTEM_E[bill.systemKey]||0)*(2*(r.stance??.5)-1);
 if(bill.sponsor==="player")score+=TUNING.VOTE_FAV_WEIGHT*(favorability(r)-50)/50;
 if(r.ruling&&(bill.kind==="cabinet"||bill.kind==="budget"))score+=.30;
 for(const f of (r.flagship||[]))if(bill.changes?.some(c=>c.lever===f.lever))score+=Math.sign(bill.changes.find(c=>c.lever===f.lever).steps)===f.dir?1:-1;
 return score;}
function submitLeverBill(lever,dir,steps=1){ // 仕様 7.4,7.6,9.3
 const d=LEVER_DEFS[lever],budget=d.budget!==0;
 const cos=[...S.rivals].sort((a,b)=>favorability(b)-favorability(a)).slice(0,3);
 const chk=canSubmit(budget,cos);
 if(!chk.ok)return `法案を出せなかった。提出要件（衆院${chk.req.lower}人・参院${chk.req.upper}人）に届かない。`;
 const v=dir>0?d.v:d.v.map(x=>100-x);
 const bill={id:"b"+(S.bills.length+S.billHistory.length+1),kind:"lever",sponsor:"player",cosponsors:cos.map(r=>r.name),changes:[{lever,steps:dir*steps}],vector:v,weights:d.w,stage:"committee",voteAt:S.t+2,salience:S.levers[lever].salience,locked:{},playerVote:"yes"};
 S.bills.push(bill);
 const yes=S.lower+cos.reduce((a,r)=>a+(billScore(r,bill)>=.15?r.seats:0),0);
 return `「${d.name}」の法案を出した。票読みでは賛成約${yes}議席。審議は2か月かかる。`;}
function advanceLeverBills(){const logs=[];
 for(const b of [...S.bills]){if(S.t<b.voteAt)continue;
  let yes=S.lower,no=0;for(const r of S.rivals){const sc=billScore(r,b);if(sc>=.15)yes+=r.seats;else if(sc<=-.15)no+=r.seats;}
  const passed=yes>no;if(passed)S.passedBills=(S.passedBills||0)+1;S.bills=S.bills.filter(x=>x!==b);S.billHistory.push({...b,passed});
  if(passed)for(const c of b.changes){const d=LEVER_DEFS[c.lever],l=S.levers[c.lever];l.value=clamp(l.value+c.steps*d.step,d.min,d.max);l.lastChanged=S.t;
   // 仕様 10.1 路線が動く / 10.3 年代評価
   for(let i=0;i<5;i++)S.axes[i]=clamp(S.axes[i]+.10*b.weights[i]*(b.vector[i]-S.axes[i]),0,100);}
  logs.push(`法案は${passed?"成立":"否決"}した（賛成${yes}・反対${no}）。`);}
 return logs;}
function clampState(){ // 仕様 5章 範囲
 S.support=clamp(S.support,.2,60);S.trust=clamp(S.trust,0,100);S.attention=clamp(S.attention,0,100);
 S.style=clamp(S.style??50,0,100);S.union=clamp(S.union,0,100);S.youth=clamp(S.youth,0,100);S.elder=clamp(S.elder,0,100);
 S.branches=clamp(Math.round(S.branches),0,47);S.candidates=clamp(Math.round(S.candidates),0,Math.min(289,Math.max(10,S.branches*10)));
 S.funds=Math.max(0,Math.round(S.funds));S.members=Math.max(0,Math.round(S.members));}
function serialize(){return JSON.stringify({version:2,state:S});} // 仕様 25.7
function deserialize(json){const d=JSON.parse(json);if(d.version!==2)throw new Error("以前の版の保存データは読み込めません");S=d.state;return S;}
function reviewScore(){ // 仕様 16.2 開始時点からの変化で数える
 if(!S.initialReview)S.initialReview={lower:S.lower,growth:S.indicators.growth,health:S.fiscal.health};
 const gov=S.government.coalition.includes(S.short)?20:0;
 const party=clamp((S.lower-S.initialReview.lower)/6,0,20);
 const country=clamp((S.indicators.growth-S.initialReview.growth)*5+(S.fiscal.health-S.initialReview.health)*.3,0,30);
 const manifesto=clamp((S.passedBills||0)*3,0,20);
 return Math.round(clamp(gov+party+country+manifesto,0,100));}
// 仕様 7.5 自由な法案。選べるのは水準・方向・段階だけ。ベクトル/予算は表から決まる。
function createCustomBill(changes,funding="bonds"){
 if(!changes||changes.length<1||changes.length>2)return {ok:false,reason:"水準は1つか2つ"};
 if(S.bills.filter(b=>b.sponsor==="player").length>=2)return {ok:false,reason:"審議中の自党法案は2本まで"};
 let cost=0;const norm=[];
 for(const c of changes){const d=LEVER_DEFS[c.lever];if(!d)return {ok:false,reason:"不明な水準"};
  const steps=clamp(Math.round(c.steps),-3,3);if(!steps)return {ok:false,reason:"段階は1〜3"};
  const l=S.levers[c.lever];if(l.lastChanged!==null&&S.t-l.lastChanged<12)return {ok:false,reason:"同じ水準は12か月動かせない"};
  const nv=clamp(l.value+steps*d.step,d.min,d.max);if(nv===l.value)return {ok:false,reason:"範囲の上限・下限"};
  cost+=d.budget*steps;norm.push({lever:c.lever,steps});}
 // budget>0 は歳入増/歳出減として定義済み。cost<0 が財源不足。
 if(cost<0&&!funding)return {ok:false,reason:"財源が必要"};
 const vec=[0,0,0,0,0],w=[0,0,0,0,0];
 for(const c of norm){const d=LEVER_DEFS[c.lever];const v=c.steps>0?d.v:d.v.map(x=>100-x);
  for(let i=0;i<5;i++){vec[i]+=v[i]*Math.abs(c.steps);w[i]=Math.max(w[i],d.w[i]);}}
 const tot=norm.reduce((a,c)=>a+Math.abs(c.steps),0);for(let i=0;i<5;i++)vec[i]/=tot;
 const bill={id:"b"+(++S.billSeq),kind:"custom",sponsor:"player",cosponsors:[],changes:norm,funding:cost<0?funding:null,
  vector:vec,weights:w,stage:"committee",voteAt:S.t+2,salience:Math.max(...norm.map(c=>S.levers[c.lever].salience)),locked:{},playerVote:"yes",budgetCost:cost};
 return {ok:true,bill};}
function submitCustomBill(changes,funding="bonds"){
 const made=createCustomBill(changes,funding);if(!made.ok)return `自由な法案を作れなかった。${made.reason}。`;
 const cos=[...S.rivals].sort((a,b)=>favorability(b)-favorability(a)).slice(0,3);
 const chk=canSubmit(made.bill.budgetCost!==0,cos);
 if(!chk.ok)return "自由な法案を出せなかった。提出要件に届かない。";
 made.bill.cosponsors=cos.map(r=>r.name);S.bills.push(made.bill);
 return "自由な法案を出した。審議は2か月かかる。";}
function withdrawBill(id){const b=S.bills.find(x=>x.id===id);if(!b)return false;
 S.bills=S.bills.filter(x=>x!==b);S.trust=clamp(S.trust-2,0,100);
 for(const name of b.cosponsors||[]){const r=S.rivals.find(x=>x.name===name);if(r)shiftFavorability(r,-5);}return true;} // 7.5
// 仕様 11章 交渉・取引
function pivot(bill){if(!bill||S.lower===0)return .2;let yes=0,no=0;
 for(const r of S.rivals){const sc=billScore(r,bill);if(sc>=.15)yes+=r.seats;else if(sc<=-.15)no+=r.seats;}
 return (yes<=no&&yes+S.lower>no)||(yes>no&&yes-S.lower<=no)?1:.3;}
function evaluateDeal(r,ourBill,theirBill){ // 11.4 状態を変えない
 const imp=theirBill&&r.flagship?.some(f=>theirBill.changes?.some(c=>c.lever===f.lever))?1:.3+.5*(theirBill?.salience||.4);
 const gain=imp*pivot(theirBill);
 const cost=ourBill?Math.max(0,-billScore(r,ourBill))*(1+(ourBill.salience||.4)):0;
 const bias=S.difficulty==="hard"?-.05:.10;
 const score=gain-cost+.20*(favorability(r)-50)/50+.30*((r.trustInUs??.7)-.7)+bias;
 return {accept:score>=.10,score,gain,cost};}
function negotiate(rName){const r=S.rivals.find(x=>x.name===rName)||bestPartner();
 const ourBill=S.bills.find(b=>b.sponsor==="player")||null;
 const theirBill=S.bills.find(b=>b.sponsor===r.name)||null;
 const ev=evaluateDeal(r,ourBill,theirBill);
 if(!ev.accept){shiftFavorability(r,-1);return `${r.name}との交渉はまとまらなかった。`;}
 const deal={id:"d"+(++S.dealSeq),with:r.name,weGive:{type:"voteYes",billId:theirBill?.id||null},
  theyGive:{type:"voteYes",billId:ourBill?.id||null},dueAt:S.t+3,madeAt:S.t,status:"open"};
 S.dealsList.push(deal);shiftFavorability(r,4);
 if(ourBill)ourBill.locked[r.name]="yes";
 return `${r.name}と条件付き賛成で合意した。期限は3か月後。`;}
function respondOffer(id,accept){const o=S.offers.find(x=>x.id===id);if(!o)return false;
 S.offers=S.offers.filter(x=>x!==o);const r=S.rivals.find(x=>x.name===o.from);
 if(accept){S.dealsList.push({id:"d"+(++S.dealSeq),with:o.from,weGive:o.weGive,theyGive:o.theyGive,dueAt:S.t+3,madeAt:S.t,status:"open"});
  if(r)shiftFavorability(r,3);}else if(r)shiftFavorability(r,-2);
 return true;}
function advanceDeals(){const logs=[]; // 11.5,11.6
 for(const o of [...S.offers])if(S.t>o.dueAt){respondOffer(o.id,false);logs.push(`${o.from}からの申し入れに答えず、断った扱いになった。`);}
 for(const d of S.dealsList.filter(x=>x.status==="open"&&S.t>=x.dueAt)){
  const r=S.rivals.find(x=>x.name===d.with);const ourBill=S.bills.find(b=>b.id===d.theyGive?.billId);
  const breakP=S.difficulty==="hard"?.2:.1;
  if(r&&ourBill&&billScore(r,ourBill)<-.5&&rngNext()<breakP){d.status="brokenByThem";S.trust=clamp(S.trust+2,0,100);
   logs.push(`${d.with}が約束を破った。自党の信頼が上がった。`);}
  else{d.status="kept";if(!S.lastDealWith[d.with]||S.t-S.lastDealWith[d.with]>=12){S.deals++;S.dpp=S.deals;S.lastDealWith[d.with]=S.t;}}}
 // 他党からの申し入れ（簡易）
 if(S.bills.some(b=>b.sponsor==="player")&&rngNext()<.25){const r=bestPartner();
  S.offers.push({id:"o"+(++S.offerSeq),from:r.name,weGive:{type:"voteYes"},theyGive:{type:"voteYes"},dueAt:S.t+2});}
 return logs;}
// 仕様 13章 解散・不信任
function dissolutionDesire(){const pm=S.rivals.find(r=>r.name===S.government.pm);
 if(!pm||!S.schedule)return 0;
 const since=S.t-S.schedule.lastLowerAt;if(since<12)return 0;
 return (pm.support-S.schedule.lastLowerSupport)*.05+(((S.cabinet??40)-40)*.01)+(since/12)*.08;}
function advanceDissolution(){const logs=[];
 if(S.government.pm===S.short)return logs;
 const desire=dissolutionDesire();S.dissolutionMood=desire;
 if(desire>.25){S.dissolutionWind=(S.dissolutionWind||0)+1;logs.push("解散風が報じられている。");
  if(desire>.35&&rngNext()<.5){S.pendingElection="lower";logs.push("衆院が解散した。翌月に衆院選が行われる。");S.dissolutionWind=0;}
  else if(S.dissolutionWind>=2)S.dissolutionWind=0;}
 else S.dissolutionWind=0;
 if((S.cabinet??40)<30&&[1,2,3,4,5,6,10,11,12].includes(S.month)&&rngNext()<.2)
  logs.push(holdNoConfidence());
 return logs.filter(Boolean);}
function holdNoConfidence(){let yes=0,no=0;
 for(const r of S.rivals){if(S.government.coalition.includes(r.name)&&(r.coalitionSat??60)>=30)no+=r.seats;else yes+=r.seats;}
 if(S.government.coalition.includes(S.short))no+=S.lower;else yes+=S.lower;
 if(yes>no){if(dissolutionDesire()>=.3){S.pendingElection="lower";return "内閣不信任案が可決し、衆院が解散した。";}
  formGovernment();return "内閣不信任案が可決し、内閣が総辞職した。首班指名をやり直した。";}
 return "内閣不信任案は否決された。";}
// 仕様 14章 連立
function coalitionUtility(r,coalition,pm,posts){const others=coalition.filter(n=>n!==r.name);
 const agree=others.length?others.reduce((a,n)=>{const o=S.rivals.find(x=>x.name===n);return a+(o?agreement(r.axes,o.axes,[1,1,1,1,1]):.5);},0)/others.length:.5;
 const seatShare=r.seats/Math.max(1,coalition.reduce((a,n)=>a+(n===S.short?S.lower:(S.rivals.find(x=>x.name===n)?.seats||0)),0));
 const postShare=(posts?.[r.name]||0)/19;
 let u=.25*(postShare-seatShare)*4+.20*(favorability(r)-50)/50+.20*(agree-.5)*2+.30*((r.trustInUs??.7)-.7);
 if(pm===S.short&&r.seats>S.lower)u-=Math.min(.6,.3*(r.seats/Math.max(1,S.lower)-1));
 return u;}
function formGovernment(){ // 14.1-14.3 第一党起点、受け入れ判定で交渉する
 const parties=[{name:S.short,seats:S.lower,axes:S.axes,me:true},...S.rivals].sort((a,b)=>b.seats-a.seats);
 const first=parties[0];let coalition=[first.name],seats=first.seats;
 const cands=parties.slice(1).sort((a,b)=>vecDist(first.axes,a.axes)-vecDist(first.axes,b.axes));
 for(const r of cands){if(seats>=S.quota/2)break;
  const posts={};[...coalition,r.name].forEach(n=>{const st=n===S.short?S.lower:(S.rivals.find(x=>x.name===n)?.seats||0);posts[n]=Math.round(19*st/Math.max(1,seats+r.seats));});
  const accept=r.me?(vecDist(first.axes,S.axes)<70&&S.trust>=35):coalitionUtility(r,[...coalition,r.name],first.name,posts)>0;
  if(accept){coalition.push(r.name);seats+=r.seats;}}
 const posts={};coalition.forEach(n=>{const st=n===S.short?S.lower:(S.rivals.find(x=>x.name===n)?.seats||0);posts[n]=Math.round(19*st/Math.max(1,seats));});
 S.government={pm:first.name,coalition,satisfaction:Object.fromEntries(coalition.map(n=>[n,60])),posts};
 for(const r of S.rivals)r.ruling=coalition.includes(r.name);
 S.cabinet=35+S.support*.5+S.trust*.2;
 return S.government;}
function advanceCoalition(){const logs=[]; // 14.4,14.5
 if(S.government.pm===S.short){S.pmMonths++;S.cabinet=clamp((S.cabinet??40)+rnd(-1,1),0,100);}
 if(S.government.coalition.includes(S.short))S.coalitionMonths++;
 for(const name of [...S.government.coalition]){if(name===S.government.pm)continue;
  let sat=S.government.satisfaction[name]??60;
  if((S.cabinet??40)<30)sat-=2;
  S.government.satisfaction[name]=clamp(sat,0,100);
  if(sat<20&&name!==S.short){S.government.coalition=S.government.coalition.filter(n=>n!==name);
   const r=S.rivals.find(x=>x.name===name);if(r)r.ruling=false;logs.push(`${name}が連立を離脱した。`);}}
 return logs;}
// 仕様 17章 事件と争点
function advanceEvents(){const logs=[];const ind=S.indicators;
 if(ind.inflation>3){S.levers.vatStd.salience=clamp(S.levers.vatStd.salience+.2,0,1);logs.push("物価高が争点になった。消費税への注目が高まった。");}
 if(S.fiscal.health<30){S.levers.vatStd.salience=clamp(S.levers.vatStd.salience+.2,0,1);logs.push("財政の健全度が下がり、財政再建が争点になった。");}
 const roll=rngNext();
 if(roll<.01){logs.push("大規模災害が起きた。補正予算が求められている。");S.supplementary={amount:5};}
 else if(roll<.03){const r=S.rivals[Math.floor(rngNext()*S.rivals.length)];r.support=clamp(r.support-1.5,.5,60);
  S.levers.donation.salience=clamp(S.levers.donation.salience+.3,0,1);logs.push(`${r.name}で政治とカネの不祥事が報じられた。`);}
 else if(roll<.035){S.support=clamp(S.support-1,.2,60);S.trust=clamp(S.trust-8,0,100);logs.push("自党で政治とカネの不祥事が報じられた。");}
 else if(roll<.045){S.levers.defense.salience=clamp(S.levers.defense.salience+.3,0,1);logs.push("外交・安全保障の危機が報じられた。");}
 else if(roll<.05){ind.growth=clamp(ind.growth-1.5,-3,4);logs.push("世界的な景気後退が始まった。");}
 return logs;}
// 仕様 20章 憲法改正 / 21章 格差
function proposeAmendment(item){if(S.constitution.amended.includes(item))return "すでに改正済み。";
 if((S.constitution.cooldown[item]||0)>S.t)return "同じ項目は3年間発議できない。";
 if(S.lower<100&&S.upper<50)return "発議には衆院100人または参院50人の賛成が要る。";
 S.constitution.pending={item,voteAt:S.t+4,campaign:0};return "憲法改正が発議された。4か月後に国民投票が行われる。";}
function advanceConstitution(){const p=S.constitution.pending;if(!p||S.t<p.voteAt)return null;
 const yesRate=clamp(.45+(p.campaign||0)/100+rnd(-.05,.05),0,1);S.constitution.pending=null;
 if(yesRate>.5){S.constitution.amended.push(p.item);return `国民投票で憲法改正が成立した（賛成${Math.round(yesRate*100)}%）。`;}
 S.constitution.cooldown[p.item]=S.t+36;S.trust=clamp(S.trust-5,0,100);
 return `国民投票で憲法改正は否決された（賛成${Math.round(yesRate*100)}%）。`;}
function advanceCourts(){const logs=[]; // 21.2,21.3
 for(const c of [...S.courts.pending]){if(S.t<c.at)continue;S.courts.pending=S.courts.pending.filter(x=>x!==c);
  if(c.house==="upper"&&S.constitution.amended.includes("upperRegion")){logs.push("参院の格差訴訟は合憲とされた。");continue;}
  const gap=c.house==="lower"?S.courts.gapLower:S.courts.gapUpper;
  const bad=c.house==="lower"?gap>=2.3:gap>=3.5;
  if(bad&&rngNext()<.7){logs.push(`${c.house==="lower"?"衆院":"参院"}の選挙は違憲状態とされた。是正が求められている。`);
   S.courts.correction={house:c.house,by:S.t+12};for(const r of S.rivals)if(r.ruling)r.support=clamp(r.support-.5,.5,60);}}
 S.courts.gapLower+=.03/12;S.courts.gapUpper+=.05/12;
 return logs;}
// 仕様 22章 地方選挙
function localPowerOf(pref,muni,gov,mayors,branches){const style=S?.style??50;return clamp(pref/2600*200+muni/29000*150+gov*.8+mayors*.01+branches/47*20*(1+(50-style)/200),0,100);} // 仕様 22.2 支部の項に 4.6 の係数
function runLocalElection(){ // 22.4
 const prefCap=S.branches*8,muniCap=S.branches*30+S.members/300;
 const prefRate=clamp(.15+S.support*.04+S.localPower/250,0.05,.85);
 const muniRate=clamp(.30+S.support*.03+S.localPower/300,.10,.90);
 const pref=Math.round(prefCap*prefRate*rnd(.8,1.1)),muni=Math.round(muniCap*muniRate*rnd(.8,1.1));
 S.prefAssembly=pref;S.muniAssembly=muni;S.local=pref+muni;
 S.localPower=localPowerOf(pref,muni,S.governors,S.mayors,S.branches);
 return `統一地方選で県議${pref}人、市町村議${muni}人が当選した。`;}
function advanceLocal(){ // 22.5 市長選の月次改選（簡易）
 if(rngNext()<.3)S.mayors=clamp(S.mayors+Math.round(rnd(-1,2)),0,1741);
 S.localPower=localPowerOf(S.prefAssembly||0,S.muniAssembly||0,S.governors,S.mayors,S.branches);
 return null;}
// 仕様 8.2,8.6 予算
function makeBudget(changes={}){const draft={};
 for(const k of ["social","child","public","industry"])draft[k]=clamp(changes[k]||0,-5,5);
 S.fiscal.draftBudget=draft;S.budget={draft,voteAt:S.t+2};return draft;}
function advanceBudget(){if(!S.budget||S.t<S.budget.voteAt)return null;
 for(const [k,pct] of Object.entries(S.budget.draft))S.fiscal.spend[k]*=1+pct/100;
 S.fiscal.spend.social+=.5; // 高齢化の自然増
 S.fiscal.health=fiscalHealth(S.fiscal);S.budget=null;
 return "予算が成立した。";}

function doAction(i){const a=actions[i];if(S.ap<=0||S.funds<a.cost)return;S.ap--;S.funds-=a.cost;
 if(a.id in ACTION_STYLE)(S.styleActions??=[]).push(ACTION_STYLE[a.id]); // 仕様 4.6 その月の行動を記録する
 const hist=S.actionHistory[a.id]||[];const recent=hist.filter(t=>S.t-t<3).length;S.actionHistory[a.id]=[...hist,S.t];
 const before={support:S.support,trust:S.trust,attention:S.attention,members:S.members};
 S.log=a.run();
 if(recent>=1){const k=recent===1?.6:.36;for(const key of Object.keys(before))S[key]=before[key]+(S[key]-before[key])*k;} // 仕様 18.2
 if(S.support>before.support)S.support=before.support+(S.support-before.support)*TUNING.SUPPORT_GAIN_SCALE*clamp(1-before.support/25,.15,1); // 18.3 逓減
 clampState();}
// 衆院選の議席を計算する。f は小選挙区の運のぶれ（選挙では rnd(.85,1.1)、予測では平均の.975）。
// 仕様 22.5 知事選の日程表。47都道府県の知事の任期満了月（docs/research-values.md、2026-12-17調査）。
// 任期は4年で、知事選は任期満了の月に4年ごとに繰り返される。実施そのものは未実装（データのみ）。
const GOVERNOR_TERM_YEARS=4;
const GOVERNOR_ELECTIONS=[
 {pref:"佐賀県",expires:"2027-01"},{pref:"宮崎県",expires:"2027-01"},{pref:"愛知県",expires:"2027-02"}, 
 {pref:"山梨県",expires:"2027-02"},{pref:"大阪府",expires:"2027-04"},{pref:"鳥取県",expires:"2027-04"}, 
 {pref:"北海道",expires:"2027-04"},{pref:"神奈川県",expires:"2027-04"},{pref:"大分県",expires:"2027-04"}, 
 {pref:"島根県",expires:"2027-04"},{pref:"奈良県",expires:"2027-05"},{pref:"徳島県",expires:"2027-05"}, 
 {pref:"青森県",expires:"2027-06"},{pref:"群馬県",expires:"2027-07"},{pref:"埼玉県",expires:"2027-08"}, 
 {pref:"岩手県",expires:"2027-09"},{pref:"高知県",expires:"2027-12"},{pref:"熊本県",expires:"2028-04"}, 
 {pref:"静岡県",expires:"2028-05"},{pref:"鹿児島県",expires:"2028-07"},{pref:"東京都",expires:"2028-07"}, 
 {pref:"富山県",expires:"2028-11"},{pref:"岡山県",expires:"2028-11"},{pref:"兵庫県",expires:"2028-11"}, 
 {pref:"栃木県",expires:"2028-12"},{pref:"岐阜県",expires:"2029-02"},{pref:"山形県",expires:"2029-02"}, 
 {pref:"千葉県",expires:"2029-04"},{pref:"福岡県",expires:"2029-04"},{pref:"秋田県",expires:"2029-04"}, 
 {pref:"和歌山県",expires:"2029-05"},{pref:"三重県",expires:"2029-09"},{pref:"茨城県",expires:"2029-09"}, 
 {pref:"宮城県",expires:"2029-11"},{pref:"広島県",expires:"2029-11"},{pref:"福井県",expires:"2030-01"}, 
 {pref:"山口県",expires:"2030-02"},{pref:"長崎県",expires:"2030-03"},{pref:"石川県",expires:"2030-03"}, 
 {pref:"京都府",expires:"2030-04"},{pref:"新潟県",expires:"2030-06"},{pref:"滋賀県",expires:"2030-07"}, 
 {pref:"長野県",expires:"2030-08"},{pref:"香川県",expires:"2030-09"},{pref:"沖縄県",expires:"2030-09"}, 
 {pref:"福島県",expires:"2030-11"},{pref:"愛媛県",expires:"2030-11"}
];
// 指定した年月に任期満了を迎える（＝知事選が行われる）都道府県。4年ごとの繰り返しを含む。
function governorElectionsAt(year,month){return GOVERNOR_ELECTIONS.filter(g=>{const [y,m]=g.expires.split("-").map(Number);
 return m===month&&year>=y&&(year-y)%GOVERNOR_TERM_YEARS===0;}).map(g=>g.pref);}
function makeDistricts(n){
 const regions=[{name:"都市部",v:[45,35,45,50,75]},{name:"郊外",v:[50,45,45,50,60]},{name:"地方都市",v:[45,55,50,50,40]},{name:"農村部",v:[40,65,55,50,25]},{name:"工業地帯",v:[35,50,45,50,35]}]; // v=[経済,社会,安全保障,対外姿勢,組織]
 const out=[];let seed=12345;const rand=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
 for(let i=0;i<n;i++){const reg=regions[i%regions.length];
  out.push({region:reg.name,median:reg.v.map(v=>clamp(v+(rand()-.5)*24,0,100)),turnout:.45+rand()*.3,incumbent:rand()<.55?Math.floor(rand()*3):-1,quality:.85+rand()*.3});}
 return out;
}
function calcLower(f){
 const total=S.support+S.rivals.reduce((a,r)=>a+r.support,0);
 const prTier=Math.round(S.quota*S.election.prRatio);
 const smdTier=S.quota-prTier;
 const prFactor=(S.election.linkage==="renyo"?1.25:S.election.unifiedList?1.18:1)*(S.election.allocation==="sainte"?1.12:1)*(S.election.district==="nationwide"?1.08:1);
 const prSeats=Math.min(prTier,Math.round(prTier*(S.support/total)*prFactor));
 // 選挙区ごとに、各党の得票を見積もって当選者を決め、その総数を取る
 const parties=[{name:S.short,support:S.support,axes:S.axes,me:true},...S.rivals];
 const districts=makeDistricts(smdTier);
 let smdSeats=0;const rivalSMD={};
 districts.forEach((d,di)=>{
  let best=null,bestVotes=-1;
  parties.forEach((party,pi)=>{
   if(party.me&&di>=S.candidates)return; // 候補者を立てていない選挙区では勝てない
   const fit=Math.max(.15,1-vecDist(party.axes,d.median)/130);
   let votes=party.support*fit*d.turnout;
   if(d.incumbent===pi)votes*=1.18; // 現職の強み
   if(party.me)votes*=d.quality*(0.9+(S.branches/47)*.25+((S.localPower||0)/100)*.15);
   votes*=f*(0.75+((di*37+pi*17)%40)/80);
   if(votes>bestVotes){bestVotes=votes;best=party;}
  });
  if(best&&best.me)smdSeats++;else if(best)rivalSMD[best.name]=(rivalSMD[best.name]||0)+1;
 });
 return {smd:smdSeats,pr:prSeats,seats:smdSeats+prSeats,prTier,smdTier,rivalSMD};
}
// 補欠選挙の得点（42を超えると当選）。ぶれは rnd(-8,10)。
function byeBase(){return S.support*6+S.union*.25+S.youth*.2+S.attention*.15;}
// 「今選挙があったら」の見込み。ぶれを平均に置き換えた値で、選挙そのものと同じ式を使う。
function forecast(kind){
 if(kind==="bye"){const b=byeBase();return {kind,base:b,line:42,chance:clamp((10-(42-b))/18,0,1)};}
 if(kind==="local"){return {kind,seats:clamp(Math.round(S.branches*1.1+S.support*2+1),0,80)};}
 if(kind==="upper"){return {kind,seats:clamp(Math.round(S.support/2.4+.2),0,12)};}
 const c=calcLower(.975);return {kind:"lower",...c};
}
function election(kind){
 let msg="";const res={kind,year:S.year,month:S.month};
 if(kind==="bye"){
  const score=byeBase()+rnd(-8,10);
  res.score=score;
  if(score>42){S.lower+=1;S.lowerSMD+=1;S.support+=1.1;S.members+=3300;res.won=true;msg="補欠選挙で勝利した。初めて国会に議席を得た。";}
  else{S.support+=.35;res.won=false;msg="補欠選挙は敗れたが、善戦が全国に報じられた。";}
 }else if(kind==="local"){
  msg=runLocalElection();S.support+=.3;res.won=S.local;
 }else if(kind==="upper"){ // 仕様 19.1,19.2 改選の組だけ入れ替わる
  const total=S.support+S.rivals.reduce((a,r)=>a+r.support,0);
  const pr=Math.round(S.upperElection.prSeats*(S.support/total));
  const dist=Math.round(S.upperElection.districtSeats*clamp((S.support/total)*1.4+(S.branches/47)*.08+(S.localPower||0)/1000,0,.8)*rnd(.85,1.1));
  const seats=pr+dist;
  if(S.upperElections%2===0)S.upperA=seats;else S.upperB=seats;
  S.upper=S.upperA+S.upperB;S.upperElections++;
  for(const r of S.rivals){const rseats=Math.round(124*(r.support/total));if(S.upperElections%2===1)r.upperA=rseats;else r.upperB=rseats;r.upperSeats=(r.upperA||0)+(r.upperB||0);}S.support+=.6;res.won=seats;msg=`参院選で選挙区${dist}議席、比例${pr}議席、合わせて${seats}議席を得た。非改選の${S.upper-seats}議席と合わせて、参院は合計${S.upper}議席になった。`;
 }else if(kind==="lower"){
  const c=calcLower(rnd(.85,1.1));const smdSeats=c.smd,prSeats=c.pr,seats=c.seats;
  S.lower=seats;S.lowerSMD=smdSeats;S.lowerPR=prSeats;
  {const rest=Math.max(0,S.quota-seats);const raw=S.rivals.map(r=>r.support*rnd(.85,1.1));const rawSum=raw.reduce((a,v)=>a+v,0)||1;
  S.rivals.forEach((r,i)=>{r.seats=Math.round(rest*raw[i]/rawSum);});
  let diff=rest-S.rivals.reduce((a,r)=>a+r.seats,0);
  const bySize=[...S.rivals].sort((a,b)=>b.seats-a.seats);
  for(let i=0;diff!==0&&bySize.length&&i<10000;i=(i+1)%bySize.length){const r=bySize[i];if(diff>0){r.seats++;diff--;}else if(r.seats>0){r.seats--;diff++;}}}
  res.seats=seats;res.smd=smdSeats;res.pr=prSeats;
  formGovernment();if(S.schedule){S.schedule.lastLowerAt=S.t;S.schedule.lowerElection=S.t+48;const pm=S.rivals.find(r=>r.name===S.government.pm);S.schedule.lastLowerSupport=pm?pm.support:S.support;} // 12.3 固定の議席目標は持たず、連立交渉で決まる
  res.ending=S.government.pm===S.short?"gov":S.government.coalition.includes(S.short)?"coalition":"opposition";
  msg=`衆院選で${seats}議席を得た。政権は${S.government.coalition.join("・")}の連立で、首相は${S.government.pm}の党首だ。${res.ending==="gov"?"連立交渉の中心となり、政権樹立へ進んだ。":res.ending==="coalition"?"連立の要として政権に入った。":"政権には届かなかったが、党は国会に残った。"}`;
  for(const r of S.rivals){r.smdShare=r.seats?clamp(r.base,0,1):0;r.stance=clamp(.7*r.base+.3*r.smdShare,r.base-.15,r.base+.15);} // 4.3
 }
 res.msg=msg;S.lastElection=res;
 S.log=msg;S.funds=Math.max(0,S.funds-900);
}
function realignment(){
 if(rngNext()>.035)return null;
 const small=S.rivals.filter(r=>r.seats<40&&r.name!=="無所属・その他");
 if(small.length>=2&&rngNext()<.5){
  const a=small[Math.floor(rngNext()*small.length)];let b=small[Math.floor(rngNext()*small.length)];
  if(a!==b){a.support+=b.support*.7;a.seats+=b.seats;S.rivals=S.rivals.filter(r=>r!==b);return `${a.name}と${b.name}が合併した。政界再編が進んでいる。`;}
 }
 const names=["新風の会","地域政党連合","生活防衛党","未来選択党","国民会議"];
 const name=names[Math.floor(rngNext()*names.length)];
 if(!S.rivals.some(r=>r.name===name)&&S.rivals.length<14){
  const pool=S.rivals.filter(r=>r.name!=="自由民主党");const from=S.upperElections>=3?S.rivals[Math.floor(rngNext()*S.rivals.length)]:pool[Math.floor(rngNext()*Math.min(9,pool.length))];
  const take=Math.min(from.support*.25,rnd(.4,1.4));from.support-=take;
  S.rivals.push(enrichRival({name,axes:[rnd(20,80),rnd(20,80),rnd(20,80),rnd(20,80),rnd(40,90)],support:take,seats:0,upperA:0,upperB:0})); // 仕様 4.5 各軸20〜80、組織だけ40〜90
  return `新党「${name}」が結成された。${from.name}から支持が移っている。`;
 }
 return null;
}
function nextMonth(){
 S.t=(S.t||0)+1;S.month++;if(S.month>12){S.month=1;S.year++;}
 S.lastElection=null;S.lastBill=null;
 // 仕様 4.6 月末に活動の傾向を更新する。該当する行動がない月は変わらない。
 if(S.styleActions?.length){const m=S.styleActions.reduce((a,v)=>a+v,0)/S.styleActions.length;
  S.style=clamp(0.9*(S.style??50)+0.1*m,0,100);S.styleActions=[];}
 S.ap=S.government?.pm===S.short?3:2;
 S.attention=clamp(S.attention-3*(1-((S.style??50)-50)/250),0,100); // 仕様 4.6 SNS型は注目が下がりにくい
 // 仕様 15章 指標 / 8.4 財政 / 5章 政党交付金
 const ind=S.indicators;ind.tfr=clamp(ind.tfr-.01/12,.5,2.5);ind.inflation+=(2-ind.inflation)/60;
 ind.growth=clamp(ind.growth+rnd(-.05,.05),-3,4);ind.realWage=clamp(ind.realWage+rnd(-.05,.05),-3,3);
 S.fiscal.health=fiscalHealth(S.fiscal);S.fiscal.confidence+=(S.fiscal.health-S.fiscal.confidence)/12;
 ind.longRate=.5+ind.inflation*.4+Math.max(0,S.fiscal.debt/S.fiscal.gdp*100-180)*.005+(50-S.fiscal.confidence)*.02;
 const mood=.04*(ind.growth-1)+.06*ind.realWage-.05*Math.max(0,ind.inflation-2)-.03*(ind.unemployment-2.5)-.03*Math.max(0,ind.longRate-2.5); // 15.3
 if(S.government.coalition.includes(S.short))S.support+=mood;
 if(S.month===1&&(S.lower+S.upper)>=5)S.funds+=(S.lower+S.upper)*4000;
 for(const l of Object.values(S.levers))l.salience=clamp(l.salience-.02,0,1); // 9.2
 if(S.difficulty==="hard"&&S.lower+S.upper===0)S.support-=.02; // 2.2
 const equilibrium=clamp((S.difficulty==='hard'?3.5:6)+(segmentFit()-.45)*18+(S.trust-50)*.03+(S.attention-20)*.02,.5,18); // 18.3 支持率は均衡へ回帰する
 const supportDelta=(equilibrium-S.support)*TUNING.SUPPORT_REVERSION+rnd(-.04,.04);
 S.support=clamp(S.support+supportDelta,.2,35);
 if(supportDelta>0){const weights=S.rivals.map(r=>Math.max(.25,1-partyDistance(r)/120));const wsum=weights.reduce((a,v)=>a+v,0)||1;
  S.rivals.forEach((r,i)=>{r.support=clamp(r.support-supportDelta*weights[i]/wsum,.5,40);});}
 S.female=clamp(S.female+rnd(-.4,.7),5,60);S.avgAge=clamp(S.avgAge+rnd(-.15,.2),32,68);S.incumbent=clamp(S.incumbent+(S.lower>0?.5:-.2),0,90);
 S.members+=Math.round(S.support*rnd(20,70));S.funds+=Math.round(S.members*.012);
 for(const r of S.rivals){const eq=clamp(2+r.seats*.09,.5,35);r.support=clamp(r.support+(eq-r.support)*TUNING.RIVAL_REVERSION+rnd(-.15,.15),.5,40);}
 if(S.month===1){for(const seg of segments){seg.v[4]=clamp(seg.v[4]+1.5,0,100);seg.turnout=clamp(seg.turnout+.008,0,.85);} }
 for(const r of S.rivals){r.favDelta=(r.favDelta||0)*.92; if(S.lower>100&&r.seats>100)shiftFavorability(r,-.6);}
 const mechLogs=[...advanceDeals(),...advanceCoalition(),...advanceEvents(),...advanceCourts(),advanceConstitution(),advanceBudget(),...advanceDissolution(),...advanceOtherBills()].filter(Boolean); for(const k in S.segBonus||{})S.segBonus[k]*=.9;
 advanceLocal();const govs=typeof governorElectionsAt==="function"?governorElectionsAt(S.year,S.month):[];if(govs.length&&S.support>5&&rngNext()<.3){S.governors=(S.governors||0)+1;}
 const re=realignment();
 S.history.push(S.support); if(S.history.length>40)S.history.shift();
 const leverLogs=advanceLeverBills();
 const billLog=[...leverLogs,advanceBill()].filter(Boolean).join(" ")||null;
 S.events=[];
 if(re)S.events.push({type:"realign",text:re});
 if(billLog)S.events.push({type:"bill",text:billLog});
 for(const t of mechLogs)S.events.push({type:"mech",text:t});
 const key=S.year+"-"+S.month;
 const kinds=[]; // 12.1 衆参同日選挙は両方行う
 if(S.pendingElection){kinds.push(S.pendingElection);S.pendingElection=null;}
 if(key==="2027-3"||([4,10].includes(S.month)&&S.t>3&&rngNext()<.3))kinds.push("bye");
 if(S.month===4&&(S.year-2027)%4===0)kinds.push("local");
 if(S.month===7&&S.year>=2028&&(S.year-2028)%3===0)kinds.push("upper");
 if(S.schedule&&S.t>=S.schedule.lowerElection&&!kinds.includes("lower"))kinds.push("lower");
 if(kinds.length){const msgs=[];S.lastElections=[];
  for(const k of kinds){election(k);msgs.push(S.log);S.lastElections.push(S.lastElection);
   if(k==="lower"||k==="upper")S.courts.pending.push({house:k,at:S.t+8});} // 21.2 判決は8か月後
  S.lastElection=S.lastElections.find(e=>e.kind==="lower")||S.lastElections[S.lastElections.length-1];
  S.log=msgs.join(" ");}
 else S.log=[billLog,re,...mechLogs].filter(Boolean).join(" ")||`${dateStr()}になった。${S.short}は支持率${S.support.toFixed(1)}%で、次の選挙へ向けて組織を固めている。`;
 if(S.month===12){const f=S.fiscal;f.debt=Math.max(0,(f.debt||1000)+(f.spend?Object.values(f.spend).reduce((a,v)=>a+v,0):0)-(typeof f.revenue==="number"?f.revenue:Object.values(f.revenue||{}).reduce((a,v)=>a+v,0)));f.health=fiscalHealth(f);S.review={year:S.year,score:reviewScore(),final:S.year===2037};} // 8章,16章
 clampState();
}

// ===== 残りの相違の修正（仕様 7.6,9.2-9.5,10,11,12.1,19.5,20,21,22.2,25.7）=====
// 地方議員初期値：総務省2025-12-31現在（docs/research-values.md）。推薦首長は仮の目安。
const LOCAL_INIT={"自由民主党":[1267,2049,20,600],"立憲民主党":[230,756,5,230],"日本維新の会":[72,419,2,60],"国民民主党":[58,285,3,180],"公明党":[187,2573,2,420],"れいわ新選組":[6,189,0,3],"日本共産党":[99,1982,0,35],"参政党":[9,179,0,5],"日本保守党":[0,8,0,3],"チームみらい":[0,0,0,0],"減税日本・ゆうこく連合":[0,50,0,10],"無所属・その他":[671,3726,15,300],"無所属":[671,3726,15,300]};
function enrichRival(r){
 r.base=PARTY_BASE[r.name]??0.3;r.smdShare=r.seats?clamp(r.base,0,1):0;r.upperSmdShare=.6;
 r.stance=clamp(.7*r.base+.3*r.smdShare,r.base-.15,r.base+.15);
 r.upperA=r.upperA||0;r.upperB=r.upperB||0;r.upperSeats=r.upperA+r.upperB;
 r.favDelta=0;r.trustInUs=.7;r.coalitionSat=60;
 r.flagship=Object.entries(LEVER_DEFS).map(([lever,d])=>({lever,dir:agreement(r.axes,d.v,d.w)>=.5?1:-1,score:Math.abs(agreement(r.axes,d.v,d.w)-.5)})).sort((a,b)=>b.score-a.score).slice(0,2).map(({lever,dir})=>({lever,dir}));
 const li=LOCAL_INIT[r.name]||[0,0,0,0];
 r.local={prefAssembly:li[0],muniAssembly:li[1],governors:li[2],mayors:li[3],localPower:0};
 r.local.localPower=clamp(li[0]/2599*200+li[1]/28696*150+li[2]*.8+li[3]*.01,0,100);
 return r;}
// 9.2 理想の値と法案の評価
function idealValue(axes,lever){const d=LEVER_DEFS[lever];const down=d.v.map(x=>100-x);
 const diff=agreement(axes,d.v,d.w)-agreement(axes,down,d.w);const half=(d.max-d.min)/2;
 return clamp(d.value+2.5*diff*half,d.min,d.max);}
function policyEval(axes,bill){
 if(!bill.changes?.length)return (agreement(axes,bill.vector||[50,50,50,50,50],bill.weights||[1,1,1,1,1])-.5)*2;
 const gains=bill.changes.map(c=>{const d=LEVER_DEFS[c.lever],cur=S.levers[c.lever].value;
  const nv=clamp(cur+c.steps*d.step,d.min,d.max),ideal=idealValue(axes,c.lever),half=(d.max-d.min)/2||1;
  return {g:(Math.abs(cur-ideal)-Math.abs(nv-ideal))/(.25*half),sal:S.levers[c.lever].salience};});
 const avg=gains.reduce((a,x)=>a+(1+x.sal)*x.g,0)/gains.reduce((a,x)=>a+1+x.sal,0);
 const worst=Math.min(...gains.map(x=>x.g));
 return clamp(gains.length>1?avg-.3*Math.max(0,-worst):avg,-1,1);}
// 9.3 判定値（全項）
function billScore(r,bill){
 let score=TUNING.VOTE_POLICY_WEIGHT*policyEval(r.axes,bill);
 if(bill.systemKey)score+=TUNING.VOTE_SYSTEM_WEIGHT*(SYSTEM_E[bill.systemKey]||0)*(2*(r.stance??.5)-1);
 if(bill.sponsor==="player"||bill.cosponsors?.includes(S.short))score+=TUNING.VOTE_FAV_WEIGHT*(favorability(r)-50)/50;
 if(bill.kind==="cabinet"||bill.kind==="budget"){
  const opp=[...S.rivals].filter(x=>!S.government.coalition.includes(x.name)).sort((a,b)=>b.seats-a.seats)[0];
  score+=S.government.coalition.includes(r.name)?.30:(r===opp?-.15:-.05);}
 for(const f of (r.flagship||[])){const c=bill.changes?.find(x=>x.lever===f.lever);
  if(c)score+=Math.sign(c.steps)===f.dir?1:-1;}
 if(bill.locked?.[r.name]==="yes")score+=1;
 if(bill.systemKey&&/quotaDown/.test(bill.systemKey)&&r.seats<40)score-=.15; // 7.3 R
 score+=Math.min(.09,.03*(bill.cosponsors?.length||0)); // 7.6 C
 return score;}
function submissionRequirement(budget){const k=S.submitReqScale||1;
 return {lower:Math.round((budget?50:20)*k),upper:Math.round((budget?20:10)*k)};}
function partySeats(name,house){if(name===S.short)return house==="upper"?S.upper:S.lower;
 const r=S.rivals.find(x=>x.name===name);return r?(house==="upper"?(r.upperSeats||0):r.seats):0;}
function requirementMet(bill,extra=[]){if(bill.kind==="cabinet"||bill.kind==="budget")return true;
 const req=submissionRequirement(bill.budgetCost!==0&&bill.budgetCost!==undefined?true:!!bill.changes?.some(c=>LEVER_DEFS[c.lever].budget!==0));
 const names=[bill.sponsor,...(bill.cosponsors||[]),...extra];
 return names.reduce((a,n)=>a+partySeats(n,"lower"),0)>=req.lower||names.reduce((a,n)=>a+partySeats(n,"upper"),0)>=req.upper;}
// 7.6 連名の誘い：判定値+0.10以上の党を高い順に、要件に届くまで
function inviteCosponsors(bill){
 bill.cosponsors=bill.cosponsors||[];bill.locked=bill.locked||{};
 const cands=S.rivals.filter(r=>r.name!==bill.sponsor&&!bill.cosponsors.includes(r.name))
  .map(r=>({r,sc:billScore(r,bill)})).filter(x=>x.sc>=.10).sort((a,b)=>b.sc-a.sc);
 for(const {r} of cands){if(requirementMet(bill))break;bill.cosponsors.push(r.name);bill.locked[r.name]="yes";}
 // 自党への誘い（11.5）：判定値+0.10以上で、まだ連名していないとき
 if(bill.sponsor!=="player"&&!bill.cosponsors.includes(S.short)&&policyEval(S.axes,bill)>=-.2){
  const sc=.6*policyEval(S.axes,bill);
  if(sc>=.10||requirementMet(bill,[S.short])&&!requirementMet(bill)){
   if(!S.offers.some(o=>o.type==="cosponsor"&&o.billId===bill.id))
    S.offers.push({id:"o"+(++S.offerSeq),type:"cosponsor",from:bill.sponsor,billId:bill.id,billData:bill,
     needPlayer:!requirementMet(bill),dueAt:S.t+2,weGive:{type:"cosponsor",billId:bill.id},theyGive:{type:"voteYes",billId:bill.id}});}}
 return bill;}
function submitBill(bill){
 inviteCosponsors(bill);
 if(!requirementMet(bill)){
  if(S.offers.some(o=>o.type==="cosponsor"&&o.billId===bill.id&&o.needPlayer))
   return {ok:false,pending:true,reason:"連名の返事待ち"};
  return {ok:false,reason:"提出要件に届かない"};}
 bill.stage="committee";bill.voteAt=S.t+(bill.kind==="amendment"?3:2);
 if(bill.sponsor==="player"||bill.cosponsors.includes(S.short))bill.playerVote="yes";
 else if(bill.playerVote===undefined)bill.playerVote=null;
 S.bills.push(bill);return {ok:true,bill};}
function makeLeverBill(sponsor,lever,dir,steps=1,kind="lever"){
 const d=LEVER_DEFS[lever],v=dir>0?d.v:d.v.map(x=>100-x);
 return {id:"b"+(++S.billSeq),kind,sponsor,cosponsors:[],changes:[{lever,steps:dir*steps}],
  vector:v,weights:d.w,salience:S.levers[lever].salience,locked:{},budgetCost:d.budget*dir*steps};}
function submitLeverBill(lever,dir,steps=1){
 const bill=makeLeverBill("player",lever,dir,steps);const r=submitBill(bill);
 if(!r.ok)return `法案を出せなかった。${r.reason}（衆院${submissionRequirement(true).lower}人・参院${submissionRequirement(true).upper}人の連名が要る）。`;
 const yes=S.lower+S.rivals.reduce((a,x)=>a+(bill.locked[x.name]==="yes"||billScore(x,bill)>=.15?x.seats:0),0);
 return `「${LEVER_DEFS[lever].name}」の法案を出した（連名：${bill.cosponsors.join("・")||"なし"}）。票読みでは賛成約${yes}議席。委員会審議は2か月かかる。`;}
function submitCustomBill(changes,funding="bonds"){
 const made=createCustomBill(changes,funding);if(!made.ok)return `自由な法案を作れなかった。${made.reason}。`;
 const r=submitBill(made.bill);if(!r.ok)return `自由な法案を出せなかった。${r.reason}。`;
 return `自由な法案を出した（連名：${made.bill.cosponsors.join("・")||"なし"}）。委員会審議は2か月かかる。`;}
// 7.3 選挙制度法案も判定値で採決する
function startBill(kind,sponsor="player"){
 const bill={id:"b"+(++S.billSeq),kind:"system",systemKey:kind,name:billNames[kind]||kind,sponsor,
  cosponsors:[],changes:[],vector:billVectors[kind]||[50,50,50,50,50],weights:BILL_WEIGHTS,
  salience:.5,locked:{},budgetCost:0};
 const r=submitBill(bill);S.lastSubmit=r;
 return r.ok?bill:null;}
function applyElectionBill(kind){
 const e=S.election;
 if(kind==="pr"){e.prRatio=.65;e.linkage="parallel";}
 else if(kind==="mid")e.district="multi";
 else if(kind==="renyo")e.linkage="renyo";
 else if(kind==="runoff")e.ballot="runoff";
 else if(kind==="heiyo"){e.linkage="heiyo";e.prRatio=.47;}
 else if(kind==="sainte")e.allocation="sainte";
 else if(kind==="unified")e.unifiedList=!e.unifiedList;
 else if(kind==="nationwide")e.district="nationwide";
 else if(kind==="parallel"){e.district="single";e.ballot="single";e.linkage="parallel";e.prRatio=176/465;}
 else if(kind==="abolishSMD")e.prRatio=1;
 else if(kind==="abolishPR")e.prRatio=0;
 else if(kind==="restoreParallel"){e.prRatio=176/465;e.linkage="parallel";}
 else if(kind==="restoreRenyo"){e.prRatio=176/465;e.linkage="renyo";}
 else if(kind==="restoreHeiyo"){e.prRatio=.47;e.linkage="heiyo";}
 else if(kind==="prRatioUp"||kind==="prRatioDown"){
  const small=S.rivals.filter(r=>rivalStance(r)==="multi").reduce((a,r)=>a+r.seats,0);
  const large=S.rivals.filter(r=>rivalStance(r)==="two").reduce((a,r)=>a+r.seats,0);
  const push=clamp(.05+(small-large)/4000+rnd(-.02,.02),.03,.18);
  e.prRatio=clamp(e.prRatio+(kind==="prRatioUp"?push:-push),0,1);}
 else if(kind==="goku"){S.upperElection.goku=false;S.courts.gapUpper=4.5;}
 else if(kind==="submitRelax")S.submitReqScale=.5;
 else if(kind==="submitStrict")S.submitReqScale=1;
 else if(kind==="quotaUp")S.quota=clamp(S.quota+Math.round(rnd(5,15)),300,600);
 else if(kind==="quotaDown")S.quota=clamp(S.quota-Math.round(rnd(5,15)),300,600);
 else if(kind==="quotaDown10")S.quota=clamp(Math.round(S.quota*.9),300,600);
 else if(kind==="quotaPop"){S.quota=clamp(Math.round(S.quota*.96),300,600);S.courts.gapLower=1.7;}
 else if(kind==="quotaDownSMD"){S.election.districtCount=Math.max(47,S.election.districtCount-Math.round(rnd(5,12)));S.quota=clamp(S.quota-Math.round(rnd(5,12)),300,600);}
 else if(kind==="quotaDownPR")S.quota=clamp(S.quota-Math.round(rnd(5,12)),300,600);
}
// 9.5 自党の投票 / 10章 賛否の影響
function setPlayerVote(id,vote){const b=S.bills.find(x=>x.id===id);if(!b)return false;
 b.playerVote=vote;return true;}
function pendingVotes(){return S.bills.filter(b=>b.playerVote===null||b.playerVote===undefined);}
function applyPlayerVoteEffects(bill){
 const vote=bill.playerVote||"abstain";if(vote==="abstain"||bill.effectsDone)return;bill.effectsDone=true;
 const k=(S.lower+S.upper===0?.5:1); // 議席0の表明は半分
 const sal=bill.salience??.5,sign=vote==="yes"?1:-1;
 const m=bill.changes?.length?Math.max(...bill.changes.map(c=>Math.abs(c.steps)))/3:1;
 const kk=(vote==="yes"?(bill.sponsor==="player"?.10:.06):.03)*k;
 for(let i=0;i<5;i++)S.axes[i]=clamp(S.axes[i]+sign*kk*m*(bill.weights?.[i]||0)*((bill.vector?.[i]??50)-S.axes[i]),0,100);
 const pm=policyEval(S.manifesto,bill);
 if(vote==="yes"&&pm<-.3)S.trust=clamp(S.trust-10*sal*Math.abs(pm)*k,0,100);
 if(vote==="no"&&pm>.5)S.trust=clamp(S.trust-6*sal*pm*k,0,100);
 S.segBonus=S.segBonus||{};
 for(const seg of segments){const c=policyEval(seg.v,bill);
  S.segBonus[seg.name]=clamp((S.segBonus[seg.name]||0)+(vote==="yes"?6:-3)*sal*c*k,-15,15);}
 for(const r of S.rivals){let d=4*sal*policyEval(r.axes,bill)*sign*k;
  if(r.flagship?.some(f=>bill.changes?.some(c=>c.lever===f.lever)))d*=2.5;
  shiftFavorability(r,d);}
 if(S.government.coalition.includes(S.short)&&(bill.kind==="cabinet"||bill.kind==="budget")&&vote==="no")
  for(const n of S.government.coalition)if(n!==S.short)S.government.satisfaction[n]=clamp((S.government.satisfaction[n]??60)-5,0,100);
}
// 採決（衆院→参院、19.5 再可決・予算の衆院優越）
function tallyBill(bill,house){
 let yes=0,no=0;const pv=bill.playerVote||"abstain";
 const mine=house==="upper"?S.upper:S.lower;
 if(pv==="yes")yes+=mine;else if(pv==="no")no+=mine;
 for(const r of S.rivals){const seats=house==="upper"?(r.upperSeats||0):r.seats;
  if(bill.cosponsors?.includes(r.name)||bill.sponsor===r.name){yes+=seats;continue;}
  if(bill.locked?.[r.name]==="yes"){
   // 11.6 他党が約束を破る場合
   const bare=billScore(r,{...bill,locked:{}});
   if(bare<-.5&&rngNext()<(S.difficulty==="hard"?.2:.1)){
    bill.brokenBy=r.name;S.trust=clamp(S.trust+2,0,100);addTies(r.name,-30);
    if(bare<=-.15)no+=seats;continue;}
   yes+=seats;continue;}
  if(bill.locked?.[r.name]==="no"){no+=seats;continue;}
  const sc=billScore(r,bill);if(sc>=.15)yes+=seats;else if(sc<=-.15)no+=seats;}
 return {yes,no,passed:yes>no};}
function enactBill(bill,logs){
 bill.passed=true;S.passedBills=(S.passedBills||0)+1;
 for(const c of bill.changes||[]){const d=LEVER_DEFS[c.lever],l=S.levers[c.lever];
  l.value=clamp(l.value+c.steps*d.step,d.min,d.max);l.lastChanged=S.t;}
 if(bill.kind==="system")applyElectionBill(bill.systemKey);
 if(bill.kind==="budget"&&S.budget){for(const [k2,pct] of Object.entries(S.budget.draft))S.fiscal.spend[k2]*=1+pct/100;
  S.fiscal.spend.social+=.5;S.fiscal.health=fiscalHealth(S.fiscal);S.budget=null;}
 for(const n of bill.cosponsors||[])addTies(n,6);
 S.lastBill={name:bill.name||bill.changes?.map(c=>LEVER_DEFS[c.lever].name).join("・")||"法案",result:"passed"};
 logs.push(`法案「${S.lastBill.name}」が成立した。`);}
function advanceBills(){const logs=[];
 for(const b of [...S.bills]){if(S.t<b.voteAt)continue;
  if(b.stage==="committee"||b.stage==="lower"){
   applyPlayerVoteEffects(b);const t=tallyBill(b,"lower");b.lowerTally=t;
   if(b.kind==="amendment"){
    const u=tallyBill(b,"upper");
    if(t.yes>=S.quota*2/3&&u.yes>=248*2/3){S.bills=S.bills.filter(x=>x!==b);S.billHistory.push({...b,passed:true});
     S.constitution.pending={item:b.amendmentItem,voteAt:S.t+4,campaign:0,attitudes:Object.fromEntries(S.rivals.map(r=>[r.name,billScore(r,b)>=.15?1:billScore(r,b)<=-.15?0:.5]))};
     logs.push("憲法改正が発議された。4か月後に国民投票が行われる。");}
    else{S.bills=S.bills.filter(x=>x!==b);S.billHistory.push({...b,passed:false});
     logs.push(`憲法改正の発議は衆参3分の2に届かなかった（衆院賛成${t.yes}・参院賛成${u.yes}）。`);}
    continue;}
   if(!t.passed){S.bills=S.bills.filter(x=>x!==b);S.billHistory.push({...b,passed:false});
    S.lastBill={name:b.name||"法案",result:"failed"};
    logs.push(`法案は衆院で否決された（賛成${t.yes}・反対${t.no}）。`);continue;}
   b.stage="upper";b.voteAt=S.t+1;
   logs.push(`法案は衆院で可決された（賛成${t.yes}・反対${t.no}）。参院に送られる。`);continue;}
  if(b.stage==="upper"){
   const t=tallyBill(b,"upper");b.upperTally=t;
   const neji=S.government.coalition.reduce((a,n)=>a+partySeats(n,"upper"),0)<124;
   if(t.passed){S.bills=S.bills.filter(x=>x!==b);enactBill(b,logs);S.billHistory.push({...b});}
   else if(b.kind==="budget"||b.kind==="cabinet"&&false){b.stage="override";b.voteAt=S.t+1;
    logs.push(`予算は参院で否決されたが、衆院の議決が優先される（ねじれ${neji?"あり":"なし"}）。`);}
   else if(b.lowerTally&&b.lowerTally.yes>=(b.lowerTally.yes+b.lowerTally.no)*2/3){
    b.stage="override";b.voteAt=S.t+1;logs.push(`法案は参院で否決された（賛成${t.yes}・反対${t.no}）。衆院で再可決を図る。`);}
   else{S.bills=S.bills.filter(x=>x!==b);S.billHistory.push({...b,passed:false});
    S.lastBill={name:b.name||"法案",result:"failed"};
    logs.push(`法案は参院で否決され、廃案になった（賛成${t.yes}・反対${t.no}、ねじれ${neji?"あり":"なし"}）。`);}
   continue;}
  if(b.stage==="override"){S.bills=S.bills.filter(x=>x!==b);enactBill(b,logs);S.billHistory.push({...b});
   logs.push("衆院の再可決（または衆院優越）で成立した。");}}
 return logs;}
function advanceLeverBills(){return advanceBills();}
function advanceBill(){return null;} // 旧・進捗方式は使わない（7.6,9.3）
// 7.6 他党の法案（閣法・野党）
function rivalLeverChoice(r){
 let best=null,bd=-1;
 for(const lever of Object.keys(LEVER_DEFS)){const ideal=idealValue(r.axes,lever);
  const cur=S.levers[lever].value,d=Math.abs(ideal-cur)/LEVER_DEFS[lever].step;
  const flag=r.flagship?.some(f=>f.lever===lever)?2:1;
  if(d*flag>bd){bd=d*flag;best={lever,dir:Math.sign(ideal-cur)||1,steps:clamp(Math.round(d),1,3)};}}
 return best;}
function advanceOtherBills(){const logs=[];const session=[1,2,3,4,5,6,10,11,12].includes(S.month);
 if(!session)return logs;
 if([1,10].includes(S.month)){ // 閣法1〜2本
  const pm=S.rivals.find(r=>r.name===S.government.pm);
  const n=1+(rngNext()<.5?1:0);
  for(let i=0;i<n;i++){const c=pm?rivalLeverChoice(pm):null;if(!c)break;
   const bill=makeLeverBill(S.government.pm,c.lever,c.dir,c.steps,"cabinet");
   bill.name=LEVER_DEFS[c.lever].name+"法案（閣法）";
   if(submitBill(bill).ok)logs.push(`政府が閣法「${bill.name}」を提出した。`);}}
 for(const r of S.rivals){if(S.government.coalition.includes(r.name))continue;
  if(rngNext()>=.10)continue;const c=rivalLeverChoice(r);if(!c)continue;
  const bill=makeLeverBill(r.name,c.lever,c.dir,c.steps,"lever");
  bill.name=LEVER_DEFS[c.lever].name+"法案";
  const res=submitBill(bill);
  if(res.ok)logs.push(`${r.name}が「${bill.name}」を提出した（連名：${bill.cosponsors.join("・")||"なし"}）。`);
  else if(res.pending)logs.push(`${r.name}が「${bill.name}」の連名を自党に誘っている。`);
  else logs.push(`${r.name}が法案を出せなかった（連名が集まらない）。`);}
 return logs;}
// 11.6,11.7 約束と協力関係
function addTies(name,d){S.ties=S.ties||{};S.ties[name]=clamp((S.ties[name]||0)+d,0,100);}
function negotiate(rName){const r=S.rivals.find(x=>x.name===rName)||bestPartner();
 const ourBill=S.bills.find(b=>b.sponsor==="player")||null;
 const theirBill=S.bills.find(b=>b.sponsor===r.name)||null;
 if(!ourBill&&!theirBill)return `${r.name}と交渉したが、対象の法案がなかった。`;
 const ev=evaluateDeal(r,ourBill,theirBill);
 if(!ev.accept){shiftFavorability(r,-1);return `${r.name}との交渉はまとまらなかった。`;}
 const deal={id:"d"+(++S.dealSeq),with:r.name,weGive:{type:"voteYes",billId:theirBill?.id||null},
  theyGive:{type:"voteYes",billId:ourBill?.id||null},dueAt:S.t+3,madeAt:S.t,status:"open"};
 S.dealsList.push(deal);shiftFavorability(r,4);
 if(ourBill)ourBill.locked[r.name]="yes";
 if(theirBill)theirBill.playerVote="yes";
 return `${r.name}と条件付き賛成で合意した。約束は採決で果たされる。`;}
function respondOffer(id,accept){const o=S.offers.find(x=>x.id===id);if(!o)return false;
 S.offers=S.offers.filter(x=>x!==o);const r=S.rivals.find(x=>x.name===o.from);
 if(o.type==="cosponsor"&&o.billData){
  if(accept){const bill=o.billData;bill.cosponsors=[...(bill.cosponsors||[]),S.short];
   bill.locked=bill.locked||{};bill.playerVote="yes";
   if(requirementMet(bill)){bill.stage="committee";bill.voteAt=S.t+2;S.bills.push(bill);}
   if(r)shiftFavorability(r,3);addTies(o.from,3);}
  return true;}
 if(accept){S.dealsList.push({id:"d"+(++S.dealSeq),with:o.from,weGive:o.weGive,theyGive:o.theyGive,dueAt:S.t+3,madeAt:S.t,status:"open"});
  const b=S.bills.find(x=>x.id===o.weGive?.billId);if(b)b.playerVote="yes";
  if(r)shiftFavorability(r,3);}else if(r)shiftFavorability(r,-2);
 return true;}
function advanceDeals(){const logs=[];
 for(const o of [...S.offers])if(S.t>o.dueAt){respondOffer(o.id,false);logs.push(`${o.from}からの申し入れに答えず、断った扱いになった。`);}
 for(const d of S.dealsList.filter(x=>x.status==="open")){
  const their=S.billHistory.find(b=>b.id===d.weGive?.billId);
  const ours=S.billHistory.find(b=>b.id===d.theyGive?.billId);
  const ourBillNow=S.bills.find(b=>b.id===d.theyGive?.billId);
  if(ourBillNow?.brokenBy===d.with){d.status="brokenByThem";addTies(d.with,-30);
   logs.push(`${d.with}が約束を破った。`);continue;}
  if(their&&their.playerVote==="no"){d.status="brokenByUs";
   const r=S.rivals.find(x=>x.name===d.with);if(r){shiftFavorability(r,-20);r.trustInUs=clamp((r.trustInUs??.7)-.3,0,1);}
   for(const x of S.rivals)if(x.name!==d.with)x.trustInUs=clamp((x.trustInUs??.7)-.05,0,1);
   addTies(d.with,-30);logs.push(`${d.with}との約束を破った。信用が下がった。`);continue;}
  const done=( !d.weGive?.billId||their)&&(!d.theyGive?.billId||ours);
  if(done&&(their||ours)){d.status="kept";addTies(d.with,12);S.deals++;S.dpp=S.deals;
   logs.push(`${d.with}との約束が果たされた。協力関係が深まった。`);continue;}
  if(S.t>=d.dueAt+6){d.status="kept";addTies(d.with,6);}}
 if(S.bills.some(b=>b.sponsor==="player")&&rngNext()<.25){const r=bestPartner();
  if(!S.offers.some(o=>o.from===r.name))
   S.offers.push({id:"o"+(++S.offerSeq),from:r.name,weGive:{type:"voteYes",billId:S.bills.find(b=>b.sponsor!==r.name)?.id||null},
    theyGive:{type:"voteYes",billId:S.bills.find(b=>b.sponsor==="player")?.id||null},dueAt:S.t+2});}
 for(const n of Object.keys(S.ties||{}))S.ties[n]=clamp(S.ties[n]-1,0,100);
 return logs;}
// 20章 憲法改正
const AMENDMENTS={emergency:{name:"緊急事態条項",v:[55,75,70,50,50],w:[.1,.8,.6,0,0]},
 upperRegion:{name:"参院の地域代表",v:[45,70,50,55,40],w:[.3,.7,0,.2,.3]},
 upperSystem:{name:"参院の構成",v:[55,65,50,50,30],w:[.2,.6,0,0,.4]}};
function proposeAmendment(item){const def=AMENDMENTS[item];if(!def)return "不明な改正項目。";
 if(S.constitution.amended.includes(item))return "すでに改正済み。";
 if((S.constitution.cooldown[item]||0)>S.t)return "同じ項目は3年間発議できない。";
 const bill={id:"b"+(++S.billSeq),kind:"amendment",amendmentItem:item,name:def.name,sponsor:"player",
  cosponsors:[],changes:[],vector:def.v,weights:def.w,salience:.8,locked:{},budgetCost:0,playerVote:"yes"};
 // 原案提出：衆院100人または参院50人の賛成（判定値で集める）
 const supporters=S.rivals.filter(r=>billScore(r,bill)>=.15);
 const lower=S.lower+supporters.reduce((a,r)=>a+r.seats,0);
 const upper=S.upper+supporters.reduce((a,r)=>a+(r.upperSeats||0),0);
 if(lower<100&&upper<50)return `発議の原案には衆院100人または参院50人の賛成が要る（いま衆院${lower}人・参院${upper}人）。`;
 bill.cosponsors=supporters.map(r=>r.name);bill.stage="committee";bill.voteAt=S.t+3;S.bills.push(bill);
 return `憲法改正「${def.name}」の原案を提出した。憲法審査会で3か月審議し、衆参3分の2で発議される。`;}
function advanceConstitution(){const p=S.constitution.pending;if(!p||S.t<p.voteAt)return null;
 const def=AMENDMENTS[p.item];
 const bill={vector:def.v,weights:def.w,changes:[],salience:.8};
 let pw=0,ps=0;for(const r of S.rivals){pw+=r.support;ps+=r.support*(p.attitudes?.[r.name]??.5);}
 pw+=S.support;ps+=S.support*1;
 const partyRate=pw?ps/pw:.5;
 let sw=0,ss=0;for(const seg of segments){const w=seg.w*seg.turnout;sw+=w;ss+=w*(policyEval(seg.v,bill)+1)/2;}
 const segRate=sw?ss/sw:.5;
 const yesRate=clamp(.5*partyRate+.5*segRate+(p.campaign||0)/100,0,1);
 S.constitution.pending=null;
 if(yesRate>.5){S.constitution.amended.push(p.item);
  return `国民投票で憲法改正「${def.name}」が成立した（賛成${Math.round(yesRate*100)}%）。`;}
 S.constitution.cooldown[p.item]=S.t+36;S.trust=clamp(S.trust-5,0,100);
 if(S.government.coalition.includes(S.short))S.cabinet=clamp((S.cabinet??40)-10,0,100);
 return `国民投票で憲法改正「${def.name}」は否決された（賛成${Math.round(yesRate*100)}%）。同じ項目は3年間発議できない。`;}
// 21章 一票の格差
function courtVerdict(house,gap){const u=rngNext();
 if(house==="lower"){if(gap<2)return "合憲";if(gap<2.3)return u<.3?"違憲状態":"合憲";
  return u<.2?"違憲":u<.9?"違憲状態":"合憲";}
 if(gap<3)return "合憲";if(gap<3.5)return u<.3?"違憲状態":"合憲";
 if(gap<5)return u<.2?"違憲":u<.9?"違憲状態":"合憲";
 return u<.6?"違憲":"違憲状態";}
function advanceCourts(){const logs=[];
 for(const c of [...S.courts.pending]){if(S.t<c.at)continue;S.courts.pending=S.courts.pending.filter(x=>x!==c);
  const houseName=c.house==="lower"?"衆院":"参院";
  if(c.house==="upper"&&S.constitution.amended.includes("upperRegion")){logs.push("参院の格差訴訟は合憲とされた（地域代表）。");continue;}
  const gap=c.house==="lower"?S.courts.gapLower:S.courts.gapUpper;
  const verdict=courtVerdict(c.house,gap);
  if(verdict==="合憲"){logs.push(`${houseName}の選挙は合憲とされた（最大格差${gap.toFixed(2)}倍）。`);continue;}
  logs.push(`${houseName}の選挙は${verdict}とされた（最大格差${gap.toFixed(2)}倍）。是正が求められている。`);
  S.courts.correction={house:c.house,by:S.t+12,gapAt:gap};
  if(verdict==="違憲"){for(const r of S.rivals)if(S.government.coalition.includes(r.name))r.support=clamp(r.support-1.5,.5,60);
   if(S.government.coalition.includes(S.short))S.support=clamp(S.support-1.5,.2,60);
   S.cabinet=clamp((S.cabinet??40)-10,0,100);}}
 if(S.courts.correction&&S.t>=S.courts.correction.by){
  const c=S.courts.correction,gap=c.house==="lower"?S.courts.gapLower:S.courts.gapUpper;
  const base=c.house==="lower"?2:3;
  if(gap>=base){for(const r of S.rivals)if(S.government.coalition.includes(r.name))r.support=clamp(r.support-.5,.5,60);
   S.cabinet=clamp((S.cabinet??40)-5,0,100);
   logs.push("格差の是正が間に合わず、与党の支持率と内閣支持率が下がった。");}
  S.courts.correction=null;}
 S.courts.gapLower+=.03/12;S.courts.gapUpper+=.05/12;
 return logs;}
// 25.7 保存形式
function serialize(){return JSON.stringify({version:2,state:S,segments});}
function migrate(data){if(!data||data.version!==2)throw new Error("以前の版の保存データは読み込めません");return data;}
function deserialize(json){const d=migrate(typeof json==="string"?JSON.parse(json):json);
 S=d.state;if(d.segments)segments=d.segments;
 S.ties=S.ties||{};S.segBonus=S.segBonus||{};S.bills=S.bills||[];S.offers=S.offers||[];
 return S;}
