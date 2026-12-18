// Lenker som åpnes utenfor Atlas (window.open / target=_blank i vinduet).
// Bare vanlige nettadresser sendes til nettleseren. Alt annet (file:, javascript:, smb:, ms-*:,
// egne protokoller) kunne startet programmer eller åpnet filer på PC-en, så det stoppes.
const ALLOWED = new Set(['https:', 'http:']);

function isSafeExternal(url) {
  if (typeof url !== 'string' || url.length > 2048) return false;
  try {
    const u = new URL(url);
    return ALLOWED.has(u.protocol) && !!u.hostname && !u.username && !u.password;
  } catch {
    return false;
  }
}

module.exports = { isSafeExternal };
