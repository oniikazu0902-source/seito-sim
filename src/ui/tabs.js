"use strict";
// タブ：党勢（23.10, 23.11, 29.7）、国会・他党（23.3）、国の指標（23.4, 8.5）、選挙（23.13）、選挙制度
(() => {
  const { esc, fmt, money, pct, V, H, col, sn, leverText, seatBadge, enumChips, enumRow, abilityFace, abilityFaceValue, lockIcon, AXES, csel } = UI.c;
  const S = () => UI.c.S;
  const kv = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
  // 衆院の区選出の現職本人か（比例選出や、現職の党の別人には「現」を付けない）
  // 自分の選挙区（当選した区）に立っているときだけ現職本人。国替え先では「現」を付けない
  const isOwnIncumbent = (person, did) => Sim.campaign.isLowerIncumbentIn(person, did) && person.district === did;
  // 候補がその区の現職本人か。他党は現職本人の名前と一致した候補だけ（現職の党の別人に「現」を付けない）
  const isIncumbentCand = (s, c, did) => { const st = s.districtState[did]; if (!st || st.incumbent !== c.party) return false;
    return c.party === "player" ? isOwnIncumbent(Sim.campaign.personById(s, c.personId), did) : !!c.incumbent && c.name === st.name; };
  function line(values, { w = 640, h = 180, color = UI.c.ME, label = "" } = {}) {
    if (!values.length) return "";
    const L = 38, R = 12, T = 12, B = 22, min = Math.min(0, ...values), max = Math.max(...values, min + 1) * 1.1;
    const X = i => L + i / Math.max(1, values.length - 1) * (w - L - R), Y = v => h - B - (v - min) / (max - min) * (h - B - T);
    const grid = [0, .5, 1].map(t => { const v = min + (max - min) * t; return `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${L - 5}" y="${Y(v) + 4}" text-anchor="end" font-size="11" class="axis-t">${v.toFixed(Math.abs(max) < 10 ? 1 : 0)}</text>`; }).join("");
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${grid}<polyline points="${values.map((v, i) => `${X(i)},${Y(v)}`).join(" ")}" fill="none" stroke="${color}" stroke-width="2.5"/><circle cx="${X(values.length - 1)}" cy="${Y(values[values.length - 1])}" r="4" fill="${color}"/></svg>`;
  }
  // 議席の半円図。点の半径まで含めて描画範囲に収める（定数が変わっても上・左右・下が見切れない）
  function hemicycle(parties, { w = 640, h = 320, anim = false, split = false, dividers = [] } = {}) {
    const total = parties.reduce((a, p) => a + p.seats, 0); if (!total) return "";
    const R = Sim.util.clamp(Math.round(Math.sqrt(total) / 2.2), 3, 12), cx = w / 2, pad = 6;
    // 列ごとの人数は半径の比だけで決まるので、先に数えて点の大きさ（外側の半径に対する比）を求める
    const frac = [...Array(R)].map((_, i) => .4 + .6 * i / Math.max(1, R - 1)), fs = frac.reduce((a, b) => a + b, 0);
    const counts = frac.map(r => Math.round(total * r / fs)); let diff = total - counts.reduce((a, b) => a + b, 0);
    for (let i = R - 1; diff !== 0; i = (i - 1 + R) % R) { const s = Math.sign(diff); counts[i] += s; diff -= s; }
    const dotRatio = Math.min(.6 / Math.max(1, R - 1), Math.PI * .4 / Math.max(1, counts[0])) * .4;
    // 左右は半径+点、上と下は半径+点×2 が範囲に収まる半径にする
    let ro = Math.min((w / 2 - pad) / (1 + dotRatio), (h - pad * 2) / (1 + dotRatio * 2));
    const dot = Math.max(1.8, dotRatio * ro);
    if (dot > dotRatio * ro) ro = Math.max(1, Math.min(ro, w / 2 - pad - dot, h - pad * 2 - dot * 2)); // 点の下限が効くとき
    const cy = h - pad - dot, ri = ro * .4, dr = (ro - ri) / Math.max(1, R - 1);
    const radii = [...Array(R)].map((_, i) => ri + dr * i);
    const pts = []; radii.forEach((r, i) => { const n = counts[i]; for (let k = 0; k < n; k++) { const th = Math.PI - (n === 1 ? .5 : k / (n - 1)) * Math.PI; pts.push({ x: cx + Math.cos(th) * r, y: cy - Math.sin(th) * r, th }); } });
    pts.sort((a, b) => b.th - a.th);
    const owner = []; parties.forEach((p, i) => { for (let k = 0; k < p.seats; k++) owner.push(i); });
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="議席の配置">${pts.map((pt, i) => { const p = parties[owner[i]]; return `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${dot.toFixed(1)}" fill="${p.color}" ${p.hatch ? 'opacity=".55"' : ""} ${anim ? `class="dot-in" style="animation-delay:${(i / pts.length * 1.6).toFixed(2)}s"` : ""}><title>${esc(p.name)}</title></circle>`; }).join("")}${split ? `<line x1="${cx}" x2="${cx}" y1="${cy - ro}" y2="${cy}" class="split-line" stroke-dasharray="4 4"/>` : ""}${dividers.filter(at => at > 0 && at < 1).map(at => { const th = Math.PI * (1 - at), rr = ro + dot * .5; return `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(th) * rr).toFixed(1)}" y2="${(cy - Math.sin(th) * rr).toFixed(1)}" class="bloc-divider"/>`; }).join("")}</svg>`;
  }
  const houseParties = (s, house) => Sim.state.alive(s).map(id => { const p = s.parties[id]; return { id, name: p.name, seats: house === "upper" ? p.upperA + p.upperB : p.lower, color: col(s, id), x: p.axes[0] }; }).filter(p => p.seats > 0).sort((a, b) => a.x - b.x);
  const legend = (list) => `<div class="legend">${[...list].sort((a, b) => b.seats - a.seats).map(p => `<span class="${p.id === "player" ? "me" : ""}"><i style="background:${p.color}"></i>${esc(sn(S(), p.id))} ${p.seats}</span>`).join("")}</div>`;
  // 国会タブだけの並び（23.3）：左に野党、中央に閣外協力、右に連立与党。大きな党ほど境目に寄せる
  function orderDietParties(list, g) {
    const blocOf = p => (g.coalition || []).includes(p.id) ? "ruling" : (g.outside || []).includes(p.id) ? "outside" : "opposition";
    const tagged = list.map(p => ({ ...p, bloc: blocOf(p), hatch: blocOf(p) === "outside" }));
    const asc = (a, b) => a.seats - b.seats || a.x - b.x;
    const opp = tagged.filter(p => p.bloc === "opposition").sort(asc);
    const out = tagged.filter(p => p.bloc === "outside").sort(asc);
    const rul = tagged.filter(p => p.bloc === "ruling").sort((a, b) => (b.id === g.pm) - (a.id === g.pm) || b.seats - a.seats || a.x - b.x);
    return [...opp, ...out, ...rul];
  }
  // 国会タブの半円図と凡例。凡例も図の左から右の並びに合わせ、まとまりごとに議席の多い順にする
  function dietHemicycle(s, house) {
    const list = orderDietParties(houseParties(s, house), s.government);
    const total = list.reduce((a, p) => a + p.seats, 0); if (!total) return "";
    const groups = [["opposition", "野党"], ["outside", "閣外協力"], ["ruling", "与党"]].map(([bloc, label]) => {
      const ps = list.filter(p => p.bloc === bloc).sort((a, b) => b.seats - a.seats || a.x - b.x);
      return { bloc, label, ps, seats: ps.reduce((a, p) => a + p.seats, 0) };
    }).filter(gr => gr.seats > 0);
    const dividers = []; let acc = 0;
    for (const gr of groups.slice(0, -1)) { acc += gr.seats; dividers.push(acc / total); }
    const cap = `<div class="bloc-cap">${groups.map(gr => `<span class="bloc-${gr.bloc}">${gr.label} ${gr.seats}議席</span>`).join("")}</div>`;
    const leg = groups.map(gr => `<div class="legend bloc-legend"><span class="bloc-name">${gr.label}</span>${gr.ps.map(p => `<span class="${p.id === "player" ? "me" : ""}"><i style="background:${p.color}${p.bloc === "outside" ? ";opacity:.55" : ""}"></i>${esc(sn(s, p.id))} ${p.seats}</span>`).join("")}</div>`).join("");
    return hemicycle(list, { dividers }) + cap + leg;
  }

  // 党勢
  function party() {
    const s = S(), P = s.player, me = s.parties.player;
    const hist = s.history.map(h => h.support);
    const M = Sim.supportModel.ensure(s);
    const segs = s.segments.map((g, i) => { const v = M.segSupport[g.name] || 0;
      const fixed = M.fixed[i].player || 0, floating = g.w * Sim.supportModel.SEG_FLOAT[i] * 100 * (M.floating[i].player || 0);
      return `<div class="seg"><span>${g.name}</span><div class="meter me"><i style="width:${Sim.util.clamp(v * 4, 0, 100)}%"></i></div><b>${v.toFixed(1)}%</b><small>${enumChips([`固定層 ${fixed.toFixed(2)}pt`, `浮動層 ${floating.toFixed(2)}pt`, `最近の評価 ${Sim.supportModel.recentOf(me, i).toFixed(2)}`, `公約との距離 ${Math.round(Sim.supportModel.wDist(me.manifesto || P.manifesto, g.v))}`, esc(g.trait)])}</small></div>`; }).join("");
    const AXN = ["経済", "社会", "安全保障", "対外姿勢", "組織"];
    const manifestoRows = AXN.map((n, i) => `${n} 公約${Math.round((me.manifesto || P.manifesto)[i])}／今の路線${Math.round(me.axes[i])}（差${Math.round(me.axes[i] - (me.manifesto || P.manifesto)[i])}）`);
    const flagshipRows = me.flagship.map(fl => { const cur = s.levers[fl.lever].value, start = s.stats.flagshipStart["player:" + fl.lever] ?? cur;
      const prog = Math.abs(fl.target - start) < 1e-9 ? 100 : Sim.util.clamp((cur - start) / (fl.target - start) * 100, 0, 100);
      return `${Data.levers[fl.lever].name} 目標${fl.target}／いま${Math.round(cur * 10) / 10}（達成${Math.round(prog)}%）`; });
    const inc = Sim.partyFinance.monthlyIncome(s), cost = Sim.partyFinance.monthlyCost(s);
    const LIN = { dues: "党費", donations: "個人寄付", governor: "知事のいる県からの寄付", corporate: "企業・団体献金", subsidy: "政党交付金（4・7・10・12月）" }, LOUT = { hq: "本部の運営", branches: "支部", candidates: "候補者の活動", thinkTank: "政策研究所", focus: "重点地域の活動費", interest: "利息" };
    const fin = `<div class="grid2"><dl class="kv">${Object.entries(inc).map(([k, v]) => kv(LIN[k], money(v) + "円")).join("")}${kv("政党交付金（年額の見込み）", money(Sim.partyFinance.subsidyYear(s)) + "円")}</dl><dl class="kv">${Object.entries(cost).map(([k, v]) => kv(LOUT[k], money(v) + "円")).join("")}</dl></div>
      <p class="note">組織の形：${Sim.state.isOpen(s) ? "党員を作らない（サポーター制）。党費はなく、寄付とボランティアで戦う" : "党員制（党費を集める）"}。<button class="btn ghost" data-act="goto" data-id="membership">切り替える</button></p>
      <p class="note">${Sim.state.memberWord(s)}は${fmt(P.members)}人（受け入れ上限の目安${fmt(Sim.state.memberCapacity(s))}人）。上限に近づくほど増えにくく、毎月少しずつ離れる人もいる。信頼${Math.round(P.trust)}・注目${Math.round(P.attention)}も、高いほど伸びにくく、放っておくと戻る。</p>
      ${(t => `<p class="note">支部：${t.name}（${Sim.state.memberWord(s)}${fmt(t.per)}人/支部）。1支部あたり月${Math.round(t.cost * Sim.state.orgK(s, "OPEN_BRANCH_COST"))}万円。</p>${enumRow("支部の段階", Data.TUNING.BRANCH_TIERS.map(x => `${x.upTo === Infinity ? "それ以上" : fmt(x.upTo) + "人まで"} ${x.cost}万円`))}`)(Sim.partyFinance.branchTier(s))}
      ${enumRow("今後12か月の収支見込み", [`収入 ${money((Object.values(inc).reduce((a,b)=>a+b,0) - (inc.subsidy||0)) * 12 + Sim.partyFinance.subsidyYear(s))}円`, `支出 ${money(Object.values(cost).reduce((a,b)=>a+b,0) * 12)}円`, `差し引き ${money((Object.values(inc).reduce((a,b)=>a+b,0) - (inc.subsidy||0)) * 12 + Sim.partyFinance.subsidyYear(s) - Object.values(cost).reduce((a,b)=>a+b,0) * 12)}円`])}
      <p class="note">資金 ${money(P.funds)}円、借入 ${money(P.loan)}円（上限 ${money(Sim.partyFinance.limit(s))}円）。${Sim.partyFinance.grace(s) ? "政党交付金を受け取るまでは返済の猶予中で、利息・自動の返済・信頼の低下はない。" : ""}企業・団体献金は<b>${P.acceptCorporate ? "受けている" : "受けていない"}</b>。政党要件を${Sim.partyFinance.meetsRequirement(s, me) ? "満たしている" : "満たしていない（交付金なし）"}。</p>`;
    const L = P.legislators, heavies = Sim.people.heavies(s);
    const postName = m => m.post ? (m.post.startsWith("cab:") ? Sim.cabinet.POSTS[m.post.slice(4)].name : Sim.people.OFFICERS[m.post]?.name) : "";
    const people = L.length ? `<div class="tscroll"><table class="ptable wide"><thead><tr><th>名前</th><th>院</th><th>当選</th><th>政策</th><th>答弁</th><th>調整</th><th>選挙</th><th>専門</th><th>人気</th><th>忠誠</th><th>役職</th></tr></thead><tbody>${L.map(m => `<tr><td>${esc(m.name)}${seatBadge(m)}${heavies.includes(m) ? `<span class="rel near">実力者</span>` : ""}</td><td>${m.house === "upper" ? `参（${(() => { const nu = Sim.schedule.nextUpper(s, s.t); const cy = Sim.util.ym(nu).y; const cc = Sim.elections.upperCohort({ ...s, t: nu }); return String(m.upperCohort === cc ? cy : cy + 3).slice(2); })()}改選${m.upperDistrict ? `・${esc(m.upperDistrict)}` : ""}）` : `衆${m.district ? `（${esc(m.district)}）` : m.prBlock ? `（${esc(blockName(m.prBlock))}）` : ""}`}</td><td>${m.terms}</td>${["policy", "debate", "coord", "campaign"].map(k => `<td>${abilityFace(m, k)}</td>`).join("")}<td>${esc(m.specialty)}</td><td>${m.popularity}</td><td>${Math.round(m.loyalty)}</td><td>${esc(postName(m))}</td></tr>`).join("")}</tbody></table></div>` : `<p class="note">議員はまだいない。</p>`;
    const loc = me.local;
    const govs = Sim.local.governorEffects(s).prefs.map(x => `${x.pref} ${x.name || ""}`.trim()); // 22.9 知事の名前も出す
    const rank = Sim.state.alive(s).filter(id => !s.parties[id].independent).sort((a, b) => (s.parties[b].pollSupport ?? s.parties[b].support) - (s.parties[a].pollSupport ?? s.parties[a].support));
    const maxS = s.parties[rank[0]].pollSupport ?? s.parties[rank[0]].support;
    const sg = v => `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;
    const f = M.factors || { fixed: me.fixedSupport || 0, floating: me.floatSupport || 0, pts: {}, awareness: 0 };
    const avg3 = hist.length ? hist.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, hist.length) : me.support;
    const flow = M.flows;
    return `<div class="sec"><div class="sec-h"><h2>支持率の推移（真の値）</h2><span class="meta">月ごと</span></div>${line(hist.length ? hist : [me.support], { label: "支持率（真の値）" })}
     <p class="note">支持率は有権者が党を選んだ結果で、支持なしを含めて合計100%。行動は認知度・信頼・組織・最近の評価を動かし、浮動層の選択に表れる。</p>
     ${enumRow("支持率の内訳", [`調査の値 ${(me.pollSupport ?? me.support).toFixed(1)}%`, `真の支持率 ${me.support.toFixed(1)}%`, `3か月の平均（真の値） ${avg3.toFixed(1)}%`, `支持なし（調査） ${(M.pollNone ?? M.none).toFixed(1)}%`, `得票見込み ${(me.voteForecast || 0).toFixed(1)}%`, `固定層 ${f.fixed.toFixed(1)}pt`, `浮動層 ${f.floating.toFixed(1)}pt`, `認知度 ${Math.round(f.awareness)}`])}
     ${enumRow("要素ごとの効き（目安）", [`政策の近さ ${sg(f.pts.policy || 0)}pt`, `公約とぶれ ${sg(f.pts.manifesto || 0)}pt`, `看板政策 ${sg(f.pts.flagship || 0)}pt`, `信頼 ${sg(f.pts.trust || 0)}pt`, `認知度 ${sg(f.pts.awareness || 0)}pt`, `組織の届き方 ${sg(f.pts.org || 0)}pt`, `政権への評価 ${sg(f.pts.gov || 0)}pt`, `最近の評価 ${sg(f.pts.recent || 0)}pt`, `活動の傾向 ${sg(f.pts.style || 0)}pt`, `基礎評価 ${sg(f.pts.calib || 0)}pt`])}
     ${flow ? enumRow("前月からの流れ（真の値）", [`自党 ${sg(flow.player)}pt`, `支持なし ${sg(flow.none)}pt`, `最も増えた党 ${esc(sn(s, flow.gain.id))} ${sg(flow.gain.d)}pt`, `最も減った党 ${esc(sn(s, flow.lose.id))} ${sg(flow.lose.d)}pt`]) : ""}
     ${enumRow("信頼", ["ゆっくり動く評判", "浮動層の選択", "個人寄付", "他党の好感度", `${Sim.state.memberWord(s)}の定着`])}
     ${enumRow("注目", ["速く冷める話題", `認知度 ${Math.round(f.awareness)}`, "浮動層の選択"])}
     ${enumRow("地方組織・基盤", ["地方組織は組織の届き方として浮動層の選択に効く", `基盤の動員は選挙区 +${(Sim.supporters.districtBonus(s) * 100).toFixed(1)}%`, `比例 +${(Sim.supporters.prBonus(s) * 100).toFixed(1)}%`])}
     ${enumRow("言葉の違い", ["信頼：世間と支持者からの党全体の評判", "自党への信用：他党が「自党は約束を守る」と思う度合い（党ごと、約束を破ると下がる）", "協力関係：その党との選挙協力や交渉の積み重ね"])}</div>
     <div class="grid2 sec"><div><div class="sec-h"><h2>政党支持率（調査）</h2></div><div class="rank">${rank.map((id, i) => `<div class="r ${id === "player" ? "me" : ""}"><em>${i + 1}</em><span>${esc(sn(s, id))}</span><div class="meter"><i style="width:${pct(s.parties[id].pollSupport ?? s.parties[id].support, maxS)}%;${id === "player" ? "" : `background:${col(s, id)}`}"></i></div><b>${(s.parties[id].pollSupport ?? s.parties[id].support).toFixed(1)}%</b><small>固定${(s.parties[id].fixedSupport || 0).toFixed(1)}・認知${Math.round(s.parties[id].awareness || 0)}</small></div>`).join("")}</div></div>
      <div><div class="sec-h"><h2>年代ごとの有権者の反応</h2><span class="meta">活動の傾向 ${Math.round(P.style)}（${P.style >= 60 ? "SNS型" : P.style <= 40 ? "地域型" : "中間"}）</span></div>${enumRow("言葉の使い方", ["年代：有権者を分けた5区分", "固定層・浮動層・無関心層：各年代の中の分け方", "基盤：党が関係を作った相手で、年代とは別のもの"])}${segs}
      ${enumRow("公約と今の路線", manifestoRows)}${flagshipRows.length ? enumRow("看板政策の達成", flagshipRows) : ""}
      <div class="sec-h" style="margin-top:14px"><h2>基盤（党が関係を作った相手）</h2><span class="meta">動員力 ${Math.round(Sim.supporters.mobilization(s))}（選挙区+${(Sim.supporters.districtBonus(s) * 100).toFixed(1)}%・比例+${(Sim.supporters.prBonus(s) * 100).toFixed(1)}%）</span></div>${Sim.supporters.held(s).length ? Sim.supporters.held(s).map(b => { const d = Sim.supporters.defOf(b.id); return `<div class="seg"><span>${esc(d.name)}</span><div class="meter me"><i style="width:${Sim.util.clamp(b.value, 0, 100)}%"></i></div><b>${Math.round(b.value)}</b><small>${enumChips([`動員力×${d.mob}`, `公約との距離 ${Math.round(Sim.supportModel.wDist(me.manifesto || P.manifesto, d.v))}`, `近い年代 ${s.segments.filter(g => Sim.supporters.segmentBonus(s, g) > .01).map(g => g.name).join("、") || "なし"}`, esc(d.desc)])}</small></div>`; }).join("") : `<p class="note">基盤はない。行動「新しい基盤へ近づく」で作れる（2つまで）。</p>`}</div></div>
     ${UI.ground.section()}
     <div class="sec"><div class="sec-h"><h2>党の財政</h2><span class="meta">毎月の収入と支出（29.7）</span></div>${fin}</div>
     <div class="sec"><div class="sec-h"><h2>議員と人事</h2><span class="meta">結束 ${Math.round(P.cohesion)}</span></div>
      ${enumRow("党役員", Object.entries(Sim.people.OFFICERS).map(([k, o]) => `<b>${o.name}</b> ${esc(Sim.people.officer(s, k)?.name || "空席")}`))}
      <button class="btn" data-act="goto" data-id="officers">党役員人事 →</button>${enumRow("能力の顔", [`${abilityFaceValue(10)}とても高い`, `${abilityFaceValue(8)}高い`, `${abilityFaceValue(6)}ふつう`, `${abilityFaceValue(4)}低い`, `${abilityFaceValue(2)}とても低い`])}
      ${enumRow("能力の効き先", ["政策：政調会長と閣僚の政策の効き", "答弁：官房長官と閣僚の失言の少なさ", "調整：幹事長・総務会長・国会対策委員長・参院議員会長の党内と交渉", "選挙：候補者本人の得票と選挙対策委員長", "役職に就いていない議員の政策・答弁・調整は、閣僚や党役員に起用したときに効く"])}${people}</div>
     <div class="sec"><div class="sec-h"><h2>地方</h2><span class="meta">地方組織 ${Math.round(loc.localPower)}</span></div>
      <dl class="kv">${kv("県議", fmt(loc.prefAssembly) + "人")}${kv("市町村議", fmt(loc.muniAssembly) + "人")}${kv("推薦した知事", `${loc.governors}人`)}${kv("推薦した市区町村長", Math.round(loc.mayors) + "人")}${kv("次の統一地方選", Sim.util.dateText(Sim.schedule.nextUnified(s, s.t)))}${kv("知事選の日程", Sim.schedule.upcoming(s, 12).filter(e => e.kind === "governor").map(e => `${Sim.util.dateText(e.t)} ${(e.prefs||[]).join("・")}`).join("／") || "12か月以内にない")}</dl>${govs.length ? enumRow("推薦した知事", govs.map(esc)) : ""}
      ${(() => { const g = Sim.local.governorEffects(s);
        if (!g.count) return `<p class="note">知事の効き（22.8）：いまは知事がいない。平均的な県の知事を単独で推薦した場合の効きは次のとおり。大きな県ほど効きが大きく、相乗りは推薦した党の数で割る。</p>${enumRow("知事の効き", ["その県の地盤の下限 15", "衆参の選挙区の得票は地盤の分で×1.30", "育てば地盤25で×1.50", "地方組織 +1.2", "寄付 +30万円/月", "入党 +約20人/月", "候補者の上限 +2人", "統一地方選の擁立上限は県議 +4人", "市町村議 +10人"])}`;
        const rows = g.prefs.map(x => `<tr><td>${esc(x.pref)}</td><td>${esc(x.name || "")}</td><td>${Sim.util.dateText(x.termEnd)}（人気${x.popularity}）</td><td>${x.parties === 1 ? "単独" : `相乗り（${x.parties}党）`}</td><td>${Math.round(x.baseFloor)}→${Math.round(x.baseCap)}</td><td>×${x.voteMult.toFixed(2)}→×${x.voteMultCap.toFixed(2)}</td><td>+${x.localPower.toFixed(1)}</td><td>+${Math.round(x.donations)}万円</td><td>+約${Math.round(x.members)}人</td></tr>`).join("");
        return `${enumRow("知事の効きの合計（22.8）", [`地方組織 +${g.localPower.toFixed(1)}`, `寄付 +${Math.round(g.donations)}万円/月`, `入党 +約${Math.round(g.members)}人/月`, `候補者の上限 +${g.candidateCap}人`, `統一地方選の擁立上限は県議 +${g.localCapPref}人`, `市町村議 +${g.localCapMuni}人`, "知事のいる県を統一地方選の重点にすると県議の当選率も上がる（単独の県で+6pt）"])}
        <div class="tscroll"><table class="ptable wide"><thead><tr><th>知事のいる県</th><th>知事</th><th>任期満了</th><th>推薦の形</th><th>地盤の下限→育つ上限</th><th>その県の選挙区の得票（地盤の分）</th><th>地方組織</th><th>寄付/月</th><th>入党/月</th></tr></thead><tbody>${rows}</tbody></table></div>`; })()}
      <button class="btn" data-act="sheet" data-k="local">地方選挙の画面 →</button>
      ${(() => { const rows = Sim.local.byPrefList(me); return rows.length ? `<details><summary>県ごとの県議・市町村議（${rows.length}都道府県）</summary><div class="tscroll"><table class="ptable wide"><thead><tr><th>都道府県</th><th>県議</th><th>市町村議</th></tr></thead><tbody>${rows.map(x => `<tr><td>${esc(x.pref)}</td><td>${fmt(x.prefAssembly)}</td><td>${fmt(x.muniAssembly)}</td></tr>`).join("")}</tbody></table></div></details>` : `<p class="note">県議・市町村議はまだいない。</p>`; })()}
      <table class="ptable" style="margin-top:10px"><thead><tr><th>党</th><th>県議</th><th>市町村議</th><th>知事</th><th>地方組織</th></tr></thead><tbody>${Sim.state.alive(s).filter(id => s.parties[id].local.prefAssembly + s.parties[id].local.muniAssembly > 0).sort((a, b) => s.parties[b].local.localPower - s.parties[a].local.localPower).map(id => { const l = s.parties[id].local; return `<tr class="${id === "player" ? "me" : ""}"><td>${esc(sn(s, id))}</td><td>${fmt(l.prefAssembly)}</td><td>${fmt(l.muniAssembly)}</td><td>${l.governors}</td><td>${Math.round(l.localPower)}</td></tr>`; }).join("")}</tbody></table></div>
     <div class="sec"><div class="sec-h"><h2>選挙の記録</h2></div>${records()}</div>`;
  }
  function records() {
    const s = S(), list = (s.electionLog || []).map((e, i) => ({ e, i })).filter(x => ["lower", "upper", "local", "bye", "referendum"].includes(x.e.kind)).reverse();
    if (!list.length) return `<p class="note">まだない。これからの選挙から、ここに記録される。</p>`;
    const name = { lower: "衆院選", upper: "参院選", local: "統一地方選", bye: "補欠選挙", referendum: "国民投票" };
    const pname = (e, id) => esc(e.parties?.[id]?.name || sn(s, id));
    const summary = e => {
      if (e.kind === "lower" || e.kind === "upper") {
        const me = e.parties?.player || { smd: 0, pr: 0, votesPr: 0, votesSmd: 0 };
        const usePr = Object.values(e.parties || {}).some(x => x.votesPr > 0);
        const tv = Object.values(e.parties || {}).reduce((a, x) => a + (usePr ? x.votesPr : x.votesSmd), 0) || 1;
        const mv = usePr ? me.votesPr : me.votesSmd;
        const seats = Object.entries(e.parties || {}).map(([id, x]) => [id, (x.smd || 0) + (x.pr || 0)]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${pname(e, id)} <b>${n}</b>`);
        return `自党 <b>${me.smd + me.pr}議席</b>（選挙区${me.smd}・比例${me.pr}）／${usePr ? "比例" : "選挙区"}の得票 ${fmt(mv)}票（${(mv / tv * 100).toFixed(1)}%）${e.dissolveCause ? enumRow("解散の大義", [esc(e.dissolveCause.name)]) : ""}${e.coalitionExit ? enumRow("連立離脱の理由", [esc(e.coalitionExit.name)]) : ""}${enumRow("各党の議席", seats)}`;
      }
      if (e.kind === "bye") {
        const rs = e.results || [{ district: e.district, won: e.won }];
        const mine = (e.districts || []).flatMap(d => d.candidates.filter(c => c.party === "player").map(c => `${esc(d.id)} ${esc(c.name)} ${fmt(c.votes)}票（${(c.votes / (d.valid || 1) * 100).toFixed(1)}%）${c.won ? "・当選" : "・落選"}`));
        const wins = Object.entries(e.parties || {}).filter(([, x]) => x.smd > 0).map(([id, x]) => `${pname(e, id)} <b>${x.smd}</b>`);
        return `${enumRow("選挙区", rs.map(x => esc(x.district || "")))}自党 <b>${e.wins ?? rs.filter(x => x.won).length}/${rs.length}区で当選</b>${mine.length ? enumRow("自党の候補", mine) : ""}${wins.length ? enumRow("当選", wins) : ""}`;
      }
      if (e.kind === "local") return `自党 県議<b>${e.pref}人</b>・市町村議<b>${e.muni}人</b>`;
      return `賛成${Math.round(e.rate * 100)}%`;
    };
    return `<p class="note">新しい順。選ぶと、その選挙の詳しい結果が見られる。候補者ごとの得票は直近4回まで残る。</p><ul class="laws">${list.map(({ e, i }) => `<li><span class="tag">${name[e.kind]}</span><span>${summary(e)} <button class="btn ghost" data-act="result" data-k="${i}">詳しい結果</button></span><span>${Sim.util.dateText(e.t)}</span></li>`).join("")}</ul>`;
  }
  // 国会・他党
  function diet() {
    const s = S(), g = s.government;
    const uq = Sim.state.upperQuota(s), rulingUp = g.coalition.reduce((a, id) => a + s.parties[id].upperA + s.parties[id].upperB, 0);
    const bills = s.bills.filter(b => b.stage !== "waiting").map(b => {
      const house = b.stage === "second" ? (b.firstHouse === "upper" ? "lower" : "upper") : b.stage === "override" ? "lower" : b.firstHouse || "lower";
      const t = Sim.votes.tally(s, { ...b, playerVote: b.playerVote || "abstain" }, house, { dry: true });
      const maj = Math.floor((t.yes + t.no) / 2) + 1;
      return `<div class="card billbox"><h3>${esc(b.name)}</h3>${enumRow("提出", [`${esc(UI.text.ps(s, b.sponsor))}提出`, ...b.cosponsors.map(x => `連名 ${esc(sn(s, x))}`), `${{ committee: "委員会", second: "後議の院", override: "再可決" }[b.stage] || ""}`, `${house === "upper" ? "参院" : "衆院"}の採決 ${Sim.util.dateText(b.voteAt)}`].filter(Boolean))}
       ${b.committee?.[house] ? enumRow("付託先", [`${esc(b.committee[house].name)}`, `委員長 ${esc(b.committee[house].chairName || "")}（${esc(sn(s, b.committee[house].chairParty))}）`, esc(b.committee[house].text)]) : ""}
       ${enumRow("票読み", [`賛成 <b>${t.yes}</b>`, `反対 <b>${t.no}</b>`, `保留 <b>${t.abstain}</b>`, t.passed ? "可決の見込み" : `可決まであと${Math.max(0, maj - t.yes)}`])}
       ${enumRow("保留の党", Object.entries(t.parties).filter(([, x]) => x.att === "abstain").map(([id]) => `<button class="btn ghost" data-act="sheet" data-k="negotiate" data-p="${id}">${esc(sn(s, id))}と交渉 →</button>`))}
       <p>自党：${b.playerVote ? { yes: "賛成", no: "反対", abstain: "棄権" }[b.playerVote] : "未定"} ${["yes", "no", "abstain"].map(v => `<button class="btn" data-act="vote" data-id="${b.id}" data-k="${v}" aria-pressed="${b.playerVote === v}">${{ yes: "賛成", no: "反対", abstain: "棄権" }[v]}</button>`).join(" ")} ${b.sponsor === "player" ? `<button class="btn ghost" data-act="withdraw" data-id="${b.id}">取り下げる</button>` : ""} ${b.continued ? `<span class="tag">継続審査</span>` : Sim.diet.continuationEval(s, b).ok && (b.sponsor === "player" || b.cosponsors.includes("player")) ? `<button class="btn" data-act="billContinue" data-id="${b.id}">継続審査を求める</button>` : ""}</p>
       <p class="note">${Sim.diet.exempt(b) ? "会期末で廃案にならない。" : b.continued ? "継続審査が決まっている。閉会中も委員会で審査し、採決は次の会期に行う。" : `会期の最後は${Sim.util.dateText(b.sessionEnd ?? s.t)}。それまでに採決されなければ、継続審査の手続きがない限り審議未了で廃案になる。`}</p></div>`;
    }).join("") || `<p class="note">審議中の法案はない。</p>`;
    const deals = s.deals.filter(d => d.status === "open").map(d => `<li>${esc(sn(s, d.with))}：${d.weGive ? `自党が「${esc(s.bills.find(b => b.id === d.weGive.billId)?.name || "法案")}」に賛成` : ""}${d.weGive && d.theyGive ? "／" : ""}${d.theyGive ? `相手が「${esc(s.bills.find(b => b.id === d.theyGive.billId)?.name || "法案")}」に賛成` : ""}</li>`).join("");
    const rows = Sim.state.rivals(s).map(id => { const p = s.parties[id]; return { id, p, d: Math.round(Sim.util.vecDist(s.parties.player.axes, p.axes) / 2.2), fav: Sim.state.favorability(s, p), ties: Math.round(s.player.ties[id] || 0) }; }).sort((a, b) => a.d - b.d);
    const axisOpts = AXES.map((a, i) => [i, a.name]);
    const levers = Object.entries(s.levers).map(([k, l]) => `<tr><td>${esc(Data.levers[k].name)}</td><td>${leverText(k, l.value)}</td><td>${leverText(k, s.firstSnapshot.levers[k])}</td><td>${l.salience.toFixed(2)}</td><td>${l.lastChanged !== null ? Sim.util.dateText(l.lastChanged) : "—"}</td></tr>`).join("");
    const cons = s.constitution;
    Sim.committees.ensure(s);
    const committeeSec = house => {
      const list = Sim.committees.summary(s, house);
      const counts = Sim.committees.chairCounts(s, house);
      const rows = list.map(c => {
        const dirs = Object.entries(c.directors || {}).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${esc(sn(s, id))}${n}`).join("　");
        const members = Object.entries(c.members || {}).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${esc(sn(s, id))}${n}`).join("　");
        const ev = Sim.committees.requestEval(s, house, c.id);
        const req = c.chairParty === "player" ? `<span class="tag">自党の委員長</span>` : ev.ok ? `<button class="btn sm" data-act="committeeRequest" data-k="${house}" data-id="${esc(c.id)}">委員長を求める（${ev.accept ? "受けそう" : "断りそう"}）</button>` : `<span class="note">${esc(ev.reason)}</span>`;
        return `<tr><td><b>${esc(c.name)}</b>${c.kind === "special" ? `<span class="tag line">特別</span>` : c.kind === "review" ? `<span class="tag line">審査会</span>` : ""}<br><small class="mut">所管：${esc(c.note)}${c.levers.length ? `（${c.levers.map(l => esc(Data.levers[l].name)).join("・")}）` : ""}</small>${c.bills.length ? `<br><small>審議中：${c.bills.map(esc).join("　")}</small>` : ""}</td>
         <td>${esc(c.chairName || "—")}<br><small>${c.chairParty ? esc(sn(s, c.chairParty)) : ""}</small></td>
         <td>筆頭 ${esc(c.leadName || "—")}（${c.leadParty ? esc(sn(s, c.leadParty)) : "—"}）<br><small class="mut">理事 ${dirs}</small></td>
         <td><small class="mut">委員${c.size}人：${members}</small></td><td>${req}</td></tr>`;
      }).join("");
      const specials = Object.entries(Data.specialCommittees).filter(([k]) => k !== "majorBill" && !list.some(c => c.template === k))
        .map(([k, d]) => { const t = Sim.committees.specialForecast(s, house, k); return `<button class="btn sm" data-act="specialCommittee" data-k="${house}" data-id="${k}">${esc(d.name)}の設置を諮る（賛成${t.yes}・反対${t.no}）</button>`; }).join(" ");
      return `<div class="sec"><div class="sec-h"><h2>${house === "upper" ? "参院" : "衆院"}の委員会</h2><span class="meta">委員長 ${Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([id,n])=>`${esc(sn(s,id))}${n}`).join("　")}</span></div>
       <p class="note">委員数は議席率で配分し、委員長は各派協議で決まる。委員長の党が提出した党に近いと所管法案の審議が1か月短く、遠いと1か月延びる。法案を通す力にはならない。特別委員会は議院の決議で設置し、会期が終われば消える。</p>
       <div class="tscroll"><table class="ptable wide"><thead><tr><th>委員会・所管</th><th>委員長</th><th>理事</th><th>委員の配分</th><th>協議</th></tr></thead><tbody>${rows}</tbody></table></div>
       ${specials ? `<h3>特別委員会の設置（議院の決議）</h3><div class="go-row">${specials}</div>` : ""}</div>`;
    };
    const di = Sim.diet.info(s), extEv = Sim.diet.extendEval(s);
    const sessionSec = `<div class="sec"><div class="sec-h"><h2>国会の会期</h2><span class="meta">${esc(di.name)}${di.extended ? "（延長中）" : ""}・残り${di.remaining}か月</span></div>
      ${enumRow("いまの会期", [`${esc(di.name)}`, `${Sim.util.dateText(di.start)}〜${Sim.util.dateText(di.end)}`, `残り${di.remaining}か月`, di.canSubmit ? "法案の提出と採決ができる" : di.kind === "special" ? "首班指名だけ。法案の提出と採決はできない" : "閉会中。法案の提出と採決はできない"])}
      <p class="note">通常国会は1〜6月、臨時国会は10〜12月、7〜9月は閉会中。衆院選の翌月は特別国会で首班指名だけを行う。会期の最後までに採決されなかった法案は、継続審査の手続きがない限り審議未了で廃案になる。継続審査の法案は閉会中も委員会で審査でき、採決は次の会期に行う。特別委員会は会期が終われば消える。</p>
      ${extEv.ok ? `<button class="btn" data-act="dietExtend">会期を1か月延長する</button> <span class="note">与党が決める形。野党の提案は、与党に残したい法案があるときだけ通る。内閣支持率が少し下がる。</span>` : `<span class="note">${esc(extEv.reason)}。</span>`}</div>`;
    return `${sessionSec}<div class="sec"><div class="sec-h"><h2>政権</h2><span class="meta">内閣支持率 ${g.approval.toFixed(0)}%</span></div>
      <p>首相：${esc(UI.text.pn(s, g.pm))}。${g.coalition.includes("player") && g.pm !== "player" ? `首相の党の自党への満足度 ${Math.round(g.pmSat)}。` : ""}</p>
      ${enumRow("与党", g.coalition.map(id => `${esc(sn(s, id))}${id !== g.pm && id !== "player" ? `（満足度${Math.round(g.satisfaction[id] ?? 60)}）` : ""}`))}
      ${g.outside.length ? enumRow("閣外協力", g.outside.map(id => esc(sn(s, id)))) : ""}
      ${g.agreements.length ? enumRow("政策合意", g.agreements.map(a => `${esc(Data.levers[a.lever].name)}を${leverText(a.lever, a.target)}に（${a.done ? "実現" : a.failed ? "期限切れ" : `期限 ${Sim.util.dateText(a.due)}`}）`)) : ""}
      ${s.government.cabinet ? enumRow("閣僚", Object.entries(s.government.cabinet).filter(([k]) => k !== "pm").map(([k, x]) => { const m = Sim.cabinet.minister(s, k); return `<b>${Sim.cabinet.POSTS[k].name}</b> ${esc(m?.name || "")}${x.party !== "player" ? `（${x.party === "civilian" ? "民間" : esc(sn(s, x.party))}）` : ""}`; })) : ""}
      ${enumRow("大臣ポストの効果", Sim.cabinet.effectLines(s).map(esc))}</div>
     <div class="sec"><div class="sec-h"><h2>衆院</h2><span class="meta">${Sim.state.lowerQuota(s)}議席・過半数${Sim.cabinet.majority(s)}</span></div>${dietHemicycle(s, "lower")}</div>
     <div class="sec"><div class="sec-h"><h2>参院</h2><span class="meta">${uq}議席・与党${rulingUp}${rulingUp < Sim.state.half(uq) ? "（ねじれ）" : ""}${s.upperSystem.transitionUntil && s.upperSystem.transitionUntil > s.t ? `・移行中（${Sim.util.dateText(s.upperSystem.transitionUntil)}に完了）` : ""}</span></div>
      ${dietHemicycle(s, "upper")}</div>
     ${committeeSec("lower")}${committeeSec("upper")}
     <div class="sec"><div class="sec-h"><h2>審議中の法案</h2><span class="meta">${s.bills.length}本</span></div>${bills}${deals ? `<h3>約束</h3><ul>${deals}</ul>` : ""}</div>
     <div class="sec"><div class="sec-h"><h2>政党</h2></div><div class="compass-ctl"><label>横軸${csel('data-in="cx"', axisOpts, V.compass.x)}</label><label>縦軸${csel('data-in="cy"', axisOpts, V.compass.y)}</label></div>
      <div class="grid2" style="align-items:start"><div>${compass()}</div><div><table class="ptable"><thead><tr><th>政党</th><th>衆</th><th>参</th><th>支持（調査）</th><th>固定層</th><th>認知度</th><th>距離</th><th>好感度</th><th>協力</th><th>制度観</th></tr></thead><tbody>${rows.map(({ id, p, d, fav, ties }) => `<tr><td><span class="dot" style="background:${col(s, id)}"></span>${esc(p.short)}${p.bloc ? `<span class="rel near">会派:${esc(sn(s, p.bloc))}</span>` : ""}${g.coalition.includes(id) ? `<span class="rel next">与党</span>` : ""}</td><td>${p.lower}</td><td>${p.upperA + p.upperB}</td><td>${(p.pollSupport ?? p.support).toFixed(1)}</td><td>${(p.fixedSupport || 0).toFixed(1)}</td><td>${Math.round(p.awareness || 0)}</td><td>${d}</td><td>${fav}</td><td>${ties}</td><td>${p.stance.toFixed(2)}</td></tr>`).join("")}</tbody></table>
      ${rows.filter(r => r.p.flagship.length).map(r => enumRow(`${esc(r.p.short)}の看板政策`, r.p.flagship.map(f => `${esc(Data.levers[f.lever].name)}→${leverText(f.lever, f.target)}`))).join("")}</div></div></div>
     <div class="sec"><div class="sec-h"><h2>政策の水準</h2><span class="meta">いまの値と結党時の値</span></div><table class="ptable"><thead><tr><th>水準</th><th>いま</th><th>結党時</th><th>注目度</th><th>最後に変わった月</th></tr></thead><tbody>${levers}</tbody></table></div>
     <div class="sec"><div class="sec-h"><h2>一票の格差と憲法改正</h2></div><dl class="kv">${kv("衆院の最大格差", `${Sim.constitution.gap(s, "lower").toFixed(2)}倍（基準2.0）`)}${kv("参院の最大格差", `${Sim.constitution.gap(s, "upper").toFixed(2)}倍（基準3.0）`)}${s.courts.correction ? kv("是正の期限", `${s.courts.correction.house === "lower" ? "衆院" : "参院"} ${Sim.util.dateText(s.courts.correction.by)}`) : ""}${kv("成立した憲法改正", cons.amended.length ? `${cons.amended.length}件` : "なし")}${cons.pending ? kv("国民投票", `${Data.amendments[cons.pending.item].name}（${Sim.util.dateText(cons.pending.voteAt)}）`) : ""}</dl>${cons.amended.length ? enumRow("成立した憲法改正", cons.amended.map(k => esc(Data.amendments[k].name))) : ""}</div>`;
  }
  function compass() {
    const s = S(), { x, y } = V.compass, w = 520, h = 380, L = 40, R = 20, T = 22, B = 40;
    const X = v => L + v / 100 * (w - L - R), Y = v => h - B - v / 100 * (h - B - T);
    const ids = Sim.state.alive(s).filter(id => !s.parties[id].independent);
    const lines = ids.filter(id => s.parties[id].bloc && s.parties[id].bloc > id).map(id => { const a = s.parties[id], b = s.parties[a.bloc]; return `<line x1="${X(a.axes[x])}" y1="${Y(a.axes[y])}" x2="${X(b.axes[x])}" y2="${Y(b.axes[y])}" class="bloc-line" stroke-dasharray="3 3"/>`; }).join("");
    const dots = ids.map(id => { const p = s.parties[id], rad = id === "player" ? 9 : 4 + Math.sqrt(p.support) * 2.4; return `<g><circle cx="${X(p.axes[x])}" cy="${Y(p.axes[y])}" r="${rad}" fill="${col(s, id)}" ${id === "player" ? 'stroke="currentColor" stroke-width="2.5"' : 'opacity=".85"'}><title>${esc(p.name)}</title></circle><text x="${X(p.axes[x]) + rad + 3}" y="${Y(p.axes[y]) + 4}" font-size="11.5" font-weight="700" class="compass-label" stroke-width="3" paint-order="stroke">${esc(p.short)}</text></g>`; }).join("");
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="政党の位置"><rect x="${L}" y="${T}" width="${w - L - R}" height="${h - B - T}" class="compass-bg" stroke-width="1.5"/>
     <text x="${L}" y="${h - 22}" font-size="11.5" class="compass-t" font-weight="700">← ${AXES[x].lo}</text><text x="${w - R}" y="${h - 22}" font-size="11.5" text-anchor="end" class="compass-t" font-weight="700">${AXES[x].hi} →</text>
     <text transform="translate(12 ${h - B}) rotate(-90)" font-size="11.5" class="compass-t" font-weight="700">← ${AXES[y].lo}</text><text transform="translate(12 ${T}) rotate(-90)" text-anchor="end" font-size="11.5" class="compass-t" font-weight="700">${AXES[y].hi} →</text>${lines}${dots}</svg>`;
  }
  // 国の指標と財政
  function country() {
    const s = S(), i = s.indicators, f = s.fiscal, first = s.firstSnapshot.ind, r = Sim.budget.ratios(f);
    const IND = [["tfr", "合計特殊出生率", 2], ["growth", "実質GDP成長率", 1, "%"], ["realWage", "実質賃金の伸び", 1, "%"], ["inflation", "物価上昇率", 1, "%"], ["unemployment", "完全失業率", 1, "%"], ["longRate", "長期金利", 2, "%"], ["turnout", "国政選挙の投票率", 0, "%"]];
    const cards = IND.map(([k, n, d, u = ""]) => `<div class="card"><h3>${n}</h3><div class="big"><b>${(+i[k]).toFixed(d)}${u}</b><span>結党時 ${(+first[k]).toFixed(d)}${u}</span></div>${line(s.history.map(h => h.ind[k]), { h: 90, w: 320, color: "currentColor", label: n })}</div>`).join("");
    const sp = Object.entries(f.spend), rv = Object.entries(f.revenue);
    const SN = { social: "社会保障", child: "子育て・教育", defense: "防衛", public: "公共事業・地方", industry: "産業・研究", localTax: "地方交付税", other: "その他", debtService: "国債費" }, RN = { income: "所得税", corp: "法人税", vat: "消費税", otherTax: "その他の税", nonTax: "税外収入", bonds: "国債の発行" };
    return `<div class="sec"><div class="sec-h"><h2>国の指標</h2><span class="meta">政策の効果は時間差で現れる（15.2）</span></div><div class="grid3">${cards}</div>
      <p class="note">政権への評価の目安：${Sim.indicators.mood(s) >= 0 ? "+" : ""}${Sim.indicators.mood(s).toFixed(3)}/月（15.3）。</p></div>
     <div class="sec"><div class="sec-h"><h2>財政</h2><span class="meta">健全度 ${f.health.toFixed(0)}・市場の信認 ${f.confidence.toFixed(0)}</span></div>
      <div class="grid2"><div><h3>歳出（兆円/年）</h3><dl class="kv">${sp.map(([k, v]) => kv(SN[k], v.toFixed(1))).join("")}${kv("合計", r.spend.toFixed(1))}</dl></div><div><h3>歳入（兆円/年）</h3><dl class="kv">${rv.map(([k, v]) => kv(RN[k], v.toFixed(1))).join("")}</dl></div></div>
      <dl class="kv">${kv("基礎的財政収支（GDP比）", r.pb.toFixed(2) + "%")}${kv("国債残高（GDP比）", r.debt.toFixed(0) + "%")}${kv("税収のうち国債費", r.service.toFixed(0) + "%")}${kv("名目GDP", f.gdp.toFixed(0) + "兆円")}${kv("国債の平均金利", f.avgRate.toFixed(2) + "%")}</dl>
      ${line(s.history.map(h => h.health), { h: 120, color: "currentColor", label: "財政の健全度" })}
      ${s.budget ? `<p>予算：${s.budget.fy}年度予算は${{ draft: "作成中", deliberation: "審議中", enacted: "成立", interim: "暫定予算" }[s.budget.stage]}。${s.budget.stage === "draft" && s.government.pm === "player" ? `<button class="btn" data-act="goto" data-id="budget">予算を組む →</button>` : ""}</p>` : ""}</div>`;
  }
  // 衆院選だけの準備中・選挙ターン中は、参院選の配置を出さない（衆参同日は出す）
  function lowerOnly(s) {
    const et = s.electionTurn;
    if (et && !et.done) return et.kinds.includes("lower") && !et.kinds.includes("upper");
    if (s.schedule.campaignFor !== "lower" && s.schedule.pendingElection !== "lower") return false;
    const lowerAt = s.schedule.pendingElection === "lower" ? s.t + 1 : s.schedule.lowerElection;
    return Sim.schedule.nextUpper(s) !== lowerAt;
  }
  // 23.13 次の国政選挙（選挙ターン中は、その選挙）
  function nextHouse(s) {
    const et = s.electionTurn;
    if (et && !et.done) return et.kinds.includes("lower") ? "lower" : et.kinds.includes("upper") ? "upper" : "bye";
    if (s.schedule.pendingElection === "lower") return "lower";
    const n = Sim.schedule.upcoming(s, 60).find(e => e.kind === "lower" || e.kind === "upper");
    return n ? n.kind : "lower";
  }
  // 28.3 ロックは鍵マークで出す（共通部品）。押すと固定／解除が切り替わる
  const lockSlot = `<span class="lockbtn lock-slot" aria-hidden="true">${lockIcon(false)}</span>`;
  const lockBtn = (c, kind, value, label) => { if (!c) return ""; const on = !!Sim.campaign.locksOf(c)[kind]; const what = `${c.name}の${label}`; return `<button class="lockbtn ${on ? "on" : ""}" data-act="lockToggle" data-id="${c.id}" data-k="${kind}" data-v="${esc(value || "")}" aria-pressed="${on}" aria-label="${esc(what)}を${on ? "固定中。押すと外れる" : "固定する"}" title="${esc(what)}を${on ? "固定中（押すと外れる）" : "固定する"}">${lockIcon(on)}</button>`; };
  const blockName = b => b === "nation" ? "全国" : Data.blocks[b]?.[0] || "";
  // 選挙タブで見せる院。選んでいなければ、次の国政選挙の院
  const campHouse = s => lowerOnly(s) ? "lower" : (s.electionTurn && !s.electionTurn.done && s.electionTurn.kinds.length === 1 && s.electionTurn.kinds[0] === "bye" ? "bye" : (V.campHouse || nextHouse(s)));
  // 23.13 選挙対策
  // 23.13 選挙タブ：「衆院選」「参院選」「補欠選挙」を切り替える。衆院選と参院選では「配置」と「擁立状況」も切り替える
  function campaign() {
    const s = S(), v = V.campView || "place", house = campHouse(s), byeN = Sim.elections.byeVacancies(s).length;
    const tabs = [["lower", "衆院選"], ["upper", "参院選"], ["bye", "補欠選挙"]];
    const mark = k => k === "bye" ? (byeN ? `<small>${byeN}区</small>` : "") : nextHouse(s) === k ? "<small>次</small>" : "";
    const sw = `<div class="camp-sw">${house === "bye" ? "" : `<div class="subs view-sw" role="tablist" aria-label="表示">${[["place", "配置"], ["slate", "擁立状況"]].map(([k, n]) => `<button class="sub" data-act="campView" data-k="${k}" aria-pressed="${v === k}">${n}</button>`).join("")}</div>`}
      ${lowerOnly(s) ? "" : `<div class="subs house-sw" role="tablist" aria-label="衆院選・参院選・補欠選挙">${tabs.map(([k, n]) => `<button class="sub" data-act="campHouse" data-k="${k}" aria-pressed="${house === k}">${n}${mark(k)}</button>`).join("")}</div>`}</div>`;
    return sw + (house === "bye" ? byeBlock(s) : v === "slate" ? slate() : house === "upper" ? `${upperBlock(s)}<div class="ad-row">${adPicker(s)}</div>` : placement());
  }
  // 23.13 補欠選挙のタブ：空席の区ごとに自党候補を選ぶ
  function byeBlock(s) {
    const P = s.player, plans = Sim.elections.byePlans(s);
    if (!plans.length) return `<div class="sec"><div class="sec-h"><h2>補欠選挙</h2></div>
      <p class="note">空席はない。議員が辞職して選挙区が空席になると、その区すべてで次の4月・10月に補欠選挙を行う。空席ができたら、ここで区ごとに自党候補を選べる。</p></div>`;
    return `<div class="sec"><div class="sec-h"><h2>補欠選挙（${plans.length}区）</h2><span class="meta">${Sim.util.dateText(s.schedule.nextBye)}</span></div>
      <p class="note">辞職で空席になった選挙区すべてで補欠選挙を行う。区ごとに自党候補を選べる（自動は質の高い候補。同じ人は複数区に出られない）。</p>
      ${plans.map(plan => { const chosenElse = new Set(Object.entries(P.byeCandidates || {}).filter(([k]) => k !== plan.district.id).map(([, v]) => v)); return `<p>空席：${esc(plan.district.id)}（前職 ${esc(sn(s, plan.incumbent))}${plan.name ? ` ${esc(plan.name)}` : ""}・${Sim.util.dateText(plan.byeAt)}） <label>自党候補 ${csel(`data-in="byeCand" data-d="${esc(plan.district.id)}"`, [["", `自動（${plan.candidate?.name || "候補なし"}）`], ...P.candidateList.filter(c => Sim.campaign.canPlaceDistrict(s, c, plan.district.id) && !chosenElse.has(c.id)).map(c => [c.id, `${c.name}（${c.home}・人気${c.popularity}）`])], P.byeCandidates?.[plan.district.id] || "")}</label></p>`; }).join("")}</div>`;
  }
  // 擁立状況の俯瞰図（23.13）：選挙ウォッチの擁立状況のように、行が選挙区・列が政党の表で、
  // 候補を立てた党のマスを党の色で塗る。選挙制度が変わっても、その制度の区と定数で描く
  // （中選挙区・比例中心・比例の全国一区・比例のみ、参院の合区解消・全国比例のみ・
  // 都道府県代表制・ブロック制・間接選挙・任命制など）。区の並びは制度の区割り
  // （buildDistricts / upperDistricts）から取り、候補は見込み（res）から取る。
  // 候補のいない区も行を残す（見込みの計算では候補のない区が落ちるため）
  function slateOverview(s, house, res, order, pacts, bk) {
    const resById = Object.fromEntries(res.districts.map(d => [d.id, d]));
    const dropsOf = d => {
      const out = [];
      for (const pc of pacts) {
        if (pc.theyDrop.includes(d.id)) out.push({ party: pc.party, kind: "coop", to: pc.runner?.[d.id] || "player" });
        if (pc.weDrop.includes(d.id)) out.push({ party: "player", kind: "coop", to: pc.party });
      }
      for (const x of resById[d.id]?.unifiedDrops || []) out.push({ party: x.party, kind: "unified", to: x.to });
      return out;
    };
    // 制度に合わせた区の一覧。選挙区で選ばない制度は special に分ける
    let districts = [], special = null;
    if (house === "lower") { districts = Sim.elections.buildDistricts(s); if (!districts.length) special = "pr"; }
    else if (["indirect", "appointed", "stateGov"].includes(s.upperSystem.system)) special = s.upperSystem.system;
    else { districts = Sim.elections.upperDistricts(s); if (!districts.length) special = "pr"; }
    // 列は自党を先頭に候補の多い順。降りただけの党も列に残す
    const cols = [...order];
    for (const d of districts) for (const x of dropsOf(d)) if (!cols.includes(x.party)) cols.push(x.party);
    if (special) for (const id of Object.keys(res.parties).sort((a, b) => (b === "player") - (a === "player") || (res.parties[b].smd + res.parties[b].pr) - (res.parties[a].smd + res.parties[a].pr)))
      if (!cols.includes(id) && (id === "player" || res.parties[id].smd + res.parties[id].pr > 0)) cols.push(id);
    if (!cols.includes("player")) cols.unshift("player");
    const candN = id => res.districts.reduce((a, d) => a + d.candidates.filter(c => c.party === id).length, 0);
    const legend = `<div class="ov-legend">${cols.map(id => `<span class="${id === "player" ? "me" : ""}"><i style="background:${col(s, id)}"></i>${esc(sn(s, id))}${special ? "" : ` ${candN(id)}人`}</span>`).join("")}</div>
      ${enumRow("マスの見方", ["色のマス：候補を立てている党（数字はその区の候補の人数）", "現：現職本人", "協：選挙協力で降りた党（斜線のマス）", "統：野党の候補者統一で降りた党（斜線のマス）", "一本化した候補のマスにも「協」「統」が付く", "下線：優勢（乱数を除いた見込みで当選圏）", "自党の列は枠で囲む", "区の行を押すと、その区の候補を上の固定バーに出す"])}`;
    // 選挙区で選ばない制度：比例の配分、または配分の見込みを党の札で出す
    if (special) {
      const chip = (id, main, sub) => `<span class="ov-chip ${id === "player" ? "mine" : ""}" style="--pc:${col(s, id)}"><b>${esc(sn(s, id))}</b>${main}${sub ? `<small>${sub}</small>` : ""}</span>`;
      if (special === "pr") {
        const blocks = res.blocks.map(b => {
          const tot = Object.values(b.parties).reduce((a, x) => a + x.votes, 0) || 1;
          const ids = Object.keys(b.parties).sort((a, z) => (z === "player") - (a === "player") || b.parties[z].seats - b.parties[a].seats || b.parties[z].votes - b.parties[a].votes);
          return `<h3 class="ov-h">${esc(b.name)}（定数${b.seats}）</h3><div class="ov-chips">${ids.map(id => chip(id, `見込み${b.parties[id].seats}議席`, `得票${(b.parties[id].votes / tot * 100).toFixed(1)}%`)).join("")}</div>`;
        }).join("");
        return legend + `<p class="note">${house === "lower" ? "選挙区はなく、比例代表だけの制度" : "選挙区はなく、全国比例だけの制度"}のため、選挙区の表の代わりに比例の配分の見込みを出す。</p>` + (blocks || `<p class="note">比例の見込みはない。</p>`);
      }
      const desc = { indirect: "間接選挙のため、選挙区の候補はいない。地方議員の数で配る見込みを出す。",
        appointed: "任命制のため、選挙区の候補も比例もない。与党の議席で配る見込みを出す。",
        stateGov: "自治体政府代表制のため、選挙区の候補はいない。47都道府県・各2人の枠を、推薦した知事の数で配る見込みを出す。" }[special];
      const tot = cols.reduce((a, id) => a + (res.parties[id]?.smd || 0), 0) || 1;
      return legend + `<p class="note">${desc}</p><div class="ov-chips">${cols.map(id => chip(id, `見込み${res.parties[id]?.smd || 0}議席`, `${Math.round((res.parties[id]?.smd || 0) / tot * 100)}%`)).join("")}</div>`;
    }
    const selId = V.slateDetail && V.slateDetail.startsWith(house + ":") ? V.slateDetail.slice(house.length + 1) : null;
    const sel = districts.find(d => d.id === selId) || null;
    // 押した区の詳細（候補ごとの票数と割合）は、画面の上に残る固定バーに出す。
    // 行の下に出すと、表を送っている間は詳細が見えなくなる
    const detailChips = () => {
      const rd = resById[sel.id], list = [...(rd?.candidates || [])].sort((a, b) => b.votes - a.votes);
      const inc = house === "lower" ? s.districtState[sel.id] : null;
      const incShown = inc && list.some(c => isIncumbentCand(s, c, sel.id));
      return list.map(c => `<span class="cand ${c.party === "player" ? "mine" : ""}" style="--pc:${col(s, c.party)}"><b>${esc(sn(s, c.party))}</b>${esc(c.name)}${house === "lower" && isIncumbentCand(s, c, sel.id) ? "<em>現</em>" : ""}${c.unifiedWith?.length ? `<em class="coop">統一</em>` : ""}${c.won ? "<i>優勢</i>" : ""}<small>${fmt(c.votes)}票${rd?.valid ? `（${(c.votes / rd.valid * 100).toFixed(1)}%）` : ""}</small></span>`).join("")
        + (inc?.incumbent && !incShown ? `<span class="cand dropped" style="--pc:${col(s, inc.incumbent)}"><b>${esc(sn(s, inc.incumbent))}</b>${esc(inc.name || "")}<em>現</em>（この区には立っていない）</span>` : "")
        + dropsOf(sel).map(x => `<span class="cand dropped ${x.party === "player" ? "mine" : ""}" style="--pc:${col(s, x.party)}"><b>${esc(sn(s, x.party))}</b>降りる（${x.kind === "coop" ? "協力" : "統一"}）</span>`).join("");
    };
    // 選挙協力の固定バー（.pact-bar）を流用し、俯瞰図を送っても画面の上に残す。
    // 選択した区の詳細（候補ごとの票数・割合）をそのまま常に見える形にする
    const barHtml = () => {
      if (!sel) return `<div class="pact-bar slate-pick-bar"><b>選択中の区：なし</b><span class="note">区の行を押すと、ここにその区の候補が出る。</span></div>`;
      return `<div class="pact-bar slate-pick-bar"><div class="slate-pick-head"><b>${esc(sel.id)}</b></div><div class="cands">${detailChips() || `<span class="note">候補はいない。</span>`}</div></div>`;
    };
    const detail = barHtml();
    // マスの中身：候補がいる党は色で塗り、降りた党は斜線にする
    const cellInfo = (d, id) => {
      const cands = (resById[d.id]?.candidates || []).filter(c => c.party === id);
      const drops = dropsOf(d).filter(x => x.party === id);
      if (!cands.length && !drops.length) return null;
      if (!cands.length) return { cls: `dropped ${drops[0].kind}`, label: drops[0].kind === "coop" ? "協" : "統",
        title: `${d.id}：${sn(s, id)}は${drops[0].kind === "coop" ? "選挙協力" : "野党の候補者統一"}で降りる（${sn(s, drops[0].to)}に一本化）` };
      const inc = cands.some(c => house === "lower" ? isIncumbentCand(s, c, d.id)
        : c.personId && (() => { const p = Sim.campaign.personById(s, c.personId); return p && Sim.campaign.isUpperDistrictIncumbent(s, p) && p.upperDistrict === d.id; })());
      const coop = cands.some(c => pacts.some(pc => (id === "player" && pc.theyDrop.includes(d.id)) || (id === pc.party && pc.weDrop.includes(d.id)) || (pc.runner?.[d.id] === id && pc.theyDrop.includes(d.id))));
      const uni = cands.some(c => c.unifiedWith?.length), won = cands.some(c => c.won);
      return { cls: `filled ${won ? "won" : ""}`, label: [cands.length > 1 ? cands.length : "", inc ? "現" : "", coop ? "協" : "", uni ? "統" : ""].filter(Boolean).join(""),
        title: `${d.id}：${sn(s, id)} ${cands.map(c => c.name).join("・")}${inc ? "（現職本人）" : ""}${won ? "（優勢）" : ""}` };
    };
    const cell = (d, id) => {
      const info = cellInfo(d, id);
      if (!info) return `<td class="ov-empty"></td>`;
      return `<td><button class="ov-cell ${info.cls} ${id === "player" ? "mine" : ""}" style="--pc:${col(s, id)}" data-act="slateDetail" data-id="${house}:${esc(d.id)}" title="${esc(info.title)}" aria-label="${esc(info.title)}">${esc(info.label)}</button></td>`;
    };
    const distBtn = d => `<button class="ov-dist" data-act="slateDetail" data-id="${house}:${esc(d.id)}" aria-pressed="${selId === d.id}">${esc(d.id)}${d.seats > 1 ? `<small>${house === "upper" ? "改選" : "定数"}${d.seats}</small>` : ""}</button>`;
    const table = (list, prefHeads) => {
      let lastPref = null;
      const body = list.map(d => {
        const ph = prefHeads && d.pref && d.pref !== lastPref ? `<tr class="ov-pref"><th colspan="${cols.length + 1}">${esc(d.pref)}</th></tr>` : "";
        lastPref = d.pref;
        return ph + `<tr class="ov-row ${selId === d.id ? "on" : ""}" data-act="slateDetail" data-id="${house}:${esc(d.id)}"><th>${distBtn(d)}</th>${cols.map(id => cell(d, id)).join("")}</tr>`;
      }).join("");
      return `<div class="tscroll ov-scroll"><table class="ov-table"><thead><tr><th class="ov-corner">選挙区</th>${cols.map(id => `<th class="${id === "player" ? "mine" : ""}"><span class="ov-party" style="--pc:${col(s, id)}">${esc(sn(s, id))}</span></th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
    };
    const seatsSum = list => list.reduce((a, d) => a + d.seats, 0);
    let body = "";
    if (house === "lower") {
      const L = s.lowerSystem;
      const ruleName = L.districtRule === "pr" ? "中選挙区比例代表制（区の中で比例配分）" : { single: "小選挙区", multi: "中選挙区", large: "大選挙区" }[L.district];
      const ballotName = { single: "単記", runoff: "決選投票", twoRound: "2回投票", av: "選択投票", stv: "単記移譲式", limited: "制限連記", complete: "完全連記", cumulative: "累積投票", decreasing: "逓減連記", partyBlock: "政党ブロック投票", partyCandidate: "政党名・候補者名" }[L.ballot] || L.ballot;
      const unitName = { single: "小選挙区", grouped: "小選挙区を束ねる", prefecture: "都道府県そのまま", balanced: "定数3〜5にそろえる" }[L.districtUnit || (L.district === "large" ? "prefecture" : L.district === "multi" ? "grouped" : "single")];
      const magRange = districts.length ? `${Math.min(...districts.map(d => d.seats))}〜${Math.max(...districts.map(d => d.seats))}人区` : "";
      body += `<p class="note">${ruleName}・${ballotName}（区割り：${unitName}）：${districts.length}区・${magRange}・定数合計${seatsSum(districts)}。${L.prSeats ? `比例の層は${L.prSeats}議席（${L.prNationwide ? "全国一区" : "ブロックごと"}）。` : "比例の層はない。"}</p>`;
      if (L.prNationwide) {
        // 比例が全国一区のときは、ブロックではなく都道府県でまとめる
        const prefs = [...new Set(districts.map(d => d.pref))];
        const openPref = districts.find(d => d.block === bk)?.pref;
        body += prefs.map(pref => { const list = districts.filter(d => d.pref === pref);
          return `<details class="ov-group" ${pref === openPref || list.some(d => d.id === selId) ? "open" : ""}><summary>${esc(pref)}（${list.length}区）</summary>${table(list, false)}</details>`; }).join("");
      } else {
        body += Object.keys(Data.blocks).filter(k => districts.some(d => d.block === k)).map(k => {
          const list = districts.filter(d => d.block === k);
          return `<details class="ov-group" ${k === bk || list.some(d => d.id === selId) ? "open" : ""}><summary>${esc(blockName(k))}ブロック（${list.length}区・定数${seatsSum(list)}）</summary>${table(list, true)}</details>`;
        }).join("");
      }
    } else {
      const U = s.upperSystem, singles = districts.filter(d => d.seats === 1), multis = districts.filter(d => d.seats > 1);
      const sysName = { standard: `選挙区${districts.length}区（合区${U.goku ? "あり" : "なし"}）`, pref: "都道府県代表制（47区・各改選2）", block: `ブロック制（${districts.length}区）`, stv: `単記移譲式（${districts.length}区）` }[U.system] || `選挙区${districts.length}区`;
      body += `<p class="note">${sysName}・改選合計${seatsSum(districts)}。比例は${U.prSeats}議席。</p>`;
      if (singles.length) body += `<h3 class="ov-h">1人区（${singles.length}区）</h3>` + table(singles, false);
      if (multis.length) body += `<h3 class="ov-h">複数人区（${multis.length}区）</h3><div class="ov-multi">${multis.map(d => {
        const chips = cols.map(id => { const info = cellInfo(d, id); if (!info) return "";
          return `<button class="ov-chip ${info.cls} ${id === "player" ? "mine" : ""}" style="--pc:${col(s, id)}" data-act="slateDetail" data-id="${house}:${esc(d.id)}" title="${esc(info.title)}" aria-label="${esc(info.title)}"><b>${esc(sn(s, id))}</b>${esc(info.label)}</button>`; }).join("");
        return `<div class="ov-multi-row ${selId === d.id ? "on" : ""}" data-act="slateDetail" data-id="${house}:${esc(d.id)}">${distBtn(d)}<div class="ov-chips">${chips || `<span class="note">候補はいない</span>`}</div></div>`;
      }).join("")}</div>`;
    }
    return legend + detail + body;
  }
  // 擁立状況：選挙区ごとに、各党の候補を並べる（予想の得票順）
  function slate() {
    const s = S(), hideUpper = lowerOnly(s), house = campHouse(s);
    const res = house === "upper" ? Sim.elections.forecastUpper(s).res : UI.c.forecast().res;
    const bk = V.campaignBlock, pf = V.slateParty || "", onlyMe = !!V.slateMine;
    // 党ごとの擁立数
    const tally = {};
    for (const d of res.districts) for (const c of d.candidates) { const t = tally[c.party] = tally[c.party] || { n: 0, win: 0, inc: 0 }; t.n++; if (c.won) t.win++; if (house === "lower" && isIncumbentCand(s, c, d.id)) t.inc++; }
    const order = Object.keys(tally).sort((a, b) => (b === "player") - (a === "player") || tally[b].n - tally[a].n);
    const total = res.districts.length;
    const sumRows = order.map(id => { const t = tally[id]; return `<tr class="${id === "player" ? "me" : ""}"><td><span class="dot" style="background:${col(s, id)}"></span>${esc(sn(s, id))}</td><td><span class="slate-n">${t.n}</span><span class="slate-bar"><i style="width:${Math.round(t.n / Math.max(1, total) * 100)}%;background:${col(s, id)}"></i></span></td>${house === "lower" ? `<td>${t.inc}</td>` : ""}<td>${t.win}</td></tr>`; }).join("");
    // 選挙協力の合意（最終合意と基本合意）。擁立状況でも、降りた党の候補が消えた理由と
    // 基本合意だけではまだ候補が外れないことが分かる形で出す
    const pacts = Sim.campaign.activePacts(s, false, house);
    const basics = (s.player.pactBasics || []).filter(x => (x.house === "upper" ? "upper" : "lower") === house && x.until >= s.t && !pacts.some(pc => pc.party === x.party));
    const pactIn = d => pacts.filter(pc => pc.theyDrop.includes(d.id) || pc.weDrop.includes(d.id));
    let ds = res.districts;
    if (house === "lower") ds = ds.filter(d => d.block === bk);
    // 絞り込みでも、協力で降りた区を消さない（降りた党で絞ると、その区こそ見たい区になる）
    if (pf) ds = ds.filter(d => d.candidates.some(c => c.party === pf) || pactIn(d).some(pc => pf === "player" ? pc.weDrop.includes(d.id) : pc.party === pf) || (d.unifiedDrops || []).some(x => x.party === pf));
    if (onlyMe) ds = ds.filter(d => d.candidates.some(c => c.party === "player") || pactIn(d).some(pc => pc.weDrop.includes(d.id)));
    // 自党の、まだどこにも立てていない候補者（参院は、衆院の選挙区に立てていない人）
    const free = [...s.player.candidateList.filter(c => house === "upper" ? !c.district && !c.upperDistrict : !c.district && !c.upperDistrict && !c.upperPr), ...(house === "lower" ? s.player.legislators.filter(m => m.house === "lower" && !m.district) : s.player.legislators.filter(m => (Sim.campaign.isUpperPrIncumbent(s, m) || (Sim.campaign.isUpperDistrictIncumbent(s, m) && m.upperPr)) && !m.upperDistrict))].sort((a, b) => b.popularity - a.popularity);
    const rows = ds.map(d => {
      const inc = house === "lower" ? s.districtState[d.id]?.incumbent : null;
      const list = [...d.candidates].sort((a, b) => b.votes - a.votes);
      const pcs = pactIn(d);
      // 一本化した候補には協力の印を付け、降りた党は消えたままにせず「降りる」の札で残す
      const coopOf = c => pcs.filter(pc => (c.party === "player" && pc.theyDrop.includes(d.id)) || (c.party === pc.party && pc.weDrop.includes(d.id)) || (pc.runner?.[d.id] === c.party && pc.theyDrop.includes(d.id)));
      const incShown = house === "lower" && list.some(c => isIncumbentCand(s, c, d.id));
      const chips = list.map(c => { const mine = c.party === "player" && c.personId ? Sim.campaign.personById(s, c.personId) : null; return `<span class="cand ${c.party === "player" ? "mine" : ""} ${pf && c.party === pf ? "hit" : ""}" style="--pc:${col(s, c.party)}"><b>${esc(sn(s, c.party))}</b>${esc(c.name)}${mine ? seatBadge(mine) : ""}${house === "lower" && isIncumbentCand(s, c, d.id) ? `<em>現</em>` : ""}${coopOf(c).length ? `<em class="coop">協力</em>` : ""}${c.unifiedWith?.length ? `<em class="coop">統一</em>` : ""}${c.won ? `<i>優勢</i>` : ""}${mine ? lockBtn(mine, house === "upper" ? "upperDistrict" : "district", d.id, "選挙区") : ""}</span>`; }).join("")
        + (inc && !incShown ? `<span class="cand dropped ${inc === "player" ? "mine" : ""}" style="--pc:${col(s, inc)}"><b>${esc(sn(s, inc))}</b>${esc(s.districtState[d.id]?.name || "")}<em>現</em>（この区には立っていない）</span>` : "")
        + pcs.map(pc => pc.theyDrop.includes(d.id)
          ? `<span class="cand dropped" style="--pc:${col(s, pc.party)}"><b>${esc(sn(s, pc.party))}</b>降りる（協力）</span>`
          : `<span class="cand dropped mine" style="--pc:${col(s, "player")}"><b>${esc(sn(s, "player"))}</b>降りる（協力）</span>`).join("")
        + (d.unifiedDrops || []).map(x => `<span class="cand dropped" style="--pc:${col(s, x.party)}"><b>${esc(sn(s, x.party))}</b>降りる（統一）</span>`).join("");
      const mine = list.some(c => c.party === "player") || pcs.some(pc => pc.weDrop.includes(d.id));
      const marks = pcs.map(pc => `<small class="pact-mark">協力：${pc.theyDrop.includes(d.id) ? `${esc(sn(s, pc.party))}が降りる` : "自党が降りる"}</small>`).join("")
        + (d.unifiedDrops?.length ? `<small class="pact-mark">野党統一：${[...new Set(d.unifiedDrops.map(x => x.to))].map(to => `${esc(sn(s, to))}に一本化`).join("・")}</small>` : "");
      return `<tr class="${mine ? "me" : ""}"><th>${esc(d.id)}${d.seats > 1 ? `<small>定数${d.seats}</small>` : ""}${marks}</th><td class="slate-ncell">${list.length}人</td><td><div class="cands">${chips}</div></td><td class="slate-op">${slateOp(s, house, d, list, free)}</td></tr>`;
    }).join("");
    const parties = [["", "すべて"], ...order.map(id => [id, sn(s, id)])];
    // 合意の一覧を擁立状況の上にも出す（配置の画面だけだと、ここでは反映されていないように見える）
    const pactSec = pacts.length || basics.length ? `<div class="sec"><div class="sec-h"><h2>選挙協力（${house === "upper" ? "参院選" : "衆院選"}）</h2><span class="meta">合意した区は下の一覧にも「協力」と出す</span></div><ul class="pact-list">${pacts.map(pc => `<li><b>${esc(sn(s, pc.party))}</b>${pc.incumbent ? "（現職不可侵）" : ""}${enumRow(`${esc(sn(s, pc.party))}が降りる区（${pc.theyDrop.length}区）`, pc.theyDrop.map(esc))}${enumRow(`自党が降りる区（${pc.weDrop.length}区）`, pc.weDrop.map(esc))}</li>`).join("")}${basics.map(x => `<li><b>${esc(sn(s, x.party))}</b>：基本合意済み（区の調整はまだ。候補はまだ外れない）</li>`).join("")}</ul></div>` : "";
    const mode = V.slateMode || "overview";
    const districtTotal = house === "lower" ? Sim.elections.buildDistricts(s).length
      : ["indirect", "appointed", "stateGov"].includes(s.upperSystem.system) ? 0 : Sim.elections.upperDistricts(s).length;
    return pactSec + `<div class="sec"><div class="sec-h"><h2>擁立状況</h2><span class="meta">${house === "lower" ? "衆院の選挙区" : "参院の選挙区（次の改選）"}${districtTotal ? `・${districtTotal}区` : "・選挙区なし"}</span></div>
      
      <div class="tscroll"><table class="ptable wide slate-sum"><thead><tr><th>党</th><th>選挙区の候補</th>${house === "lower" ? "<th>現職</th>" : ""}<th>優勢</th></tr></thead><tbody>${sumRows}</tbody></table></div>
      <p class="note">「優勢」は乱数を除いた見込みで、当選圏にいる候補の数。</p></div>
     <div class="sec"><div class="sec-h"><h2>${mode === "overview" ? "俯瞰図" : "選挙区ごとの候補"}</h2><span class="meta">${mode === "overview" ? "行が選挙区・列が政党" : `${ds.length}区`}</span></div>
      <div class="subs" role="tablist" aria-label="擁立状況の表示">${[["overview", "俯瞰図"], ["list", "一覧"]].map(([k, n]) => `<button class="sub" data-act="slateMode" data-k="${k}" aria-pressed="${mode === k}">${n}</button>`).join("")}</div>
      ${mode === "overview" ? slateOverview(s, house, res, order, pacts, bk) : `
      ${house === "lower" ? `<div class="subs">${Object.entries(Data.blocks).map(([k, [n]]) => `<button class="sub" data-act="pickBlock" data-k="${k}" aria-pressed="${bk === k}">${n}</button>`).join("")}</div>` : ""}
      <div class="slate-filter"><label>党で絞る ${csel('data-in="slateParty"', parties, pf || "")}</label>
        <label><input type="checkbox" data-in="slateMine" ${onlyMe ? "checked" : ""}> 自党が立てている区だけ</label></div>
      <div class="slate-wrap"><table class="ptable slate"><colgroup><col class="slate-c-district"><col class="slate-c-count"><col class="slate-c-cands"><col class="slate-c-op"></colgroup><tbody>${rows || `<tr><td colspan="4">該当する選挙区がない</td></tr>`}</tbody></table></div>
      <p class="note">候補は予想の得票の順に並べている。「現」は現職本人（自党は区選出の現職だけ。現職がこの区に立っていないときは、破線の札で現職を出す）、「優勢」は乱数を除いた見込みで当選圏。「統一」は野党の候補者統一で一本化した候補で、降りた党は破線の札で出す。</p>`}</div>`;
  }
  // 28.10 広報費を選ぶ
  function adPicker(s) {
    const cur = Sim.campaign.adBudget(s), bye = Sim.campaign.byeOnlyTurn(s), bc = Sim.campaign.byeCampaign(s);
    const eff = a => ((bye ? Sim.campaign.byeAdEffect(s, a) : Sim.campaign.adEffect(a)) * 100).toFixed(1);
    const opts = Data.TUNING.AD_BUDGETS.map(a => [a, `${a ? money(bye ? Sim.campaign.byeAdCost(s, a) : a) + "円" : "かけない"}（得票+${eff(a)}%）`]);
    const note = bye ? `補欠選挙${bc.districts}区の規模で払う（全国選挙の額を区数で割る）。得票の比が上がる。公示のときに払う。`
      : "選挙区と比例の得票の比が上がる。額が大きいほど伸びは小さい。公示のときに払う。";
    return `<label class="ad-pick">広報費 ${csel('data-in="adBudget" aria-label="広報費"', opts, cur)}</label><span class="note">${note}</span>`;
  }
  // 擁立状況の行で、自党の候補を立てる・外す
  function slateOp(s, house, d, list, free) {
    if (V.screen === "turn" && s.electionTurn && s.electionTurn.phase > 0) return "";
    const out = [];
    for (const c of list.filter(c => c.party === "player" && c.personId)) {
      const p = Sim.campaign.personById(s, c.personId);
      if (!p) continue;
      if (house === "upper" && p.house && p.seatType !== "pr") { out.push(`<span class="slate-locks">${esc(p.name.split(" ")[0])} ${lockBtn(p, "upperDistrict", d.id, "選挙区")}</span>${Sim.campaign.isUpperDistrictIncumbent(s, p) && Sim.campaign.canUpperPr(s, p, true) ? `<button class="btn ghost sm" data-act="upPr" data-id="${p.id}" data-k="1">${esc(p.name.split(" ")[0])}を比例へ移す</button>` : ""}`); continue; } // 参院の区選出現職は比例へ移せる。衆院の区選出現職は選挙区から外せる（比例単独に残る）
      const prB = house === "lower" ? (Object.entries(s.player.prList).find(([, l]) => l.some(e => e.id === p.id))?.[0] || (p.seatType === "pr" ? p.prBlock : null) || Sim.campaign.blockOfDistrict(d.id)) : null;
      out.push(`<span class="slate-locks">${esc(p.name.split(" ")[0])} ${lockBtn(p, house === "upper" ? "upperDistrict" : "district", d.id, "選挙区")}${prB ? lockBtn(p, "pr", prB, `比例（${blockName(prB)}）`) : ""}</span><button class="btn ghost sm" data-act="${house === "upper" ? "slateUnplaceUp" : "unplace"}" data-id="${p.id}">${esc(p.name.split(" ")[0])}を外す</button>`);
    }
    const mineHere = list.filter(c => c.party === "player").length;
    const canAdd = house === "upper" ? true : mineHere < (d.seats || 1);
    const freeHere = free.filter(c => house === "upper" ? Sim.campaign.canPlaceUpper(s, c, d.id) : Sim.campaign.canPlaceDistrict(s, c, d.id));
    // ＋候補を立てるは先に置く。候補を立てて「外す」が現れても、＋の位置がずれない
    const add = canAdd && freeHere.length && !Sim.campaign.activePacts(s, false, house).some(pc => pc.weDrop.includes(d.id))
      ? `<button class="btn sm add" data-act="openPicker" data-k="${house}" data-d="${esc(d.id)}">＋候補を立てる</button>` : "";
    return add + out.join("");
  }
  // 候補者の選び手（ネイティブの選択欄の代わりに、札を並べた一覧から選ぶ）
  const ORIGIN = { new: "新人", bureaucrat: "官僚出身", local: "地方議員出身", celebrity: "著名人", former: "元職", governor: "知事出身" }; // 22.9
  // 経歴は現職・元職を優先し、当選回数を「n選」と添える（23.13、28.2）。
  // 当選した候補者は origin が新人などのまま残るため、origin だけで出すと現職が新人になる
  const careerLabel = c => {
    const terms = c.terms || 0;
    if (c.house) return terms ? `現職・${terms}選` : "現職";
    if (c.origin === "former" || terms) return terms ? `元職・${terms}選` : "元職";
    return ORIGIN[c.origin] || "新人";
  };
  function picker() {
    const s = S(), pk = V.picker; if (!pk) return "";
    if (pk.mode === "district") return districtPicker(s, pk);
    if (pk.mode === "pr") return prPicker(s, pk);
    const house = pk.house, upper = house === "upper";
    const d = upper ? Sim.elections.upperDistricts(s).find(x => x.id === pk.d) : Sim.elections.buildDistricts(s).find(x => x.id === pk.d);
    if (!d) return "";
    const free = [...s.player.candidateList.filter(c => upper ? !c.district && !c.upperDistrict : !c.district && !c.upperDistrict && !c.upperPr),
      ...(upper ? s.player.legislators.filter(m => (Sim.campaign.isUpperPrIncumbent(s, m) || (Sim.campaign.isUpperDistrictIncumbent(s, m) && m.upperPr)) && !m.upperDistrict) : s.player.legislators.filter(m => m.house === "lower" && !m.district))]
      .filter(c => upper ? Sim.campaign.canPlaceUpper(s, c, d.id) : Sim.campaign.canPlaceDistrict(s, c, d.id)); // ロックと両立しない候補は出さない
    const homeHit = c => d.prefs ? d.prefs.includes(c.home) : d.pref === c.home;
    const rows = free.map(c => ({ c, q: Sim.campaign.quality(s, c, d, "lower") })).sort((a, b) => b.q - a.q).map(({ c, q }, i) => `
      <button class="pick-card" data-act="pickCand" data-id="${c.id}">
        <span class="pc-main"><b>${esc(c.name)}</b>${seatBadge(c)}${i === 0 ? `<em class="best">いちばん強い</em>` : ""}${homeHit(c) ? `<em class="home">地元</em>` : ""}</span>
        <span class="pc-sub">${esc(careerLabel(c))}・地元 ${esc(c.home || "—")}</span>
        <span class="pc-stats"><span>人気<i><em style="width:${c.popularity}%"></em></i><b>${c.popularity}</b></span><span>選挙の力 <b>${abilityFace(c, "campaign")}</b></span><span>この区での強さ <b class="${q >= 1 ? "up" : "down"}">${q >= 1 ? "+" : "−"}${Math.abs(Math.round((q - 1) * 100))}%</b></span></span>
      </button>`).join("");
    return pickShell(`${esc(d.id)}に立てる候補者`, `${upper ? `参院の選挙区・改選${d.seats}` : `衆院の選挙区`}。強い順に並べている（人気、選挙の力、地元かどうかで決まる）。`, rows || `<p class="note">まだどこにも立てていない候補者がいない。</p>`);
  }
  // 衆院の候補者に、比例ブロックを選ぶ（参院の「載せる」と同じ操作。衆院はブロックが分かれる）
  function prPicker(s, pk) {
    const c = Sim.campaign.personById(s, pk.id); if (!c) return "";
    const fc = UI.c.forecast();
    const blocks = s.lowerSystem.prNationwide ? ["nation"] : Object.keys(Data.blocks);
    const homeBlock = Data.prefTable.find(([name]) => name === c.home)?.[2];
    const rows = blocks.filter(b => Sim.campaign.canPr(s, c, b)).map(b => {
      const seats = fc.res.blocks.find(x => x.id === b)?.parties.player?.seats || 0;
      const n = Sim.campaign.prListView(s, b, fc.res.districts).length;
      return `<button class="pick-card ${homeBlock === b ? "on" : ""}" data-act="pickPrBlock" data-b="${b}">
        <span class="pc-main"><b>${esc(blockName(b))}ブロック</b>${homeBlock === b ? `<em class="home">地元</em>` : ""}</span>
        <span class="pc-sub">比例単独で載せる</span>
        <span class="pc-stats"><span>予想議席 <b>${seats}</b></span><span>名簿 <b>${n}人</b></span></span></button>`;
    }).join("");
    return pickShell(`${esc(c.name)}を載せる比例ブロック`, `比例単独で載せるブロックを選ぶ。順位は比例名簿の欄で変えられる。`, rows || `<p class="note">載せられるブロックがない。固定が付いているときは、先に固定を外す。</p>`);
  }
  // 候補者に、立てる選挙区を選ぶ（衆院・参院で同じ札の一覧）
  function districtPicker(s, pk) {
    const c = Sim.campaign.personById(s, pk.id); if (!c) return "";
    if (pk.house === "lower") {
      const all = Sim.elections.buildDistricts(s);
      const drop = new Set(Sim.campaign.activePacts(s, false, "lower").flatMap(pc => pc.weDrop));
      const placed = Sim.campaign.lowerPlacement(s, all);
      const ds = all.filter(d => Sim.campaign.canPlaceDistrict(s, c, d.id) && !drop.has(d.id)
          && ((placed[d.id] || []).filter(x => x.id !== c.id).length < (d.seats || 1)))
        .map(d => ({ d, q: Sim.campaign.quality(s, c, d), mine: (placed[d.id] || []).filter(x => x.id !== c.id).length }));
      ds.sort((a, b) => b.q - a.q || b.d.seats - a.d.seats);
      const rows = ds.map(({ d, q, mine }) => `<button class="pick-card ${c.district === d.id ? "on" : ""}" data-act="pickDist" data-d="${esc(d.id)}">
        <span class="pc-main"><b>${esc(d.id)}</b>${d.pref === c.home || (d.prefs || []).includes(c.home) ? `<em class="home">地元</em>` : ""}${mine ? `<em class="warn">自党の候補あり（票が割れる）</em>` : ""}</span>
        <span class="pc-sub">定数${d.seats}・${esc(blockName(d.block))}ブロック</span>
        <span class="pc-stats"><span>この区での強さ <b class="${q >= 1 ? "up" : "down"}">${q >= 1 ? "+" : "−"}${Math.abs(Math.round((q - 1) * 100))}%</b></span></span></button>`).join("");
      let empty = "";
      if (!rows) {
        const L = Sim.campaign.locksOf(c);
        const lockNames = { district: `衆院の選挙区（${L.district}）`, pr: `衆院の比例ブロック（${blockName(L.pr)}）`, upperDistrict: `参院の選挙区（${L.upperDistrict}）`, upperPr: "参院の比例名簿" };
        const lockKinds = Object.keys(lockNames).filter(k => L[k]);
        const reasons = [];
        if (!all.length) reasons.push(`いまの衆院の制度には選挙区がない。比例名簿に載せる形になる。`);
        if (lockKinds.length) reasons.push(`${lockNames[lockKinds[0]]}に固定されているため、ほかの選挙区には立てられない。固定を外すと選べるようになる。`);
        else if (all.length) reasons.push(`立てられる選挙区がない。選挙協力で降りる区と、定数まで候補が立っている区を除くと残らない。比例名簿に載せる形がある。`);
        empty = `<p class="note">${reasons.join("")}</p>` + lockKinds.map(k => `<button class="pick-card clear" data-act="lockToggle" data-id="${c.id}" data-k="${k}" data-v="">${esc(lockNames[k])}の固定を外す</button>`).join("");
      }
      return pickShell(`${esc(c.name)}を立てる選挙区`, `地元の区ほど強い。選挙区に立てると、そのブロックの比例名簿に重複立候補（1位）として載る。`, `${c.district && !Sim.campaign.locksOf(c).district ? `<button class="pick-card clear" data-act="pickDist" data-d="">選挙区から外す</button>` : ""}${rows}${empty}`);
    }
    const pl = Sim.campaign.upperPlacement(s);
    const fc = Sim.elections.forecastUpper(s);
    const all = Sim.elections.upperDistricts(s);
    const drop = new Set(Sim.campaign.activePacts(s, false, "upper").flatMap(pc => pc.weDrop));
    const ds = all.filter(d => Sim.campaign.canPlaceUpper(s, c, d.id) && !drop.has(d.id)).map(d => ({ d, q: Sim.campaign.quality(s, c, d, "upper"), mine: (pl[d.id] || []).filter(x => x.id !== c.id).length, f: fc.res.districts.find(x => x.id === d.id) }));
    ds.sort((a, b) => b.q - a.q || b.d.seats - a.d.seats);
    const rows = ds.map(({ d, q, mine }) => `<button class="pick-card ${c.upperDistrict === d.id ? "on" : ""}" data-act="pickDist" data-d="${esc(d.id)}">
        <span class="pc-main"><b>${esc(d.id)}</b>${(d.prefs || [d.pref]).includes(c.home) ? `<em class="home">地元</em>` : ""}${mine ? `<em class="warn">自党の候補あり（票が割れる）</em>` : ""}</span>
        <span class="pc-sub">改選${d.seats}</span>
        <span class="pc-stats"><span>この区での強さ <b class="${q >= 1 ? "up" : "down"}">${q >= 1 ? "+" : "−"}${Math.abs(Math.round((q - 1) * 100))}%</b></span></span></button>`).join("");
    // 一覧が空のときは、空である理由と次にできることを出す（理由なしの空の枠にしない）
    let empty = "";
    if (!rows) {
      const L = Sim.campaign.locksOf(c);
      const lockNames = { district: `衆院の選挙区（${L.district}）`, pr: "衆院の比例ブロック", upperDistrict: `参院の選挙区（${L.upperDistrict}）`, upperPr: "参院の比例名簿" };
      const lockKinds = Object.keys(lockNames).filter(k => L[k]);
      const reasons = [];
      if (!all.length) reasons.push(`いまの参院の制度には選挙区がない。比例名簿に載せる形になる。`);
      if (lockKinds.length) reasons.push(`${lockNames[lockKinds[0]]}に固定されているため、ほかの選挙区には立てられない。固定を外すと選べるようになる。`);
      else if (all.length && all.every(d => drop.has(d.id))) reasons.push(`選挙協力で降りる区がすべての選挙区に及んでいるため、立てられる区がない。選挙協力の合意が終わるまで待つか、比例名簿に載せる。`);
      else if (Sim.campaign.isUpperDistrictIncumbent(s, c)) reasons.push(`区選出の現職は自分の選挙区（${esc(Sim.campaign.upperDistrictHome(c) || "未設定")}）にだけ立てる。その区がいまの制度にないか、選挙協力で降りる区になっている。比例名簿へ移す形がある。`);
      else if (c.house) reasons.push(`いまの議席のままでは参院の選挙区へ移れない。比例名簿に載せる形がある。`);
      else if (all.length) reasons.push(`立てられる選挙区がない。比例名簿に載せる形がある。`);
      empty = `<p class="note">${reasons.join("")}</p>` + lockKinds.map(k => `<button class="pick-card clear" data-act="lockToggle" data-id="${c.id}" data-k="${k}" data-v="">${esc(lockNames[k])}の固定を外す</button>`).join("");
    }
    return pickShell(`${esc(c.name)}を立てる選挙区`, `地元の区ほど強い。改選数が多い区ほど当選しやすい。`, `${c.upperDistrict && !Sim.campaign.isUpperDistrictIncumbent(s, c) ? `<button class="pick-card clear" data-act="pickDist" data-d="">選挙区から外す</button>` : ""}${rows}${empty}`);
  }
  const pickShell = (title, lead, body) => `<div class="overlay pick-ov" role="dialog" aria-modal="true" aria-label="${title}"><div class="pick"><div class="pick-h"><div><h2>${title}</h2><p>${lead}</p></div><button class="btn ghost" data-act="pickerClose">閉じる</button></div><div class="pick-list">${body}</div></div></div>`;
  function placement() {
    const s = S(), P = s.player, fc = UI.c.forecast(), res = fc.res;
    const bk = V.campaignBlock;
    const ds = Sim.elections.buildDistricts(s).filter(d => d.block === bk);
    const grid = ds.map(d => {
      const r = res.districts.find(x => x.id === d.id), mine = r?.candidates.filter(c => c.party === "player") || [], me = mine[0];
      const st = me ? (mine.some(c => c.won) ? "win" : Math.max(...mine.map(c => c.ratio || 0)) > .85 ? "close" : "lose") : "";
      const inc = s.districtState[d.id]?.incumbent, incName = s.districtState[d.id]?.name || "";
      // 格子のマスには自党の候補者の名前だけを出す。現職の党は色の帯で見分ける（23.13）
      const label = mine.map(c => c.name.split(" ")[0]).join("・");
      return `<button class="dcell ${st} ${V.pickD === d.id ? "on" : ""}" data-act="pickD" data-id="${esc(d.id)}" title="${esc(d.id)}${inc ? `（現職：${esc(sn(s, inc))}${incName ? ` ${esc(incName)}` : ""}）` : ""}"><b>${esc(d.id.replace(/^\D+/, ""))}</b><i style="background:${inc ? col(s, inc) : "var(--paper-3)"}"></i><small>${esc(label || "\u00a0")}</small></button>`;
    }).join("");
    const unplaced = P.candidateList.filter(c => !c.district && !c.upperDistrict && !c.upperPr);
    // 衆院の候補者表は参院選の表と同じ形にする（候補者・経歴・地元・人気・比例・選挙区・見込み）。
    // 並びも参院と同じく、区選出現職、比例現職、候補者（人気の順）、参院選に回した候補者の順。
    // 衆院だけの比例ブロックと重複立候補は、比例の欄の札で出す
    const winD = new Set(), prInfo = {};
    for (const d of res.districts) for (const c of d.candidates) if (c.party === "player" && c.won) winD.add(c.personId);
    for (const b of res.blocks) {
      const seats = b.parties.player?.seats || 0; let k = 0;
      for (const e of Sim.campaign.prListView(s, b.id, res.districts)) {
        const pos = e.wonDistrict ? null : ++k;
        prInfo[e.id] = { block: b.id, kind: e.kind, rank: e.rank, pos, prWin: pos !== null && pos <= seats };
      }
    }
    const byPop = (a, b) => b.popularity - a.popularity;
    const candRows = [
      ...P.legislators.filter(m => m.house === "lower" && m.seatType !== "pr").sort(byPop),
      ...P.legislators.filter(m => m.house === "lower" && m.seatType === "pr").sort(byPop),
      ...P.candidateList.filter(c => !c.upperDistrict && !c.upperPr).sort(byPop),
      ...P.candidateList.filter(c => c.upperDistrict || c.upperPr).sort(byPop),
    ];
    const cands = candRows.map(c => {
      const info = prInfo[c.id], locks = Sim.campaign.locksOf(c), upperPlaced = !!(c.upperDistrict || c.upperPr);
      const status = upperPlaced ? `<span class="fx">参院選に配置</span>`
        : winD.has(c.id) ? `<span class="fx up">当選圏</span>`
        : info?.prWin ? `<span class="fx up">当選圏（比例復活）</span>`
        : c.district ? `<span class="fx down">劣勢</span>`
        : info ? `<span class="fx">比例${info.pos}位</span>`
        : `<span class="fx down">未配置</span>`;
      const prCell = upperPlaced ? `—${lockSlot}`
        : !s.lowerSystem.prSeats ? `比例なし${lockSlot}`
        : info?.kind === "dual" ? `<button class="btn primary" disabled aria-pressed="true">重複（${esc(blockName(info.block))}）</button>${lockBtn(c, "pr", info.block, `比例（${blockName(info.block)}）`)}`
        : info ? `<button class="btn primary" data-act="prRemove" data-id="${c.id}" aria-pressed="true" ${info.kind === "incumbent" || locks.pr ? "disabled" : ""}>載せている（${esc(blockName(info.block))}）</button>${lockBtn(c, "pr", info.block, `比例（${blockName(info.block)}）`)}`
        : `<button class="btn" data-act="openPrPicker" data-id="${c.id}" aria-pressed="false" ${c.noEndorse ? "disabled" : ""}>載せる ▾</button>${lockSlot}`;
      const distCell = upperPlaced ? `${esc(c.upperDistrict ? `参院 ${c.upperDistrict}` : "参院比例（全国）")}${lockSlot}`
        : locks.district && c.district ? `${esc(c.district)}${lockBtn(c, "district", c.district, "選挙区")}`
        : `<button class="btn sm ${c.district ? "" : "ghost"}" data-act="openDPicker" data-k="lower" data-id="${c.id}" ${c.noEndorse ? "disabled" : ""}>${c.district ? esc(c.district) + " ▾" : "選挙区を選ぶ ▾"}</button>${c.district ? lockBtn(c, "district", c.district, "選挙区") : lockSlot}`;
      return `<tr class="${V.pickC === c.id ? "me" : ""}"><td>${esc(c.name)}${seatBadge(c)} ${abilityFace(c, "campaign")}</td><td>${esc(careerLabel(c))}</td><td>${esc(c.home || "")}</td><td>${c.popularity}</td><td>${prCell}</td><td>${distCell}</td><td>${status}</td></tr>`;
    }).join("");
    const sel = V.pickD ? (() => { const r = res.districts.find(x => x.id === V.pickD); if (!r) return "";
      const inc = s.districtState[r.id]?.incumbent, incName = s.districtState[r.id]?.name || "";
      const mineHere = r.candidates.filter(c => c.party === "player");
      const picked = V.pickC ? Sim.campaign.personById(s, V.pickC) : null;
      const full = mineHere.length >= (r.seats || 1) && !mineHere.some(c => c.personId === V.pickC);
      const rows = r.candidates.map(c => { const p = c.party === "player" && c.personId ? Sim.campaign.personById(s, c.personId) : null;
        const prB = p && (Object.entries(P.prList).find(([, l]) => l.some(e => e.id === p.id))?.[0] || (p.seatType === "pr" ? p.prBlock : null) || Sim.campaign.blockOfDistrict(r.id));
        const isInc = isIncumbentCand(s, c, r.id);
        return `<div class="row"><span><span class="dot" style="background:${col(s, c.party)}"></span>${esc(sn(s, c.party))} ${esc(c.name)}${p ? seatBadge(p) : ""}${isInc ? `<em>現</em>` : ""}${c.unifiedWith?.length ? `<em class="coop">統一</em>` : ""}${p ? ` ${lockBtn(p, "district", r.id, "選挙区")}${prB ? lockBtn(p, "pr", prB, `比例（${blockName(prB)}）`) : ""}${Sim.campaign.locksOf(p).district ? "" : ` <button class="btn ghost" data-act="unplace" data-id="${c.personId}">この選挙区から外す</button>`}` : ""}</span><span>${fmt(c.votes)}票${c.won ? "（当選圏）" : ""}</span></div>`; }).join("");
      const foot = picked ? (full ? `<p class="note">自党の候補（${mineHere.map(c => esc(c.name)).join("・")}）がすでに立っている。重ねては立てられないので、先にその候補をこの選挙区から外す。</p>` : mineHere.some(c => c.personId === V.pickC) ? `<p class="note">${esc(picked.name)}はこの選挙区に配置済み。</p>` : `<button class="btn primary" data-act="place">${esc(picked.name)}をここに配置</button>`)
        : (mineHere.length >= (r.seats || 1) ? "" : `<button class="btn primary" data-act="openPicker" data-k="lower" data-d="${esc(r.id)}">＋この区に候補を立てる</button>`);
      return `<div class="info district-sel"><b class="k">${esc(r.id)}（${esc(r.pref)}、定数${r.seats}）</b>${inc ? `<div class="row"><span>現職：${esc(sn(s, inc))}${incName ? ` ${esc(incName)}` : ""}${inc === "player" && !mineHere.some(c => isOwnIncumbent(Sim.campaign.personById(s, c.personId), r.id)) ? "（この区には立っていない）" : ""}</span></div>` : ""}${rows}${foot}</div>`; })() : `<div class="info district-sel"><b class="k">選挙区の詳細</b><p class="note">選挙区のマスを選ぶと、現職と候補、配置のボタンがここに出る。候補者を先に選んでもよい。</p></div>`;
    const pacts = Sim.campaign.activePacts(s, false, "lower").map(pc => `<li><b>${esc(sn(s, pc.party))}</b>${pc.incumbent ? "（現職不可侵）" : ""}${enumRow(`相手が降りる区（${pc.theyDrop.length}区）`, pc.theyDrop.map(esc))}${enumRow(`自党が降りる区（${pc.weDrop.length}区）`, pc.weDrop.map(esc))}</li>`).join("")
      + (s.player.pactBasics || []).filter(x => x.house !== "upper" && x.until >= s.t && !Sim.campaign.activePacts(s, false, "lower").some(pc => pc.party === x.party)).map(x => `<li><b>${esc(sn(s, x.party))}</b>：基本合意済み（区の調整はまだ）</li>`).join("");
    const ec = Sim.campaign.electionCost(s, "lower"); // 最終の擁立（選挙区・比例単独・重複）で数える。広報費は除く
    return `<div class="sec"><div class="sec-h"><h2>選挙対策</h2><span class="meta">${s.schedule.pendingElection === "lower" ? "衆院選（解散）" : `衆院選 ${Sim.util.dateText(s.schedule.lowerElection)}（任期満了）`}</span></div>
      <dl class="kv">${kv("予想議席", `${fc.lo}〜${fc.hi}（選挙区${fc.smd}・比例${fc.pr}）`)}${kv("公認料と供託金の見込み", `${money(ec.deposits)}円（選挙区${ec.smd}人・比例単独${ec.pr}人・重複${ec.dual}人）`)}${kv("配置していない候補者", unplaced.length + "人")}</dl><div class="ad-row">${adPicker(s)}</div>
      <div class="go-row"><button class="btn" data-act="autoPlace">選挙対策委員長に任せる</button>${V.screen === "turn" ? (s.electionTurn && s.electionTurn.phase === 0 && s.electionTurn.kinds.includes("lower") ? `<button class="btn" data-act="sheet" data-k="negotiate" data-h="lower">選挙協力を持ちかける →</button>` : "") : `<button class="btn" data-act="goto" data-id="candidates">候補者を増やす →</button><button class="btn" data-act="sheet" data-k="negotiate" data-h="lower">選挙協力を持ちかける →</button>`}</div>
      <div class="subs">${Object.entries(Data.blocks).map(([k, [n]]) => `<button class="sub" data-act="pickBlock" data-k="${k}" aria-pressed="${bk === k}">${n}</button>`).join("")}</div>
      <div class="dgrid">${grid}</div>${enumRow("マスの見方", ["色の帯：現職の党", "マスには自党の候補者の名前だけを出し、自党の候補がいない区は空ける", "緑：優勢", "黄：接戦", "赤：劣勢（乱数を除いた見込み）", "自党の候補は定数までしか立てられない", "現職の区に別の候補を重ねられない", "区選出の現職も選挙区から外せ、外すと比例名簿に単独で残る"])}${sel}</div>
     ${prBlock(s, bk, res)}
     <div class="sec"><div class="sec-h"><h2>候補者</h2><span class="meta">${P.candidateList.length}人（上限${Sim.campaign.cap(s)}）</span></div>${enumRow("選挙の力の顔", [`${abilityFaceValue(10)}とても高い`, `${abilityFaceValue(8)}高い`, `${abilityFaceValue(6)}ふつう`, `${abilityFaceValue(4)}低い`, `${abilityFaceValue(2)}とても低い`])}<div class="tscroll"><table class="ptable wide"><thead><tr><th>候補者</th><th>経歴</th><th>地元</th><th>人気</th><th>比例</th><th>選挙区</th><th>見込み</th></tr></thead><tbody>${cands}</tbody></table></div>
      ${enumRow("衆院選の配置", ["候補者ごとに、比例名簿に載せるか、選挙区に立てるかを選ぶ（選挙区に立てると、そのブロックの比例名簿に重複立候補（1位）として載る）", "比例単独で載せる候補は、ブロックを選んで載せる。順位は比例名簿の欄で変えられる", "選挙区の欄を押すと、立てる選挙区を札の一覧から選べる。外す操作もその一覧にある", "鍵マークで選挙区と比例ブロックをそれぞれ固定できる", "固定と両立しない場所の候補には出ない（例：東北ブロック比例に固定した人は福島の選挙区の候補には出るが、福井の選挙区の候補には出ない）", "参院選に回した候補者は表の最後に出て、見込みは「参院選に配置」と出す"])}</div>
     ${pacts ? `<div class="sec"><div class="sec-h"><h2>選挙協力（衆院選）</h2></div><ul class="pact-list">${pacts}</ul></div>` : ""}
`;
  }
  // 28.4 衆院の比例名簿（選んでいるブロック）
  function prBlock(s, bk, res) {
    const P = s.player, b = res.blocks.find(x => x.id === bk) || res.blocks.find(x => x.id === "nation");
    const seats = b?.parties.player?.seats || 0, bid = b?.id || bk;
    const view = Sim.campaign.prListView(s, bid, res.districts);
    let k = 0;
    const rows = view.map(e => {
      const win = e.wonDistrict ? `<span class="fx">選挙区で当選の見込み</span>` : k++ < seats ? `<span class="fx up">当選圏</span>` : `<span class="fx">次点以下</span>`;
      const kind = e.kind === "dual" ? `重複（${esc(e.district)}${e.ratio !== null ? `・惜敗率${Math.round(e.ratio * 100)}%` : ""}）` : e.kind === "incumbent" ? "単独（現職）" : "単独";
      const lp = Sim.campaign.personById(s, e.id), prLocked = !!Sim.campaign.locksOf(lp).pr;
      // 重複立候補の順位は決められない（同じ1位で、惜敗率の高い順）。選択肢は1位だけにする
      const rankOpts = e.kind === "dual" ? [[1, "1位"]] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => [n, n + "位"]);
      return `<tr><td>${csel(`data-in="prRank" data-id="${e.id}" data-b="${bid}" aria-label="${esc(e.name)}の順位"`, rankOpts, e.rank)}</td><td>${esc(e.name)}${seatBadge(lp)}</td><td>${e.popularity}</td><td>${kind}${e.auto ? `<small class="mut">（自動）</small>` : ""}</td><td>${win}</td><td>${lockBtn(lp, "pr", bid, `比例（${blockName(bid)}）`)}</td><td>${prLocked ? "" : `<button class="btn ghost" data-act="prRemove" data-id="${e.id}">外す</button>`}</td></tr>`;
    }).join("");
    const inList = new Set(Object.values(P.prList).flat().map(e => e.id));
    // 「外した候補」は、自動で名簿に入る人（重複立候補と比例現職）を外したときだけ。
    // 比例単独の候補者は、外しても「比例単独で載せる候補を選ぶ」に出す（古い保存データで
    // 「外した候補」に混ざっている分も、こちらに出す）
    const addable = [...P.candidateList, ...P.legislators.filter(m => m.house === "lower")].filter(c => !c.district && !c.upperDistrict && !c.upperPr && !inList.has(c.id) && (!Sim.campaign.isAutoPr(c) || !(P.prExclude || []).includes(c.id)) && Sim.campaign.canPr(s, c, bid));
    const excluded = (P.prExclude || []).map(id => Sim.campaign.personById(s, id)).filter(c => c && Sim.campaign.isAutoPr(c) && Sim.campaign.canPr(s, c, bid));
    return `<div class="sec"><div class="sec-h"><h2>比例名簿（${esc(b?.name || "")}）</h2><span class="meta">予想 ${seats}議席・名簿の人気で得票+${(Sim.campaign.prPopularityBonus(view) * 100).toFixed(1)}%</span></div>
      <p class="note">順位の数字が小さいほど先に当選する。同じ順位の重複立候補者は、選挙区の惜敗率が高い順。選挙区で当選した人は比例の枠を使わない。このブロックの選挙区に立てた候補は、自動で重複（1位）として載る。名簿の人数が獲得議席より少ないと、足りない分は他党に回る。人気50を超える候補が名簿にいると、このブロックの比例得票が増える（人気の高い順に、2人目以降は効きが小さくなる）。</p>
      ${rows ? `<div class="tscroll"><table class="ptable wide"><thead><tr><th>順位</th><th>候補</th><th>人気</th><th>種類</th><th>見込み</th><th></th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="note">名簿は空。</p>`}
      <div class="go-row">${csel(`data-in="prAdd" data-b="${bid}"`, [["", "比例単独で載せる候補を選ぶ"], ...addable.map(c => [c.id, `${c.name}（${c.home}・人気${c.popularity}）`])], "")}
       ${excluded.length ? csel(`data-in="prRestore" data-b="${bid}"`, [["", "外した候補を戻す"], ...excluded.map(c => [c.id, c.name])], "") : ""}</div></div>`;
  }
  // 28.8 参院選の配置
  function upperBlock(s) {
    const P = s.player, nu = Sim.schedule.nextUpper(s);
    const fc = Sim.elections.forecastUpper(s), prSeats = fc.res.blocks[0]?.parties.player?.seats || 0;
    // 衆院の選挙区に配置していない候補者だけが、参院選に回せる
    const free = P.candidateList.filter(c => !c.district).sort((a, b) => b.popularity - a.popularity);
    // 比例現職も名簿に入る。人数と順位は、候補者だけでなく現職も含めて数える
    const prList = Sim.campaign.upperPrList(s);
    const prRank = [...prList].sort((a, b) => b.popularity - a.popularity).map(c => c.id);
    // 比例現職は選挙区へ移しても表に残す（名簿へ戻せるようにするため）
    const incPr = P.legislators.filter(c => Sim.campaign.isUpperPrIncumbent(s, c));
    // 改選を迎える区選出現職も表に出す（自分の選挙区に立つ。選挙区が未設定なら選べる）
    const incDistrict = P.legislators.filter(c => Sim.campaign.isUpperDistrictIncumbent(s, c));
    // 非改選の現職も表に出す。次の参院選の候補ではないので「非改選」と出し、配置と名簿には数えない。
    // 改選の組が欠けた古い保存データの現職も、ここに出て表から消えない
    const nonDistrict = P.legislators.filter(c => Sim.campaign.isUpperDistrictSeat(c) && !Sim.campaign.isUpperDistrictIncumbent(s, c));
    const nonPr = P.legislators.filter(c => Sim.campaign.isUpperPrSeat(c) && !Sim.campaign.isUpperPrIncumbent(s, c));
    const winD = new Set(); for (const d of fc.res.districts) for (const c of d.candidates) if (c.party === "player" && c.won) winD.add(c.personId);
    const rows = free.map(c => {
      const r = prRank.indexOf(c.id);
      const status = c.upperPr ? (r < prSeats ? `<span class="fx up">当選圏（比例${r + 1}位）</span>` : `<span class="fx">比例${r + 1}位</span>`) : c.upperDistrict ? (winD.has(c.id) ? `<span class="fx up">当選圏</span>` : `<span class="fx down">劣勢</span>`) : "";
      return `<tr><td>${esc(c.name)}</td><td>${esc(careerLabel(c))}</td><td>${esc(c.home)}</td><td>${c.popularity}</td>
        <td><button class="btn ${c.upperPr ? "primary" : ""}" data-act="upPr" data-id="${c.id}" data-k="${c.upperPr ? 0 : 1}" aria-pressed="${!!c.upperPr}" ${Sim.campaign.canUpperPr(s, c, !c.upperPr) ? "" : "disabled"}>${c.upperPr ? "載せている" : "載せる"}</button>${c.upperPr ? lockBtn(c, "upperPr", "1", "比例") : lockSlot}</td>
        <td><button class="btn sm ${c.upperDistrict ? "" : "ghost"}" data-act="openDPicker" data-id="${c.id}">${c.upperDistrict ? esc(c.upperDistrict) + " ▾" : "選挙区を選ぶ ▾"}</button>${c.upperDistrict ? lockBtn(c, "upperDistrict", c.upperDistrict, "選挙区") : lockSlot}</td><td>${status}</td></tr>`;
    }).join("");
    const incRows = incPr.map(c => {
      const r = prRank.indexOf(c.id), inPr = !c.upperDistrict;
      const status = inPr ? (r < prSeats ? `<span class="fx up">当選圏（比例${r + 1}位）</span>` : `<span class="fx">比例${r + 1}位</span>`) : winD.has(c.id) ? `<span class="fx up">当選圏</span>` : `<span class="fx down">劣勢</span>`;
      return `<tr><td>${esc(c.name)}${seatBadge(c)}</td><td>${esc(careerLabel(c))}</td><td>${esc(c.home)}</td><td>${c.popularity}</td>
        <td>${inPr ? `<button class="btn primary" disabled aria-pressed="true">載せている</button>${lockBtn(c, "upperPr", "1", "比例")}` : `<button class="btn" data-act="upPr" data-id="${c.id}" data-k="1" aria-pressed="false" ${Sim.campaign.canUpperPr(s, c, true) ? "" : "disabled"}>載せる</button>${lockSlot}`}</td>
        <td><button class="btn sm ${c.upperDistrict ? "" : "ghost"}" data-act="openDPicker" data-id="${c.id}" ${inPr && Sim.campaign.locksOf(c).upperPr ? "disabled" : ""}>${c.upperDistrict ? esc(c.upperDistrict) + " ▾" : "選挙区を選ぶ ▾"}</button>${c.upperDistrict ? lockBtn(c, "upperDistrict", c.upperDistrict, "選挙区") : lockSlot}</td><td>${status}</td></tr>`;
    }).join("");
    const incDistrictRows = incDistrict.map(c => {
      const r = prRank.indexOf(c.id), inPr = !!c.upperPr && !c.upperDistrict, home = Sim.campaign.upperDistrictHome(c);
      const status = inPr ? (r < prSeats ? `<span class="fx up">当選圏（比例${r + 1}位）</span>` : `<span class="fx">比例${r + 1}位</span>`) : c.upperDistrict ? (winD.has(c.id) ? `<span class="fx up">当選圏</span>` : `<span class="fx down">劣勢</span>`) : `<span class="fx down">選挙区が未設定</span>`;
      return `<tr><td>${esc(c.name)}${seatBadge(c)}</td><td>${esc(careerLabel(c))}</td><td>${esc(c.home)}</td><td>${c.popularity}</td>
        <td>${inPr ? `<button class="btn primary" disabled aria-pressed="true">載せている</button>${lockBtn(c, "upperPr", "1", "比例")}` : `<button class="btn" data-act="upPr" data-id="${c.id}" data-k="1" aria-pressed="false" ${Sim.campaign.canUpperPr(s, c, true) ? "" : "disabled"}>載せる</button>${lockSlot}`}</td>
        <td>${c.upperDistrict ? `${esc(c.upperDistrict)}${lockBtn(c, "upperDistrict", c.upperDistrict, "選挙区")}` : `<button class="btn sm ghost" data-act="openDPicker" data-id="${c.id}" ${inPr && Sim.campaign.locksOf(c).upperPr ? "disabled" : ""}>${home ? esc(home) + "に戻る ▾" : "選挙区を選ぶ ▾"}</button>`}</td><td>${status}</td></tr>`;
    }).join("");
    const nonRows = [...nonDistrict, ...nonPr].map(c => `<tr><td>${esc(c.name)}${seatBadge(c)}</td><td>${esc(careerLabel(c))}</td><td>${esc(c.home)}</td><td>${c.popularity}</td>
        <td>${Sim.campaign.isUpperPrSeat(c) ? "比例" : "—"}</td>
        <td>${c.upperDistrict ? `${esc(c.upperDistrict)}${lockBtn(c, "upperDistrict", c.upperDistrict, "選挙区")}` : "—"}</td><td><span class="fx">非改選</span></td></tr>`).join("");
    const inc = P.legislators.filter(m => m.house === "upper" && m.upperCohort === Sim.elections.upperCohort({ ...s, t: nu }));
    const ec = Sim.campaign.electionCost(s, "upper"); // 最終の擁立（選挙区・比例）で数える。広報費は除く
    return `<div class="sec"><div class="sec-h"><h2>参院選（${Sim.util.dateText(nu)}）</h2><span class="meta">改選の組：${Sim.elections.upperCohort({ ...s, t: nu }) === "A" ? "2028年改選" : "2031年改選"}</span></div>
      <dl class="kv">${kv("比例の予想議席", `${prSeats}（名簿 ${prRank.length}人）`)}${kv("選挙区の候補", `${ec.smd}人`)}${kv("公認料と供託金の見込み", `${money(ec.deposits)}円（選挙区${ec.smd}人・比例${ec.pr}人）`)}${kv("改選を迎える自党の現職", inc.length ? `${inc.length}人` : "なし")}</dl>${inc.length ? enumRow("改選を迎える自党の現職", inc.map(m => esc(m.name))) : ""}
      <div class="go-row"><button class="btn" data-act="autoPlaceUpper">選挙対策委員長に任せる</button><button class="btn" data-act="upAuto">人気の上位を比例に載せる</button><button class="btn ghost" data-act="upClear">比例名簿を空にする</button>${V.screen !== "turn" || (s.electionTurn && s.electionTurn.phase === 0 && s.electionTurn.kinds.includes("upper")) ? `<button class="btn" data-act="sheet" data-k="negotiate" data-h="upper">選挙協力を持ちかける →</button>` : ""}</div>
      ${enumRow("参院選の配置", ["候補者ごとに、比例名簿に載せるか、選挙区に立てるかを選ぶ（どちらか一方）", "改選を迎える区選出現職も表に出て、自分の選挙区に立つか、比例名簿へ移せる（比例から戻れるのは自分の選挙区だけ。選挙区が未設定なら選べる）", "非改選の現職も表に出るが、次の参院選の候補ではないので「非改選」と出す", "改選を迎える比例現職も選挙区へ移せ、移すと比例名簿から外れる", "選挙区を外すか「載せる」を押すと比例名簿に戻る", `比例は${(s.upperSystem.listType || "open") === "closed" ? "拘束名簿で、名簿に載せた順に当選する" : "非拘束名簿で、人気の高い順に当選する"}`, `人気50を超える候補が名簿にいると、比例得票が増える（いま+${(Sim.campaign.prPopularityBonus(Sim.campaign.upperPrList(s)) * 100).toFixed(1)}%）`, "改選数2以上の選挙区には複数を立てられるが、票が割れる", "衆院の選挙区に配置した候補者は、ここには出ない"])}
      ${free.length || incRows || incDistrictRows || nonRows ? `<div class="tscroll"><table class="ptable wide"><thead><tr><th>候補者</th><th>経歴</th><th>地元</th><th>人気</th><th>比例</th><th>選挙区</th><th>見込み</th></tr></thead><tbody>${incDistrictRows}${incRows}${rows}${nonRows}</tbody></table></div>` : `<p class="note">参院選に回せる候補者がいない。</p>`}</div>
      ${(() => { const up = Sim.campaign.activePacts(s, false, "upper"); const basics = (s.player.pactBasics || []).filter(x => x.house === "upper" && x.until >= s.t && !up.some(pc => pc.party === x.party)); return up.length || basics.length ? `<div class="sec"><div class="sec-h"><h2>選挙協力（参院選）</h2></div><ul class="pact-list">${up.map(pc => `<li><b>${esc(sn(s, pc.party))}</b>${pc.incumbent ? "（現職不可侵）" : ""}${enumRow(`自党が降りる区（${pc.weDrop.length}区）`, pc.weDrop.map(esc))}${enumRow(`相手が降りる区（${pc.theyDrop.length}区）`, pc.theyDrop.map(esc))}</li>`).join("")}${basics.map(x => `<li><b>${esc(sn(s, x.party))}</b>：基本合意済み（区の調整はまだ）</li>`).join("")}</ul></div>` : ""; })()}`;
  }
  // 選挙制度
  function system() {
    const s = S(), L = s.lowerSystem, U = s.upperSystem, q = Sim.state.lowerQuota(s), uq = U.districtSeats + U.prSeats;
    const ballotNames = { single: "単記", runoff: "決選投票", twoRound: "小選挙区2回投票", av: "選択投票（順位付け）", stv: "単記移譲式", limited: "制限連記", complete: "完全連記", cumulative: "累積投票", decreasing: "逓減連記", partyBlock: "政党ブロック投票", partyCandidate: "政党名でも候補者名でも投票" };
    const listNames = { closed: "拘束名簿式", open: "非拘束名簿式", free: "自由名簿式" };
    const rows = [["定数", `${q}（選挙区${L.smdSeats}・比例${L.prSeats}）`], ["区の単位", ({ single: "小選挙区", grouped: "小選挙区を約4区ずつ束ねる（81区の形）", prefecture: "都道府県そのまま（47区）", balanced: "大きな県は分け、小さい県は隣と合わせる" }[L.districtUnit || (L.district === "large" ? "prefecture" : L.district === "multi" ? "grouped" : "single")])], ["区数と定数の幅", (() => { const ds = Sim.elections.buildDistricts(s); return ds.length ? `${ds.length}区・${Math.min(...ds.map(d => d.seats))}〜${Math.max(...ds.map(d => d.seats))}人区（目安${L.magnitude || 4}人、幅${L.magnitudeMin || 3}〜${(L.magnitudeMax || 5) >= 99 ? "制限なし" : L.magnitudeMax}）` : "選挙区なし"; })()], ["比例の層", L.prSeats ? `あり（${L.prSeats}議席）` : "なし"], ["区の中の分け方", L.districtRule === "pr" ? "政党の得票で比例配分（中選挙区比例代表制）" : "得票の多い候補から当選"], ["投票", ballotNames[L.ballot] || L.ballot], ["比例の配分", L.prSeats ? `${(Data.allocMethods[L.allocation] || Data.allocMethods.dhondt).name}（${(Data.allocMethods[L.allocation] || Data.allocMethods.dhondt).label}）${L.threshold ? `・阻止条項 全国得票${L.threshold}%` : ""}` : "比例の別枠なし（区の中で配分）"], ["比例の単位", L.prSeats ? (L.prNationwide ? "全国一区" : "11ブロック") : "選挙区ごと"], ["名簿の形", listNames[L.listType || "closed"]], ["つなぎ方", { parallel: "並立制", renyo: "連用制", heiyo: "並用制" }[L.linkage]], ["統一名簿", L.unifiedList ? "可" : "不可"], ["提出要件", `衆院${Sim.bills.requirement(s, false).lower}人（予算を伴う${Sim.bills.requirement(s, true).lower}人）・参院${Sim.bills.requirement(s, false).upper}人`]];
    const urows = [["定数", `${Sim.state.upperQuota(s)}（改選ごとに選挙区${U.districtSeats}・比例${U.prSeats}）`], ["制度", { standard: "選挙区と全国比例", pref: "都道府県代表制", block: U.prSeats ? "ブロック制" : "大選挙区制", stv: "選挙区と全国比例", indirect: "間接選挙", stateGov: "自治体政府代表制", appointed: "任命制" }[U.system]], ["投票", ballotNames[U.ballot || (U.system === "stv" ? "stv" : "single")] || U.ballot], ["名簿の形", listNames[U.listType || "open"]], ["合区", U.goku ? "あり" : "なし"], ["特定枠", U.specialFrame ? "あり" : "なし"], ["比例の配分", U.prSeats ? `${(Data.allocMethods[U.allocation] || Data.allocMethods.dhondt).name}（${(Data.allocMethods[U.allocation] || Data.allocMethods.dhondt).label}）` : "比例なし"]];
    const hist = s.billHistory.filter(b => b.kind === "system").slice(-20).reverse();
    return `<div class="sec"><div class="sec-h"><h2>衆院の選挙制度</h2></div><div class="sysbar"><div class="smd" style="width:${L.smdSeats / q * 100}%">${L.smdSeats ? `選挙区 ${L.smdSeats}` : ""}</div><div class="pr" style="width:${L.prSeats / q * 100}%">${L.prSeats ? `比例 ${L.prSeats}` : ""}</div></div>
      <dl class="sys">${rows.map(([k, v]) => `<div class="row"><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></div>
     <div class="sec"><div class="sec-h"><h2>参院の選挙制度</h2></div><div class="sysbar"><div class="smd" style="width:${uq ? U.districtSeats / uq * 100 : 0}%">${U.districtSeats ? `選挙区 ${U.districtSeats}` : ""}</div><div class="pr" style="width:${uq ? U.prSeats / uq * 100 : 0}%">${U.prSeats ? `比例 ${U.prSeats}` : ""}</div></div><dl class="sys">${urows.map(([k, v]) => `<div class="row"><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></div>
     <div class="sec"><button class="btn" data-act="goto" data-id="systemBill">選挙制度の法案を出す →</button></div>
     <div class="sec"><div class="sec-h"><h2>これまでの選挙制度の法案</h2></div>${hist.length ? `<ul class="laws">${hist.map(b => `<li><span class="tag ${b.passed ? "" : "line"}">${b.passed ? "成立" : "廃案"}</span><span>${esc(b.name)}</span><span>${Sim.util.dateText(b.t)}</span></li>`).join("")}</ul>` : `<p class="note">まだない。</p>`}</div>`;
  }
  Object.assign(H, {
    campView(d) { V.campView = d.k; UI.c.draw(); },
    slateMode(d) { V.slateMode = d.k; UI.c.draw(); },
    slateDetail(d) { V.slateDetail = V.slateDetail === d.id ? null : d.id; UI.c.draw(); },
    openPicker(d) { V.picker = { house: d.k, d: d.d }; UI.c.draw(); },
    openDPicker(d) { V.picker = { mode: "district", house: d.k === "lower" ? "lower" : "upper", id: d.id }; UI.c.draw(); },
    openPrPicker(d) { V.picker = { mode: "pr", id: d.id }; UI.c.draw(); },
    pickPrBlock(d) { const s = S(), pk = V.picker; if (!pk) return; Sim.campaign.setPr(s, d.b, pk.id, 1); V.picker = null; UI.c.bump(); UI.c.save(); UI.c.draw(); },
    pickerClose() { V.picker = null; UI.c.draw(); },
    pickCand(d) { const s = S(), pk = V.picker; if (!pk) return;
      if (pk.house === "upper") Sim.campaign.placeUpper(s, d.id, pk.d);
      else if (Sim.campaign.place(s, d.id, pk.d)) Sim.campaign.setPr(s, Sim.elections.buildDistricts(s).find(x => x.id === pk.d)?.block, d.id, 1);
      V.picker = null; UI.c.bump(); UI.c.save(); UI.c.draw(); },
    pickDist(d) { const s = S(), pk = V.picker; if (!pk) return;
      if (pk.house === "lower") { if (d.d) Sim.campaign.place(s, pk.id, d.d); else Sim.campaign.unplace(s, pk.id); }
      else Sim.campaign.placeUpper(s, pk.id, d.d || null);
      V.picker = null; UI.c.bump(); UI.c.save(); UI.c.draw(); },
    slateUnplaceUp(d) { Sim.campaign.placeUpper(S(), d.id, null); UI.c.bump(); UI.c.save(); UI.c.draw(); },
    slateHouse(d) { V.campHouse = d.k; UI.c.draw(); },
    campHouse(d) { V.campHouse = d.k; V.pickD = null; V.pickC = null; UI.c.draw(); },
    pickBlock(d) { V.campaignBlock = d.k; V.pickD = null; UI.c.draw(); },
    pickD(d) { V.pickD = V.pickD === d.id ? null : d.id; UI.c.draw(); },
    pickC(d) { V.pickC = V.pickC === d.id ? null : d.id; UI.c.draw(); },
    place() { const s = S(); if (Sim.campaign.place(s, V.pickC, V.pickD)) { const c = Sim.campaign.personById(s, V.pickC); if (c && !c.house) Sim.campaign.setPr(s, Sim.elections.buildDistricts(s).find(x => x.id === V.pickD)?.block, c.id, 1); } V.pickC = null; UI.c.bump(); UI.c.save(); UI.c.draw(); },
    autoPlace() { const s = S(), r = Sim.campaign.autoPlace(s); V.dispatch = { tag: "選挙対策", lines: [r.ok ? `選挙対策委員長が${r.placed}人を配置した（当選見込みの合計 約${r.expected}議席）。` : r.reason] }; UI.c.bump(); UI.c.save(); UI.c.draw(); },
    withdraw(d) { Sim.bills.withdraw(S(), d.id); UI.c.bump(); UI.c.save(); UI.c.draw(); },
    committeeRequest(d) { const s = S(), n = s.log.length; const r = Sim.committees.requestChair(s, d.k, d.id);
      V.dispatch = { tag: "委員長ポストの協議", lines: r.ok === false && !r.committee ? [r.reason] : UI.text.lines(s, s.log.slice(n)) };
      UI.c.bump(); UI.c.save(); UI.c.draw(); },
    dietExtend() { const s = S(), n = s.log.length; Sim.diet.extend(s, "player");
      V.dispatch = { tag: "会期の延長", lines: UI.text.lines(s, s.log.slice(n)) };
      UI.c.bump(); UI.c.save(); UI.c.draw(); },
    billContinue(d) { const s = S(), n = s.log.length; Sim.diet.requestContinuation(s, d.id, "player");
      V.dispatch = { tag: "継続審査", lines: UI.text.lines(s, s.log.slice(n)) };
      UI.c.bump(); UI.c.save(); UI.c.draw(); },
    specialCommittee(d) { const s = S(), n = s.log.length; const r = Sim.committees.proposeSpecial(s, d.k, d.id);
      V.dispatch = { tag: "特別委員会の設置決議", lines: r.reason && !r.tally ? [r.reason] : UI.text.lines(s, s.log.slice(n)) };
      UI.c.bump(); UI.c.save(); UI.c.draw(); },
    unplace(d) { Sim.campaign.unplace(S(), d.id); UI.c.bump(); UI.c.save(); UI.c.draw(); },
    lockToggle(d) { const s = S(), c = Sim.campaign.personById(s, d.id); if (c) Sim.campaign.setLock(s, d.id, d.k, Sim.campaign.locksOf(c)[d.k] ? null : d.v); UI.c.bump(); UI.c.save(); UI.c.draw(); },
    prRemove(d) { Sim.campaign.removePr(S(), d.id); UI.c.bump(); UI.c.save(); UI.c.draw(); },
    autoPlaceUpper() { const s = S(), r = Sim.campaign.autoPlaceUpper(s); V.dispatch = { tag: "選挙対策", lines: [r.ok ? `選挙対策委員長が参院選に${r.placed}人を配置した（当選見込みの合計 約${r.expected}議席）。` : r.reason] }; UI.c.bump(); UI.c.save(); UI.c.draw(); },
    upPr(d) { Sim.campaign.setUpperPr(S(), d.id, d.k === "1"); UI.c.bump(); UI.c.save(); UI.c.draw(); },
    upAuto() { const s = S(), n = Math.max(3, (Sim.elections.forecastUpper(s).res.blocks[0]?.parties.player?.seats || 0) + 2); const free = s.player.candidateList.filter(c => !c.district && !c.upperDistrict && Sim.campaign.canUpperPr(s, c, true)).sort((a, b) => b.popularity - a.popularity); free.forEach((c, i) => Sim.campaign.setUpperPr(s, c.id, i < n)); UI.c.bump(); UI.c.save(); UI.c.draw(); },
    upClear() { const s = S(); for (const c of s.player.candidateList) if (c.upperPr) Sim.campaign.setUpperPr(s, c.id, false); UI.c.bump(); UI.c.save(); UI.c.draw(); },
    result(d) { V.sheet = { kind: "result", idx: +d.k }; V.resultTab = "all"; UI.c.draw(); },
  });
  UI.tabs = { picker, adPicker, party, diet, country, campaign, system, hemicycle, houseParties, legend, line };
})();
