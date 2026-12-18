// Ett register over alle hurtigtaster (idé 85). Tastebehandlerne i appen bruker matchesShortcut(id, e),
// og snarveisoversikten (?) leses fra samme liste, så oversikten kan ikke komme ut av takt med virkeligheten.
// Testes i test/shortcuts.test.mjs.

// spec: { key, mod?, alt?, shift?, typing? }. mod = Ctrl eller Cmd. shift: 'any' ignorerer Shift (for tegn som ? som trenger det).
// typing: true = virker også mens du skriver i et felt. native: nettleseren sender tasten selv (vises bare i oversikten).
export const SHORTCUTS = [
  { id: 'search', group: 'Search', label: 'Search games and characters', keys: ['Ctrl', 'K'], spec: { key: 'k', mod: true, typing: true } },
  { id: 'help', group: 'General', label: 'Show keyboard shortcuts', keys: ['?'], spec: { key: '?', shift: 'any' } },
  { id: 'close', group: 'General', label: 'Close menu, overlay or search', keys: ['Esc'], spec: { key: 'Escape', typing: true } },
  { id: 'menu', group: 'General', label: 'Open the right-click menu on the focused item', keys: ['Shift', 'F10'], native: true },
  { id: 'back', group: 'Navigation', label: 'Back', keys: ['Alt', '←'], spec: { key: 'ArrowLeft', alt: true, typing: true } },
  { id: 'forward', group: 'Navigation', label: 'Forward', keys: ['Alt', '→'], spec: { key: 'ArrowRight', alt: true, typing: true } },
  { id: 'prevChar', group: 'Characters', label: 'Previous character', keys: ['←'], spec: { key: 'ArrowLeft' } },
  { id: 'nextChar', group: 'Characters', label: 'Next character', keys: ['→'], spec: { key: 'ArrowRight' } },
];

export const GROUP_ORDER = ['General', 'Navigation', 'Search', 'Characters'];

export const shortcut = (id) => SHORTCUTS.find((s) => s.id === id) || null;

// Er tastetrykket i et felt der tegn skrives? Da skal enkelttaster ikke fanges.
export function isTypingTarget(t) {
  if (!t) return false;
  const tag = String(t.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable) return true;
  if (tag !== 'INPUT') return false;
  return !['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'file', 'color', 'image'].includes(String(t.type || 'text').toLowerCase());
}

const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();

// Passer tastetrykket e (KeyboardEvent eller lignende) til snarveien? Ukjent id gir false.
export function matchesShortcut(id, e) {
  const s = shortcut(id)?.spec;
  if (!s || !e) return false;
  if (!same(e.key, s.key)) return false;
  if (!!(e.ctrlKey || e.metaKey) !== !!s.mod) return false;
  if (!!e.altKey !== !!s.alt) return false;
  if (s.shift !== 'any' && !!e.shiftKey !== !!s.shift) return false;
  if (!s.typing && isTypingTarget(e.target)) return false;
  return true;
}

// Grupper for oversikten: [{ group, items: [snarvei] }] i fast rekkefølge; ukjente grupper kommer sist.
export function groupedShortcuts(list = SHORTCUTS) {
  const names = [...new Set(list.map((s) => s.group))];
  names.sort((a, b) => {
    const ia = GROUP_ORDER.indexOf(a), ib = GROUP_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  return names.map((group) => ({ group, items: list.filter((s) => s.group === group) }));
}

export const keysLabel = (s) => s.keys.join('+');

// Hele oversikten som ren tekst (for kopiering).
export function shortcutsAsText(list = SHORTCUTS) {
  return groupedShortcuts(list).map(({ group, items }) => `${group}\n${items.map((s) => `  ${keysLabel(s)}  ${s.label}`).join('\n')}`).join('\n\n');
}
