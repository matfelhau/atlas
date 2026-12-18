// Only the checked list determines what can be recorded. Adventure Rank never implies a lock.
function checkQuests(quests, characters) {
  const chars = new Set(characters.map(c => c.id));
  const seen = new Set();
  for (const quest of quests) {
    if (!quest?.id || seen.has(quest.id)) throw new Error('Story: missing or duplicate id ' + quest?.id);
    seen.add(quest.id);
    if (!chars.has(quest.char)) throw new Error('Story: unknown character ' + quest.char);
    if (!Number.isInteger(quest.parts) || quest.parts < 1 || quest.parts > 10) throw new Error('Story: invalid parts for ' + quest.id);
    if (!['story', 'hangout'].includes(quest.kind) || !quest.title) throw new Error('Story: invalid quest ' + quest.id);
  }
}

function cleanStory(value, quests) {
  const out = {};
  for (const { id, parts } of quests) {
    const e = value?.[id];
    if (!e || !Number.isInteger(e.done) || e.done < 0 || typeof e.locked !== 'boolean') continue;
    if (!Number.isFinite(e.at) || e.at < 0 || !['manual', 'scan'].includes(e.src)) continue;
    if (e.done || e.locked) out[id] = { done: Math.min(e.done, parts), locked: e.locked, at: e.at, src: e.src };
  }
  return out;
}

function setQuest(all, gameIds, gameId, quests, value, now) {
  const quest = quests.find(q => q.id === value?.id);
  if (!quest || !gameIds.includes(gameId) || !Number.isFinite(now) || now < 0) return null;
  const { id, done, locked } = value;
  if (!Number.isInteger(done) || done < 0 || done > quest.parts || typeof locked !== 'boolean') return null;
  const next = { ...all?.[gameId] };
  if (done || locked) next[id] = { done, locked, at: now, src: 'manual' };
  else delete next[id];
  return { ...all, [gameId]: next };
}

// Reserved for the reader. Nothing calls this until a real capture area is measured.
function applyRead(all, gameIds, gameId, quests, read, now) {
  const next = setQuest(all, gameIds, gameId, quests, { ...read, locked: false }, now);
  if (!next) return null;
  const old = cleanStory(all?.[gameId], quests)[read.id];
  if (!Number.isFinite(read.conf) || read.conf < 70 || read.done <= (old?.done || 0)) return { all, status: 'ignored' };
  next[gameId][read.id].src = 'scan';
  return { all: next, status: 'saved' };
}

module.exports = { checkQuests, cleanStory, setQuest, applyRead };
