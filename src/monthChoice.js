export function getMonthChoice(year, index) {
  if (!Number.isInteger(year) || year < 1 || year > 9999 || !Number.isInteger(index) || index < 0 || index > 11) return '';
  return String(year).padStart(4, '0') + '-' + String(index + 1).padStart(2, '0');
}

export const shiftYear = (year, delta) => Math.max(1, Math.min(9999, year + delta));
