'use strict';
// Visningsnavn for karakter-id-er. Skanneren lagrer builds under spillets slug (f.eks. "kamisato-ayaka"),
// hver med numerisk Enka-id i feltet `enka`; eldre/andre kilder kan bruke den numeriske id-en.
// getData: () => ({ characters: [{ id, name, enka }] }) (Scanner.namesFrom), kan gi undefined før skanneren er klar.
function nameOf(data, id) {
  const list = Array.isArray(data?.characters) ? data.characters : [];
  const key = String(id);
  const hit = list.find((c) => c.id === key) || list.find((c) => c.enka != null && String(c.enka) === key);
  return hit?.name || key; // ukjent id vises som den er
}
const makeNameOf = (getData) => (id) => nameOf(getData?.(), id);
module.exports = { nameOf, makeNameOf };
