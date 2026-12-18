// Genshins egne mål-maler (Goals). Delt UI kjenner bare modulfeltet `goals`: { templates(characters) }.
// Hver mal er et sett med karakterer som måles mot samlingen (metric 'set'), så fremdriften kommer fra data vi har.

// Reisende finnes i flere elementer og regnes ikke med i samlingsmål.
const isTraveler = (c) => /^(aether|lumine)-/.test(c.id) || c.id === 'traveler' || !c.element;

export const GOALS = {
  templates(characters) {
    const pool = characters.filter((c) => !isTraveler(c));
    const out = [{ id: 'five-stars', label: 'Own every 5★', blurb: 'All 5★ characters', ids: pool.filter((c) => c.rarity === 5).map((c) => c.id) }];
    for (const name of [...new Set(pool.map((c) => c.element))].sort()) out.push({ id: `element-${name.toLowerCase()}`, label: `Own every ${name}`, blurb: `All ${name} characters`, ids: pool.filter((c) => c.element === name).map((c) => c.id) });
    return out.filter((t) => t.ids.length);
  },
};
