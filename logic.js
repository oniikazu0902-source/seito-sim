
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rnd=(a,b)=>a+Math.random()*(b-a);
let S=null;
const presets={
 minsha:{axes:[40,45,40,25,45],name:"民主社会党",short:"民社党",desc:"民主社会主義。左右の全体主義を排し、現場で働く人から豊かになる。",support:0.8,trust:55,union:35,youth:30,elder:25},
 center:{axes:[50,50,45,45,55],name:"中道改革党",short:"中道党",desc:"分断を避け、政策ごとに協力する包括政党。",support:1.0,trust:50,union:20,youth:35,elder:30},
 conservative:{axes:[65,75,65,55,45],name:"保守国民党",short:"保守党",desc:"伝統と安全保障を重視し、経済成長を掲げる。",support:1.2,trust:45,union:10,youth:20,elder:45},
 progressive:{axes:[30,30,40,45,65],name:"市民進歩党",short:"進歩党",desc:"格差是正と子育て支援を前面に出す革新政党。",support:1.1,trust:48,union:25,youth:45,elder:20},
 tisza:{axes:[55,45,45,80,85],name:"尊重と自由の党",short:"自由党",desc:"ティサ型。既存野党に頼らず、地方行脚とSNSで無党派を直接つかむ。",support:1.4,trust:52,union:5,youth:50,elder:25},
 reform:{axes:[70,80,85,75,80],name:"日本改革党",short:"改革党",desc:"Reform UK型。主権・移民・減税を掲げ、既存政党への怒りを票に変える。",support:1.5,trust:38,union:5,youth:35,elder:40},
 afd:{axes:[45,85,85,65,85],name:"国民同盟",short:"同盟",desc:"AfD型。地域支部とネット動員で、特定地域から全国へ広げる。反発も強い。",support:1.3,trust:30,union:8,youth:30,elder:38},
 africa:{axes:[35,40,50,60,75],name:"青年連合",short:"青年党",desc:"アフリカ諸国の青年動員型。音楽・集会・地域ネットワークで若者を組織する。",support:1.2,trust:46,union:12,youth:65,elder:15},
 independent:{axes:[50,45,45,90,80],name:"無党派連合",short:"無党派",desc:"労組にも団体にも依存しない。個人寄付とボランティアだけで戦う。",support:1.0,trust:58,union:0,youth:42,elder:28}
};
function newGame(key){
 segments=defaultSegments();
 const p=key==="custom"?customPreset():presets[key];
 const party=($("partyName")?.value||"").trim()||p.name;
 const short=($("partyShort")?.value||"").trim()||p.short;
 const leader=($("leaderName")?.value||"").trim()||"党首";
 S={key,party,short,leader,axes:p.axes||[50,50,50,50,50],year:2026,month:12,ap:2,support:p.support,trust:p.trust,members:2400,funds:3000,branches:3,attention:20,
 lower:0,lowerSMD:0,lowerPR:0,upper:0,local:0,governors:0,mayors:0,localPower:10,candidates:10,female:32,avgAge:48,incumbent:12,election:{district:"single",ballot:"single",allocation:"dhondt",linkage:"parallel",unifiedList:false,districtCount:289,magnitude:1,prRatio:176/465},quota:465,upperQuota:248,upperElection:{districtSeats:74,prSeats:50,goku:true,specialFrame:true,allocation:"dhondt"},upperElections:0,bill:null,systemStance:"multi",history:[p.support],rivals:[
 {name:"自由民主党",stance:"two",axes:[65, 70, 35, 45, 40],support:28.5,seats:196},{name:"立憲民主党",stance:"two",axes:[35, 30, 45, 40, 35],support:11.5,seats:148},{name:"日本維新の会",stance:"two",axes:[75, 55, 45, 65, 60],support:8.5,seats:38},
 {name:"国民民主党",stance:"multi",axes:[50, 45, 40, 35, 55],support:7.5,seats:28},{name:"公明党",stance:"multi",axes:[45, 55, 40, 20, 30],support:4.5,seats:24},{name:"れいわ新選組",stance:"multi",axes:[15, 20, 55, 70, 75],support:3.5,seats:9},
 {name:"日本共産党",stance:"multi",axes:[10, 15, 60, 30, 35],support:3.0,seats:8},{name:"参政党",stance:"multi",axes:[45, 85, 80, 70, 80],support:3.2,seats:3},{name:"日本保守党",stance:"multi",axes:[60, 90, 85, 75, 70],support:1.8,seats:3},{name:"チームみらい",stance:"multi",axes:[60, 35, 45, 90, 85],support:1.2,seats:1},{name:"無所属・その他",stance:"multi",axes:[50, 50, 50, 50, 50],support:1.5,seats:7}
],union:p.union,youth:p.youth,elder:p.elder,policy:0,transparency:false,dpp:0,flags:{},log:"結党宣言を行った。政権を目指して、組織と支持を広げていく。",over:false};
 render();
}
function customPreset(){
 const v=id=>Number($(id)?.value||50);
 const econ=v("axisEcon"),soc=v("axisSoc"),org=v("axisOrg"),media=v("axisMedia");
 return {name:"新党",short:"新党",axes:[econ,soc,v("axisDip"),org,media],support:0.7+media/90,trust:42+Math.abs(50-econ)/4,union:clamp(80-org,0,80),youth:clamp(20+media*.45+(100-soc)*.15,0,90),elder:clamp(15+soc*.4,0,85)};
}
function dateStr(){return `${S.year}年${S.month}月`}
function nextElection(){
 const ev=[["補欠選挙",2027,3],["統一地方選",2027,4],["参院選",2028,7],["衆院選（任期満了）",2029,10]];
 for(const e of ev){const m=(e[1]-S.year)*12+(e[2]-S.month);if(m>=0)return `${e[0]}まで${m}か月`}
 return "政権交渉";
}
function supportGraph(){
 const h=S.history||[S.support]; const max=Math.max(5,...h)*1.15; const w=640,hh=150;
 const pts=h.map((v,i)=>`${(i/Math.max(1,h.length-1))*w},${hh-(v/max)*hh}`).join(" ");
 return `<svg viewBox="0 0 ${w} ${hh}" style="width:100%;height:150px;background:var(--bg2);border-radius:12px"><polyline fill="none" stroke="#1450a0" stroke-width="4" points="${pts}"/>${h.map((v,i)=>`<circle cx="${(i/Math.max(1,h.length-1))*w}" cy="${hh-(v/max)*hh}" r="4" fill="#1450a0"/>`).join("")}<text x="10" y="22" fill="#64748b" font-size="16">最大 ${max.toFixed(1)}%</text><text x="10" y="${hh-10}" fill="#64748b" font-size="16">現在 ${S.support.toFixed(1)}%</text></svg>`;
}
function seatChart(){
 const colors=["#1450a0","#c0392b","#2874a6","#e67e22","#b7950b","#8e44ad","#d6336c","#14804a","#ca6f1e","#34495e","#16a085"];
 let rows=[{name:S.short,seats:S.lower,me:true,axes:S.axes},...S.rivals].filter(r=>r.seats>0);
 rows.sort((a,b)=>b.seats-a.seats);
 const total=S.quota;
 const partyAt=n=>{let a=0;for(let i=0;i<rows.length;i++){a+=rows[i].seats;if(n<a)return i;}return rows.length-1;};
 let pos=[];
 for(let row=0;row<10;row++){const n=24+row*5;const rad=70+row*22;
  for(let i=0;i<n;i++){const ang=Math.PI-(i/(n-1))*Math.PI;pos.push({ang,x:320+Math.cos(ang)*rad,y:285-Math.sin(ang)*rad});}}
 pos=pos.slice(0,total).sort((a,b)=>b.ang-a.ang);
 const dots=pos.map((pt,idx)=>{const pi=partyAt(idx);return `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="5" fill="${rows[pi].me?"#8db1e8":colors[(pi+1)%colors.length]}"><title>${rows[pi].name}</title></circle>`;});
 return `<svg viewBox="0 0 640 300" style="width:100%;height:auto;background:var(--bg2);border-radius:12px">${dots.join("")}<line x1="320" y1="8" x2="320" y2="285" stroke="#efe9dc" stroke-width="2" stroke-dasharray="5 5" opacity=".65"/><text x="320" y="278" text-anchor="middle" font-size="20" font-weight="800" fill="#efe9dc">衆院 ${S.lower} / ${S.quota}</text><text x="320" y="298" text-anchor="middle" font-size="14" fill="#c9c0ab">過半数 ${Math.floor(S.quota/2)+1}</text></svg>
 <div style="display:flex;flex-wrap:wrap;gap:7px 13px;margin-top:10px;font-size:14px">${rows.map((r,i)=>`<span style="${r.me?"font-weight:800;color:var(--blue)":""}"><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${r.me?"#1450a0":colors[(i+1)%colors.length]};margin-right:5px"></i>${r.name} ${r.seats}</span>`).join("")}</div>`;
}
const vecDist=(a,b)=>Math.sqrt(a.reduce((s,v,i)=>s+(v-b[i])**2,0));
function rivalStance(r){const score=(r.axes[3]+r.axes[4])/2+(r.seats<40?12:-8);return score>=52?"multi":"two";}
function partyDistance(r){return Math.round(vecDist(S.axes,r.axes||[50,50,50,50,50])/2.2);}
function defaultSegments(){return [
 {name:"18〜29歳",v:[35,25,45,85,90],w:.14,turnout:.42,volatility:1.5,trait:"SNSで動きやすく、投票率は低め"},
 {name:"30〜44歳",v:[35,35,42,70,75],w:.20,turnout:.55,volatility:1.1,trait:"子育てと家計に敏感"},
 {name:"45〜59歳",v:[45,50,42,50,50],w:.24,turnout:.65,volatility:.8,trait:"賃金と雇用を重視"},
 {name:"60〜74歳",v:[50,65,48,35,32],w:.24,turnout:.75,volatility:.6,trait:"年金・医療と安定を重視"},
 {name:"75歳以上",v:[42,72,50,25,18],w:.18,turnout:.68,volatility:.45,trait:"地域と対面の信頼が効く"}
];}
let segments=defaultSegments();
function segmentFit(){return segments.reduce((a,seg)=>a+seg.w*seg.turnout*Math.max(0,1-vecDist(S.axes,seg.v)/130),0)/segments.reduce((a,seg)=>a+seg.w*seg.turnout,0);}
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
function memberCards(){return members.map(m=>`<div class="person"><div class="avatar">${m.name[0]}</div><div><b style="font-size:20px">${m.name}</b><span class="tag">${S.short}</span><span class="tag ${m.house==="衆院"?"blue":""}">${m.house}</span><div class="mut" style="margin-top:6px">${m.desc}</div><div class="chips"><span class="chip">実務<b>${m.work}</b></span><span class="chip">人気<b>${m.pop}</b></span><span class="chip">答弁<b>${m.debate}</b></span><span class="chip">リスク<b>${m.risk}</b></span><span class="chip">年齢<b>${m.age}歳</b></span><span class="chip">当選<b>${m.wins}回</b></span><span class="chip">専門<b>${m.field}</b></span></div></div></div>`).join("");}
function distanceList(){return [...S.rivals].map(r=>({...r,d:partyDistance(r),fav:favorability(r),aff:affinityBonus(r)})).sort((a,b)=>a.d-b.d).map(r=>`<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid #eef2f7"><span>${r.name}${r.aff>=8?' <small style="color:var(--good)">支持層が近い</small>':r.aff<=-8?' <small style="color:var(--bad)">支持層が反発しやすい</small>':''}</span><span>距離 ${r.d}　支持層の好感度 ${r.fav}</span></div>`).join("");}
function stats(){
 const items=[["支持率",S.support.toFixed(1)+"%"],["党員・サポーター",S.members.toLocaleString()+"人"],["資金",S.funds.toLocaleString()+"万円"],["地域支部",S.branches+"都府県"],
 ["衆院",S.lower+"議席"],["参院",S.upper+"議席"],["地方議員",S.local+"人"],["信頼度",Math.round(S.trust)]];
 return `<div class="card"><b>${dateStr()}</b>　<span class="mut">${nextElection()}／今月の行動 ${S.ap}回</span>
 <div class="stats" style="margin-top:12px">${items.map(i=>`<div class="stat"><span>${i[0]}</span><b>${i[1]}</b></div>`).join("")}</div>
 <details style="margin-top:12px"><summary class="mut">支持層の内訳</summary><div style="margin-top:10px" class="mut">労組との関係</div><div style="text-align:right;font-weight:700;color:var(--navy)">${Math.round(S.union)}</div>
 <div style="margin-top:8px" class="mut">若年・子育て層</div><div style="text-align:right;font-weight:700;color:var(--navy)">${Math.round(S.youth)}</div>
 <div style="margin-top:8px" class="mut">高齢層</div><div style="text-align:right;font-weight:700;color:var(--navy)">${Math.round(S.elder)}</div>
 <div style="margin-top:12px"><b>年代ごとの近さ</b>${segments.map(seg=>`<div style="display:flex;justify-content:space-between;padding:5px 0"><span>${seg.name}<br><small class="mut">${seg.trait}</small></span><span>${Math.round(Math.max(0,1-vecDist(S.axes,seg.v)/130)*100)}</span></div>`).join("")}</div></details> <div style="margin-top:16px"><b>政党の姿</b><div class="mut" style="margin:4px 0 6px">自分では直接決められない、結果で決まる数値です。</div>${[["候補者数",S.candidates+"人"],["選挙区・比例の議員比率",S.lower>0?`選挙区 ${S.lowerSMD} : 比例 ${S.lowerPR}`:"まだ議席なし"],["女性議員比率",Math.round(S.female)+"%"],["議員平均年齢",S.avgAge.toFixed(1)+"歳"],["現職比率",Math.round(S.incumbent)+"%"]].map(i=>`<div style="display:flex;justify-content:space-between;padding:5px 0"><span>${i[0]}</span><span>${i[1]}</span></div>`).join("")}</div>
<div style="margin-top:12px"><b>選挙制度</b><div class="mut">定数${S.quota}／比例${Math.round(S.election.prRatio*100)}%／選挙区=${{single:"小選挙区",multi:"中選挙区",nationwide:"全国一区"}[S.election.district]}／投票=${{single:"単記",runoff:"決選投票"}[S.election.ballot]}／配分=${{dhondt:"ドント式",sainte:"修正サンラグ"}[S.election.allocation]}／つなぎ方=${{parallel:"並立制",renyo:"連用制",heiyo:"並用制"}[S.election.linkage]}／統一名簿=${S.election.unifiedList?"可":"不可"}</div></div><h3 style="margin-top:16px">支持率の推移</h3>${supportGraph()}
 <h3 style="margin-top:18px">政党支持率</h3><div class="mut" style="margin-bottom:6px">議席は選挙のときだけ動きます。支持率は毎月動きます。</div>${[{name:S.short,support:S.support,seats:S.lower,me:true},...S.rivals].sort((a,b)=>b.support-a.support).map(r=>`<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #eef2f7;${r.me?"font-weight:800;color:var(--blue)":""}"><span>${r.name}</span><span>${r.support.toFixed(1)}%</span></div>`).join("")}</div>`;
}
const actions=[
 {id:"speech",name:"街頭演説",desc:"注目度と支持率を上げる。",cost:80,run(){S.attention+=8;S.support+=rnd(.05,.18);S.members+=Math.round(rnd(80,260));return "駅前で演説した。くらしの不安をなくす訴えに、足を止める人が増えた。"}},
 {id:"union",name:"労組回り",desc:"民間労組の現役世代と関係を作る。",cost:50,run(){S.union+=7;S.members+=Math.round(rnd(60,180));return "民間労組を回った。働く人の声を聞く姿勢が評価された。"}},
 {id:"policy",name:"看板政策を発表",desc:"自分の看板政策を打ち出す。",cost:120,run(){S.policy++;S.youth+=8;S.support+=rnd(.1,.25);S.elder-=2;return "看板政策を発表した。関心が高まったが、財源や実現可能性への疑問も出た。"}},
 {id:"fund",name:"個人寄付を募る",desc:"ネットで小口寄付を集める。",cost:0,run(){const g=Math.round((S.support*260+S.trust*8)*rnd(.7,1.3));S.funds+=g;return `個人寄付サイトで${g.toLocaleString()}万円が集まった。`}},
 {id:"branch",name:"地域支部を作る",desc:"労組現役世代を中心に組織を広げる。",cost:300,run(){S.branches=clamp(S.branches+Math.round(rnd(1,3)),0,47);S.members+=Math.round(rnd(200,500));return "地域支部を増やした。地方選と国政選の足場が広がった。"}},
 {id:"transparency",name:"政治資金を丸見えにする",desc:"寄付と支出を公開し、不信感を排除する。",cost:150,run(){S.transparency=true;S.trust+=10;S.attention+=5;return "政治資金の公開を進めた。透明性が信頼につながった。"}},
 {id:"candidates",name:"候補者を増やす",desc:"小選挙区に立てる候補者を増やす。擁立が少ないと議席は伸びない。",cost:400,run(){const n=Math.round(rnd(8,20));S.candidates=clamp(S.candidates+n,0,289);return `候補者を${n}人増やし、合計${S.candidates}人になった。`}},
 {id:"recruit",name:"候補者をネット公募",desc:"国政候補を募集し、落ちた人にもフォローを入れる。",cost:200,run(){S.attention+=6;S.members+=Math.round(rnd(150,420));S.trust+=3;return "候補者公募を行った。応募者への連絡と地域活動への案内も行った。"}},
 {id:"sns",name:"SNSで直接訴える",desc:"既存メディアを通さず、動画とライブ配信で支持を広げる。",cost:60,run(){S.attention+=12;S.youth+=5;S.support+=rnd(.08,.28);S.trust+=rnd(-2,2);return "SNSで直接訴えた。既存政党に飽きた無党派層に届いた。"}},
 {id:"tour",name:"全国行脚",desc:"地方を回り、集会と対話で地域の信頼を作る。ティサ型の戦い方。",cost:250,run(){S.branches=clamp(S.branches+1,0,47);S.elder+=4;S.support+=rnd(.08,.2);S.members+=Math.round(rnd(200,520));return "全国行脚を行った。地方の集会で、直接話を聞く姿勢が評価された。"}},
 {id:"rally",name:"大規模集会",desc:"青年・地域ネットワークを動員し、勢いを見せる。",cost:350,run(){S.attention+=15;S.youth+=7;S.support+=rnd(.1,.3);S.trust+=rnd(-3,1);return "大規模集会を開いた。音楽と演説で青年層が集まり、勢いが報じられた。"}},
 {id:"sovereignty",name:"主権と移民を訴える",desc:"既存政党への怒りを票に変える。支持は伸びるが反発も強い。",cost:80,run(){S.support+=rnd(.12,.35);S.elder+=5;S.trust-=4;S.youth-=2;return "主権と移民政策を訴えた。既存政党への不満層が動き、同時に批判も強まった。"}},
 {id:"reformPR",name:"比例代表中心の改革を訴える",desc:"小政党の票が議席に反映されやすくなる。既存の大政党は反発する。",cost:150,run(){startBill("pr");S.trust+=3;S.support+=rnd(.05,.18);return "比例代表中心の選挙制度改革を訴えた。小政党の票を死票にしない主張が広がった。"}},
 {id:"reformMid",name:"中選挙区制への改革を訴える",desc:"1選挙区から複数当選する。地域の多様な声が残りやすい。",cost:150,run(){startBill("mid");S.trust+=2;S.support+=rnd(.03,.14);return "中選挙区制への改革を訴えた。地域ごとの競争が強まる見通しになった。"}},
 {id:"reformRunoff",name:"連用制を訴える",desc:"小選挙区の得票を比例にも活かす。日本で検討されてきた制度。",cost:150,run(){startBill("renyo");S.trust+=2;S.support+=rnd(.03,.14);return "連用制を訴えた。小選挙区で敗れても、得票が比例議席につながる形になった。"}},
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
 {id:"upperGoku",name:"参院の合区を解消する法案を出す",desc:"合区をやめ、各県から選出する。",cost:150,run(){startBill("upperGoku");return "参院の合区を解消する法案を出した。";}},
 {id:"upperFrame",name:"参院の特定枠を廃止する法案を出す",desc:"比例名簿の優先当選枠をなくす。",cost:150,run(){startBill("upperFrame");return "参院の特定枠を廃止する法案を出した。";}},
 {id:"upperPRUp",name:"参院の比例を増やす法案を出す",desc:"参院の比例枠を増やし、選挙区枠を減らす。",cost:150,run(){startBill("upperPRUp");return "参院の比例を増やす法案を出した。";}},
 {id:"upperQuotaDown",name:"参院の定数を減らす法案を出す",desc:"参院定数を減らす。",cost:150,run(){startBill("upperQuotaDown");return "参院の定数を減らす法案を出した。";}},
 {id:"upperPRonly",name:"参院を全国比例のみにする法案を出す",desc:"選挙区を廃止し、全議席を比例にする。",cost:200,run(){startBill("upperPRonly");return "参院を全国比例のみにする法案を出した。";}},
 {id:"upperPref",name:"参院を都道府県代表制にする法案を出す",desc:"各都道府県から同数を選出する。",cost:200,run(){startBill("upperPref");return "参院を都道府県代表制にする法案を出した。";}},
 {id:"upperBlock",name:"参院をブロック制にする法案を出す",desc:"地域ブロックごとに選出する。",cost:200,run(){startBill("upperBlock");return "参院をブロック制にする法案を出した。";}},
 {id:"upperSTV",name:"参院を単記移譲式にする法案を出す",desc:"順位を付けて投票し、票を移譲する。オーストラリア型。",cost:200,run(){startBill("upperSTV");return "参院を単記移譲式にする法案を出した。";}},
 {id:"localElection",name:"地方選挙に候補者を立てる",desc:"首長と地方議会に候補者を立て、地方基盤を作る。",cost:250,run(){const g=Math.random()<.25?1:0;const m=Math.round(rnd(0,4));const l=Math.round(rnd(3,18));S.governors+=g;S.mayors+=m;S.local+=l;S.localPower=clamp(S.localPower+g*4+m+l*.15,0,100);return `地方選挙で知事${g}人、市町村長${m}人、地方議員${l}人が当選した。`;}},
 {id:"upperIndirect",name:"参院を間接選挙にする法案を出す",desc:"地方議員などが選出する。地方基盤が強いほど有利。",cost:200,run(){startBill("upperIndirect");return "参院を間接選挙にする法案を出した。";}},
 {id:"upperStateGov",name:"参院を自治体政府代表制にする法案を出す",desc:"知事などが代表を送る。知事が多いほど有利。",cost:200,run(){startBill("upperStateGov");return "参院を自治体政府代表制にする法案を出した。";}},
 {id:"upperAppointed",name:"参院を任命制にする法案を出す",desc:"専門家などを任命する。政権に近いほど有利だが、信頼度は下がりやすい。",cost:200,run(){startBill("upperAppointed");return "参院を任命制にする法案を出した。";}},
 {id:"dpp",name:"他党と協議",desc:"支持層の好感度が高い政党と、選挙協力や票割りを話し合う。",cost:40,run(){const r=bestPartner();const fav=favorability(r);S.dpp++;S.union+=3;shiftFavorability(r,6);for(const o of S.rivals)if(o!==r&&partyDistance(o)>55)shiftFavorability(o,-1);
  if(fav>=60){S.trust+=2;S.support+=rnd(.03,.1);return `${r.name}と協議した。支持層の好感度${fav}で、党幹部も協力に前向きだった。票割りの話が進んだ。`;}
  if(fav>=45)return `${r.name}と協議した。支持層の好感度${fav}で、政策ごとの協力なら可能という感触だった。`;
  S.trust-=1;return `${r.name}と協議したが、支持層の好感度${fav}と低く、協力は難しかった。まず信頼と支持層への訴えが必要だ。`;}}
];
function actionGroups(){
 const groups=[["組織と支持",a=>!/改革|法案|定数|比例|選挙区|統一名簿|サンラグ|合区|並立|並用|連用|決選|中選挙区/.test(a.name)],["選挙制度・定数の法案",a=>/改革|法案|定数|比例|選挙区|統一名簿|サンラグ|合区|並立|並用|連用|決選|中選挙区/.test(a.name)]];
 return groups.map(([title,test],gi)=>`<details class="card" ${gi===0?"open":""}><summary>${title}</summary><div class="grid" style="margin-top:10px">${actions.map((a,i)=>test(a)?`<button class="act" ${S.ap<=0||S.funds<a.cost?"disabled":""} onclick="doAction(${i})"><b>${a.name}</b><small>${a.desc}<br>費用 ${a.cost}万円</small></button>`:"").join("")}</div></details>`).join("");
}
function render(){
 if(!S){
  $("app").innerHTML=`<div class="card"><h2>政党を作る</h2>
  <label>政党名<input id="partyName" placeholder="例：民主社会党"></label>
  <label>略称<input id="partyShort" placeholder="例：民社党"></label>
  <label>党首名<input id="leaderName" placeholder="例：ちぇっく"></label>
  <h3>路線</h3>
  <div class="axis"><span><b>経済</b><br>暮らしを守る再分配</span><input type="range" id="axisEcon" min="0" max="100" step="12.5" value="50"><span>成長と市場</span></div>
  <div class="axis"><span><b>社会</b><br>多様性と変化</span><input type="range" id="axisSoc" min="0" max="100" step="12.5" value="50"><span>伝統と秩序</span></div>
  <div class="axis"><span><b>外交・安全保障</b><br>同盟と国際協調</span><input type="range" id="axisDip" min="0" max="100" step="12.5" value="50"><span>主権と自主防衛</span></div>
  <div class="axis"><span><b>組織</b><br>労組・団体</span><input type="range" id="axisOrg" min="0" max="100" step="12.5" value="50"><span>個人・ネット</span></div>
  <div class="axis"><span><b>戦略</b><br>地域を回る</span><input type="range" id="axisMedia" min="0" max="100" step="12.5" value="50"><span>SNSと集会</span></div>
  <p><button class="primary" onclick="newGame('custom')">この政党で始める</button></p></div>
  <details class="card"><summary><b>型から始める</b></summary><div class="grid" style="margin-top:12px">${Object.entries(presets).map(([k,p])=>`<button class="act" onclick="newGame('${k}')"><b>${p.name}</b><small>${p.desc}</small></button>`).join("")}</div></details>`;
  return;
 }
 $("title").textContent=S.short+"シミュレーション";
 $("hud").innerHTML=`<div class="hud"><span><b>${dateStr()}</b></span><span>支持率 ${S.support.toFixed(1)}%</span><span>衆院 ${S.lower}</span><span>参院 ${S.upper}</span><span>資金 ${S.funds.toLocaleString()}万円</span><span>${nextElection()}</span></div>`;
 if(S.over){$("app").innerHTML=stats()+`<div class="card"><div class="log">${S.log}</div><p><button class="primary" onclick="S=null;render()">最初から遊ぶ</button></p></div>`;return;}
 $("app").innerHTML=`<div class="card news"><div class="kicker">${dateStr()}　${nextElection()}</div><div class="log" style="font-size:17px;margin-top:6px">${S.log}</div><div class="mut" style="margin-top:8px">今月あと${S.ap}回行動できます。行動を選ぶか、翌月へ進んでください。</div></div>
 ${actionGroups()}
 <p><button class="primary" onclick="nextMonth()">翌月へ進む</button></p>
 <details class="card"><summary>状況</summary>${stats()}</details>
 <details class="card"><summary>国会と政党</summary><h3 style="margin-top:12px">国会の勢力図</h3>${seatChart()}<h3 style="margin-top:18px">政党間の距離</h3><div class="mut">距離が近いほど、票を取り合いやすく、協力もしやすい。</div>${distanceList()}</details>`;
}
function showTab(t){for(const id of ["tabMain","tabStats","tabParties"])$(id).style.display="none";$("tab"+t[0].toUpperCase()+t.slice(1)).style.display="block";window.scrollTo({top:0,behavior:"smooth"});}
const billVectors={pr:[35,40,50,70,60],mid:[45,50,50,45,40],renyo:[40,45,50,60,55],runoff:[55,55,50,45,45],heiyo:[40,45,50,65,60],sainte:[35,40,50,70,60],unified:[40,45,50,65,60],goku:[45,60,55,35,30],nationwide:[45,40,45,80,80],parallel:[55,55,45,40,40],quotaUp:[40,45,50,55,50],quotaDown:[65,55,50,60,60],quotaPop:[55,50,50,55,55],quotaDownSMD:[40,45,50,65,60],quotaDownPR:[65,60,50,40,40],quotaDown10:[75,55,55,70,70],abolishSMD:[35,40,50,75,65],abolishPR:[65,65,50,35,35],restoreParallel:[55,55,45,40,40],restoreRenyo:[40,45,50,60,55],restoreHeiyo:[40,45,50,65,60],prRatioUp:[35,40,50,70,60],prRatioDown:[65,60,50,40,40]};
function billAlignment(r,kind){const v=billVectors[kind]||[50,50,50,50,50];return clamp(1-vecDist(r.axes,v)/130,0,1);}
function startBill(kind){const names={pr:"比例代表中心",mid:"中選挙区制",renyo:"連用制",runoff:"決選投票制",heiyo:"比例代表並用制",sainte:"修正サンラグ方式",unified:"比例統一名簿",goku:"参院合区解消",nationwide:"衆院比例全国一区化",parallel:"小選挙区比例代表並立制",quotaUp:"議員定数増",quotaDown:"議員定数減",quotaPop:"人口比の定数見直し",quotaDownSMD:"選挙区定数減",quotaDownPR:"比例定数減",abolishSMD:"選挙区廃止",abolishPR:"比例代表廃止",restoreParallel:"並立制で復活",restoreRenyo:"連用制で復活",restoreHeiyo:"並用制で復活",prRatioUp:"比例割合増",prRatioDown:"比例割合減",quotaDown10:"議員定数1割減",upperGoku:"参院合区解消",upperFrame:"参院特定枠廃止",upperPRUp:"参院比例増",upperQuotaDown:"参院定数減",upperPRonly:"参院全国比例のみ",upperPref:"参院都道府県代表制",upperBlock:"参院ブロック制",upperSTV:"参院単記移譲式",upperIndirect:"参院間接選挙",upperStateGov:"参院自治体政府代表制",upperAppointed:"参院任命制"};
 const sorted=[...S.rivals].sort((a,b)=>b.seats-a.seats);const top2=sorted.slice(0,2).reduce((a,r)=>a+r.seats,0);const twoParty=top2/S.quota;
 const opp=S.rivals.reduce((a,r)=>{
  const multiFav=["pr","mid","renyo","sainte","unified","nationwide","heiyo"];
  const rivalMulti=rivalStance(r)==="multi"; const systemFit=rivalMulti===multiFav.includes(kind);
  const base=(partyDistance(r)>45?r.seats*.7:r.seats*.25)*(1-clamp((favorability(r)-50)/180,-.3,.35))*(systemFit?.75:1.25)*(1.35-billAlignment(r,kind)*.7)*(kind==="quotaDownPR"?(rivalStance(r)==="multi"?1.5:.8):kind==="quotaDownSMD"?(rivalStance(r)==="two"?1.5:.8):kind==="quotaPop"?.9:kind==="quotaDown10"?1.6:1);
  const rivalTerm=(twoParty>.55&&sorted.indexOf(r)<2?r.seats*.45:0);
  return a+base+rivalTerm;},0);
 S.bill={kind,name:names[kind]||kind,progress:15,opposition:Math.round(opp)};}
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
function applyUpperBill(kind){
 if(kind==="upperGoku")S.upperElection.goku=false;
 else if(kind==="upperFrame")S.upperElection.specialFrame=false;
 else if(kind==="upperPRUp"){S.upperElection.prSeats+=10;S.upperElection.districtSeats-=10;}
 else if(kind==="upperQuotaDown"){S.upperQuota-=12;S.upperElection.districtSeats-=6;S.upperElection.prSeats-=6;}
 else if(kind==="upperPRonly"){S.upperElection.prSeats=124;S.upperElection.districtSeats=0;}
 else if(kind==="upperPref"){S.upperElection.districtSeats=124;S.upperElection.prSeats=0;S.upperElection.goku=false;}
 else if(kind==="upperBlock"){S.upperElection.districtSeats=74;S.upperElection.prSeats=50;S.upperElection.goku=false;}
 else if(["upperSTV","upperIndirect","upperStateGov","upperAppointed"].includes(kind)){S.upperElection.system=kind;}
}
function advanceBill(){
 if(!S.bill)return null; const b=S.bill;
 const power=S.lower+S.upper*1.5+S.support*4+S.trust*.6+S.dpp*18;
 b.progress+=clamp((power-b.opposition*.55)/8+rnd(-4,7),-8,22);
 if(b.progress>=100){for(const r of S.rivals)shiftFavorability(r,favorability(r)>=55?3:-3);if(b.kind==="quotaUp")S.quota=clamp(S.quota+Math.round(rnd(5,15)),300,600);else if(b.kind==="quotaDown")S.quota=clamp(S.quota-Math.round(rnd(5,15)),300,600);else if(b.kind==="quotaDown10")S.quota=clamp(Math.round(S.quota*.9),300,600);else if(b.kind==="quotaPop")S.quota=clamp(Math.round(S.quota*.96),300,600);else if(b.kind==="quotaDownSMD"){S.election.districtCount=Math.max(47,S.election.districtCount-Math.round(rnd(5,12)));S.quota=clamp(S.quota-Math.round(rnd(5,12)),300,600);}else if(b.kind==="quotaDownPR")S.quota=clamp(S.quota-Math.round(rnd(5,12)),300,600);else if(b.kind.startsWith("upper"))applyUpperBill(b.kind);else applyElectionBill(b.kind);S.bill=null;S.trust+=5;return `法案「${b.name}」が成立した。反発を押し切って、選挙制度が変わる。`;}
 if(b.progress<=0){const ruling=[...S.rivals].sort((a,b)=>b.seats-a.seats)[0];for(const r of S.rivals)shiftFavorability(r,r===ruling?-4:favorability(r)>=55?3:-1);S.bill=null;S.trust-=4;return `法案「${b.name}」は廃案になった。反発が強く、押し切れなかった。`;}
 return `法案「${b.name}」は審議中。進み具合${Math.round(b.progress)}%。反発する勢力は約${b.opposition}議席分。`;
}
function doAction(i){const a=actions[i];if(S.ap<=0||S.funds<a.cost)return;S.ap--;S.funds-=a.cost;S.log=a.run();render();}
function election(kind){
 let msg="";
 if(kind==="bye"){
  const score=S.support*6+S.union*.25+S.youth*.2+S.attention*.15+rnd(-8,10);
  if(score>42){S.lower+=1;S.lowerSMD+=1;S.support+=1.1;S.members+=3300;msg="補欠選挙で勝利した。初めて国会に議席を得た。";}
  else{S.support+=.35;msg="補欠選挙は敗れたが、善戦が全国に報じられた。";}
 }else if(kind==="local"){
  const won=clamp(Math.round(S.branches*1.1+S.support*2+rnd(-4,6)),0,80);S.local+=won;S.support+=.5;msg=`統一地方選で${won}人が当選した。国政選挙の票読みが見えてきた。`;
 }else if(kind==="upper"){
  const total=S.support+S.rivals.reduce((a,r)=>a+r.support,0);
  const pr=Math.round(S.upperElection.prSeats*(S.support/total));
  const localBonus=S.upperElection.system==="upperIndirect"?S.localPower/500:S.upperElection.system==="upperStateGov"?S.governors/100:S.upperElection.system==="upperAppointed"?(S.lower/465)*.25:S.upperElection.system==="upperSTV"?.06:0;
  if(S.upperElection.system==="upperAppointed")S.trust=clamp(S.trust-3,0,100);
  const dist=Math.round(S.upperElection.districtSeats*clamp((S.support/total)*1.4+(S.branches/47)*.08+localBonus,0,.8)*rnd(.85,1.1));
  const seats=pr+dist;S.upper=Math.round(S.upper/2)+seats;S.upperElections++;S.support+=.6;msg=`参院選で選挙区${dist}議席、比例${pr}議席を得た。半数改選で、参院は合計${S.upper}議席になった。`;
 }else if(kind==="lower"){
  const total=S.support+S.rivals.reduce((a,r)=>a+r.support,0);
  const prTier=Math.round(S.quota*S.election.prRatio);
  const smdTier=S.quota-prTier;
  const prFactor=(S.election.linkage==="renyo"?1.25:S.election.unifiedList?1.18:1)*(S.election.allocation==="sainte"?1.12:1)*(S.election.district==="nationwide"?1.08:1);
  const prSeats=Math.min(prTier,Math.round(prTier*(S.support/total)*prFactor));
  const smdRate=clamp((S.support/total)*1.7+(S.branches/47)*.12+(S.candidates/289)*.18+(S.dpp>=2?.04:0),0,.85);
  const smdSeats=Math.min(S.candidates,smdTier,Math.round(smdTier*(S.election.district==="multi"?clamp(smdRate*1.25,0,.9):S.election.ballot==="runoff"?clamp(smdRate+(S.dpp>=2?.12:-.05),0,.9):smdRate)*rnd(.85,1.1)));
  const seats=prSeats+smdSeats;S.lower=seats;S.lowerSMD=smdSeats;S.lowerPR=prSeats;
  {const rest=Math.max(0,S.quota-seats);const raw=S.rivals.map(r=>r.support*rnd(.85,1.1));const rawSum=raw.reduce((a,v)=>a+v,0)||1;
  S.rivals.forEach((r,i)=>{r.seats=Math.round(rest*raw[i]/rawSum);});
  let diff=rest-S.rivals.reduce((a,r)=>a+r.seats,0);
  const bySize=[...S.rivals].sort((a,b)=>b.seats-a.seats);
  for(let i=0;diff!==0&&bySize.length;i=(i+1)%bySize.length){const r=bySize[i];if(diff>0){r.seats++;diff--;}else if(r.seats>0){r.seats--;diff++;}}}
  S.log=`衆院選の結果は、小選挙区${smdSeats}議席、比例${prSeats}議席、合計${seats}議席だった。`;
  if(seats>=120){S.over=true;msg=`衆院選で${seats}議席を得た。連立交渉の中心となり、政権樹立へ進んだ。${S.short}政権の誕生である。`;}
  else if(seats>=45){S.over=true;msg=`衆院選で${seats}議席を得た。連立の要として政権入りし、政策を実現する立場になった。`;}
  else{S.over=true;msg=`衆院選は${seats}議席にとどまった。政権には届かなかったが、党は国会に残った。`;}
 }
 S.log=msg;S.funds=Math.max(0,S.funds-900);
}
function realignment(){
 if(Math.random()>.035)return;
 const small=S.rivals.filter(r=>r.seats<40&&r.name!=="無所属・その他");
 if(small.length>=2&&Math.random()<.5){
  const a=small[Math.floor(Math.random()*small.length)];let b=small[Math.floor(Math.random()*small.length)];
  if(a!==b){a.support+=b.support*.7;a.seats+=b.seats;S.rivals=S.rivals.filter(r=>r!==b);S.log=`${a.name}と${b.name}が合併した。政界再編が進んでいる。`;return;}
 }
 const names=["新風の会","地域政党連合","生活防衛党","未来選択党","国民会議"];
 const name=names[Math.floor(Math.random()*names.length)];
 if(!S.rivals.some(r=>r.name===name)&&S.rivals.length<14){
  const from=S.upperElections>=3?S.rivals[Math.floor(Math.random()*S.rivals.length)]:S.rivals.filter(r=>r.name!=="自由民主党")[Math.floor(Math.random()*9)];
  const take=Math.min(from.support*.25,rnd(.4,1.4));from.support-=take;
  S.rivals.push({name,stance:"multi",axes:[rnd(20,80),rnd(20,80),rnd(20,80),rnd(40,90),rnd(40,90)],support:take,seats:0});
  S.log=`新党「${name}」が結成された。${from.name}から支持が移っている。`;
 }
}
function nextMonth(){
 S.month++;if(S.month>12){S.month=1;S.year++;}
 S.ap=2;S.attention=clamp(S.attention-3,0,100);
 S.support=clamp(S.support+(segmentFit()-.55)*.25+(S.trust-50)*.002+(S.attention-25)*.002+rnd(-.05,.08),.2,35);
 S.female=clamp(S.female+rnd(-.4,.7),5,60);S.avgAge=clamp(S.avgAge+rnd(-.15,.2),32,68);S.incumbent=clamp(S.incumbent+(S.lower>0?.5:-.2),0,90);
 S.members+=Math.round(S.support*rnd(20,70));S.funds+=Math.round(S.members*.012);
 for(const r of S.rivals){r.support=clamp(r.support+rnd(-.25,.25)-(S.support>5?.03:0),.5,40);}
 if(S.month===1){for(const seg of segments){seg.v[3]=clamp(seg.v[3]+1.2,0,100);seg.v[4]=clamp(seg.v[4]+1.5,0,100);seg.turnout=clamp(seg.turnout+.008,0,.85);} }
 for(const r of S.rivals){r.favDelta=(r.favDelta||0)*.92; if(S.lower>100&&r.seats>100)shiftFavorability(r,-.6);}
 realignment();
 S.history.push(S.support); if(S.history.length>40)S.history.shift();
 const billLog=advanceBill();
 const key=S.year+"-"+S.month;
 if(key==="2027-3")election("bye");
 else if(key==="2027-4")election("local");
 else if(key==="2028-7")election("upper");
 else if(key==="2029-10")election("lower");
 else if(S.year>=2028&&Math.random()<.035)election("lower");
 else S.log=billLog||`${dateStr()}になった。${S.short}は支持率${S.support.toFixed(1)}%で、次の選挙へ向けて組織を固めている。`;
 render();
}
render();
