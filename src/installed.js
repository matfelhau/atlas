// Ren logikk for "Find installed games" (spec 68): tabellrader, filter, valg og resultattekst. Testes i test/installed.test.mjs.
import CG from '../electron/customgames.cjs';

export const SOURCE_LABELS = { steam: 'Steam', epic: 'Epic', hoyoplay: 'HoYoPlay' };
export const FILTERS = ['all', 'steam', 'epic', 'hoyoplay'];
export const DEFAULT_TEMPLATE = 'playtime';
const az = (a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0);

// found: rader fra skanningen. picks: { [key]: { ticked?, template?, process? } } fra brukeren.
// state: 'known' (finnes i Atlas), 'needs-process' (ingen prosess ennå), 'ready'.
export function rows(found, picks = {}) {
  return (Array.isArray(found) ? found : []).map((r) => {
    const p = picks?.[r.key] || {};
    const processes = [...(r.processes || [])].sort(az);
    const typed = typeof p.process === 'string' ? p.process : '';
    const process = processes.length ? (processes.includes(typed) ? typed : processes[0]) : typed;
    const valid = processes.length > 0 || !!CG.cleanProcess(process);
    const state = r.knownId ? 'known' : valid ? 'ready' : 'needs-process';
    const template = Object.prototype.hasOwnProperty.call(CG.TEMPLATES, p.template) ? p.template : DEFAULT_TEMPLATE;
    const ticked = state === 'ready' && (typeof p.ticked === 'boolean' ? p.ticked : processes.length > 0);
    return { key: r.key, source: r.source, name: r.name, folder: r.folder, processes, knownId: r.knownId ?? null, state, ticked, template, process };
  });
}

export const filterBySource = (list, source) => (!source || source === 'all' ? list : list.filter((r) => r.source === source));

export function counts(list) {
  const out = { all: list.length, steam: 0, epic: 0, hoyoplay: 0 };
  for (const r of list) if (r.source in out) out[r.source]++;
  return out;
}

// Det som sendes til main: bare krysset av, klare rader.
export const selection = (list) => list.filter((r) => r.ticked && r.state === 'ready' && r.process).map((r) => ({ key: r.key, template: r.template, process: r.process }));

export const addLabel = (n) => `Add ${n} ${n === 1 ? 'game' : 'games'}`;

// result: { added: [id], skipped: [{ key, error }] } fra main.
export function resultText(result) {
  const added = result?.added?.length || 0;
  const skipped = result?.skipped?.length || 0;
  let t = `Added ${added} ${added === 1 ? 'game' : 'games'}.`;
  if (skipped) t += ` ${skipped} could not be added.`;
  if ((result?.skipped || []).some((s) => s.error === 'limit')) t += ` You have ${CG.MAX} games. Remove one to add another.`;
  return t;
}

// Nøklene som skal markeres "Already in Atlas" etter en tillegging: bare de main sier er lagt til. Avviste og hoppet-over-ved-grensen rader markeres aldri.
export const markAdded = (previous, result) => new Set([...(previous || []), ...(Array.isArray(result?.addedKeys) ? result.addedKeys : [])]);
