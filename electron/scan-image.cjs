// Bildebehandling for skanneren: hvor på skjermen teksten står, og hvordan bildet gjøres
// svart-på-hvitt før OCR. Bare rene funksjoner på BGRA-piksler (slik Electron gir dem fra
// nativeImage.toBitmap()), så alt kan testes uten Electron (test/scan.test.cjs).

// Områdene som brøkdeler av et 16:9-bilde, målt på Genshin-skjermbilder i 2560x1440.
const REGIONS = {
  head: [0.06, 0, 0.25, 0.08], // "Hydro / Mualani" øverst til venstre
  panel: [0.74, 0.1, 0.985, 0.97], // panelet til høyre med stats, våpen, talents osv.
  // Serenitea Pot (Realm currency). Plasseringen må kontrolleres mot ekte skjermbilder (docs/specs/120.md).
  teapot: [0.55, 0.02, 0.985, 0.2], // "Realm Currency 2140/2400" og "Trust Rank 8"
  shop: [0.1, 0.12, 0.9, 0.95], // realm-butikkens vareliste
  // Bag counts (idea 99). Plasseringen må kontrolleres mot ekte 16:9-skjermbilder av inventaret (docs/specs/99.md).
  bagDetail: [0.7, 0.08, 0.985, 0.3], // navnet på valgt materiale i panelet til høyre
  bagGrid: [0.05, 0.13, 0.66, 0.95], // rutenettet; tallet står under hver rute
  // Artifact inventory and domain rewards (ideas 96 and 123). Må kontrolleres mot ekte 16:9-skjermbilder (docs/specs/96.md).
  invDetail: [0.7, 0.08, 0.985, 0.75], // detaljpanelet til det valgte artefaktet i inventaret
  domainTitle: [0.3, 0.02, 0.7, 0.2], // domenenavnet på inngangsskjermen før runden
  rewards: [0.2, 0.35, 0.8, 0.65], // raden med belønningsfliser etter runden
  hud: [0.62, 0, 0.99, 0.14], // "Original Resin 143/200" øverst til høyre (Paimon-menyen); ikke målt mot ekte skjermbilder ennå
};

// Midten av de seks constellation-ikonene (høyre side av Constellation-fanen).
const CONS_NODES = [[0.7955, 0.2566], [0.824, 0.3584], [0.843, 0.4619], [0.843, 0.5646], [0.824, 0.6681], [0.7865, 0.7699]];

// Spillet tegner grensesnittet i en 16:9-flate midt i bildet. Brøk -> piksel i det faktiske bildet.
function frame(W, H) {
  const w = Math.min(W, Math.round((H * 16) / 9));
  const h = Math.min(H, Math.round((W * 9) / 16));
  return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h };
}

function rect(W, H, [x0, y0, x1, y1]) {
  const f = frame(W, H);
  const x = f.x + Math.round(x0 * f.w);
  const y = f.y + Math.round(y0 * f.h);
  return { x, y, width: Math.round(x1 * f.w) + f.x - x, height: Math.round(y1 * f.h) + f.y - y };
}

const at = (W, H, [fx, fy]) => {
  const f = frame(W, H);
  return [f.x + Math.round(fx * f.w), f.y + Math.round(fy * f.h)];
};

// Gjør teksten svart og alt annet hvitt. To varianter, fordi spillet bruker både hvit og
// beige/gull tekst: "bright" tar bare lys, nesten hvit tekst (tall blir renest), "warm" tar
// også den gylne og beige teksten (navn på talents, constellations og våpen).
function binarize(bgra, w, h, mode = 'bright') {
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h * 4; i += 4) {
    const b = bgra[i];
    const g = bgra[i + 1];
    const r = bgra[i + 2];
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const ink = mode === 'bright' ? (r * 299 + g * 587 + b * 114) / 1000 > 200
      : (mx > 175 && mx - mn < 110) || (r > 200 && g > 170);
    const v = ink ? 0 : 255;
    out[i] = v;
    out[i + 1] = v;
    out[i + 2] = v;
    out[i + 3] = 255;
  }
  return out;
}

// Et lite gråtonebilde (16x16) av et område, for å se om skjermen har endret seg siden sist.
function signature(bgra, w, h, size = 16) {
  const sig = new Array(size * size).fill(0);
  const count = new Array(size * size).fill(0);
  for (let y = 0; y < h; y += 2) {
    const sy = Math.min(size - 1, Math.floor((y * size) / h));
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4;
      const k = sy * size + Math.min(size - 1, Math.floor((x * size) / w));
      sig[k] += (bgra[i] + bgra[i + 1] + bgra[i + 2]) / 3;
      count[k] += 1;
    }
  }
  return sig.map((v, k) => Math.round(v / (count[k] || 1)));
}

// Gjennomsnittlig forskjell per rute; under 6 regnes som samme bilde (stjernene blinker litt).
function same(a, b, limit = 6) {
  if (!a || !b || a.length !== b.length) return false;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length < limit;
}

// Låste constellations har et hvitt hengelås-ikon på mørk bunn; ulåste har et fargerikt ikon.
// Teller hvor stor del av ruten rundt ikonet som er nesten svart, og teller ulåste fra C1.
function darkShare(bgra, W, H, cx, cy, r) {
  let dark = 0;
  let n = 0;
  for (let y = Math.max(0, cy - r); y < Math.min(H, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x < Math.min(W, cx + r); x++) {
      const i = (y * W + x) * 4;
      if (Math.max(bgra[i], bgra[i + 1], bgra[i + 2]) < 60) dark += 1;
      n += 1;
    }
  }
  return n ? dark / n : 0;
}

function consUnlocked(bgra, W, H) {
  const f = frame(W, H);
  const r = Math.max(2, Math.round(0.02 * f.h));
  const locked = CONS_NODES.map((p) => {
    const [x, y] = at(W, H, p);
    return darkShare(bgra, W, H, x, y, r) > 0.2;
  });
  const n = locked.indexOf(true);
  return n < 0 ? 6 : n;
}

// Ruten som er valgt i inventaret: den har en lys ramme. Gir { x, y, width, height } i bildets egne piksler, eller null.
// Finner en lys vannrett kant, så en like lang kant et stykke under, og sjekker at begge sidene også er lyse.
// Bare en pikselsjekk (som consUnlocked); grensene må måles mot ekte skjermbilder.
function selectedCell(bgra, w, h) {
  const bright = (x, y) => {
    const i = (y * w + x) * 4;
    return Math.min(bgra[i], bgra[i + 1], bgra[i + 2]) >= 225;
  };
  const minSide = Math.max(8, Math.round(w * 0.06));
  const maxSide = Math.round(w * 0.25);
  const share = (x0, y0, x1, y1) => {
    let n = 0;
    let hit = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { n += 1; if (bright(x, y)) hit += 1; }
    return n ? hit / n : 0;
  };
  for (let y = 0; y < h - minSide; y++) {
    let x = 0;
    while (x < w) {
      if (!bright(x, y)) { x += 1; continue; }
      const x0 = x;
      while (x < w && bright(x, y)) x += 1;
      const x1 = x - 1;
      const side = x1 - x0 + 1;
      if (side < minSide || side > maxSide || (y > 0 && share(x0, y - 1, x1, y - 1) > 0.9)) continue; // bare øverste rad av en kant
      for (let ch = Math.round(side * 0.9); ch <= Math.round(side * 1.4) && y + ch < h; ch++) {
        const bottom = Math.max(...[0, 1, 2].map((d) => share(x0, y + ch - d, x1, y + ch - d)));
        if (bottom < 0.9) continue;
        const left = Math.max(share(x0, y, x0, y + ch), share(x0 + 1, y, x0 + 1, y + ch), share(x0 + 2, y, x0 + 2, y + ch));
        const right = Math.max(share(x1, y, x1, y + ch), share(x1 - 1, y, x1 - 1, y + ch), share(x1 - 2, y, x1 - 2, y + ch));
        if (left >= 0.9 && right >= 0.9) return { x: x0, y, width: side, height: ch + 1 };
      }
    }
  }
  return null;
}

// Belønningsflisene etter et domene har ingen tekst, så de telles på farge: gull = 5 stjerner, lilla = 4 stjerner.
// Midtbåndet (midterste tredel av høyden) skannes kolonne for kolonne; en sammenhengende rekke kolonner der minst
// halvparten av pikslene har samme flatefarge er én flis. Gir { five, four }, eller null uten fliser. Fargegrensene må måles mot ekte skjermbilder.
const gold = (r, g, b) => r >= 200 && g >= 140 && g <= 220 && b <= 130 && r - b >= 90 && r >= g;
const purple = (r, g, b) => b >= 150 && r >= 100 && r <= 200 && g <= 150 && b - g >= 40 && r - g >= 15;
function rewardTiles(bgra, w, h) {
  if (!bgra || !(w > 0) || !(h > 0) || bgra.length < w * h * 4) return null;
  const y0 = Math.floor(h / 3);
  const y1 = Math.max(y0 + 1, Math.floor((h * 2) / 3));
  const rows = y1 - y0;
  const minWidth = Math.max(3, Math.round(w * 0.04));
  const tiles = [];
  let run = null;
  const close = () => {
    if (run && run.len >= minWidth) tiles.push(run.five > run.four ? 5 : 4);
    run = null;
  };
  for (let x = 0; x < w; x++) {
    let g5 = 0;
    let p4 = 0;
    for (let y = y0; y < y1; y++) {
      const i = (y * w + x) * 4;
      if (gold(bgra[i + 2], bgra[i + 1], bgra[i])) g5++;
      else if (purple(bgra[i + 2], bgra[i + 1], bgra[i])) p4++;
    }
    const hit = Math.max(g5, p4) * 2 >= rows;
    if (!hit) { close(); continue; }
    if (!run) run = { len: 0, five: 0, four: 0 };
    run.len++;
    if (g5 >= p4) run.five++; else run.four++;
  }
  close();
  if (!tiles.length) return null;
  return { five: tiles.filter((t) => t === 5).length, four: tiles.filter((t) => t === 4).length };
}

module.exports = { rewardTiles, REGIONS, CONS_NODES, frame, rect, at, binarize, signature, same, consUnlocked, selectedCell };
