// Varselet øverst i appen når en ny versjon er lastet ned og klar til å installeres.
// Oppdateringen lastes ned automatisk i bakgrunnen, så varselet vises først når den er klar.
// Lukker man varselet, holder det seg borte for den versjonen til appen startes på nytt.

export function updateNotice(update, dismissed) {
  if (!update || update.status !== 'ready' || !update.version) return null;
  if (dismissed === update.version) return null;
  return { version: update.version, text: `A new update is available. Atlas ${update.version} is ready to install.` };
}
