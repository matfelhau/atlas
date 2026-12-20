// Angre fjerning av én karakter fra samlingen (Star Rail-kort uten detaljside: et klikk bytter eid).
// Ren logikk: meldingen som vises og skrives ut til skjermleser, og skrivingen som gjenoppretter akkurat den ene id-en.
export function removalNotice(id, name) {
  return { id: String(id), text: `${name} removed from the collection` };
}

// Argumentene til setOwned(id, owned) som gjenoppretter bare denne karakteren, uavhengig av filteret.
export function undoArgs(notice) {
  return [notice.id, true];
}
