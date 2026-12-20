// Matcher Star Rail-figurene våre (HoYoWiki-navn) mot StarRailRes sin characters.json, så
// scripts/hsr-icons.cjs vet hvilket portrett hver figur skal ha. Testet i test/hsr-icons.test.cjs.

// Elementnavn hos oss -> filnavn hos StarRailRes.
const ELEMENT_FILES = { Physical: 'Physical', Fire: 'Fire', Ice: 'Ice', Lightning: 'Thunder', Wind: 'Wind', Quantum: 'Quantum', Imaginary: 'Imaginary' };

// HoYoWiki-navn har av og til mellomrom bak og hardt mellomrom inni ("March 7th: The Hunt").
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// Trailblazer-variantene heter {NICKNAME} der, så de finnes på element (kvinnelig versjon = partall).
// Varianter med samme navn (March 7th Ice og Imaginary) skilles på element.

function matchIcons(characters, res) {
  const byName = new Map();
  const blazers = new Map();
  for (const [key, r] of Object.entries(res)) {
    if (r.name === '{NICKNAME}') { if (+key % 2 === 0) blazers.set(r.element, r.icon); continue; }
    byName.set(clean(r.name) + '|' + r.element, r.icon);
    if (!byName.has(clean(r.name))) byName.set(clean(r.name), r.icon);
  }
  const out = {};
  for (const c of characters) {
    const name = clean(c.name);
    const element = ELEMENT_FILES[c.element];
    const variant = name.match(/^(.+?):\s/)?.[1];
    const icon = name.startsWith('Trailblazer') ? blazers.get(element)
      : byName.get(name + '|' + element) || byName.get(name) || (variant && byName.get(variant + '|' + element));
    if (icon) out[c.id] = icon;
  }
  return out;
}

module.exports = { matchIcons, ELEMENT_FILES, clean };
