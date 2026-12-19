// Korte release notes for Atlas og Atlas Preview. Samme kode lager notatene (scripts/release.cjs,
// preview-workflowen) og leser dem i appen (electron/updater.cjs), så formatet er likt begge steder.
//
// Notatene er en liste med punkter på engelsk (all tekst i appen er engelsk), bygget fra
// commit-titlene på main. PR-er squash-merges, så hver commit-tittel er en PR-tittel.

const MAX_ITEMS = 12; // flere enn dette blir «…and N more changes»
const MAX_LINE = 160;
// Skjult merke i release-teksten på GitHub: hvilken atlas-commit bygget den. Neste Preview
// lister commitene etter denne, så notatene viser bare det som er nytt siden forrige Preview.
const MARK = /<!--\s*atlas-commit:\s*([0-9a-f]{7,40})\s*-->/i;

// Commits som ikke sier brukeren noe: merge, versjonsbump, release og rene idé-/dokument-runder.
const NOISE = [
  /^merge\b/i,
  /^release\s+v?\d+\.\d+\.\d+/i,
  /^bump\b/i,
  /^(chore|ci|docs)(\(.*\))?:/i,
  /^idea register\b/i,
  // Interne runder og teamarbeid som brukeren ikke merker i appen.
  /^(test|tests|qa|refactor|style|build|deps)(\(.*\))?:/i,
  /^record maya'?s input\b/i,
  /^(maya|plan team|code health|dependencies|cross-review|qa crawl(er)?|specs?\b)/i,
  /\b(codex|gemini)\b.*\b(can|is|role|review|queue|quota|triage|advice|teamwork|team)\b/i,
  /^(add|update|clarify) (the )?specs?\b/i,
  /^add (missing )?tests?\b/i,
  /^(add|update|record)\b.*\b(to|in|for) (the )?([\w-]+ )?specs?\b/i,
  /\bspecs? (\d+|for batch)/i,
  /^record idea picks\b/i,
  /^(add )?idea register\b/i,
  /^(test|harden|require tests|run tests)\b/i,
  /\bteam (status|overview)\b/i,
];

// "Today: since last time (idea 44) (#99)" -> "Today: since last time (idea 44)"
function cleanSubject(s) {
  return String(s ?? '')
    .replace(/\s*\(#\d+\)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LINE);
}

function noteItems(subjects) {
  const seen = new Set();
  const out = [];
  for (const raw of subjects || []) {
    const s = cleanSubject(raw);
    if (!s || NOISE.some((re) => re.test(s)) || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
  }
  return out;
}

// Markdown til GitHub-releasen og til preview.yml/latest.yml (som appen leser).
function formatNotes(subjects, { max = MAX_ITEMS, since = null, commit = null } = {}) {
  const items = noteItems(subjects);
  const lines = ["## What's new", ''];
  if (!items.length) lines.push('- Small fixes and maintenance.');
  for (const s of items.slice(0, max)) lines.push(`- ${s}`);
  if (items.length > max) lines.push(`- …and ${items.length - max} more ${items.length - max === 1 ? 'change' : 'changes'}`);
  if (since) lines.push('', `_Changes since ${since}._`);
  if (commit) lines.push('', `<!-- atlas-commit: ${commit} -->`);
  return lines.join('\n') + '\n';
}

function commitFromBody(body) {
  const m = MARK.exec(String(body ?? ''));
  return m ? m[1].toLowerCase() : null;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };

// electron-updater gir releaseNotes som tekst (markdown fra yml-fila, eller HTML fra GitHub-feeden)
// eller som en liste [{ version, note }]. Appen viser bare punktene, som ren tekst.
function notesFromInfo(releaseNotes, max = 20) {
  let text = releaseNotes;
  if (Array.isArray(text)) text = text.map((n) => (n && typeof n === 'object' ? n.note : n)).filter((n) => typeof n === 'string').join('\n');
  if (typeof text !== 'string' || !text.trim()) return [];
  text = text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<br\s*\/?>|<\/(p|li|h\d|ul|ol|div)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, e) => ENTITIES[e]);
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (!m) continue;
    const s = m[1].replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_LINE);
    if (s) out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

module.exports = { MAX_ITEMS, cleanSubject, noteItems, formatNotes, commitFromBody, notesFromInfo };
