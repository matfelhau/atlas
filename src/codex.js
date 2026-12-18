// Ren logikk for Codex-siden (testes i test/codex.test.mjs). Dataene er frakoblet JSON per spill
// (src/games/<id>-codex.json); et spill uten codex-fil har ingen Codex-side.

// Sjekker formen til en codex-fil. knownIds (valgfritt) er karakter-id-ene spillet har.
// Gir en liste med feilmeldinger; tom liste betyr gyldig.
export function validateCodex(c, knownIds = null) {
  const errs = [];
  const str = (v) => typeof v === 'string' && v.trim() !== '';
  if (!c || typeof c !== 'object') return ['codex must be an object'];
  if (!str(c.game)) errs.push('game is required');
  if (!Array.isArray(c.regions) || !c.regions.length) errs.push('regions must be a non-empty array');
  const ids = new Set();
  const seen = new Map();
  for (const [i, r] of (Array.isArray(c.regions) ? c.regions : []).entries()) {
    const at = `regions[${i}]`;
    if (!r || typeof r !== 'object') { errs.push(`${at} must be an object`); continue; }
    if (!str(r.id)) errs.push(`${at}.id is required`);
    else if (ids.has(r.id)) errs.push(`${at}.id "${r.id}" is duplicated`);
    else ids.add(r.id);
    if (!str(r.name)) errs.push(`${at}.name is required`);
    if (!Array.isArray(r.characters)) errs.push(`${at}.characters must be an array`);
    for (const id of Array.isArray(r.characters) ? r.characters : []) {
      if (!str(id)) { errs.push(`${at}.characters has an empty id`); continue; }
      if (knownIds && !knownIds.has(id)) errs.push(`${at}.characters: unknown character "${id}"`);
      if (seen.has(id)) errs.push(`${at}.characters: "${id}" is also in ${seen.get(id)}`);
      else seen.set(id, r.id);
    }
    if (r.factions !== undefined && !Array.isArray(r.factions)) errs.push(`${at}.factions must be an array`);
    for (const [j, f] of (Array.isArray(r.factions) ? r.factions : []).entries()) {
      if (!f || !str(f.name)) errs.push(`${at}.factions[${j}].name is required`);
      for (const id of Array.isArray(f?.characters) ? f.characters : []) {
        if (!(r.characters || []).includes(id)) errs.push(`${at}.factions[${j}]: "${id}" is not a character of this region`);
      }
    }
  }
  for (const [i, g] of (Array.isArray(c.glossary) ? c.glossary : []).entries()) {
    if (!g || !str(g.term) || !str(g.text)) errs.push(`glossary[${i}] needs term and text`);
  }
  for (const [i, l] of (Array.isArray(c.ost?.links) ? c.ost.links : []).entries()) {
    if (!l || !str(l.label) || !/^https:\/\/[^\s/]+\.[^\s/]+/.test(l.url || '')) errs.push(`ost.links[${i}] needs a label and an https url`);
  }
  return errs;
}

export const hasCodex = (c) => !!c && Array.isArray(c.regions) && c.regions.length > 0;

// Per region: hvor mange av karakterene som er eid, og hvor mange eide karakterer som ikke
// hører til noen region ("Other"). owned er en liste med karakter-id-er.
export function regionTotals(codex, owned = []) {
  if (!hasCodex(codex)) return { regions: [], other: 0 };
  const mine = new Set(owned || []);
  const mapped = new Set();
  const regions = codex.regions.map((r) => {
    const ids = r.characters || [];
    ids.forEach((id) => mapped.add(id));
    return { id: r.id, name: r.name, owned: ids.filter((id) => mine.has(id)).length, total: ids.length };
  });
  return { regions, other: [...mine].filter((id) => !mapped.has(id)).length };
}

// Én region til visning. Ukjent region-id gir første region. find(id) gir karakteren eller null;
// id-er uten karakter i appen hoppes over. Eide karakterer sorteres først.
export function regionView(codex, regionId, owned = [], find = () => null) {
  if (!hasCodex(codex)) return null;
  const r = codex.regions.find((x) => x.id === regionId) || codex.regions[0];
  const mine = new Set(owned || []);
  const chars = (ids) => (ids || []).map((id) => ({ id, c: find(id), owned: mine.has(id) })).filter((x) => x.c)
    .sort((a, b) => Number(b.owned) - Number(a.owned));
  const all = chars(r.characters);
  return {
    ...r, known: r.id === regionId, characters: all,
    owned: all.filter((x) => x.owned).length,
    factions: (r.factions || []).map((f) => ({ ...f, characters: chars(f.characters) })),
  };
}
