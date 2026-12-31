"use strict";
// 仕様 12.4 選挙区モデル、19.2 参院選、12章 補欠選挙、23.15 結果の記録
(() => {
  const { clamp, sum, A2, ym } = Sim.util;
  const T = () => Data.TUNING;

  // 決定的な疑似乱数（名前づけなど、乱数の状態を進めたくない場面）
  const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
  function fakeName(key) {
    const a = Data.surnames, gm = Data.givenM, gf = Data.givenF;
    const h1 = hash(key + "s"), h2 = hash(key + "g"), f = hash(key + "f") < .25;
    return `${a[Math.floor(h1 * a.length)]} ${(f ? gf : gm)[Math.floor(h2 * (f ? gf : gm).length)]}`;
  }

  // 12.4 いまの衆院の制度から選挙区を作る
  // 部品は分ける：区の単位 districtUnit（single／grouped＝小選挙区を約4区ずつ束ねる81区の形／
  // prefecture＝47都道府県そのまま／balanced＝大きな県は分け小さい県は隣と合わせて定数3〜5にそろえる）、
  // 定数の幅 magnitude・magnitudeMin・magnitudeMax、区の中で議席を分ける方法 districtRule（sntv／pr）、
  // 比例の層 prSeats。どれか1つを変える法案は、ほかの部品を変えない
  const unitOf = L => L.districtUnit || (L.district === "large" ? "prefecture" : L.district === "multi" ? "grouped" : "single");
  function buildDistricts(S) {
    const L = S.lowerSystem, base = Data.districts.map(d => ({ ...d, voters: S.population?.voters[d.id] ?? d.voters }));
    if (L.smdSeats <= 0) return [];
    const unit = unitOf(L);
    const short = pref => pref === "北海道" ? pref : pref.replace(/[都府県]$/, "");
    const mk = (part, id) => ({ id, pref: part[0].pref, prefs: [...new Set(part.map(x => x.pref))], block: part[0].block, type: part[0].type, voters: sum(part.map(x => x.voters)), weight: part.length, members: part.map(x => x.id) });
    let groups = [];
    if (unit === "grouped" || unit === "prefecture") {
      const byPref = {};
      for (const d of base) (byPref[d.pref] = byPref[d.pref] || []).push(d);
      for (const [pref, list] of Object.entries(byPref)) {
        // grouped は小選挙区を隣り合う順に連続して束ねる。区の数は比例の層の有無で変わらない
        // （81区のまま比例を廃止すると、定数が3〜8人になる）
        const k = unit === "prefecture" ? 1 : Math.max(1, Math.min(list.length, Math.round(list.length / (L.magnitude || 4))));
        for (let i = 0; i < k; i++) {
          const part = list.slice(Math.floor(i * list.length / k), Math.floor((i + 1) * list.length / k));
          if (part.length) groups.push(mk(part, unit === "prefecture" ? pref : `${short(pref)}${i + 1}区`));
        }
      }
    } else if (unit === "balanced") {
      const min = L.magnitudeMin || 3, max = L.magnitudeMax || 5;
      let n = Math.round(L.smdSeats / (L.magnitude || 4));
      n = Math.max(Math.ceil(L.smdSeats / max), Math.min(Math.floor(L.smdSeats / Math.max(1, min)) || n, n));
      const tv = sum(base.map(d => d.voters));
      // 隣り合う県の順に並べ直す（小さい県は隣と合わせる）
      const prefOrder = ["北海道","青森県","岩手県","宮城県","秋田県","山形県","福島県","茨城県","栃木県","群馬県","埼玉県","千葉県","神奈川県","山梨県","東京都","新潟県","富山県","石川県","福井県","長野県","岐阜県","静岡県","愛知県","三重県","滋賀県","京都府","奈良県","和歌山県","大阪府","兵庫県","鳥取県","島根県","岡山県","広島県","山口県","徳島県","香川県","愛媛県","高知県","福岡県","佐賀県","長崎県","熊本県","大分県","宮崎県","鹿児島県","沖縄県"];
      const ordered = prefOrder.flatMap(pf => base.filter(d => d.pref === pf));
      const chunk = target => { const out = []; let cur = [], v = 0;
        for (const d of ordered) { cur.push(d); v += d.voters; if (v >= target) { out.push(cur); cur = []; v = 0; } }
        if (cur.length) { if (out.length && v < target * .45) out[out.length - 1].push(...cur); else out.push(cur); }
        return out; };
      let lo = tv / (n * 2), hi = tv / Math.max(1, n / 2), best = chunk(tv / n);
      for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2, c = chunk(mid);
        if (Math.abs(c.length - n) < Math.abs(best.length - n)) best = c;
        if (c.length > n) lo = mid; else hi = mid; }
      // 区の数を n に合わせる（大きい区を割る／小さい区を隣と合わせる）
      while (best.length > n) { let bi = 0, bv = Infinity;
        best.forEach((c, i) => { const v = sum(c.map(x => x.voters)); if (v < bv) { bv = v; bi = i; } });
        const j = bi === 0 ? 1 : bi - 1; best[j] = j < bi ? [...best[j], ...best[bi]] : [...best[bi], ...best[j]]; best.splice(bi, 1); }
      while (best.length < n) { let bi = -1, bv = -1;
        best.forEach((c, i) => { const v = sum(c.map(x => x.voters)); if (c.length > 1 && v > bv) { bv = v; bi = i; } });
        if (bi < 0) break; const c = best[bi], half = Math.ceil(c.length / 2); best.splice(bi, 1, c.slice(0, half), c.slice(half)); }
      const seen = {};
      groups = best.map(part => { const prefs = [...new Set(part.map(x => x.pref))];
        const main = prefs.map(pf => [pf, sum(part.filter(x => x.pref === pf).map(x => x.voters))]).sort((a, b) => b[1] - a[1])[0][0];
        seen[main] = (seen[main] || 0) + 1;
        const id = prefs.length > 1 ? `${prefs.map(short).join("・")}区` : `${short(main)}${seen[main]}区`;
        return mk(part, id); });
      const ids = {}; for (const g of groups) { if (ids[g.id]) g.id += "・" + (++ids[g.id]); else ids[g.id] = 1; }
    } else {
      groups = base.map(d => ({ ...d, prefs: [d.pref], weight: 1, members: [d.id] }));
      while (groups.length > L.smdSeats) {
        // 統合は1区に集中させない。同じ県で隣り合う区のうち、合わせた有権者が
        // 最も少ない組み合わせから統合する（県内に対がなければ隣り合う区どうし）
        let best = -1, bestVoters = Infinity;
        for (let i = 0; i + 1 < groups.length; i++) {
          if (groups[i].pref !== groups[i + 1].pref) continue;
          const v = groups[i].voters + groups[i + 1].voters;
          if (v < bestVoters) { bestVoters = v; best = i; }
        }
        if (best < 0) for (let i = 0; i + 1 < groups.length; i++) {
          const v = groups[i].voters + groups[i + 1].voters;
          if (v < bestVoters) { bestVoters = v; best = i; }
        }
        const a = groups[best], b = groups[best + 1];
        a.voters += b.voters; a.weight += b.weight; a.members = [...a.members, ...b.members];
        a.prefs = [...new Set([...(a.prefs || [a.pref]), ...(b.prefs || [b.pref])])];
        a.id = a.id.replace(/(\d+)$/, "$1・") + b.id.replace(/^\D+/, "");
        groups.splice(best + 1, 1);
      }
      const letter = n => String.fromCharCode(97 + n);
      while (groups.length < L.smdSeats) {
        const g = groups.reduce((m, x) => x.voters > m.voters ? x : m, groups[0]);
        const baseId = g.base || g.id, sibs = groups.filter(x => (x.base || x.id) === baseId);
        if (!g.base) { g.base = baseId; g.id = baseId + letter(0); }
        g.voters /= 2; g.weight /= 2;
        groups.splice(groups.indexOf(g) + 1, 0, { ...g, id: baseId + letter(sibs.length), members: [...g.members], split: true });
      }
      groups.forEach(g => g.seats = 1); return groups;
    }
    // 定数は有権者数で配る（最大剰余）。balanced は定数の幅の中に収める。合計は選挙区定数に合わせる
    // grouped／prefecture は束ねた小選挙区の数で配る（81区のまま比例を廃止すると定数3〜8、
    // 都道府県そのまま465議席では鳥取3・東京49程度）。balanced は有権者数で配る
    const basis = g => unit === "balanced" ? g.voters : g.weight;
    const tv = sum(groups.map(basis)) || 1, quotaSeats = L.smdSeats;
    const raw = groups.map(g => quotaSeats * basis(g) / tv);
    // 定数が区の数×幅と合わない制度でも、合計は定数に合わせる。
    // 幅の下限で合計が定数を超える場合は下限を下げ（定数0の区は出さない）、
    // 上限で合計が定数に届かない場合は上限を上げる
    const lo = Math.min(unit === "balanced" ? (L.magnitudeMin || 3) : 1, Math.floor(quotaSeats / groups.length));
    const hi = Math.max(unit === "balanced" ? (L.magnitudeMax || 5) : Infinity, Math.ceil(quotaSeats / groups.length));
    groups.forEach((g, i) => g.seats = Math.max(lo, Math.min(hi, Math.round(raw[i]))));
    let diff = quotaSeats - sum(groups.map(g => g.seats));
    const order = groups.map((g, i) => [raw[i] - g.seats, i]).sort((a, b) => b[0] - a[0]);
    for (let k = 0, guard = 0; diff !== 0 && guard < 10000; k = (k + 1) % order.length, guard++) {
      const g = groups[diff > 0 ? order[k][1] : order[order.length - 1 - k][1]];
      if (diff > 0 && g.seats < hi) { g.seats++; diff--; }
      else if (diff < 0 && g.seats > lo) { g.seats--; diff++; }
    }
    return groups.filter(g => g.seats > 0);
  }

  const regional = (id, d) => {
    const r = Data.regional[id]; if (!r) return 1;
    const prefs = d.prefs || [d.pref];
    const pm = prefs.reduce((a, p) => a + (r.pref[p] || 1), 0) / prefs.length;
    return (r.type[d.type] || 1) * pm;
  };
  // 地方組織は組織の届き方として支持率（得票見込み）に入っている。選挙区の強さに重ねない
  // 選挙区ごとの地盤のばらつき（決定的。0.65〜1.35）
  const base = (p, d) => 1 - Data.TUNING.LOCAL_VARIANCE / 2 + Data.TUNING.LOCAL_VARIANCE * hash(`${d.id}:${p.id}`);
  const smdFactor = id => (Data.regional[id] && Data.regional[id].smd) || 1;
  const strength = (S, p, d) => Math.max(.01, p.voteForecast ?? p.support) * regional(p.id, d) * base(p, d) * smdFactor(p.id) * (p.id === "player" ? Sim.stronghold.mult(S, d) : 1); // 22.7 自党の地盤は地域ごとの分布として別に効く

  // 12.4 各党が候補者を立てる選挙区（他党）。同じ連立・統一会派の党は同じ選挙区に立てない
  // 比較第一党（衆院の議席が最も多い党）と野党第一党（与党を除いて最も多い党）。自党は含めない
  function bigTwo(S) {
    const all = Sim.state.alive(S).filter(id => !S.parties[id].independent), gov = S.government?.coalition || [];
    const by = list => [...list].sort((a, b) => S.parties[b].lower - S.parties[a].lower)[0];
    const first = by(all), opp = by(all.filter(id => !gov.includes(id) && id !== first));
    return [first, opp].filter(id => id && id !== "player");
  }
  // 返り値：党ID → Map（選挙区ID → 立てる人数）。複数人区では他党も複数立てる。
  // 人数は、その区で見込める議席の割合から決める（同じ党の候補は票を分け合う）
  function rivalCandidacy(S, districts) {
    const out = {}, gov = S.government, L = S.lowerSystem;
    const ids = Sim.state.rivals(S);
    const scale = L.smdSeats / 289;
    const allies = id => {
      const set = new Set();
      if (gov && gov.coalition.includes(id)) gov.coalition.forEach(x => set.add(x));
      const p = S.parties[id]; if (p.bloc) set.add(p.bloc);
      for (const x of ids) if (S.parties[x].bloc === id) set.add(x);
      set.delete(id); return set;
    };
    const taken = {};
    const sorted = [...ids].sort((a, b) => S.parties[a].smdCandidates - S.parties[b].smdCandidates);
    const big = bigTwo(S);
    const totals = {}; for (const d of districts) totals[d.id] = sum(Sim.state.alive(S).map(id => strength(S, S.parties[id], d))) || 1;
    const totalStrength = d => totals[d.id];
    for (const id of sorted) {
      const p = S.parties[id];
      // 候補者の総数。比較第一党・野党第一党はほぼ全区に立て、複数人区では複数立てる
      let budget = big.includes(id) ? Math.max(districts.length, Math.round(L.smdSeats * .95))
        : Math.min(L.smdSeats, Math.max(Math.round(p.smdCandidates * scale * (S.schedule.wind > 0 ? 1.05 : 1)),
            districts.some(d => d.seats > 1) ? Math.round(districts.length * Math.min(1, (p.voteForecast ?? p.support) / 14) * (L.districtRule === "pr" || ["limited","complete","partyBlock"].includes(L.ballot) ? 2.2 : 1)) : 0));
      const al = allies(id);
      const ranked = districts.map(d => ({ d, s: strength(S, p, d) })).sort((a, b) => b.s - a.s);
      out[id] = new Map();
      const desiredCache = {};
      const desired = d => { if (desiredCache[d.id] != null) return desiredCache[d.id]; const v = (() => {
        if (d.seats === 1) return 1;
        const share = strength(S, p, d) / totalStrength(d);
        let n = Math.round(share * d.seats * 1.55); // 見込める議席より少し多めに立てる
        if (big.includes(id)) n = Math.max(1, n);
        else if (share * d.seats >= .35) n = Math.max(1, n);
        // 名簿・連記・ブロックでは、他党も名簿をそろえる（自党だけ定数まで立てて有利にならない）
        if (L.districtRule === "pr" && share >= .03) n = d.seats;
        else if (["limited","complete","cumulative","partyBlock"].includes(L.ballot) && share >= .07) n = d.seats;
        else if (["stv","decreasing"].includes(L.ballot) && share * d.seats >= .5) n = Math.min(d.seats, n + 1);
        return Math.max(0, Math.min(d.seats, n));
      })(); desiredCache[d.id] = v; return v; };
      // 複数人区では、区ごとに決めた人数を総数の上限で削らない。
      // 上限が先に尽きると、強い区だけ名簿がそろい、残りの区では他党が立たなくなる
      if (districts.some(d => d.seats > 1)) budget = Math.max(budget, sum(districts.map(d => desired(d))));
      // まず1人ずつ強い区から立て、次に2人目以降を足す
      for (let round = 1; round <= Math.max(1, ...districts.map(d => d.seats)); round++) {
        for (const { d } of ranked) {
          if (budget <= 0) break;
          if (desired(d) < round) continue;
          if (round === 1 && (taken[d.id] || []).some(x => al.has(x)) && d.seats === 1) continue;
          out[id].set(d.id, round); budget--;
          if (round === 1) (taken[d.id] = taken[d.id] || []).push(id);
        }
      }
    }
    for (const [did, cand] of Object.entries(Sim.local.governorCandidateDistricts(S, "lower", districts))) {
      if (out[cand.party] && !out[cand.party].has(did)) out[cand.party].set(did, 1);
    }
    return out;
  }

  // 12.4 野党の候補者統一。他党の野党どうしは、与党候補に勝つために1人区で候補を一本化することがある。
  // 絶対ではなく、条件と確率で起きる。路線が近いほど、逆転できる区ほど、降りる党が小さいほど、
  // 立てる党が現職の区ほど調整がまとまりやすい。抽選は区・党の組み合わせで決定的にし、
  // 見込み（dry）と本番で同じ結果になるようにする（乱数の状態は進めない）。
  // 自党は対象にしない（自党が加わる調整は選挙協力 28.5 でプレイヤーが決める）。
  // running: 区ID -> 立てる予定の他党の集合。playerRaw: 区ID -> 自党候補の見込みの強さ（与党側のときだけ相手になる）
  // 返り値 drops: 区ID -> [{ party, to, rate }]（降りる党、立てる党、票の移りの割合）
  function oppositionUnification(S, districts, running, playerRaw = {}, opts = {}) {
    const govSide = new Set([...(S.government?.coalition || []), ...(S.government?.outside || [])]);
    const isOpp = id => id !== "player" && !govSide.has(id) && !S.parties[id]?.independent && S.parties[id]?.alive !== false;
    const planned = {};
    for (const d of districts) for (const id of running[d.id] || []) planned[id] = (planned[id] || 0) + 1;
    // 12.4 共闘の機運：与党側が強いほど一本化がまとまりやすくなる（路線の一致度の下限は緩めない）
    const ky = Sim.deals.kyoto(S), mom = ky.momentum;
    const cap = id => Math.max(1, Math.ceil((planned[id] || 0) * (opts.capRatio ?? Math.min(.95, T().UNIFY_DROP_CAP + .15 * mom))));
    // districtState は衆院の現職。参院の統一の見込みには使わない（区名が重なっても漏らさない）
    const lowerIncumbent = (id, d) => opts.house !== "upper" && S.districtState[d.id]?.incumbent === id;
    const rawOf = (id, d) => strength(S, S.parties[id], d) * (lowerIncumbent(id, d) ? T().INCUMBENT_BONUS : 1);
    const chances = [];
    for (const d of districts) {
      if (d.seats !== 1) continue; // 一本化が効くのは1人区だけ
      const ids = [...(running[d.id] || [])];
      const opp = ids.filter(isOpp);
      if (opp.length < 2) continue;
      // 相手は与党側で最も強い候補（自党が与党側で立っている区は自党も含める）
      let gov = Math.max(0, ...ids.filter(id => govSide.has(id)).map(id => rawOf(id, d)));
      if (govSide.has("player")) gov = Math.max(gov, playerRaw[d.id] || 0);
      if (gov <= 0) continue; // 与党候補がいない区では、勝つために寄せる理由がない
      const inc = opts.house !== "upper" ? S.districtState[d.id]?.incumbent : null;
      // 立てる党：野党の現職がいれば現職不可侵でその党、いなければ野党で最も強い党
      const runner = opp.includes(inc) ? inc : opp.reduce((a, b) => rawOf(b, d) > rawOf(a, d) ? b : a);
      const runnerRaw = rawOf(runner, d);
      if (runnerRaw >= gov * (T().UNIFY_SAFE + .10 * mom)) continue; // 単独で勝てる見込みなら調整しない（機運が高いと固める調整もする）
      const govCand = Sim.local.governorCandidateDistricts(S, opts.house || "lower", [d])[d.id]; // 22.9 元知事は統一で降りない
      const members = opp.filter(id => id !== runner && id !== inc && id !== govCand?.party
        && A2(S.parties[runner].axes, S.parties[id].axes) >= T().UNIFY_A2
        && rawOf(id, d) < gov * (T().UNIFY_MEMBER_MAX + .05 * mom)); // 自分でも勝てる見込みのある党は降りない
      if (!members.length) continue;
      // 一本化した見込み。降りた党の票は全部は移らない（移りの割合は路線の近さで決まる）
      const rateOf = id => .5 + .5 * A2(S.parties[runner].axes, S.parties[id].axes);
      const est = runnerRaw + sum(members.map(id => rawOf(id, d) * T().PARTNER_TRANSFER * rateOf(id)));
      if (est < gov * (T().UNIFY_REACH - .10 * mom)) continue; // 寄せても届かない区では調整がまとまらない
      for (const id of members) {
        const a2 = A2(S.parties[runner].axes, S.parties[id].axes);
        let w = (a2 - .35) * 1.3; // 路線が近いほどまとまりやすい
        if (runnerRaw < gov && est >= gov) w += .25; // 一本化で逆転できる区
        else if (runnerRaw >= gov) w += .05; // すでに先行している区を固める
        else w -= .05; // 寄せてもまだ届かない区
        if (rawOf(id, d) > runnerRaw * .5) w -= .10; // 立てる党に近い大きさの党は降りにくい
        if (inc === runner) w += .15; // 現職不可侵
        w += mom * T().KYOTO_UNIFY_MAX; // 共闘の機運：与党側が強いほど寄せ合う
        w = clamp(w, .05, .97);
        chances.push({ district: d.id, party: id, to: runner, rate: rateOf(id), w, flip: est / gov });
      }
    }
    // 逆転に近い区から調整を決める。1つの党が降りる区数には上限がある
    chances.sort((a, b) => b.flip - a.flip);
    const drops = {}, droppedCount = {};
    for (const c of chances) {
      if ((droppedCount[c.party] || 0) >= cap(c.party)) continue;
      if (hash(`unify:${c.district}:${c.party}:${c.to}`) >= c.w) continue; // 調整がまとまらなかった区
      (drops[c.district] = drops[c.district] || []).push({ party: c.party, to: c.to, rate: c.rate });
      droppedCount[c.party] = (droppedCount[c.party] || 0) + 1;
    }
    return drops;
  }
  const unifyPartners = (drops, districtId, partyId) => (drops[districtId] || []).filter(x => x.to === partyId);

  // 12.5 票の移り先の重み。同じ党の残りの候補を先にし、他党は路線の近さで分け合い、
  // どちらからも遠い分は棄権になる（全部は移らない）
  function transferWeights(S, from, targets) {
    return targets.map(c => {
      if (c.party === from.party) return 2.2;
      const a2 = A2(S.parties[from.party].axes, S.parties[c.party].axes);
      return Math.max(0, a2 - T().RUNOFF_FLOOR) ** T().RUNOFF_POWER;
    });
  }
  function moveVotes(S, from, amount, targets, decay = 1) {
    if (!targets.length || amount <= 0) return;
    const w = transferWeights(S, from, targets), tot = sum(w) + T().RUNOFF_ABSTAIN;
    targets.forEach((c, i) => c.current += amount * decay * w[i] / tot);
  }
  // 単記移譲式・選択投票制の開票。quota に達した候補の余りと、最下位の票を移す
  function countTransferable(S, list, seats, valid, decreasing = false) {
    const quota = valid / (seats + 1) + 1;
    list.forEach(c => { c.current = c.votes; c.won = false; });
    let alive = [...list];
    while (list.filter(c => c.won).length < seats && alive.length) {
      const rest = seats - list.filter(c => c.won).length;
      if (alive.length <= rest) { alive.forEach(c => c.won = true); break; }
      alive.sort((a, b) => b.current - a.current);
      const top = alive[0];
      if (top.current >= quota) {
        top.won = true; alive = alive.filter(c => c !== top);
        // 逓減連記：2順位へ移る票は1/2票、3順位は1/3票（移るたびに価値を下げる）
        moveVotes(S, top, top.current - quota, alive, decreasing ? 1 / ((top.gen || 0) + 2) / (1 / ((top.gen || 0) + 1)) : 1);
        alive.forEach(c => c.gen = Math.max(c.gen || 0, (top.gen || 0) + 1));
        top.current = quota;
      } else {
        const low = alive[alive.length - 1];
        alive = alive.filter(c => c !== low);
        moveVotes(S, low, low.current, alive, decreasing ? 1 / ((low.gen || 0) + 2) / (1 / ((low.gen || 0) + 1)) : 1);
        alive.forEach(c => c.gen = Math.max(c.gen || 0, (low.gen || 0) + 1));
        low.final = Math.round(low.current);
      }
    }
    list.forEach(c => c.final = Math.round(c.current));
  }
  // 1つの選挙区の計算。noise=false なら乱数なしの見込み
  // ballot：single/runoff/twoRound/av（1人区）、limited/complete/cumulative/partyBlock/stv（複数人区）、
  // partyCandidate（中選挙区比例代表制。districtRule="pr" と組で使う）
  function runDistrict(S, d, cands, { noise, runoff = false, ballot = null, districtRule = "sntv", allocation = "dhondt" }) {
    ballot = ballot || (runoff ? "runoff" : "single");
    const turnout = clamp(Sim.indicators.turnoutRate(S) + (noise ? Sim.rng.range(S, -.04, .04) : 0), .3, .85);
    const valid = Math.round(d.voters * turnout);
    const list = cands.map(c => {
      const p = S.parties[c.party];
      let v = strength(S, p, d) / (c.split || 1); // 同じ党の複数候補は票を分け合う
      // 現職の上乗せは現職本人1人だけ。党で判定すると同じ党の候補全員に付き、
      // 参院の区名が衆院の区名と重なる場合に衆院現職の上乗せが参院へ漏れる
      if (!c.governor && c.incumbent) v *= T().INCUMBENT_BONUS;
      v *= c.quality || 1;
      v *= (1 + (c.bonus || 0));
      if (noise) v *= Sim.rng.range(S, .9, 1.1);
      return { ...c, raw: v };
    });
    const running = new Set(list.map(c => c.party));
    // 票が移るのは、選挙協力・野党統一で降りた党から、一本化した候補1人へだけ。
    // 候補者の数で割らず、協定のない党の票は路線が近くても漏れない
    const transferred = new Set();
    for (const id of Sim.state.alive(S)) {
      if (running.has(id)) continue;
      const baseV = strength(S, S.parties[id], d);
      for (const c of list) {
        const transfers = c.transfers || [
          ...(c.unifiedWith || []).map(party => ({ party, rate: c.partnerRate || 1 })),
          ...(c.partners || []).filter(party => !(c.unifiedWith || []).includes(party)).map(party => ({ party, rate: c.partnerRate || 1 })),
        ];
        for (const tr of transfers) {
          if (tr.party !== id) continue;
          const key = `${c.party}:${id}`;
          if (transferred.has(key)) continue; // 同じ党の2人目以降には二重に移さない
          transferred.add(key);
          c.raw += baseV * T().PARTNER_TRANSFER * (tr.rate ?? 1);
        }
      }
    }
    // 党ごとの票の山（候補者で分け合う前の大きさ）
    const pool = {};
    for (const c of list) pool[c.party] = (pool[c.party] || 0) + c.raw;
    const partyCount = {};
    for (const c of list) partyCount[c.party] = (partyCount[c.party] || 0) + 1;
    let marks = 1; // 有権者1人が書ける数
    if (d.seats > 1 && (ballot === "limited" || ballot === "complete" || ballot === "cumulative")) {
      marks = ballot === "limited" ? Math.max(1, d.seats - 1) : d.seats;
      const raw2 = list.map(() => 0);
      if (ballot === "cumulative") {
        // 定数分の票を、同じ候補者に重ねられる。支持者は質の高い候補に寄せる
        for (const [party, pv] of Object.entries(pool)) {
          const mine = list.map((c, i) => [c, i]).filter(([c]) => c.party === party);
          const w = mine.map(([c]) => (c.quality || 1) ** 3 * (1 + (c.popularity || 0) / 100));
          const tw = sum(w) || 1;
          mine.forEach(([, i], k) => raw2[i] += pv * marks * w[k] / tw);
        }
      } else {
        // 連記：自党の候補を先に書き、余った分は路線の近い他党の候補に書く
        list.forEach((c, i) => {
          const n = partyCount[c.party];
          raw2[i] += pool[c.party] * Math.min(1, marks / n) * (c.raw / Math.max(1e-9, pool[c.party]) * n);
        });
        for (const [party, pv] of Object.entries(pool)) {
          const left = marks - Math.min(marks, partyCount[party]);
          if (left <= 0) continue;
          const others = list.map((c, i) => [c, i]).filter(([c]) => c.party !== party);
          const w = others.map(([c]) => Math.max(0, A2(S.parties[party].axes, S.parties[c.party].axes) - .5));
          const tw = sum(w); if (!tw) continue;
          others.forEach(([, i], k) => raw2[i] += pv * left * w[k] / tw);
        }
      }
      list.forEach((c, i) => c.raw = raw2[i]);
    }
    const total = sum(list.map(c => c.raw)) || 1;
    list.forEach(c => { c.votes = Math.round(valid * marks * c.raw / total); c.share = c.raw / total; });
    list.sort((a, b) => b.votes - a.votes);
    let runoffValid = null;
    const finish = () => {
      const top = list[0]?.votes || 1;
      list.forEach(c => { c.ratio = c.won ? 1 : c.votes / (list.filter(x => x.won).sort((a, b) => a.votes - b.votes)[0]?.votes || top); });
      return { id: d.id, pref: d.pref, prefs: d.prefs || [d.pref], block: d.block, seats: d.seats, valid, runoff: !!d.runoff, runoffValid, ballot, districtRule, candidates: list };
    };
    // 中選挙区比例代表制：区の中で政党の得票（政党名票＋候補者名票）に応じて比例配分し、
    // 党の中では候補者名票の多い順に当選する（非拘束名簿）。候補者の人数が上限になる
    if (districtRule === "pr" && d.seats > 1) {
      // 無所属は候補者ごとに名簿1人の政党として扱う（票をまとめず、上限も1人）
      const entries = [];
      for (const id of [...new Set(list.map(c => c.party))]) {
        const mine = list.filter(c => c.party === id).sort((a, b) => b.votes - a.votes);
        if (S.parties[id].independent) for (const c of mine) entries.push({ party: id, votes: c.votes, cap: 1, mine: [c] });
        else entries.push({ party: id, votes: sum(mine.map(c => c.votes)), cap: mine.length, mine });
      }
      const alloc = allocate(entries.map(e => e.votes), d.seats, allocation, null, entries.map(e => e.cap));
      entries.forEach((e, i) => e.mine.forEach((c, k) => { c.won = k < alloc[i]; c.partyVotes = e.votes; c.partySeats = alloc[i]; }));
      list.sort((a, b) => (b.won - a.won) || b.votes - a.votes);
      return finish();
    }
    // 政党ブロック投票制：1位の名簿が区の全議席を取る
    if (ballot === "partyBlock" && d.seats > 1) {
      const ids = [...new Set(list.map(c => c.party))];
      const pv = ids.map(id => sum(list.filter(c => c.party === id).map(c => c.votes)));
      const winParty = ids[pv.indexOf(Math.max(...pv))];
      let takenSeats = 0;
      for (const c of list) { c.partyVotes = pv[ids.indexOf(c.party)]; c.won = c.party === winParty && takenSeats < d.seats; if (c.won) takenSeats++; }
      list.sort((a, b) => (b.won - a.won) || b.votes - a.votes);
      return finish();
    }
    if (((ballot === "stv" || ballot === "decreasing") && d.seats > 1) || (ballot === "av" && d.seats === 1)) {
      if (list.length > d.seats) countTransferable(S, list, d.seats, valid, ballot === "decreasing");
      else list.forEach(c => { c.won = true; c.final = c.votes; });
      list.sort((a, b) => (b.won - a.won) || (b.final || 0) - (a.final || 0));
      return finish();
    }
    if ((ballot === "runoff" || ballot === "twoRound") && d.seats === 1 && list.length > 2 && list[0].share < .5) {
      // 決選投票は上位2人、2回投票制は得票率12.5%以上の候補者（最低2人）が2回目に進む
      let adv = ballot === "runoff" ? list.slice(0, 2) : list.filter(c => c.share >= .125);
      if (adv.length < 2) adv = list.slice(0, 2);
      adv.forEach(c => c.current = c.votes * T().RUNOFF_RETAIN);
      for (const c of list.filter(x => !adv.includes(x))) moveVotes(S, c, c.votes, adv);
      adv.forEach(c => c.final = Math.round(c.current));
      runoffValid = sum(adv.map(c => c.final));
      adv.sort((a, b) => b.final - a.final);
      list.sort((a, b) => (adv.includes(b) - adv.includes(a)) || (b.final || 0) - (a.final || 0) || b.votes - a.votes);
      d.runoff = true;
      list.forEach((c, i) => c.won = i < d.seats);
      return finish();
    }
    list.forEach((c, i) => { c.won = i < d.seats; });
    return finish();
  }

  // 比例の配分
  // 23.15 結果画面の配分の計算表。除数法なら党ごとの商を cols 個まで持つ（最大剰余法は商を持たない）
  // 当選ライン：除数方式で、最後に議席を得た商（表で、どの商まで当選したかを示す）
  function cutoffOf(votes, alloc, method, start) {
    const M = Data.allocMethods[method] || Data.allocMethods.dhondt; if (M.kind !== "div") return null;
    let min = Infinity; votes.forEach((v, i) => { if (alloc[i] > 0 && v > 0) { const d = M.d(alloc[i] - 1 + (start ? start[i] : 0)); const q = d <= 0 ? Infinity : v / d; if (q < min) min = q; } });
    return isFinite(min) ? Math.round(min) : null;
  }
  // 配分の計算表は、実際の配分と同じ段階で作る。
  // 連用制は選挙区の当選数から除数を数え、統一名簿は組への配分と組の中の配分を分け、
  // 阻止条項で除かれた党は得票を出して商を持たず、名簿の上限で回った商には印を付ける
  function allocTable(ids, votes, method, cols, seats = 0, start = null, detail = {}) {
    const M = Data.allocMethods[method] || Data.allocMethods.dhondt;
    const alloc = detail.alloc || allocate(votes, seats, method, start, detail.caps || null);
    const caps = detail.caps || ids.map(() => Infinity);
    const eligible = detail.eligible || ids.map(() => true);
    const eff = votes.map((v, i) => eligible[i] ? v : 0);
    const groups = detail.groups?.length ? detail.groups : ids.map((_, i) => [i]);
    const groupAlloc = detail.groupAlloc || groups.map(g => sum(g.map(i => alloc[i])));
    const gVotes = groups.map(g => sum(g.map(i => eff[i])));
    const gStart = groups.map(g => sum(g.map(i => start ? start[i] : 0)));
    const gCaps = groups.map(g => sum(g.map(i => caps[i])));
    const cutoff = cutoffOf(gVotes, groupAlloc, method, gStart);
    const quota = M.kind === "lr" && seats > 0 ? M.quota(sum(eff), seats + (start ? sum(start) : 0)) : null;
    const quotientRow = (party, v, wonSeats, st, cap, ok, stageCutoff, nCols) => {
      const q = [], won = [], divisors = [], blocked = [];
      for (let n = 0; n < nCols; n++) {
        const d = M.d((st || 0) + n);
        divisors.push(+d.toFixed(1));
        const value = !ok || d <= 0 ? null : Math.round(v / d);
        q.push(value); won.push(!!ok && n < wonSeats);
        blocked.push(!!ok && n >= wonSeats && n >= cap && value != null && stageCutoff != null && value >= stageCutoff);
      }
      return { party, q, won, divisors, blocked, start: st || 0, cap: Number.isFinite(cap) ? cap : null, excluded: !ok };
    };
    const remainderRow = (party, v, wonSeats, st, cap, ok, rowQuota) => {
      const raw = ok && rowQuota > 0 ? v / rowQuota : 0, fl = Math.floor(raw);
      const base = ok ? Math.min(cap, Math.max(0, fl - (st || 0))) : 0;
      return { party, raw, floor: fl, remainder: Math.round((ok ? v : 0) - fl * (rowQuota || 0)), start: st || 0,
        base, extra: wonSeats - base, quota: rowQuota, cap: Number.isFinite(cap) ? cap : null, excluded: !ok };
    };
    // 組の中の配分の当選ライン（名簿不足で回った商の判定に使う）
    const innerCutoff = groups.map((g, gi) => g.length > 1
      ? cutoffOf(g.map(i => eff[i]), g.map(i => alloc[i]), method, g.map(i => start ? start[i] : 0)) : cutoff);
    const quotients = M.kind === "div" ? ids.map((id, i) => {
      const gi = groups.findIndex(g => g.includes(i));
      return quotientRow(id, votes[i], alloc[i], start ? start[i] : 0, caps[i], eligible[i], innerCutoff[gi], cols);
    }) : null;
    const remainders = quota ? ids.map((id, i) => {
      const gi = groups.findIndex(g => g.includes(i));
      // 統一名簿の組の中では、組の得票と組の議席で基数を求める
      const rowQuota = groups[gi].length > 1 ? M.quota(gVotes[gi], groupAlloc[gi] + gStart[gi]) : quota;
      return remainderRow(id, votes[i], alloc[i], start ? start[i] : 0, caps[i], eligible[i], rowQuota);
    }) : null;
    const allocGroups = groups.map((g, gi) => g.length > 1 ? {
      parties: g.map(i => ids[i]), votes: gVotes[gi], seats: groupAlloc[gi], start: gStart[gi],
      quotients: M.kind === "div" ? quotientRow(null, gVotes[gi], groupAlloc[gi], gStart[gi], gCaps[gi], true, cutoff, Math.max(cols, groupAlloc[gi] + 1)) : null,
      remainder: quota ? remainderRow(null, gVotes[gi], groupAlloc[gi], gStart[gi], gCaps[gi], true, quota) : null,
    } : null).filter(Boolean);
    return {
      method: M.name, methodKey: method, quota, cutoff, allocGroups,
      thresholdExcluded: ids.filter((_, i) => !eligible[i]),
      divisors: Array.from({ length: cols }, (_, n) => start?.some(x => x > 0) ? `${n + 1}議席目` : M.d ? +M.d(n).toFixed(1) : null),
      quotients, remainders,
    };
  }
  // 12.2 比例の配分。start は連用制で、選挙区で取った議席（そこから数え始める）。
  // caps は党ごとの上限（自党の名簿の人数）。上限に達した党は飛ばして配分を続けるので、
  // 名簿が足りない分は次の商の大きい他党に回り、定数の分はそのまま配られる
  function allocate(votes, seats, method, start = null, caps = null) {
    const M = Data.allocMethods[method] || Data.allocMethods.dhondt;
    if (M.kind === "lr") return largestRemainder(votes, seats, M, start, caps);
    const out = votes.map(() => 0);
    // 除数が0のとき（アダムズ式の1議席目）は、得票のある党を得票の順に先に選ぶ
    const quot = (v, i) => { if (caps && out[i] >= caps[i]) return -1; const d = M.d(out[i] + (start ? start[i] : 0)); return v <= 0 ? -1 : d <= 0 ? 1e15 + v : v / d; };
    for (let s = 0; s < seats; s++) {
      let best = -1, bv = -1;
      votes.forEach((v, i) => { const q = quot(v, i); if (q > bv) { bv = q; best = i; } });
      if (best < 0) break; out[best]++;
    }
    return out;
  }
  // 最大剰余法。連用制では、選挙区の議席を含めた全体を配り、選挙区の議席を引く（超過は0にして、残りを剰余の順に配り直す）
  function largestRemainder(votes, seats, M, start, caps = null) {
    const extra = start ? sum(start) : 0, total = seats + extra, tv = sum(votes);
    if (tv <= 0 || seats <= 0) return votes.map(() => 0);
    const q = M.quota(tv, total), raw = votes.map(v => v / q);
    let want = raw.map(Math.floor);
    let rest = total - sum(want);
    const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || votes[b[1]] - votes[a[1]]);
    for (let k = 0; rest > 0 && order.length; k = (k + 1) % order.length) { if (votes[order[k][1]] > 0) { want[order[k][1]]++; } rest--; }
    for (let k = order.length - 1; rest < 0; k = (k - 1 + order.length) % order.length) { if (want[order[k][1]] > 0) { want[order[k][1]]--; rest++; } }
    let out = want.map((w, i) => Math.min(caps ? caps[i] : Infinity, Math.max(0, w - (start ? start[i] : 0))));
    // 合計を比例の定数に合わせる。上限（名簿の人数）に達した党は飛ばし、剰余の順に他党へ回す
    let diff = seats - sum(out);
    const byRem = order.map(x => x[1]);
    for (let k = 0; diff > 0 && byRem.some(i => votes[i] > 0 && (!caps || out[i] < caps[i])); k = (k + 1) % byRem.length) { const i = byRem[k]; if (votes[i] > 0 && (!caps || out[i] < caps[i])) { out[i]++; diff--; } }
    for (let k = byRem.length - 1; diff < 0; k = (k - 1 + byRem.length) % byRem.length) { if (out[byRem[k]] > 0) { out[byRem[k]]--; diff++; } }
    return out;
  }
  // 12.2 比例統一名簿：路線の近い党（一致度0.90以上）は名簿をひとつにまとめ、
  // 得票を合わせて配分してから、組の中で得票に応じて分ける。
  // 統一名簿でなければ通常の配分そのまま。名簿の人数の上限（caps）と
  // 連用制の数え始め（start）は、組の合計で効かせる。
  function allocatePr(S, ids, votes, seats, method, start = null, caps = null, eligible = null) {
    return allocatePrDetail(S, ids, votes, seats, method, start, caps, eligible).alloc;
  }
  function allocatePrDetail(S, ids, votes, seats, method, start = null, caps = null, eligible = null) {
    const eff = votes.map((v, i) => !eligible || eligible[i] ? v : 0);
    if (!S.lowerSystem.unifiedList) {
      const alloc = allocate(eff, seats, method, start, caps);
      return { alloc, groups: ids.map((_, i) => [i]), groupAlloc: alloc };
    }
    const parent = ids.map((_, i) => i);
    const find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
    const pairs = [];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++)
      if (eff[i] > 0 && eff[j] > 0) pairs.push([A2(S.parties[ids[i]].axes, S.parties[ids[j]].axes), i, j]);
    pairs.sort((a, b) => b[0] - a[0]);
    const size = ids.map(() => 1);
    for (const [a2, i, j] of pairs) {
      if (a2 < .90) break;
      const ri = find(i), rj = find(j);
      if (ri === rj || size[ri] + size[rj] > 3) continue; // 組は3党まで
      parent[rj] = ri; size[ri] += size[rj];
    }
    const groups = new Map();
    ids.forEach((_, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });
    const gl = [...groups.values()];
    const gVotes = gl.map(g => sum(g.map(i => eff[i])));
    const gStart = start ? gl.map(g => sum(g.map(i => start[i]))) : null;
    const gCaps = caps ? gl.map(g => sum(g.map(i => caps[i]))) : null;
    const gAlloc = allocate(gVotes, seats, method, gStart, gCaps);
    const out = votes.map(() => 0);
    gl.forEach((g, gi) => {
      if (g.length === 1) { out[g[0]] = gAlloc[gi]; return; }
      const inner = allocate(g.map(i => eff[i]), gAlloc[gi], method,
        start ? g.map(i => start[i]) : null, caps ? g.map(i => caps[i]) : null);
      g.forEach((i, k) => out[i] = inner[k]);
    });
    return { alloc: out, groups: gl, groupAlloc: gAlloc };
  }
  // 12.2 阻止条項：全国の比例の得票が threshold% に届かない党の票を0にする
  function applyThreshold(S, ids, votesOf) {
    const th = S.lowerSystem.threshold || 0; if (!th) return () => true;
    const tot = sum(ids.map(votesOf)) || 1, ok = new Set(ids.filter(id => votesOf(id) / tot * 100 >= th));
    return id => ok.has(id);
  }
  function blockSeats(S) {
    const L = S.lowerSystem;
    if (L.prNationwide) return { nation: ["全国", L.prSeats] };
    const keys = Object.keys(Data.blocks), base = keys.map(k => Data.blocks[k][1]), tb = sum(base);
    const raw = base.map(b => L.prSeats * b / tb), fl = raw.map(Math.floor);
    let rest = L.prSeats - sum(fl);
    const ord = raw.map((r, i) => [r - fl[i], i]).sort((a, b) => b[0] - a[0]);
    for (let k = 0; rest > 0; k = (k + 1) % ord.length) { fl[ord[k][1]]++; rest--; }
    const out = {}; keys.forEach((k, i) => out[k] = [Data.blocks[k][0], fl[i]]); return out;
  }

  // 衆院選の計算。dry=true なら乱数なしの見込みで、状態を変えない
  function computeLower(S, { dry = false } = {}) {
    const noise = !dry;
    const districts = buildDistricts(S);
    const cand = rivalCandidacy(S, districts);
    const placement = Sim.campaign.lowerPlacement(S, districts);
    const pacts = Sim.campaign.activePacts(S, false, "lower");
    const gov = S.government;
    // 12.4 野党の候補者統一。選挙協力で自党のために降りる党は、統一の対象から外す
    const running = {}, playerRaw = {};
    for (const d of districts) {
      running[d.id] = new Set(Sim.state.rivals(S).filter(id => cand[id].has(d.id) && !pacts.some(pc => pc.party === id && pc.theyDrop.includes(d.id))));
      const mine = placement[d.id] || [];
      if (mine.length) playerRaw[d.id] = Math.max(...mine.map(c => strength(S, S.parties.player, d) * Sim.campaign.quality(S, c, d) * (1 + Sim.campaign.bonus(S, d.id))));
    }
    const unify = oppositionUnification(S, districts, running, playerRaw);
    const govCands = Sim.local.governorCandidateDistricts(S, "lower", districts); // 22.9
    const res = { districts: [], blocks: [], parties: {} };
    for (const id of Sim.state.alive(S)) res.parties[id] = { smd: 0, pr: 0, votesSmd: 0, votesPr: 0 };
    for (const d of districts) {
      const cands = [];
      for (const id of Sim.state.rivals(S)) {
        if (!cand[id].has(d.id)) continue;
        if (pacts.some(pc => pc.party === id && pc.theyDrop.includes(d.id))) continue;
        if ((unify[d.id] || []).some(x => x.party === id)) continue; // 候補者統一で降りた党
        const uni = unifyPartners(unify, d.id, id);
        const partners = uni.map(x => x.party);
        // 現職の党がその区に立てる候補は現職本人。名前を現職とそろえる（別人を作ると「現職：A」と候補「B現」が食い違う）
        const incHere = S.districtState[d.id]?.incumbent === id ? S.districtState[d.id] : null;
        const govCand = govCands[d.id]?.party === id ? govCands[d.id] : null; // 22.9 元知事がその党の候補になる
        const nCand = cand[id].get(d.id) || 1;
        for (let k = 0; k < nCand; k++)
          cands.push({ party: id, name: k === 0 ? (govCand?.name || incHere?.name || fakeName(`${d.id}:${id}:${S.t}`)) : fakeName(`${d.id}:${id}:${k}:${S.t}`), incumbent: k === 0 && !govCand && !!incHere?.name, governor: k === 0 && !!govCand, partners: k === 0 ? partners : [], transfers: k === 0 ? uni.map(x => ({ party: x.party, rate: x.rate })) : [], unifiedWith: k === 0 ? uni.map(x => x.party) : [], quality: k === 0 && govCand ? govCand.quality : 1, split: nCand });
      }
      (placement[d.id] || []).forEach((c, i) => {
        const partners = i === 0 ? pacts.filter(pc => pc.theyDrop.includes(d.id) && !pc.runner?.[d.id]).map(pc => pc.party) : [];
        cands.push({ party: "player", name: c.name, personId: c.id, incumbent: Sim.campaign.isLowerIncumbentIn(c, d.id), quality: Sim.campaign.quality(S, c, d, "lower"), bonus: Sim.campaign.bonus(S, d.id), partners,
          transfers: partners.map(party => ({ party, rate: .3 + (S.player.ties[party] || 0) / 100 })), split: (placement[d.id] || []).length || 1 });
      });
      // 協定で自党が降りた選挙区：協定の相手の候補1人に自党の支持者が移る
      for (const pc of pacts) if (pc.weDrop.includes(d.id)) { const c = cands.find(x => x.party === pc.party); if (c) { c.partners = [...new Set([...(c.partners || []), "player"])]; c.transfers = [...(c.transfers || []), { party: "player", rate: .3 + (S.player.ties[pc.party] || 0) / 100 }]; } }
      // 共闘で、第三の党が降りた区：その党の票が、立てる党の候補1人に移る
      for (const pc of pacts) { const to = pc.runner?.[d.id]; if (to && to !== "player" && pc.theyDrop.includes(d.id)) { const c = cands.find(x => x.party === to); if (c) { c.partners = [...new Set([...(c.partners || []), pc.party])]; c.transfers = [...(c.transfers || []), { party: pc.party, rate: .3 + (S.player.ties[pc.party] || 0) / 100 }]; } } }
      if (!cands.length) continue;
      const r = runDistrict(S, d, cands, { noise, ballot: S.lowerSystem.ballot, districtRule: S.lowerSystem.districtRule || "sntv", allocation: S.lowerSystem.allocation });
      if (unify[d.id]?.length) r.unifiedDrops = unify[d.id]; // 候補者統一で降りた党（擁立状況に出す）
      res.districts.push(r);
      for (const c of r.candidates) { res.parties[c.party].votesSmd += c.votes; if (c.won) res.parties[c.party].smd++; }
    }
    // 比例
    const blocks = blockSeats(S), turnout = Sim.indicators.turnoutRate(S), fillUsed = new Set();
    const ids = Sim.state.alive(S).filter(id => !S.parties[id].independent);
    // 28.4 比例名簿の人気はブロックごとに比例得票へ効く
    const blockBonus = {}; for (const bk of Object.keys(blocks)) blockBonus[bk] = Sim.campaign.lowerPrBonus(S, bk, res.districts);
    // 12.4 比例の得票は、支持率にブロック内の都道府県の倍率の平均を掛けたもの。
    // 倍率は平方根にせず、いまの有権者数で重み付けする（人口の変化が比例にも効く）
    const votersOf = d => S.population?.voters[d.id] ?? d.voters;
    const prefMult = (id, d) => { const r = Data.regional[id]; if (!r) return 1; const table = r.prPref || r.pref; const prefs = d.prefs || [d.pref]; return prefs.reduce((a, x) => a + (table[x] || 1), 0) / prefs.length; };
    const prRaw = (bk, id) => {
      const ds = bk === "nation" ? Data.districts : Data.districts.filter(d => d.block === bk);
      const p = S.parties[id];
      return sum(ds.map(d => votersOf(d) * turnout * Math.max(.01, p.voteForecast ?? p.support) * prefMult(id, d) * (id === "player" ? Sim.stronghold.prMult(S, d) : 1)))
        * (id === "player" ? 1 + blockBonus[bk] : 1);
    };
    // 阻止条項は、実際の比例得票と同じ式の全国合計（乱数を除いた見込み）で判定する
    const natVotes = id => sum(Object.keys(blocks).map(bk => prRaw(bk, id)));
    const passes = applyThreshold(S, ids, natVotes);
    for (const [bk, [bname, seats]] of Object.entries(blocks)) {
      const ds = bk === "nation" ? Data.districts : Data.districts.filter(d => d.block === bk);
      const votes = ids.map(id => prRaw(bk, id) * (noise ? Sim.rng.range(S, .95, 1.05) : 1));
      const tv = sum(votes) || 1;
      const allVotes = sum(ds.map(d => votersOf(d) * turnout));
      const v2 = votes.map(v => Math.round(allVotes * v / tv));
      // 連用制：選挙区の当選数から割り始める
      let start = null;
      if (S.lowerSystem.linkage === "renyo") start = ids.map(id => res.districts.filter(d => (bk === "nation" || d.block === bk)).reduce((a, d) => a + d.candidates.filter(c => c.won && c.party === id).length, 0));
      // 自党は名簿の人数（選挙区で当選した人を除く）までしか取れない。足りない分は配分の続きで他党に回る
      const pi = ids.indexOf("player");
      const cap = pi >= 0 ? Sim.campaign.prListView(S, bk, res.districts, { revivalCheck: true }).filter(e => !e.wonDistrict).length : Infinity;
      const eligible = ids.map(id => passes(id));
      const pv = v2.map((v, i) => eligible[i] ? v : 0);
      // 12.2 他党の名簿の人数：ブロックの選挙区で落選し、得票が有効票の10%以上の重複立候補者＋比例単独。
      // 比例単独は、前の衆院選の比例の得票率（なければいまの得票の割合）から見込んだ議席の6割＋1人とする。
      // 前より大きく伸びた党は、名簿が足りなくなることがある
      const tvn = sum(pv) || 1;
      const rivalCap = (id, i) => {
        const dual = res.districts.filter(d => bk === "nation" || d.block === bk).reduce((a, d) => a + d.candidates.filter(c => c.party === id && !c.won && c.votes >= (d.valid || 0) * .1).length, 0);
        const share = S.parties[id].lastPrShare != null ? S.parties[id].lastPrShare / 100 : pv[i] / tvn;
        return dual + Math.ceil(seats * share * .6) + 1;
      };
      const caps = ids.map((id, i) => i === pi ? cap : rivalCap(id, i));
      const detail = allocatePrDetail(S, ids, v2, seats, S.lowerSystem.allocation, start, caps, eligible);
      const alloc = detail.alloc;
      const free = allocatePr(S, ids, v2, seats, S.lowerSystem.allocation, start, null, eligible);
      const listShort = pi >= 0 ? Math.max(0, free[pi] - alloc[pi]) : 0;
      const shortBy = {}; ids.forEach((id, i) => { if (free[i] > alloc[i]) shortBy[id] = free[i] - alloc[i]; });
      const elected = { player: pi >= 0 && alloc[pi] > 0 ? Sim.campaign.prWinners(S, bk, res.districts, alloc[pi], fillUsed) : [] };
      const blockRes = { id: bk, name: bname, seats, parties: {}, listShort, shortBy };
      ids.forEach((id, i) => { blockRes.parties[id] = { votes: v2[i], seats: alloc[i], elected: id === "player" ? elected.player.map(c => c.name) : [], electedIds: id === "player" ? elected.player.map(c => c.id) : [] }; res.parties[id].pr += alloc[i]; res.parties[id].votesPr += v2[i]; });
      Object.assign(blockRes, allocTable(ids, v2, S.lowerSystem.allocation, Math.max(4, Math.min(30, Math.max(...alloc) + 1)), seats, start,
        { alloc, caps, eligible, groups: detail.groups, groupAlloc: detail.groupAlloc }));
      if (S.lowerSystem.threshold) blockRes.threshold = S.lowerSystem.threshold;
      blockRes.prRevived = elected.player.filter(c => c.dual).map(c => c.name);
      blockRes.prPopBonus = blockBonus[bk] - Sim.campaign.prBonus(S); // 28.4 名簿の人気の上乗せ
      res.blocks.push(blockRes);
      for (const c of elected.player) for (const d of res.districts) for (const x of d.candidates) if (x.personId === c.id) x.prRevived = true;
    }
    return res;
  }

  // 衆院選を行う（12章）。結果を状態に反映する
  function lowerElection(S) {
    if (!S.electionTurn?.paid?.lower) Sim.campaign.payDeposits(S, "lower");
    const before = {}; for (const id of Sim.state.alive(S)) before[id] = S.parties[id].lower;
    const res = computeLower(S);
    const totalPr = sum(Object.values(res.parties).map(x => x.votesPr)) || 1;
    for (const id of Sim.state.alive(S)) {
      const p = S.parties[id], r = res.parties[id];
      p.lower = r.smd + r.pr; p.lowerSmd = r.smd;
      const share = totalPr > 1 ? r.votesPr / totalPr * 100 : r.votesSmd / Math.max(1, sum(Object.values(res.parties).map(x => x.votesSmd))) * 100; // 比例の別枠がない制度では選挙区の得票率を使う
      if (id !== "player") {
        p.lastPrShare = share;
        p.smdShare = p.lower ? r.smd / p.lower : p.smdShare;
        p.stance = clamp(.7 * p.base + .3 * p.smdShare, p.base - .15, p.base + .15);
      } else p.lastPrShare = share;
    }
    // 比例のない制度では選挙区の得票率で見る（比例得票0で全党の支持が下がらないように）
    const totalSmd = sum(Object.values(res.parties).map(x => x.votesSmd));
    Sim.supportModel.afterElection(S, Object.fromEntries(Sim.state.alive(S).map(id => [id,
      totalPr > 1 ? res.parties[id].votesPr / totalPr * 100 : totalSmd > 0 ? res.parties[id].votesSmd / totalSmd * 100 : (S.parties[id].voteForecast ?? S.parties[id].support)])));
    for (const d of res.districts) { const w = d.candidates.find(c => c.won); if (w) S.districtState[d.id] = { incumbent: w.party, name: w.name }; }
    Sim.campaign.afterLower(S, res);
    S.player.cohesion = clamp(S.player.cohesion + (S.parties.player.lower > before.player ? 8 : S.parties.player.lower < before.player ? -10 : 0), 0, 100);
    S.stats.maxLower = Math.max(S.stats.maxLower, S.parties.player.lower);
    const rec = record(S, "lower", res, before);
    S.schedule.lastLowerAt = S.t; S.schedule.lowerElection = S.t + 48; S.schedule.byeVacancies = []; S.schedule.nextBye = null; // 衆院選で空席は解消する
    S.schedule.wind = 0; S.schedule.windMonths = 0; S.schedule.trialBalloonAt = null; // 解散風は選挙で終わる
    Sim.local.clearGovernorCandidates(S, "lower"); // 22.9 元知事の候補はこの選挙まで
    S.courts.pending.push({ house: "lower", at: S.t + 8 });
    S.log.push({ type: "election", kind: "lower", seats: S.parties.player.lower, smd: res.parties.player.smd, pr: res.parties.player.pr, before: before.player });
    return rec;
  }

  // 23.15 記録の保持：集計は直近80件、候補者ごとの得票は直近4回だけ残す
  function trimElectionLog(S) {
    if (!Array.isArray(S.electionLog)) S.electionLog = [];
    const detailed = S.electionLog.filter(e => e.districts);
    for (const e of detailed.slice(0, Math.max(0, detailed.length - 4))) delete e.districts;
    if (S.electionLog.length > 80) {
      const keep = new Set(S.electionLog.slice(-80));
      for (const kind of ["lower", "upper"]) { const last = [...S.electionLog].reverse().find(e => e.kind === kind); if (last) keep.add(last); }
      S.electionLog = S.electionLog.filter(e => keep.has(e));
    }
  }
  // 23.15 結果の記録
  function record(S, kind, res, before) {
    const rec = { kind, t: S.t, parties: {}, districts: res.districts?.map(d => ({ id: d.id, pref: d.pref, block: d.block, seats: d.seats, valid: d.valid, runoff: !!d.runoff, runoffValid: d.runoffValid ?? null, ballot: d.ballot || null, districtRule: d.districtRule || null, candidates: d.candidates.map(c => ({ party: c.party, name: c.name, votes: c.votes, final: c.final ?? null, partyVotes: c.partyVotes ?? null, won: c.won, ratio: Math.round(c.ratio * 1000) / 10, prRevived: !!c.prRevived })) })), blocks: res.blocks };
    for (const [id, r] of Object.entries(res.parties)) rec.parties[id] = { smd: r.smd, pr: r.pr, votesSmd: r.votesSmd, votesPr: r.votesPr, before: before?.[id] ?? null, name: S.parties[id]?.name };
    if (kind === "lower" && S.schedule.dissolveCause) rec.dissolveCause = { ...S.schedule.dissolveCause };
    if (S.player.lastCoalitionExit && S.t - S.player.lastCoalitionExit.t <= 12) rec.coalitionExit = { ...S.player.lastCoalitionExit };
    S.electionLog.push(rec);
    trimElectionLog(S);
    return rec;
  }

  // 19.2 参院選
  // 次の参院選（今月が投票月ならその選挙）で改選される組。選挙の前から配置・予想・費用で使うため、年ではなく次の選挙で決める
  function upperCohort(S) { const { y, m } = ym(S.t); let ey = m > 7 ? y + 1 : y; while (ey < 2028 || (ey - 2028) % 3 !== 0) ey++; return ((ey - 2028) / 3) % 2 === 0 ? "A" : "B"; }
  function upperDistricts(S) {
    const U = S.upperSystem;
    let list;
    const prefVoters = pref => sum(Data.districts.filter(d => d.pref === pref).map(d => S.population?.voters[d.id] ?? d.voters));
    if (U.system === "pref" || U.system === "stateGov") list = Data.prefTable.map(([pref, n, block]) => ({ id: pref, prefs: [pref], block, voters: prefVoters(pref), type: n >= 12 ? "metro" : n >= 5 ? "urban" : "rural", seats: 2 }));
    else if (U.system === "block") list = Object.entries(Data.blocks).map(([k, [name]]) => { const ds = Data.districts.filter(d => d.block === k); return { id: name + "ブロック", prefs: [...new Set(ds.map(d => d.pref))], block: k, voters: sum(ds.map(d => S.population?.voters[d.id] ?? d.voters)), type: "urban", seats: 1 }; });
    else {
      list = Data.upperDistricts.map(d => ({ ...d, voters: sum(d.prefs.map(prefVoters)) }));
      if (!U.goku) { list = list.flatMap(d => d.prefs.length > 1 ? d.prefs.map(p => ({ ...d, id: p, prefs: [p], voters: d.voters / 2, seats: 1 })) : [d]); }
    }
    if (U.system === "pref" || U.system === "stateGov") return list;
    // 選挙区の改選数を有権者数で配る
    const total = U.districtSeats; if (total <= 0) return [];
    const tv = sum(list.map(d => d.voters)), raw = list.map(d => total * d.voters / tv);
    if (U.system !== "block" && total === 74 && U.goku && !U.fixed) return list; // 現行の配分のまま（是正後は人口で配り直す）
    const minSeats = total >= list.length ? 1 : 0; // 改選数が区の数より少ないときは、定数0の区を出さない
    list.forEach((d, i) => d.seats = Math.max(minSeats, Math.floor(raw[i])));
    let rest = total - sum(list.map(d => d.seats));
    const ord = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]);
    for (let k = 0; rest > 0; k = (k + 1) % ord.length) { list[ord[k][1]].seats++; rest--; }
    while (rest < 0) { const i = list.findIndex(d => d.seats === Math.max(...list.map(x => x.seats))); list[i].seats--; rest++; }
    return list.filter(d => d.seats > 0);
  }
  // 参院の選挙区に他党が立てる人数（19.2）。比較第一党と野党第一党は、どの区にも1人以上立てる。
  // 1人区では、支持のある党は候補を立てる（野党どうしは候補者統一で降りることがある。12.4。
  // 調整がまとまらなければ、そのまま割れて立つ）
  function upperRivalCount(S, d, id, big) {
    const ids = Sim.state.alive(S);
    const share = strength(S, S.parties[id], d) / sum(ids.map(x => strength(S, S.parties[x], d)));
    if (d.seats === 1) return share >= .055 || big.includes(id) ? 1 : 0;
    // 連記・累積では他党も名簿をそろえる（衆院の複数人区と同じ）
    if (["limited", "complete", "cumulative"].includes(S.upperSystem.ballot) && share >= .07) return d.seats;
    return Math.min(d.seats, Math.max(share * d.seats * 1.3 >= .35 || big.includes(id) ? 1 : 0, Math.round(share * d.seats * 1.2)));
  }
  // 28.7 選対委員長の配置用：選挙区ごとに、相手候補の得票の比（raw）を強い順に返す。状態は変えない
  function lowerOpponentRaws(S, districts) {
    const cand = rivalCandidacy(S, districts), pacts = Sim.campaign.activePacts(S, false, "lower"), out = {};
    const running = {};
    for (const d of districts) running[d.id] = new Set(Sim.state.rivals(S).filter(id => cand[id].has(d.id) && !pacts.some(pc => pc.party === id && pc.theyDrop.includes(d.id))));
    const unify = oppositionUnification(S, districts, running); // 12.4 野党の候補者統一も見込みに入れる
    const govCands = Sim.local.governorCandidateDistricts(S, "lower", districts); // 22.9
    for (const d of districts) {
      const raws = [];
      for (const id of Sim.state.rivals(S)) {
        if (!cand[id].has(d.id)) continue;
        if (pacts.some(pc => pc.party === id && pc.theyDrop.includes(d.id))) continue;
        if ((unify[d.id] || []).some(x => x.party === id)) continue;
        const nCand = cand[id].get(d.id) || 1;
        // 現職の上乗せと統一の票の移りは候補1人だけに付く（全員に付けない、候補者数で割らない）
        for (let k = 0; k < nCand; k++) {
          let v = strength(S, S.parties[id], d) / nCand;
          if (k === 0 && govCands[d.id]?.party === id) v *= govCands[d.id].quality;
          else if (k === 0 && S.districtState[d.id]?.incumbent === id) v *= T().INCUMBENT_BONUS;
          if (k === 0) for (const x of unifyPartners(unify, d.id, id)) v += strength(S, S.parties[x.party], d) * T().PARTNER_TRANSFER * x.rate;
          raws.push(v);
        }
      }
      out[d.id] = raws.sort((a, b) => b - a);
    }
    return out;
  }
  // 参院の選挙区で他党が立てる党と人数。選挙協力で降りる党と、候補者統一で降りる党を除く
  function upperRunning(S, districts) {
    const big = bigTwo(S), pacts = Sim.campaign.activePacts(S, false, "upper"), counts = {}, running = {};
    const govCands = Sim.local.governorCandidateDistricts(S, "upper", districts); // 22.9
    for (const d of districts) {
      counts[d.id] = {}; running[d.id] = new Set();
      for (const id of Sim.state.rivals(S)) {
        if (pacts.some(pc => pc.party === id && pc.theyDrop.includes(d.id))) continue;
        let n = upperRivalCount(S, d, id, big);
        if (govCands[d.id]?.party === id) n = Math.max(1, n); // 22.9 元知事は地元の県の選挙区に立つ
        if (n > 0) { counts[d.id][id] = n; running[d.id].add(id); }
      }
    }
    return { counts, running };
  }
  function upperOpponentRaws(S, districts) {
    const { counts, running } = upperRunning(S, districts), out = {};
    const unify = oppositionUnification(S, districts, running, {}, { house: "upper" }); // 12.4 参院の1人区でも野党が一本化することがある
    const govCands = Sim.local.governorCandidateDistricts(S, "upper", districts); // 22.9
    for (const d of districts) {
      const raws = [];
      for (const id of running[d.id]) {
        if ((unify[d.id] || []).some(x => x.party === id)) continue;
        const n = counts[d.id][id];
        for (let k = 0; k < n; k++) {
          let v = strength(S, S.parties[id], d) / n;
          if (k === 0 && govCands[d.id]?.party === id) v *= govCands[d.id].quality; // 22.9
          if (k === 0) for (const x of unifyPartners(unify, d.id, id)) v += strength(S, S.parties[x.party], d) * T().PARTNER_TRANSFER * x.rate;
          raws.push(v);
        }
      }
      out[d.id] = raws.sort((a, b) => b - a);
    }
    return out;
  }
  function computeUpper(S, { dry = false } = {}) {
    const noise = !dry, U = S.upperSystem;
    const res = { districts: [], blocks: [], parties: {} };
    for (const id of Sim.state.alive(S)) res.parties[id] = { smd: 0, pr: 0, votesSmd: 0, votesPr: 0 };
    const ids = Sim.state.alive(S);
    const placement = Sim.campaign.upperPlacement(S);
    if (U.system === "indirect" || U.system === "appointed" || U.system === "stateGov") {
      // 19.4 選挙以外の方法
      let shares = {};
      if (U.system === "indirect") for (const id of ids) shares[id] = S.parties[id].local.prefAssembly + S.parties[id].local.muniAssembly;
      else if (U.system === "appointed") for (const id of S.government.coalition) shares[id] = S.parties[id].lower;
      else for (const id of ids) shares[id] = S.parties[id].local.governors;
      // 任命制は改選の124議席すべてを配る（選挙区74だけにしない）
      const totalSeats = U.system === "appointed" ? (U.districtSeats || 0) + (U.prSeats || 124)
        : U.system === "stateGov" ? 94 : U.districtSeats || 74;
      const keys = Object.keys(shares), alloc = allocate(keys.map(k => shares[k]), totalSeats, "dhondt");
      keys.forEach((k, i) => res.parties[k].smd += alloc[i]);
    } else {
      const pacts = Sim.campaign.activePacts(S, false, "upper");
      const districts = upperDistricts(S), { counts, running } = upperRunning(S, districts);
      const playerRaw = {};
      for (const d of districts) { const mine = placement[d.id] || []; if (mine.length) playerRaw[d.id] = Math.max(...mine.map(c => strength(S, S.parties.player, d) * Sim.campaign.quality(S, c, d, "upper") * (1 + Sim.campaign.bonus(S, d.id)))); }
      const unify = oppositionUnification(S, districts, running, playerRaw, { house: "upper" }); // 12.4 参院の1人区でも野党が一本化することがある
      const govCands = Sim.local.governorCandidateDistricts(S, "upper", districts); // 22.9
      for (const d of districts) {
        const cands = [];
        for (const id of running[d.id]) {
          if ((unify[d.id] || []).some(x => x.party === id)) continue; // 候補者統一で降りた党
          const n = counts[d.id][id], uni = unifyPartners(unify, d.id, id);
          for (let k = 0; k < n; k++) { const govCand = k === 0 && govCands[d.id]?.party === id ? govCands[d.id] : null;
            cands.push({ party: id, name: govCand?.name || fakeName(`u${d.id}:${id}:${k}:${S.t}`), split: n, quality: govCand ? govCand.quality : 1, governor: !!govCand,
            partners: k === 0 ? uni.map(x => x.party) : [], transfers: k === 0 ? uni.map(x => ({ party: x.party, rate: x.rate })) : [], unifiedWith: k === 0 ? uni.map(x => x.party) : [] }); }
        }
        const mine = placement[d.id] || [];
        mine.forEach((c, i) => {
          // 票の移りは一本化した候補1人だけに付ける（複数立てても二重に移らない）
          const partners = i === 0 ? pacts.filter(pc => pc.theyDrop.includes(d.id) && !pc.runner?.[d.id]).map(pc => pc.party) : [];
          cands.push({ party: "player", name: c.name, personId: c.id, incumbent: Sim.campaign.isUpperDistrictIncumbent(S, c) && Sim.campaign.upperDistrictHome(c) === d.id, quality: Sim.campaign.quality(S, c, d, "upper"), bonus: Sim.campaign.bonus(S, d.id), split: mine.length, partners,
            transfers: partners.map(party => ({ party, rate: .3 + (S.player.ties[party] || 0) / 100 })) }); // 19.2 参院の現職本人には現職の上乗せが付く
        });
        // 協定で自党が降りた選挙区：協定の相手の候補1人に自党の支持者が移る
        for (const pc of pacts) if (pc.weDrop.includes(d.id)) { const c = cands.find(x => x.party === pc.party); if (c) { c.partners = [...new Set([...(c.partners || []), "player"])]; c.transfers = [...(c.transfers || []), { party: "player", rate: .3 + (S.player.ties[pc.party] || 0) / 100 }]; } }
        // 共闘で、第三の党が降りた区：その党の票が、立てる党の候補1人に移る
        for (const pc of pacts) { const to = pc.runner?.[d.id]; if (to && to !== "player" && pc.theyDrop.includes(d.id)) { const c = cands.find(x => x.party === to); if (c) { c.partners = [...new Set([...(c.partners || []), pc.party])]; c.transfers = [...(c.transfers || []), { party: pc.party, rate: .3 + (S.player.ties[pc.party] || 0) / 100 }]; } } }
        if (!cands.length) continue;
        const r = runDistrict(S, { ...d, seats: d.seats }, cands, { noise, ballot: U.ballot || (U.system === "stv" ? "stv" : "single") }); // 参院の投票方法は衆院とは別に持つ
        if (unify[d.id]?.length) r.unifiedDrops = unify[d.id];
        res.districts.push(r);
        for (const c of r.candidates) { res.parties[c.party].votesSmd += c.votes; if (c.won) res.parties[c.party].smd++; }
      }
    }
    // 比例（全国）
    if (U.prSeats > 0 && U.system !== "appointed") {
      const pids = ids.filter(id => !S.parties[id].independent);
      const votes = pids.map(id => Math.max(.01, S.parties[id].voteForecast ?? S.parties[id].support) * (noise ? Sim.rng.range(S, .95, 1.05) : 1) * (id === "player" ? (1 + Sim.campaign.upperPrBonus(S)) * Sim.stronghold.upperPrMult(S) : 1)); // 28.4 名簿の人気、19.2 地盤の半分、5章 パラメータの効き
      const tv = sum(votes), all = sum(Data.districts.map(d => S.population?.voters[d.id] ?? d.voters)) * Sim.indicators.turnoutRate(S);
      const v2 = votes.map(v => Math.round(all * v / tv));
      // 自党は名簿の人数までしか取れない。足りない分は配分の続きで他党に回る
      const pi = pids.indexOf("player");
      const cap = pi >= 0 ? Sim.campaign.upperPrList(S).length : Infinity;
      const caps = pids.map((id, i) => i === pi ? cap : Infinity);
      const alloc = allocate(v2, U.prSeats, U.allocation, null, caps);
      const listShort = pi >= 0 ? Math.max(0, allocate(v2, U.prSeats, U.allocation)[pi] - alloc[pi]) : 0;
      const names = pi >= 0 && alloc[pi] > 0 ? Sim.campaign.upperPrWinners(S, alloc[pi]) : [];
      const b = { id: "nation", name: "全国比例", seats: U.prSeats, parties: {}, listShort, prPopBonus: Sim.campaign.prPopularityBonus(Sim.campaign.upperPrList(S)) };
      pids.forEach((id, i) => { b.parties[id] = { votes: v2[i], seats: alloc[i], elected: id === "player" ? names.map(c => c.name) : [] }; res.parties[id].pr += alloc[i]; res.parties[id].votesPr += v2[i]; });
      // 23.15 配分の計算表。商は一番多く取った党の当選分と、その次の1つまで出す
      Object.assign(b, allocTable(pids, v2, U.allocation, Math.max(4, Math.max(0, ...alloc) + 1), U.prSeats, null, { alloc, caps }));
      res.blocks.push(b);
      res.playerPrUpper = names;
    }
    return res;
  }
  const avgFav = S => { const r = Sim.state.rivals(S); return r.length ? sum(r.map(id => Sim.state.favorability(S, S.parties[id]))) / r.length : 50; };
  function upperElection(S) {
    if (!S.electionTurn?.paid?.upper) Sim.campaign.payDeposits(S, "upper");
    const cohort = upperCohort(S), key = cohort === "A" ? "upperA" : "upperB";
    const before = {}; for (const id of Sim.state.alive(S)) before[id] = S.parties[id][key];
    const res = computeUpper(S);
    const totalPr = sum(Object.values(res.parties).map(x => x.votesPr)) || 1;
    for (const id of Sim.state.alive(S)) {
      const p = S.parties[id], r = res.parties[id];
      p[key] = r.smd + r.pr;
      const up = p.upperA + p.upperB;
      if (up) { p.upperSmdShare = clamp(((p.upperSmdShare || .5) * (up - r.smd - r.pr) + r.smd) / up, 0, 1); p.upperStance = clamp(.7 * p.base + .3 * p.upperSmdShare, p.base - .15, p.base + .15); }
    }
    // 比例のない制度では選挙区の得票率で、得票のない制度（任命制など）では見込みのままにする
    const totalSmd = sum(Object.values(res.parties).map(x => x.votesSmd));
    Sim.supportModel.afterElection(S, Object.fromEntries(Sim.state.alive(S).map(id => [id,
      totalPr > 1 ? (res.parties[id].votesPr || 0) / totalPr * 100 : totalSmd > 0 ? res.parties[id].votesSmd / totalSmd * 100 : (S.parties[id].voteForecast ?? S.parties[id].support)])));
    Sim.campaign.afterUpper(S, res, cohort);
    // 19.4 任命制：任命のたびに与党の信頼と内閣支持率が下がる
    if (S.upperSystem.system === "appointed") { S.government.approval = clamp(S.government.approval - 5, 0, 100); if (S.government.coalition.includes("player")) S.player.trust = clamp(S.player.trust - 3, 0, 100); }
    Sim.local.clearGovernorCandidates(S, "upper"); // 22.9
    const rec = record(S, "upper", res, before); rec.cohort = cohort;
    S.courts.pending.push({ house: "upper", at: S.t + 8 });
    S.log.push({ type: "election", kind: "upper", seats: res.parties.player.smd + res.parties.player.pr, smd: res.parties.player.smd, pr: res.parties.player.pr, total: S.parties.player.upperA + S.parties.player.upperB });
    return rec;
  }

  // 補欠選挙：辞職で空席になった選挙区すべてで行う（1区に限らない）。
  // 辞職は月ごとに起き、空席は次の4月・10月の補欠選挙まで残る
  const byeVacancies = S => (S.schedule.byeVacancies = S.schedule.byeVacancies || []);
  function nextByeAt(S) {
    for (let t = S.t + 1; t <= S.t + 12; t++) { const m = Sim.util.ym(t).m; if (m === 4 || m === 10) return t; }
    return null;
  }
  // 区割りが変わって消えた選挙区の空席は残さない（補欠選挙の行く先がないため）
  function pruneByeVacancies(S) {
    const ids = new Set(buildDistricts(S).map(d => d.id));
    const before = byeVacancies(S).length;
    S.schedule.byeVacancies = byeVacancies(S).filter(v => ids.has(v.district));
    if (S.schedule.byeVacancies.length !== before) {
      S.schedule.nextBye = S.schedule.byeVacancies.length ? Math.min(...S.schedule.byeVacancies.map(v => v.byeAt ?? nextByeAt(S))) : null;
      if (!S.schedule.byeVacancies.length) S.player.byeCandidateId = null;
    }
    return S.schedule.byeVacancies;
  }
  // 辞職を1件起こす。空席になった選挙区を返し、なければ null。複数人区でも1議席の空席になる
  function resignDistrict(S, districtId) {
    const districts = buildDistricts(S).filter(d => S.districtState[d.id]?.incumbent && S.districtState[d.id].incumbent !== "player"
      && !byeVacancies(S).some(v => v.district === d.id));
    const d = districtId ? districts.find(x => x.id === districtId) : districts.length ? Sim.rng.pick(S, districts) : null;
    if (!d) return null;
    const cur = S.districtState[d.id], incumbent = cur.incumbent;
    delete S.districtState[d.id];
    const party = S.parties[incumbent];
    if (party) { party.lower = Math.max(0, party.lower - 1); party.lowerSmd = Math.max(0, party.lowerSmd - 1); }
    const v = { district: d.id, pref: d.pref, block: d.block, incumbent, name: cur.name || null, at: S.t, byeAt: nextByeAt(S) };
    byeVacancies(S).push(v);
    S.schedule.nextBye = Math.min(...byeVacancies(S).map(x => x.byeAt ?? v.byeAt));
    S.log.push({ type: "resignation", district: d.id, party: incumbent, name: v.name, byeAt: S.schedule.nextBye });
    Sim.people.syncCount(S);
    return v;
  }
  // 毎月の辞職。月に1件起きることがあり、まれに2件起きる
  function resignationsMonthly(S) {
    if (Sim.rng.chance(S, .18)) resignDistrict(S);
    if (Sim.rng.chance(S, .05)) resignDistrict(S);
  }
  function byeCandidate(S, d, used = new Set()) {
    const chosenId = S.player.byeCandidates?.[d.id] || (used.size ? null : S.player.byeCandidateId);
    const list = S.player.candidateList.filter(c => !used.has(c.id) && Sim.campaign.canPlaceDistrict(S, c, d.id));
    return list.find(c => c.id === chosenId) || [...list].sort((a,b)=>Sim.campaign.quality(S,b,d,"lower")-Sim.campaign.quality(S,a,d,"lower"))[0] || null;
  }
  // 空席すべての見込み（候補は区ごとに別の人）
  function byePlans(S) {
    pruneByeVacancies(S);
    const districts = buildDistricts(S), used = new Set(), out = [];
    const pacts = Sim.campaign.activePacts(S, false, "lower");
    for (const v of byeVacancies(S)) {
      const d = districts.find(x => x.id === v.district); if (!d) continue;
      // 選挙協力で自党が降りる区には、自党候補を立てない
      const candidate = pacts.some(pc => pc.weDrop.includes(d.id)) ? null : byeCandidate(S, d, used);
      if (candidate) used.add(candidate.id);
      out.push({ district: d, incumbent: v.incumbent, name: v.name, candidate, byeAt: v.byeAt ?? S.schedule.nextBye });
    }
    return out;
  }
  const byePlan = S => byePlans(S)[0] || null;
  // 補欠選挙の1区分の計算。見込み（noise なし）と本番で同じ候補の並びを使う
  function byeDistrict(S, plan, noise) {
    const { district: src, incumbent, candidate } = plan;
    const d = { ...src, seats: 1 }; // 補欠選挙は複数人区でも空席1議席だけを選ぶ
    const pacts = Sim.campaign.activePacts(S, false, "lower");
    // 12.4 補欠選挙でも野党が候補を一本化することがある（1区だけなので降りる区数の上限は付けない）
    const govCand = (S.governorCandidates || []).find(c => c.house === "lower" && c.pref === d.pref && S.parties[c.party]?.alive); // 22.9
    const running = { [d.id]: new Set(Sim.state.rivals(S).filter(id => (S.parties[id].lower > 0 || id === incumbent || id === govCand?.party)
      && !pacts.some(pc => pc.party === id && pc.theyDrop.includes(d.id)))) }; // 選挙協力で降りる党は立たない
    const playerRaw = candidate ? { [d.id]: strength(S, S.parties.player, d) * Sim.campaign.quality(S, candidate, d, "lower") } : {};
    const unify = oppositionUnification(S, [d], running, playerRaw, { capRatio: 1 });
    const cands = [...running[d.id]].filter(id => !(unify[d.id] || []).some(x => x.party === id)).map(id => {
      const uni = unifyPartners(unify, d.id, id);
      const govHere = govCand?.party === id ? govCand : null;
      return { party: id, name: govHere?.name || fakeName(`${d.id}:${id}:bye:${S.t}`), quality: govHere ? govHere.quality : 1, governor: !!govHere,
        partners: uni.map(x => x.party), transfers: uni.map(x => ({ party: x.party, rate: x.rate })), unifiedWith: uni.map(x => x.party) };
    });
    // 28.6 選挙戦の行動の上乗せは bonus に入る（応援演説・党首の遊説・資金の重点配分）
    if (candidate) {
      const partners = pacts.filter(pc => pc.theyDrop.includes(d.id) && !pc.runner?.[d.id]).map(pc => pc.party);
      cands.push({ party: "player", name: candidate.name, personId: candidate.id, quality: Sim.campaign.quality(S, candidate, d, "lower"), bonus: Sim.campaign.bonus(S, d.id, { bye: true }),
        partners, transfers: partners.map(party => ({ party, rate: .3 + (S.player.ties[party] || 0) / 100 })) }); // 4.8 基盤の動員力も bonus に含まれる（選挙区で最大+8%）
    }
    // 選挙協力：自党が降りた区は相手へ、共闘で降りた党は立てる党へ票が移る
    for (const pc of pacts) if (pc.weDrop.includes(d.id)) { const c = cands.find(x => x.party === pc.party); if (c) { c.partners = [...new Set([...(c.partners || []), "player"])]; c.transfers = [...(c.transfers || []), { party: "player", rate: .3 + (S.player.ties[pc.party] || 0) / 100 }]; } }
    for (const pc of pacts) { const to = pc.runner?.[d.id]; if (to && to !== "player" && pc.theyDrop.includes(d.id)) { const c = cands.find(x => x.party === to); if (c) { c.partners = [...new Set([...(c.partners || []), pc.party])]; c.transfers = [...(c.transfers || []), { party: pc.party, rate: .3 + (S.player.ties[pc.party] || 0) / 100 }]; } } }
    const ballot = ["single", "runoff", "av", "twoRound"].includes(S.lowerSystem.ballot) ? S.lowerSystem.ballot : "single";
    return runDistrict(S, d, cands, { noise, ballot }); // 補欠選挙は衆院の選挙区なので、1人区の投票方法が効く
  }
  // 補欠選挙の見込み。期日の来た空席があればその分、なければ空席すべて
  function forecastBye(S) {
    const all = byePlans(S), due = all.filter(pl => (pl.byeAt ?? S.t) <= S.t);
    const plans = due.length ? due : all;
    const districts = plans.map(pl => byeDistrict(S, { ...pl, district: { ...pl.district } }, false));
    return { plans, districts, seats: districts.filter(d => d.candidates.some(c => c.party === "player" && c.won)).length };
  }
  function byeElection(S) {
    pruneByeVacancies(S);
    const plans = byePlans(S).filter(pl => (pl.byeAt ?? S.t) <= S.t); if (!plans.length) return null; // 期日の来た空席すべて
    const results = [], districtResults = [];
    for (const plan of plans) {
      const { district: d, incumbent, candidate } = plan;
      if (candidate && !S.electionTurn?.paid?.bye) Sim.partyFinance.spend(S, Data.TUNING.DEPOSIT_SMD + Data.TUNING.KOUNIN, "election"); // 公示で払った分は二重に払わない
      const r = byeDistrict(S, plan, true);
      if (candidate) { const me = r.candidates.find(c => c.party === "player"); if (me && me.votes >= r.valid / 10) Sim.partyFinance.earn(S, Data.TUNING.DEPOSIT_SMD, "refund"); }
      const winner = r.candidates[0], won = winner.party === "player";
      // 空席の分は辞職のときに引いてあるので、勝った党に1議席足すだけ
      S.parties[winner.party].lower++; S.parties[winner.party].lowerSmd++;
      S.districtState[d.id] = { incumbent: winner.party, name: winner.name };
      if (winner.governor) Sim.local.clearGovernorCandidates(S, "lower", winner.name); // 22.9 補欠選挙で当選した元知事
      if (won && candidate) {
        candidate.house = "lower"; candidate.seatType = "smd"; candidate.district = d.id; candidate.terms = (candidate.terms || 0) + 1; candidate.loyalty = 60;
        S.player.candidateList = S.player.candidateList.filter(c => c.id !== candidate.id);
        S.player.legislators.push(candidate);
        Sim.supportModel.shock(S, "player", 1.1); S.player.members += Math.round(3300 * Sim.state.memberRoom(S)); // 5章 受け入れ上限に近いほど増えにくい
      }
      results.push({ district: d.id, pref: d.pref, incumbent, winner: winner.party, won, candidate: candidate?.name || null });
      districtResults.push(r);
      S.log.push({ type: "election", kind: "bye", won, district: d.id, winner: winner.party, candidate: candidate?.name || null });
    }
    const done = new Set(plans.map(pl => pl.district.id));
    S.schedule.byeVacancies = byeVacancies(S).filter(v => !done.has(v.district));
    S.schedule.nextBye = S.schedule.byeVacancies.length ? Math.min(...S.schedule.byeVacancies.map(v => v.byeAt ?? nextByeAt(S))) : null;
    for (const id of done) if (S.player.byeCandidates) delete S.player.byeCandidates[id];
    S.player.campaignBoost = {}; S.player.campaignFundsBoost = {}; S.player.mobilizedFor = null; // 補欠選挙が同月の最後。選挙戦の上乗せは次の選挙へ持ち越さない
    if (!S.schedule.byeVacancies.length) S.player.byeCandidateId = null;
    Sim.people.syncCount(S);
    const wins = results.filter(r => r.won).length;
    const parties = {};
    for (const d of districtResults) for (const c of d.candidates) { const x = parties[c.party] ||= { smd: 0, pr: 0, votesSmd: 0, votesPr: 0, before: null, name: S.parties[c.party]?.name }; x.votesSmd += c.votes; if (c.won) x.smd++; }
    const rec = { kind: "bye", t: S.t, district: results[0].district, pref: results[0].pref, incumbent: results[0].incumbent, winner: results[0].winner, won: wins > 0, wins, candidate: results[0].candidate, results, districts: districtResults.map(d => ({ id: d.id, pref: d.pref, block: d.block, seats: d.seats, valid: d.valid, runoff: !!d.runoff, runoffValid: d.runoffValid ?? null, ballot: d.ballot || null, candidates: d.candidates.map(c => ({ party: c.party, name: c.name, votes: c.votes, final: c.final ?? null, won: c.won, ratio: Math.round((c.ratio || 0) * 1000) / 10, prRevived: false })) })), parties };
    S.electionLog.push(rec);
    trimElectionLog(S);
    return rec;
  }

  // 開始時：選挙区の現職を、初期の支持率で計算した結果で置く
  function initDistricts(S) {
    const res = computeLower(S, { dry: true });
    for (const d of res.districts) { const w = d.candidates.find(c => c.won); if (w) S.districtState[d.id] = { incumbent: w.party, name: w.name }; }
    for (const id of Sim.state.rivals(S)) {
      const p = S.parties[id], r = res.parties[id];
      p.lowerSmd = Math.min(p.lower, r.smd);
      p.smdShare = p.lower ? p.lowerSmd / p.lower : p.smdShare;
      p.stance = clamp(.7 * p.base + .3 * p.smdShare, p.base - .15, p.base + .15);
    }
  }

  // 見込み（12.3）
  function forecastLower(S) { return Sim.cache.get(S, "forecastLower", () => forecastLowerRaw(S)); }
  function forecastLowerRaw(S) {
    const res = computeLower(S, { dry: true });
    const seats = {}; for (const [id, r] of Object.entries(res.parties)) seats[id] = r.smd + r.pr;
    const band = S.player.surveyUntil !== null && S.t <= S.player.surveyUntil ? .08 : .20;
    const gov = S.government, q = Sim.state.lowerQuota(S), maj = Sim.state.half(q);
    const ruling = sum(gov.coalition.filter(x => x !== "player").map(x => seats[x] || 0));
    const oppFirst = Sim.cabinet.oppositionFirst(S);
    const oppCamp = Sim.state.rivals(S).filter(id => !gov.coalition.includes(id) && id !== oppFirst && Sim.util.A2(S.parties[id].axes, S.parties[oppFirst]?.axes || [50, 50, 50, 50, 50]) >= .7);
    const opp = (seats[oppFirst] || 0) + sum(oppCamp.map(x => seats[x] || 0));
    const mine = seats.player || 0;
    let position;
    if (ruling >= maj) position = "rulingAlone";
    else if (opp >= maj) position = "oppAlone";
    else if (ruling + mine >= maj && opp < maj) position = "kingmaker";
    else if (opp + mine >= maj && opp < maj) position = "oppWithUs";
    else position = "kingmaker";
    if (ruling < maj && opp < maj && ruling + mine < maj && opp + mine < maj) position = "hung";
    const first = Object.entries(seats).sort((a, b) => b[1] - a[1])[0][0];
    return { seats, smd: res.parties.player.smd, pr: res.parties.player.pr, lo: Math.round(mine * (1 - band)), hi: Math.round(mine * (1 + band)), band, majority: maj, ruling, opp, oppFirst, position, firstParty: first, res };
  }
  function forecastUpper(S) { return Sim.cache.get(S, "forecastUpper", () => { const res = computeUpper(S, { dry: true }); return { seats: res.parties.player.smd + res.parties.player.pr, res }; }); }

  Sim.elections = { bigTwo, buildDistricts, computeLower, lowerElection, computeUpper, upperElection, upperCohort, upperDistricts, byeElection, byePlan, byePlans, forecastBye, byeVacancies, pruneByeVacancies, resignDistrict, resignationsMonthly, initDistricts, forecastLower, forecastUpper, allocate, record, trimElectionLog, fakeName, strength, regional, lowerOpponentRaws, upperOpponentRaws, oppositionUnification, runDistrict, allocTable };
})();
