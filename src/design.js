// Designsystemet i kode (docs/DESIGN.md). Registeret under styrer designsjekken (scripts/design/lint.mjs):
// en <button> får bare bruke klasser som står her. Ny klasse = legg den til med en kort grunn,
// og helst gjenbruk en som finnes. Referansesiden (#/design) viser alt dette.

export const BUTTON_CLASSES = {
  // Grunnknappene. Alle knapper i appen er én av disse.
  base: {
    btn: 'Standard button (raised grey, 6px radius, 13px semibold)',
    'icon-btn': 'Square 26px icon button (arrows, close ×)',
    chip: 'Small pill you can click (pick a character, filter)',
    toggle: 'On/off switch',
    'text-btn': 'A quiet line of muted text you can click',
  },
  // Varianter av samme knapp: farge, størrelse, bredde. Aldri et nytt utseende.
  variants: {
    primary: 'Gold call to action, at most one per view',
    danger: 'Destructive action',
    dark: 'Button on a gold background (update bar)',
    small: 'Smaller padding and 12px text, for widget headers and toolbars',
    ghost: 'No background until hover, for secondary actions in headers',
    block: 'Full width ("Show more")',
    'on-gold': 'icon-btn on a gold bar',
    badge: 'icon-btn as a round remove badge on a tile corner',
    on: 'Selected state inside .seg, menus and lists',
    strong: 'chip with primary text',
    up: 'chip, positive',
    down: 'chip, negative or warning',
    pick: 'Picked item in a shaped control',
    open: 'Expanded state',
    warn: 'Warning state',
    empty: 'Empty slot',
    r: 'rarity prefix in template strings (r4, r5)',
    r4: '4-star rarity', r5: '5-star rarity',
  },
  // Rene plasseringsklasser: bare marg eller posisjon, aldri farge, ramme eller størrelse.
  layout: {
    more: 'margin above "Show more"',
    'cal-today': 'calendar header text reset',
    'day-close': 'pushes the close button right',
    'coll-meta': 'margin above the collection meta line',
    'goal-create': 'margin above the create button',
    'jr-add': 'dashed "add tag" chip in the journal',
  },
  // Formede kontroller der knappen ER innholdet (portrett, kort, rad). Ikke for vanlige handlinger.
  shaped: {
    'tile-btn': 'A picture you can click, shared by image grids',
    card: 'Character portrait card in a roster without detail pages (Star Rail: click marks owned)',
    owned: 'card state: you own this character (full colour)',
    picked: 'card state: picked in Select mode',
    'team-slot': 'Team builder slot (character portrait)',
    'sky-node': 'Constellation node on the character art',
    'bell-item': 'Row in the notification list',
    'row-btn': 'Shared selectable list row (use this for new lists instead of a new class)',
    widget: 'Whole widget is the button (goal templates)',
    'goal-tpl': 'Goal template card',
  },
};

// Skriftskala i px. 13 er brødtekst i widgets; 14 er grunnstørrelsen.
export const FONT_SIZES = [10, 11, 12, 13, 14, 16, 18, 20, 22, 26, 32];
// Hjørneradier i px (pluss 50% for runde ting). 14 og 18 er bare for kortets avrundede kunsthjørne.
export const RADII = [0, 1, 2, 4, 6, 8, 10, 12, 14, 18];
// Avstander i px. Gap mellom widgets 16, padding i widgets 14–16, sidemarg 32.
export const SPACING = [2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 32, 48];

// Sider uten data (docs/specs/224.md): filer som fortsatt har en stor "Unknown" i en .big eller .stat-value. Tom etter PR 3.
// Testen feiler når en ny kommer til og når en fil på listen ikke har en lenger.
export const BIG_UNKNOWN_TODO = [
  'src/RestorePreview.jsx',
  'src/pages/EndgameResults.jsx', 'src/pages/First30.jsx', 'src/pages/GearRolls.jsx', 'src/pages/HomeJournal.jsx',
  'src/pages/Livestream.jsx', 'src/pages/Odds.jsx', 'src/pages/PatchChanges.jsx', 'src/pages/Recap.jsx',
  'src/pages/Savings.jsx', 'src/pages/SessionPlan.jsx', 'src/pages/Spending.jsx',
  // Ikke på PR-planen i spec 224, med dynamisk verdi (const unknown / UNKNOWN). Flyttes til PR 3 eller fjernes når de er konvertert.
  'src/pages/Exploration.jsx', 'src/pages/GameAchievements.jsx', 'src/pages/GearArtifacts.jsx', 'src/pages/PlayedLog.jsx',
];
