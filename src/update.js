// Varselet øverst i appen når en ny versjon er lastet ned og klar til å installeres.
// Oppdateringen lastes ned automatisk i bakgrunnen, så varselet vises først når den er klar.
// Lukker man varselet, holder det seg borte for den versjonen til appen startes på nytt.
// notes er punktene fra release notes (electron/release-notes.cjs) og vises under «What's new».

export const MAX_NOTES = 8;

export function updateNotice(update, dismissed) {
  if (!update || update.status !== 'ready' || !update.version) return null;
  if (dismissed === update.version) return null;
  const all = Array.isArray(update.notes) ? update.notes.filter((n) => typeof n === 'string' && n.trim()).map((n) => n.trim()) : [];
  return {
    version: update.version,
    text: `A new update is available. Atlas ${update.version} is ready to install.`,
    notes: all.slice(0, MAX_NOTES),
    more: Math.max(0, all.length - MAX_NOTES),
  };
}
