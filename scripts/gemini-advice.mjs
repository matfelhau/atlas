import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const cases = new Map([
  ['restore', 'A game archive has two owned characters with private notes, tiers and one weapon. Replacing ownership from a backup omits the game key. Demo characters appear. Compare resetting tiers here with an explicitly empty list. Include a delayed save, ID collisions and a restore interrupted between files.'],
  ['sync', 'Two offline desktops edit a local game archive. One deletes a note while the other renames it and imports an old backup. Compare conflict resolution options, recovery and idempotent retries.'],
  ['profiles', 'A player publishes only selected character names and levels. Notes, paths and screenshots are private. Test revocation, caches, profile switching and accidental inclusion of demo data.'],
]);

export async function requestAdvice(task, key, send = fetch) {
  if (!cases.has(task)) throw new Error('Unknown scenario');
  return askGemini(cases.get(task), key, send);
}

export async function askGemini(scenario, key, send = fetch) {
  if (!key?.trim()) throw new Error('Configure GEMINI_API_KEY in Actions secrets first');
  const input = 'You are an independent QA advisor for an offline-first game archive. '
    + 'This scenario is synthetic. Answer in Norwegian in at most 180 words with three ranked risks and reproducible test cases. '
    + 'Separate expected UI and persisted data after restart. Label assumptions. Do not claim you ran tests. '
    + scenario;
  const response = await send('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(180000),
    headers: { 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20', 'x-goog-api-key': key },
    body: JSON.stringify({ model: 'gemini-4-hydrogen', input, store: false }),
  });
  if (!response.ok) throw new Error('Gemini HTTP ' + response.status);
  let data;
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > 1024 * 1024) throw new Error();
      chunks.push(chunk);
    }
    data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('Invalid Gemini response');
  }
  const answer = (Array.isArray(data?.steps) ? data.steps : []).filter(step => step?.type === 'model_output')
    .flatMap(step => step.content ?? []).filter(block => block?.type === 'text' && typeof block.text === 'string')
    .map(block => block.text).join('\n').trim();
  if (Buffer.byteLength(answer) > 65536) throw new Error('Invalid Gemini response');
  if (data?.status !== 'completed' || !answer) throw new Error('No completed Gemini answer');
  return answer;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const answer = await requestAdvice(process.env.SCENARIO, process.env.GEMINI_API_KEY);
  await writeFile('gemini-advice.txt', answer, { flag: 'wx' });
}
