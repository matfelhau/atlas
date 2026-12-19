// Delt tallparser for skanneren: ett tall-token ("5,0", "45.2", "38,041", "1.234,5") til et tall. Brukes av scan-parse og scan-confidence
// så begge leser desimaltegn og tusenskilletegn likt. Bare tekst inn, tall ut.

// token: sifre med , eller . imellom. percent: tallet står foran et %-tegn (da er det aldri tusenskilletegn).
// "5,0%" -> 5, "45,2%" -> 45.2, "5.0%" -> 5, "38,041" -> 38041, "38.041" -> 38041, "1,234.5" -> 1234.5, "1.234,5" -> 1234.5.
function parseNumberToken(token, percent = false) {
  const t = String(token || '').trim();
  if (!/^\d+(?:[.,]\d+)*$/.test(t)) return null;
  const seps = t.match(/[.,]/g) || [];
  if (!seps.length) return Number(t);
  const last = t.lastIndexOf(seps[seps.length - 1]);
  const head = t.slice(0, last);
  const tail = t.slice(last + 1);
  const headSeps = head.match(/[.,]/g) || [];
  const groups = t.split(/[.,]/);
  const thousands = groups.slice(1).every((g) => g.length === 3) && groups[0].length <= 3 && groups[0] !== '0' && groups[0].length > 0;
  if (!percent && thousands && (seps.length > 1 ? new Set(seps).size === 1 : true)) return Number(groups.join(''));
  // Flere ulike tegn: det siste er desimaltegnet. Samme tegn flere ganger uten tusengrupper er ikke et tall.
  if (headSeps.length && (new Set(seps).size === 1)) return null;
  return Number(`${head.replace(/[.,]/g, '')}.${tail}`);
}

module.exports = { parseNumberToken };
