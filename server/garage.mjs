const groups = [
  ['aero', 'Aerodynamics', /aero|asa|downforce/],
  ['chassis', 'Chassis', /chassis|suspension|weight|peso/],
  ['power', 'Powertrain', /power|engine|motor|ers/],
  ['durability', 'Durability', /durability|reliability|durabilidade|fiabilidade/],
];
const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';

export function cleanProfile(input, identity) {
  if (!input || typeof input !== 'object') return null;
  const name = text(input.name, 64);
  if (!name) return null;
  if (input.binding && (input.binding.teamId !== identity?.teamId ||
      !identity?.number || input.binding.number !== identity.number)) return null;
  return {
    name, engine: text(input.engine, 72), notes: text(input.notes, 500),
    upgrades: Object.fromEntries(groups.map(([key]) => [key, text(input.upgrades?.[key], 250)])),
    share: input.share === true,
  };
}

export function performance(state) {
  const laps = state.history.filter(({ valid, time }) => valid && time > 0).slice(-5);
  return {
    peakSpeed: state.peakSpeed > 0 ? state.peakSpeed : null,
    bestLapMs: state.best || null,
    averageLapMs: laps.length ? Math.round(laps.reduce((sum, lap) => sum + lap.time, 0) / laps.length) : null,
    validLapCount: laps.length,
  };
}

export function upgradeAnswer(question, profile) {
  const asksCategory = profile && /^(?:what about (?:the )?)?(?:aero(?:dynamics)?|chassis|power(?:train| unit)?|durability)[?. ]*$/.test(question);
  if (!asksCategory && !/upgrade|improvement|development|\br&d\b|research|atualiz/.test(question)) return null;
  const installed = groups.filter(([key]) => profile?.upgrades[key]);
  if (!installed.length) return 'I don’t have any confirmed upgrades for this car. Add them in Garage.';
  const chosen = groups.find(([, , match]) => match.test(question));
  if (chosen) {
    const entry = profile.upgrades[chosen[0]];
    return entry ? chosen[1] + ' in your garage profile: ' + entry.slice(0, 230) :
      'There are no ' + chosen[1].toLowerCase() + ' upgrades recorded in your garage profile.';
  }
  if (installed.length === 1) return installed[0][1] + ' in your garage profile: ' + profile.upgrades[installed[0][0]].slice(0, 230);
  return 'Your garage profile has upgrades for ' + installed.map(([, label]) => label.toLowerCase()).join(', ') +
    '. Which area do you want to check?';
}
