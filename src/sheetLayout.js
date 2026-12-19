// Størrelse på kortene i bildearket (idé 88), så hele arket er synlig uten rulling og kan fanges i ett bilde.
// Testes i test/multiselect.test.mjs, blant annet for et 860 x 560-vindu med 40 kort.
// Målene følger CSS-en (src/styles.css): .widget har 1px ramme og padding 14/16 (16 sidene, 14 + 16 oppe/nede), altså
// padX 2 + 32 = 34 og padY 2 + 30 = 32. .w-head er 26px høy med 10px luft under (36). .card-name er 12px tekst med
// line-height 1.4 (arvet fra body) pluss padding 7 + 8, altså 16.8 + 15 = 31.8. .export-sheet .cards har gap 8.
export const SHEET = { perRow: 10, gap: 8, head: 36, padX: 34, padY: 32, nameH: 31.8, minCell: 24, maxCell: 100 };

// avail: { width, height } er plassen arket kan bruke (bredden på arket og høyden på det synlige vinduet).
// Gir { cell, rows, width, height, fits }: cell er bredden (og kunsthøyden) på ett kort i piksler.
export function sheetLayout(avail, count, o = SHEET) {
  const rows = Math.max(1, Math.ceil(count / o.perRow));
  const cols = Math.min(o.perRow, Math.max(1, count));
  const byWidth = Math.floor((avail.width - o.padX - o.gap * (o.perRow - 1)) / o.perRow);
  const byHeight = Math.floor((avail.height - o.head - o.padY - o.gap * (rows - 1)) / rows - o.nameH);
  const cell = Math.max(o.minCell, Math.min(o.maxCell, byWidth, byHeight));
  const width = o.padX + cols * cell + (cols - 1) * o.gap;
  const height = Math.ceil(o.head + o.padY + rows * (cell + o.nameH) + (rows - 1) * o.gap); // hele piksler, rundet opp
  return { cell, rows, width, height, fits: width <= avail.width && height <= avail.height };
}

// Høyden arket faktisk kan bruke: vinduets høyde minus det som ligger over arket (tittellinje/topplinje, målt som
// toppen av innholdsområdet) og luft nederst. Vinduets hele høyde er for mye, og fitRect kan da si "ikke klippet" feil.
export function sheetAvailHeight(windowHeight, offsetTop = 0, bottomPad = 16) {
  return Math.max(0, Math.floor(windowHeight - Math.max(0, offsetTop) - bottomPad));
}

// Høyden fra toppen av selve arket (etter scrollIntoView) til nederkanten av det synlige området i rullefeltet
// (min av rullefeltets bunn og vinduets høyde). .main starter på 0 selv om topplinjen ligger inni det, så toppen av
// .main sier ingenting om hvor arket ligger: mål arket selv. Tall i viewport-piksler (getBoundingClientRect).
export function sheetAvailFromRects(sheetTop, scrollBottom, windowHeight, bottomPad = 0) {
  const bottom = Math.min(Number.isFinite(scrollBottom) ? scrollBottom : Infinity, windowHeight);
  return Math.max(0, Math.floor(bottom - sheetTop - bottomPad));
}
