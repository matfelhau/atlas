// Ren logikk for "Your games" (spec 67): skjemaet for å legge til eller endre et eget spill. Testes i test/custom-games.test.mjs.
// Validering kommer fra electron/customgames.cjs, den samme som main bruker.
import CG from '../electron/customgames.cjs';
import { menuFor } from './workspace.js';
import { features } from './games/registry.js';

export const { MAX, TEMPLATES, ACCENTS } = CG;
export const TEMPLATE_LIST = Object.values(TEMPLATES);
export const BLANK = { name: '', process: '', template: 'gacha', accent: ACCENTS[0].hex };

const ERRORS = {
  name: { empty: 'Type a name.', long: 'Use 60 characters or fewer.', taken: 'Another game already has this name.' },
  process: { empty: 'This must be a file name ending in .exe.', 'not-exe': 'This must be a file name ending in .exe.', blocked: 'That is a launcher or system program, not a game.', taken: 'Another game already uses this process.' },
  limit: { full: `You have ${MAX} games. Remove one to add another.` },
  template: { unknown: 'Pick a template.' },
  accent: { unknown: 'Pick a colour.' },
};
export const errorText = (field, error) => ERRORS[field]?.[error] || 'Check this field.';

// Sidene det nye spillet får, som en flat liste med navn: "Overview", "Sessions", "Plan".
const pagesOf = (entry) => {
  const game = CG.gameShape({ id: 'u-preview', ...entry });
  const names = [];
  for (const s of menuFor(game, features(game, {}))) for (const i of s.items) names.push(i.label);
  return names;
};

// input: det brukeren har skrevet. games: alle spill unntatt det som redigeres. touched: feltene brukeren har rørt,
// så et nytt, tomt skjema ikke starter med feil. Gir { entry, errors: { name?, process?, limit? }, pages, canAdd }.
export function formState(input, games = [], touched = { name: true, process: true }) {
  const i = { ...BLANK, ...input };
  const { entry, errors } = CG.fieldErrors(i, games);
  const shown = {};
  for (const k of ['name', 'process', 'limit']) if (errors[k] && (touched[k] || k === 'limit')) shown[k] = errorText(k, errors[k]);
  const template = TEMPLATES[i.template] ? i.template : 'gacha';
  return { entry, errors: shown, pages: pagesOf({ template, name: 'Preview', process: 'Preview.exe', accent: ACCENTS[0].hex }), canAdd: !!entry };
}
