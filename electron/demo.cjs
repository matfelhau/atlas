// Demo-økter: genereres i minnet ved hver oppstart, lagres aldri og blandes aldri med ekte data.
const H = 3_600_000;

function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

// Mest kveldsspilling, mer i helgene. Samme frø gir samme data hver gang.
function sessions(game, { seed, days, chance, length }) {
  const rnd = rng(seed);
  const out = [];
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  for (let d = 1; d < days; d++) {
    const day = new Date(+midnight - d * 24 * H);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    if (rnd() > chance * (weekend ? 1.5 : 1)) continue;
    const n = rnd() > 0.7 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const hour = k === 0 ? 17 + Math.floor(rnd() * 5) : 12 + Math.floor(rnd() * 3);
      const start = +day + hour * H + Math.floor(rnd() * 50) * 60_000;
      out.push({ game, start, end: start + (0.3 + rnd() * length * (weekend ? 1.6 : 1)) * H, demo: true });
    }
  }
  return out;
}

module.exports = function demo() {
  return [
    ...sessions('genshin', { seed: 7, days: 125, chance: 0.55, length: 1.8 }),
    ...sessions('hsr', { seed: 21, days: 60, chance: 0.25, length: 1.2 }),
    ...sessions('zzz', { seed: 42, days: 20, chance: 0.2, length: 0.9 }),
  ];
};

module.exports.OWNED = ['raiden-shogun', 'kamisato-ayaka', 'bennett', 'xiangling', 'nahida', 'furina', 'zhongli', 'sucrose', 'xingqiu', 'fischl', 'kaedehara-kazuha', 'yelan'];
