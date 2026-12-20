"use strict";
// 重い計算（衆院選の見込みなど）の結果を、状態の外に置いて使い回す。
// 状態（S）に入れないので、保存データが大きくならず、再現性にも影響しない。
// 有効期限：同じ月（S.t）で、状態の版（S.rev）が変わっていないあいだ。
// 選挙制度（衆参とも）も印に入れる。制度を変えたのに見込みが元のまま、
// という形にならないようにするため（制度変更の経路によらず作り直す）。
(() => {
  const store = new WeakMap();
  function get(S, key, fn) {
    let m = store.get(S); if (!m) { m = new Map(); store.set(S, m); }
    const stamp = `${S.t}:${S.rev || 0}:${JSON.stringify([S.lowerSystem || null, S.upperSystem || null])}`, hit = m.get(key);
    if (hit && hit.stamp === stamp) return hit.v;
    const v = fn(); m.set(key, { stamp, v }); return v;
  }
  // 状態を変えたら呼ぶ（行動、申し入れへの返事、配置、月末の処理など）
  function touch(S) { S.rev = (S.rev || 0) + 1; }
  Sim.cache = { get, touch };
})();
