// Keep UK day order and the caller's time zone. ICU's short September can be "Sept".
export function uiDate(value, options) {
  const text = new Date(value).toLocaleDateString('en-GB', options);
  return options?.month === 'short' ? text.replace(/\bSept\b/g, 'Sep') : text;
}

// Game headings and tooltips use game.name. Compact labels use the registry abbreviation.
export const shortGame = (game) => game?.short || game?.name;

export const MONTHS = Array.from({ length: 12 }, (_, i) => uiDate(new Date(2000, i, 1), { month: 'short' }));

// "1 session", "2 sessions": antall med riktig entall/flertall.
export const countOf = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
