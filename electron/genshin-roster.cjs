// The roster and saved character keys use one Traveler across elements.
module.exports = function genshinRoster(raw) {
  const traveler = raw.find(c => c.id === 'lumine-anemo');
  return [
    ...(traveler ? [{ ...traveler, id: 'traveler', name: 'Traveler', element: null }] : []),
    ...raw.filter(c => !c.name.includes('(')),
  ].sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
};
