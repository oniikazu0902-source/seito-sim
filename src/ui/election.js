"use strict";
// 選挙速報と、詳しい結果（23.15）
(() => {
  const { esc, fmt, V, H, col, sn, csel, themeToggle } = UI.c;
  const S = () => UI.c.S;
  const NAME = { lower: "衆院選", upper: "参院選", local: "統一地方選", bye: "補欠選挙", referendum: "国民投票" };
  function html() {
    const s = S(), E = V.elec, r = E.list[E.idx];
    const head = `<div class="ev-banner"><span class="live">開票速報</span><h1>${NAME[r.kind] || "選挙"}</h1><span class="date">${Sim.util.dateText(r.t)}</span>${themeToggle()}</div>`;
    let body = "";
    if (r.kind === "bye") {
      const results = r.results || [{ district: r.district, won: r.won }];
      body = `<div class="ev-stamp ${r.won ? "" : "lose"}">${results.length > 1 ? `${r.wins ?? results.filter(x => x.won).length}区で当選` : r.won ? "当選確実" : "惜敗"}</div>` + results.map((x, i) => { const d = r.districts?.[i]; return `<p>${esc(x.district || "")}補欠選挙：${x.won ? "当選" : "落選"}</p>${d ? `<div class="late">${d.runoff ? `<p class="note">決選投票を行った。1回目の票と決選の票を分けて出す。落ちた候補の票は上位2人に割れ、棄権も出る。</p>` : ""}<table class="ptable">${d.runoff ? `<thead><tr><th>党</th><th>候補</th><th>1回目</th><th>決選</th><th></th></tr></thead>` : ""}<tbody>${d.candidates.map(c => `<tr class="${c.party === "player" ? "me" : ""}"><td>${esc(sn(s, c.party))}</td><td>${esc(c.name)}</td><td>${fmt(c.votes)}票</td>${d.runoff ? `<td>${c.final != null ? `${fmt(c.final)}票（${(c.final / (d.runoffValid || 1) * 100).toFixed(1)}%）` : "—"}</td>` : ""}<td>${c.won ? "当選" : ""}</td></tr>`).join("")}</tbody></table></div>` : ""}`; }).join("");
    } else if (r.kind === "local") {
      body = `<div class="ev-big"><b data-count="${r.pref}">0</b><span>人の県議が当選（改選前${r.before.pref}）</span></div><div class="ev-big"><b data-count="${r.muni}">0</b><span>人の市町村議が当選（改選前${r.before.muni}）</span></div>`;
    } else {
      const house = r.kind === "upper" ? "upper" : "lower";
      const list = UI.tabs.houseParties(s, house);
      const mine = (r.parties.player?.smd || 0) + (r.parties.player?.pr || 0);
      const rows = Object.entries(r.parties).filter(([, x]) => x.smd + x.pr > 0 || x.before).sort((a, b) => (b[1].smd + b[1].pr) - (a[1].smd + a[1].pr)).map(([id, x]) => `<tr class="${id === "player" ? "me" : ""}"><td><span class="dot" style="background:${col(s, id)}"></span>${esc(x.name || sn(s, id))}</td><td>${x.smd}</td><td>${x.pr}</td><td><b>${x.smd + x.pr}</b></td><td>${x.before ?? "—"}</td></tr>`).join("");
      body = `${UI.tabs.hemicycle(list, { anim: true })}<div class="ev-big" style="margin-top:6px"><b data-count="${mine}">0</b><span>議席（選挙区${r.parties.player?.smd || 0}・比例${r.parties.player?.pr || 0}）${r.kind === "upper" ? `。改選の組の結果` : ""}</span></div>
        <div class="late"><table class="ptable"><thead><tr><th>党</th><th>選挙区</th><th>比例</th><th>計</th><th>${r.kind === "upper" ? "改選前" : "選挙前"}</th></tr></thead><tbody>${rows}</tbody></table></div>
        ${r.kind === "lower" ? `<p class="later">このあと連立交渉が始まる。政権に入れるかは交渉で決まる。</p>` : ""}`;
    }
    const idx = S().electionLog.indexOf(r);
    const more = E.idx < E.list.length - 1;
    return `<main class="ev"><div class="ev-in" style="--d1:1.2s;--d2:1.8s">${head}${body}<div class="ev-foot later">${idx >= 0 && (r.kind === "lower" || r.kind === "upper") ? `<button class="btn alt" data-act="elecDetail" data-k="${idx}">詳しい結果</button>` : ""}<button class="btn" data-act="elecNext" autofocus>${more ? "次の結果" : "つづける"}</button></div></div></main>`;
  }
  function animate() {
    document.querySelectorAll("[data-count]").forEach(el => {
      const to = +el.dataset.count, t0 = performance.now(), dur = to ? Math.min(1500, 500 + to * 8) : 0;
      const step = t => { const k = dur ? Math.min(1, (t - t0) / dur) : 1; el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  // 23.15 詳しい結果
  function detailSheet() {
    const s = S(), e = s.electionLog[V.sheet.idx]; if (!e) return "";
    const tabs = e.kind === "lower" ? [["all", "全体"], ["smd", "選挙区"], ["block", "比例ブロック"], ["mine", "自党"]] : e.kind === "upper" ? [["all", "全体"], ["smd", "選挙区"], ["block", "比例"], ["mine", "自党"]] : [["all", "全体"]];
    const t = V.resultTab;
    let body = `<div class="subs">${tabs.map(([k, n]) => `<button class="sub" data-act="resTab" data-k="${k}" aria-pressed="${t === k}">${n}</button>`).join("")}</div>`;
    const pname = id => esc(e.parties[id]?.name || UI.text.pn(s, id));
    if (t === "all") {
      if (e.kind === "local") body += `<p>自党：県議${e.pref}人、市町村議${e.muni}人。</p><table class="ptable"><thead><tr><th>党</th><th>県議</th><th>市町村議</th></tr></thead><tbody>${Object.entries(e.parties).map(([id, x]) => `<tr><td>${pname(id)}</td><td>${fmt(x.pref)}</td><td>${fmt(x.muni)}</td></tr>`).join("")}</tbody></table>`;
      else if (e.kind === "bye") {
        const rs = e.results || [{ district: e.district, won: e.won }];
        body += rs.map((x, i) => { const d = e.districts?.[i]; return `<h3>${esc(x.district || "")}補欠選挙：${x.won ? "自党が当選" : "自党は落選"}</h3>${d ? `<div class="tscroll"><table class="ptable">${d.runoff ? `<thead><tr><th>党</th><th>候補</th><th>1回目</th><th>割合</th><th>決選</th><th>結果</th></tr></thead>` : `<thead><tr><th>党</th><th>候補</th><th>得票</th><th>割合</th><th>結果</th></tr></thead>`}<tbody>${d.candidates.map(c => `<tr class="${c.party === "player" ? "me" : ""}"><td>${esc(e.parties?.[c.party]?.name || sn(s, c.party))}</td><td>${esc(c.name)}</td><td>${fmt(c.votes)}票</td><td>${(c.votes / (d.valid || 1) * 100).toFixed(1)}%</td>${d.runoff ? `<td>${c.final != null ? `${fmt(c.final)}票（${(c.final / (d.runoffValid || 1) * 100).toFixed(1)}%）` : "—"}</td>` : ""}<td>${c.won ? "当選" : "落選"}</td></tr>`).join("")}</tbody></table></div>` : `<p class="note">候補者ごとの得票は残していない（直近4回まで）。</p>`}`; }).join("");
      }
      else if (e.kind === "referendum") body += `<p>${esc(Data.amendments[e.item].name)}：賛成${Math.round(e.rate * 100)}%。</p>`;
      else {
        const tv = Object.values(e.parties).reduce((a, x) => a + x.votesPr, 0) || 1;
        body += `<table class="ptable"><thead><tr><th>党</th><th>選挙区</th><th>比例</th><th>計</th><th>前</th><th>比例の得票</th><th>得票率</th></tr></thead><tbody>${Object.entries(e.parties).sort((a, b) => (b[1].smd + b[1].pr) - (a[1].smd + a[1].pr)).map(([id, x]) => `<tr class="${id === "player" ? "me" : ""}"><td>${pname(id)}</td><td>${x.smd}</td><td>${x.pr}</td><td><b>${x.smd + x.pr}</b></td><td>${x.before ?? "—"}</td><td>${fmt(x.votesPr)}</td><td>${(x.votesPr / tv * 100).toFixed(1)}%</td></tr>`).join("")}</tbody></table>`;
      }
    } else if (t === "smd") {
      if (!e.districts) body += `<p class="note">古い選挙の選挙区ごとの結果は残していない（直近4回まで）。</p>`;
      else {
        const f = V.resultFilter;
        let ds = e.districts;
        if (f.block) ds = ds.filter(d => d.block === f.block);
        if (f.mine) ds = ds.filter(d => d.candidates.some(c => c.party === "player"));
        if (f.close) ds = ds.filter(d => d.candidates.length > 1 && (d.candidates[d.seats - 1].votes - (d.candidates[d.seats]?.votes || 0)) / (d.valid || 1) < .05);
        body += `<div class="compass-ctl"><label>ブロック${csel('data-in="resBlock"', [["", "すべて"], ...Object.entries(Data.blocks).map(([k, [n]]) => [k, n])], f.block || "")}</label><label><input type="checkbox" data-in="resMine" ${f.mine ? "checked" : ""}>自党の候補がいる</label><label><input type="checkbox" data-in="resClose" ${f.close ? "checked" : ""}>接戦（差5%未満）</label></div>
         <p class="mut">${ds.length}区</p>${ds.slice(0, 80).map(d => `<details class="dres"><summary><b>${esc(d.id)}</b> ${d.candidates.filter(c => c.won).map(c => `<span class="dot" style="background:${col(s, c.party)}"></span>${esc(sn(s, c.party))} ${esc(c.name)}`).join("、")}${d.runoff ? "（決選投票）" : ""}</summary><table class="ptable">${d.runoff ? `<thead><tr><th>党</th><th>候補</th><th>1回目</th><th>1回目の割合</th><th>決選</th><th>決選の割合</th><th>結果</th></tr></thead>` : ""}<tbody>${d.candidates.map(c => `<tr class="${c.party === "player" ? "me" : ""}"><td>${esc(sn(s, c.party))}</td><td>${esc(c.name)}</td><td>${fmt(c.votes)}</td><td>${(c.votes / (d.valid || 1) * 100).toFixed(1)}%</td>${d.runoff ? `<td>${c.final != null ? fmt(c.final) : "—"}</td><td>${c.final != null ? `${(c.final / (d.runoffValid || 1) * 100).toFixed(1)}%` : "—"}</td>` : ""}<td>${c.won ? "当選" : `惜敗率${c.ratio}%${c.prRevived ? "・比例復活" : ""}`}</td></tr>`).join("")}</tbody></table>${d.runoff ? `<p class="note">決選投票：落ちた候補の票は進んだ候補に路線の近さで割れ、どちらからも遠い分は棄権になる。惜敗率は1回目の票で計算する。</p>` : ""}${d.districtRule === "pr" ? `<p class="note">中選挙区比例代表制：政党名票と候補者名票を合わせた政党の得票で区の議席を比例配分し、党の中では候補者名票の多い順に当選する。</p>` : ""}${["stv","av","decreasing"].includes(d.ballot) ? `<p class="note">順位を付けた票を移して数える。余った票と落選者の票は、同じ党の候補を先に、次に路線の近い党の候補へ移り、遠い分は棄権になる。</p>` : ""}</details>`).join("")}${ds.length > 80 ? `<p class="note">ほか${ds.length - 80}区（絞り込みで表示）。</p>` : ""}`;
      }
    } else if (t === "block") {
      // 23.15 配分の計算表。方式名を持たない古い参院選の記録だけ、得票からドント式で作り直す
      // （参院の配分はドント式だけだった）。最大剰余法は商を持たないので、方式名がある記録は作り直さない
      const blocks = (e.blocks || []).map(b => {
        if (b.quotients || b.method || e.kind !== "upper") return b;
        const ids = Object.keys(b.parties), cols = Math.max(4, Math.max(0, ...ids.map(id => b.parties[id].seats)) + 1), M = Data.allocMethods.dhondt;
        return { ...b, method: M.name, methodKey: "dhondt", divisors: Array.from({ length: cols }, (_, n) => M.d(n)), quotients: ids.map(id => ({ party: id, q: Array.from({ length: cols }, (_, n) => Math.round(b.parties[id].votes / M.d(n))) })) };
      });
      const methodOf = b => Data.allocMethods[b.methodKey] || Object.values(Data.allocMethods).find(m => m.name === b.method);
      if (blocks.some(b => b.quotients)) body += `<p class="note">配分の計算表：得票を除数で割った商の大きい順に議席を配る。緑の商が当選した分。自党の当選分は緑に赤枠を付ける。</p>`;
      if (blocks.some(b => methodOf(b)?.kind === "lr")) body += `<p class="note">配分の計算表（最大剰余法）：得票を基数で割った整数部を配り、残りを剰余の大きい順に配る。剰余で得た議席に印を付ける。</p>`;
      body += blocks.map(b => { const divs = b.quotients ? (b.divisors || [1, 2, 3, 4]) : []; const M = methodOf(b);
        const head = `<h3>${esc(b.name)}（定数${b.seats}${b.method ? `・${esc(b.method)}` : ""}）</h3>${(() => { const sb = b.shortBy || (b.listShort ? { player: b.listShort } : {}); const t = Object.entries(sb).map(([id, n]) => `${id === "player" ? "自党" : pname(id)}の名簿が足りず、${n}議席は他党に回った。`).join("");
          const th = b.thresholdExcluded?.length ? `<p class="note warn-note">阻止条項（全国比例得票の見込み${b.threshold || 3}%未満）のため比例議席の配分から外れた党：${b.thresholdExcluded.map(id => pname(id)).join("、")}。得票は表示するが商は持たない。</p>` : "";
          const uni = b.allocGroups?.length ? `<p class="note">統一名簿：${b.allocGroups.map(g => `${g.parties.map(id => pname(id)).join("＋")}（合わせて${fmt(g.votes)}票・${g.seats}議席）`).join("、")}。まず組へ配り、次に組の中で分ける。下の表は組の中の配分で、組への配分は表の下に出す。</p>` : "";
          return (t ? `<p class="note warn-note">${t}</p>` : "") + th + uni + (b.cutoff && M?.kind !== "lr" ? `<p class="note">当選ライン（最後に議席を得た商）：${fmt(b.cutoff)}票。これ以上の商が当選。</p>` : ""); })()}`;
        const groupTables = (b.allocGroups || []).map(g => {
          const names = g.parties.map(id => pname(id)).join("＋");
          if (g.quotients) { const q = g.quotients; return `<p class="note">統一名簿の組への配分（${names}）：得票${fmt(g.votes)}票、${g.seats}議席${g.start ? `（選挙区${g.start}議席から数え始める）` : ""}</p><div class="tscroll"><table class="ptable alloc"><thead><tr><th>組</th><th>得票</th><th>議席</th>${q.q.map((_, k) => `<th>${k + 1}議席目</th>`).join("")}</tr></thead><tbody><tr><td>${names}</td><td>${fmt(g.votes)}</td><td><b>${g.seats}</b></td>${q.q.map((v, k) => `<td class="${q.won[k] ? "won" : q.blocked[k] ? "short" : ""}" title="除数${q.divisors[k]}${q.blocked[k] ? "。名簿が足りず、他党に回った" : ""}">${v == null ? "—" : fmt(v)}</td>`).join("")}</tr></tbody></table></div>`; }
          if (g.remainder) { const r = g.remainder; return `<p class="note">統一名簿の組への配分（${names}）：得票${fmt(g.votes)}票、基数で割った値${r.raw.toFixed(3)}、整数部から${r.base}議席、剰余で${r.extra > 0 ? `+${r.extra}` : "0"}議席、計${g.seats}議席。</p>`; }
          return "";
        }).join("");
        const rows = Object.entries(b.parties).filter(([, x]) => x.votes > 0).sort((a, c) => c[1].votes - a[1].votes);
        if (M?.kind === "lr") {
          const tv = rows.reduce((a, [, x]) => a + x.votes, 0), quota = b.quota || M.quota(tv, b.seats);
          return head + `<p class="note">基数：${fmt(Math.round(quota))}票（${esc(M.label)}）${b.allocGroups?.length ? "。統一名簿の組の中では、組の得票と組の議席で求めた基数を使う" : ""}</p><div class="tscroll"><table class="ptable alloc"><thead><tr><th>党</th><th>得票</th><th>基数で割った値</th><th>整数部から得た議席</th><th>剰余</th><th>剰余で得た議席</th><th>議席</th></tr></thead><tbody>${rows.map(([id, x]) => { const rem = b.remainders?.find(y => y.party === id), raw = rem ? rem.raw : quota > 0 ? x.votes / quota : 0, fl = rem ? rem.floor : Math.floor(raw), base = rem?.base ?? Math.max(0, fl - (rem?.start || 0)), extra = rem?.extra ?? x.seats - base;
            if (rem?.excluded) return `<tr class="${id === "player" ? "me" : ""}"><td>${pname(id)}</td><td>${fmt(x.votes)}</td><td>—</td><td>—</td><td>—</td><td>—</td><td><b>${x.seats}</b></td></tr>`;
            return `<tr class="${id === "player" ? "me" : ""}"><td>${pname(id)}</td><td>${fmt(x.votes)}</td><td${rem?.quota && Math.round(rem.quota) !== Math.round(quota) ? ` title="組の中の基数${fmt(Math.round(rem.quota))}票"` : ""}>${raw.toFixed(3)}</td><td>${base}</td><td>${fmt(rem ? rem.remainder : Math.round(x.votes - fl * quota))}</td><td class="${extra > 0 ? "won" : ""}">${extra > 0 ? `+${extra}` : "—"}</td><td><b>${x.seats}</b>${x.elected?.length ? `<br><small>${x.elected.map(esc).join("、")}</small>` : ""}</td></tr>`; }).join("")}</tbody></table></div>` + groupTables;
        }
        return head + `<div class="tscroll"><table class="ptable alloc"><thead><tr><th>党</th><th>得票</th><th>議席</th>${divs.map(d => `<th>${typeof d === "string" ? esc(d) : `÷${d}`}</th>`).join("")}</tr></thead><tbody>${rows.map(([id, x]) => { const q = b.quotients?.find(y => y.party === id); return `<tr class="${id === "player" ? "me" : ""}"><td>${pname(id)}</td><td>${fmt(x.votes)}</td><td><b>${x.seats}</b>${x.elected?.length ? `<br><small>${x.elected.map(esc).join("、")}</small>` : ""}</td>${divs.map((_, k) => { const v = q?.q[k]; const won = q?.won ? !!q.won[k] : k < x.seats, lost = q?.blocked ? !!q.blocked[k] : !won && b.cutoff && v != null && v >= b.cutoff;
          const title = q?.excluded ? "阻止条項で配分から外れた" : lost ? "名簿が足りず、他党に回った" : q?.divisors?.[k] != null ? `除数${q.divisors[k]}${q.start ? `（選挙区${q.start}議席から数え始める）` : ""}` : "";
          return `<td class="${won ? "won" : lost ? "short" : ""}" ${title ? `title="${title}"` : ""}>${v === null || v === undefined ? "—" : fmt(v)}</td>`; }).join("")}</tr>`; }).join("")}</tbody></table></div>` + groupTables; }).join("");
    } else if (t === "mine") {
      const rows = (e.districts || []).flatMap(d => d.candidates.filter(c => c.party === "player").map(c => `<tr><td>${esc(c.name)}</td><td>${esc(d.id)}</td><td>${fmt(c.votes)}${d.runoff && c.final != null ? `<br><small>決選 ${fmt(c.final)}</small>` : ""}</td><td>${c.won ? "当選" : c.prRevived ? `比例復活（惜敗率${c.ratio}%）` : `落選（惜敗率${c.ratio}%）`}</td></tr>`)).join("");
      const pr = (e.blocks || []).flatMap(b => (b.parties.player?.elected || []).map(n => `<li>${esc(b.name)}：${esc(n)}</li>`)).join("");
      body += `${rows ? `<table class="ptable"><thead><tr><th>候補</th><th>選挙区</th><th>得票</th><th>結果</th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="note">選挙区の候補はいなかった。</p>`}<h3>比例の当選者</h3>${pr ? `<ul>${pr}</ul>` : `<p class="note">いない。</p>`}<p class="note">落選した候補は元職として候補者の一覧に残る。</p>`;
    }
    return `<div class="overlay" role="dialog" aria-modal="true"><div class="sheet2 wide"><div class="sheet2-h"><h2>${NAME[e.kind] || "選挙"}の結果（${Sim.util.dateText(e.t)}）</h2><button class="btn ghost" data-act="sheetClose">閉じる</button></div><div class="sheet2-b">${body}</div></div></div>`;
  }
  Object.assign(H, {
    elecNext() {
      const E = V.elec; if (E.idx < E.list.length - 1) { E.idx++; UI.c.draw(); return; }
      V.screen = "game"; V.elec = null; V.tab = "desk";
      const s = S(); if (s.talks) V.sheet = { kind: "talks" };
      else if (s.review && Sim.util.ym(s.t).m === 12) V.sheet = { kind: "review" };
      UI.c.draw(); window.scrollTo(0, 0);
    },
    elecDetail(d) { V.screen = "game"; const s = S(); V.elec = null; V.sheet = { kind: "result", idx: +d.k, then: s.talks ? "talks" : null }; V.resultTab = "all"; UI.c.draw(); },
    resTab(d) { V.resultTab = d.k; UI.c.draw(); },
  });
  function onInput(t) {
    const k = t.dataset.in;
    if (k === "resBlock") V.resultFilter.block = t.value || null;
    else if (k === "resMine") V.resultFilter.mine = t.checked;
    else if (k === "resClose") V.resultFilter.close = t.checked;
    else return false;
    UI.c.draw(); return true;
  }
  UI.election = { html, animate, detailSheet, onInput };
})();
