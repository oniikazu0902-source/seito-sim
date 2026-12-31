"use strict";
// 仕様 4.8 支持層の基盤。基盤は党が関係を作った相手で、最大2つまで持てる。
// 伸びやすさと反発は、党・基盤・年代の位置ベクトルの距離で決まる。
(() => {
  const { clamp, vecDist } = Sim.util;
  const MAX = 2;
  const defs = () => Data.bases;
  const defOf = id => Data.bases.find(b => b.id === id) || null;
  const held = (S, id = "player") => ((id === "player" ? S.player.bases : S.parties[id]?.bases) || []).filter(b => defOf(b.id));
  const basesForAxes = axes => Data.bases.map(d => ({ id: d.id, value: Math.round(clamp(10 + closeness(axes, d.id) * 55, 10, 65)) })).sort((a,b)=>b.value-a.value).slice(0, MAX);
  const has = (S, id) => held(S).some(b => b.id === id);
  const valueOf = (S, id) => held(S).find(b => b.id === id)?.value || 0;
  // 近さ 0〜1（年代ごとの近さ 10.3 と同じ物差し）
  const closeness = (axes, id) => { const d = defOf(id); return d ? clamp(1 - vecDist(axes, d.v) / 130, 0, 1) : 0; };
  // 結党時・新規接近時の初期値。型の既定基盤は型の値、それ以外は路線との近さで決める
  function initialValue(axes, id, preset) {
    const p = (preset?.bases || []).find(b => b.id === id);
    if (p) return p.value;
    return Math.round(clamp(8 + closeness(axes, id) * 40, 8, 48));
  }
  // ids が undefined なら型の既定基盤。配列ならその選択（最大2つ、選ばないこともできる）
  function initialBases(axes, preset, ids) {
    const list = ids === undefined ? (preset?.bases || []).map(b => b.id) : ids;
    const seen = new Set(), out = [];
    for (const id of list || []) {
      if (!defOf(id) || seen.has(id) || out.length >= MAX) continue;
      seen.add(id); out.push({ id, value: initialValue(axes, id, preset) });
    }
    return out;
  }
  // 動員力の合計。衆参の選挙区・比例、補欠選挙、統一地方選に効く（4.8）
  const mobilization = S => held(S).reduce((a, b) => a + b.value * defOf(b.id).mob, 0);
  // 4.8 動員の選挙への効き。選挙区は最大+8%、比例は最大+4%（動員力200で上限）
  const mobRate = S => clamp(mobilization(S) / Data.TUNING.MOB_FULL, 0, 1);
  const districtBonus = S => mobRate(S) * Data.TUNING.MOB_DISTRICT_MAX;
  const prBonus = S => mobRate(S) * Data.TUNING.MOB_PR_MAX;
  const byeBonus = districtBonus; // 補欠選挙も選挙区と同じ効き（二重に足さない）
  // 年代への上乗せ（4.8）。基盤ごとに上乗せする年代（segs）が決まっており、
  // その年代にだけ 基盤の値/100 × 0.03 を足す。若年ネットは18〜44歳、
  // 高齢・地域と地域の団体は60歳以上、子育て層は30〜44歳。それ以外はなし
  function segmentBonus(S, seg, id = "player") {
    const name = typeof seg === "string" ? seg : seg?.name;
    if (!name) return 0;
    return clamp(held(S, id).reduce((a, b) => a + ((defOf(b.id).segs || []).some(x => name.startsWith(x)) ? b.value / 100 * .03 : 0), 0), 0, .06);
  }
  // 基盤との関係を amount だけ伸ばす（負も可）。近い基盤ほど伸びやすく、
  // 遠い相手へ近づくと、位置の遠い他の基盤と年代の評価が下がる。
  // 持っていない基盤は、枠が空いていれば新しく加わる。実際に動いた量を返す。
  function gain(S, id, amount) {
    const d = defOf(id); if (!d) return 0;
    let b = held(S).find(x => x.id === id);
    if (!b) {
      if (amount <= 0 || held(S).length >= MAX) return 0;
      b = { id, value: 0 }; S.player.bases = [...held(S), b];
    }
    const k = amount > 0 ? .45 + closeness(S.parties.player.axes, id) : 1;
    const delta = amount * k;
    b.value = clamp(b.value + delta, 0, 100);
    if (delta > 0) {
      for (const o of held(S)) {
        if (o.id === id) continue;
        const far = clamp((vecDist(d.v, defOf(o.id).v) - 55) / 75, 0, 1);
        o.value = clamp(o.value - delta * .18 * far, 0, 100);
      }
      for (const seg of S.segments) {
        const c = clamp(1 - vecDist(d.v, seg.v) / 130, 0, 1);
        Sim.supportModel.addRecent(S, "player", [delta * .004 * (c - .55)], S.segments.indexOf(seg));
      }
    }
    return delta;
  }
  // 新しい基盤へ近づく。初期値の6割から始めて、関係を伸ばす
  function approach(S, id) {
    if (!defOf(id) || has(S, id) || held(S).length >= MAX) return false;
    S.player.bases = [...held(S), { id, value: Math.round(initialValue(S.parties.player.axes, id, null) * .6) }];
    gain(S, id, 7);
    return true;
  }
  // 月末：関係は路線との近さで決まる水準へ少しずつ寄る。路線が離れれば細る。
  // 自党だけでなく他党の基盤も同じように更新する
  function monthly(S) {
    for (const id of S.order) {
      const p = S.parties[id]; if (!p || !p.alive) continue;
      for (const b of held(S, id)) {
        const target = closeness(p.axes, b.id) * 70;
        b.value = clamp(b.value + (target - b.value) * .01, 0, 100);
      }
    }
  }
  const gainHeld = (S, id, amount) => has(S, id) ? gain(S, id, amount) : 0;
  Sim.supporters = { MAX, defs, defOf, held, has, valueOf, closeness, initialValue, initialBases, mobilization, mobRate, districtBonus, prBonus, byeBonus, segmentBonus, basesForAxes, gain, gainHeld, approach, monthly };
})();
