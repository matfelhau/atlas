// Collections saves (docs/specs/70.md). The page never builds a count from its own copy: main applies the change to the stored
// number and answers with the whole saved table. Replies can arrive late or out of order, so only the newest request's reply is
// shown and an older one is dropped. Pure, tested in test/dex-sync.test.mjs.
export function createDexSync(call, apply) {
  let issued = 0;
  let shown = 0;
  // Resolves true when main saved the change, false when it refused. apply(table) runs only for a reply newer than the one shown.
  return async function save(gameId, value) {
    const ticket = ++issued;
    const reply = await call(gameId, value);
    if (!reply || typeof reply !== 'object' || !reply.dex) return false;
    if (ticket > shown) { shown = ticket; apply(reply.dex); }
    return true;
  };
}
