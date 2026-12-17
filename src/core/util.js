"use strict";
// 仕様 25.2, 25.4 共通の小道具
(() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sum = a => a.reduce((x, y) => x + y, 0);
  // 2026年12月を t=0 とする（25.4）
  const ym = t => { const m0 = 11 + t; return { y: 2026 + Math.floor(m0 / 12), m: (m0 % 12) + 1 }; };
  const tOf = (y, m) => (y - 2026) * 12 + (m - 12);
  const dateText = t => { const d = ym(t); return `${d.y}年${d.m}月`; };
  // 9.1 重み付き距離と一致度
  function weightedDistance(p, v, w) {
    let num = 0, den = 0;
    for (let i = 0; i < 5; i++) { if (!w[i]) continue; num += w[i] * (p[i] - v[i]) ** 2; den += w[i]; }
    return den ? Math.sqrt(num / den) : 0;
  }
  const agreement = (p, v, w) => 1 - weightedDistance(p, v, w) / 100;
  const vecDist = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0));
  // 27.2 党どうしの近さ
  const A2 = (a, b) => agreement(a, b, [1, 1, 1, 1, 0.5]);
  const mirror = v => v.map(x => 100 - x);
  const round1 = x => Math.round(x * 10) / 10;
  Sim.util = { clamp, sum, ym, tOf, dateText, weightedDistance, agreement, vecDist, A2, mirror, round1 };
})();
