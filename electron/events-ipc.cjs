// Main process only. IPC `set-events` (Event rewards): save the cleaned value, update the event archive and tell the renderer.
const Events = require('./events.cjs');

function registerEvents({ ipcMain, gameIds, data, save, strip, archive, push, now = Date.now }) {
  ipcMain.handle('set-events', (_e, gameId, value) => {
    const next = Events.applyEvents(data().events, gameIds, gameId, strip(value), now()); // demo-events lagres aldri
    if (!next) return false;
    data().events = next;
    archive();
    save();
    push(); // Version recap reads state.eventLog, so it must see the archive update at once.
    return true;
  });
}

module.exports = { registerEvents };
