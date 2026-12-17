"use strict";
// 仕様 25.5 mulberry32。状態は S.rng に持ち、保存データに含める。
(() => {
  function next(S) {
    S.rng = (S.rng + 0x6D2B79F5) >>> 0;
    let t = S.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const range = (S, a, b) => a + next(S) * (b - a);
  const int = (S, a, b) => Math.floor(range(S, a, b + 1));
  const chance = (S, p) => next(S) < p;
  const pick = (S, list) => list[Math.floor(next(S) * list.length)];
  Sim.rng = { next, range, int, chance, pick };
})();
