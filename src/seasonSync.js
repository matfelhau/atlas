import { cleanBoard } from './seasonBoard.js';

// Season board saves (docs/specs/69.md). The page sends one operation per change; main applies it to the stored board and answers
// with the whole saved board. Replies can arrive late or out of order, so per game only the newest request's reply is shown.
// Pure, tested in test/season-sync.test.mjs.
// The to-do ids of one season as the page shows them. This is what Remove sends as "seen", and what the confirmation lists.
export function shownTodoIds(board, seasonId) {
  const v = cleanBoard(board); // the shared validation; a stored board in a wrong shape (todos {} or [null]) shows nothing, as the page's other helpers do
  return v ? v.todos.filter((t) => t.season === seasonId).map((t) => t.id) : [];
}

export function createSeasonSync(call, apply) {
  const issued = {};
  const shown = {};
  // Resolves true when main saved the change, false when it refused, { confirm: n } when a remove needs a new confirmation (n to-dos stored; the page is refreshed to them first). apply(gameId, board) runs only for a reply newer than the one shown.
  return async function change(gameId, op) {
    const ticket = (issued[gameId] = (issued[gameId] || 0) + 1);
    const reply = await call(gameId, op);
    if (reply && typeof reply === 'object' && Number.isInteger(reply.confirm)) { // nothing was changed; main sends the stored board so the page shows what the confirmation is about
      if (reply.seasonBoard && ticket > (shown[gameId] || 0)) { shown[gameId] = ticket; apply(gameId, reply.seasonBoard); }
      return { confirm: reply.confirm };
    }
    if (!reply || typeof reply !== 'object' || !reply.seasonBoard) return false;
    if (ticket > (shown[gameId] || 0)) { shown[gameId] = ticket; apply(gameId, reply.seasonBoard); }
    return true;
  };
}
