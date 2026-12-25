// Names from the 2026 T20 World Cup squads, in batting order. Slot 5 keeps wicket;
// slots 7, 8 and 11 bowl pace, 9 and 10 bowl spin (see match.js). Faces are generic, not likenesses.
export const TEAMS = [
  { id: 'SL', name: 'Sri Lanka', kit: '#1a3fb0', trim: '#ffc72c', names: 'Nissanka,Mishara,Perera,Asalanka,Mendis,Rathnayake,Shanaka,Madushanka,Wellalage,Theekshana,Chameera' },
  { id: 'IND', name: 'India', kit: '#1f7fe0', trim: '#ff8a1f', names: 'Sharma,Kishan,Varma,Suryakumar,Samson,Dube,Pandya,Arshdeep,Axar,Chakravarthy,Bumrah' },
  { id: 'AUS', name: 'Australia', kit: '#f2c318', trim: '#0b6b3a', names: 'Marsh,Head,Green,Maxwell,Inglis,David,Stoinis,Bartlett,Kuhnemann,Zampa,Ellis' },
  { id: 'ENG', name: 'England', kit: '#c8202f', trim: '#12285a', names: 'Salt,Duckett,Bethell,Brook,Buttler,Jacks,Curran,Overton,Dawson,Rashid,Archer' },
  { id: 'PAK', name: 'Pakistan', kit: '#0f7a45', trim: '#d8f06a', names: 'Farhan,Ayub,Babar,Agha,Usman,Fakhar,Faheem,Naseem,Shadab,Abrar,Shaheen' },
  { id: 'NZ', name: 'New Zealand', kit: '#20242b', trim: '#9fd8e6', names: 'Allen,Ravindra,Phillips,Mitchell,Seifert,Chapman,Neesham,Henry,Santner,Sodhi,Ferguson' },
  { id: 'RSA', name: 'South Africa', kit: '#0c8a5f', trim: '#ffd23e', names: 'Markram,Rickelton,Brevis,Miller,De Kock,Stubbs,Jansen,Ngidi,Linde,Maharaj,Rabada' },
  { id: 'WI', name: 'West Indies', kit: '#7c1433', trim: '#f4b731', names: 'King,Hetmyer,Chase,Powell,Hope,Rutherford,Holder,Shepherd,Motie,Hosein,Joseph' },
].map((t, i) => ({ ...t, style: [0, 1, 2, 3, 0, 2, 1, 3][i], ink: { AUS: '#0b5a33', RSA: '#ffd23e', WI: '#f4b731' }[t.id] || '#ffffff', names: t.names.split(',') }));

/* ---------- squads the player can edit ---------- */
const TONES = { SL: 'eddedeeddee', IND: 'ccddddecdde', AUS: 'aababaababa', ENG: 'aabaaaaabdg', PAK: 'bccccccdccb', NZ: 'acbaaaaabca', RSA: 'abaaabahadg', WI: 'fffgfgggefh' }; // skin tone, a (light) to h (dark), by slot
const NUMS = [7, 18, 10, 45, 99, 3, 23, 63, 8, 14, 33];
export const ROLES = ['Opener', 'Opener', 'Batter', 'Batter', 'Keeper', 'Batter', 'Pace', 'Pace', 'Spin', 'Spin', 'Pace'];
export const TONE_KEYS = 'abcdefgh';
export const KITS = ['MRF', 'SS', 'Kookaburra', 'TON', 'GM', 'NB', 'CAT', 'DSC', 'Gray-Nicolls', 'SG'];
const stock = TEAMS.map((t, i) => t.names.map((name, k) => ({ name, num: NUMS[k], tone: TONES[t.id][k], kit: KITS[(k * 3 + i) % KITS.length] })));
export const cleanName = s => String(s ?? '').replace(/[^\p{L}\p{M} .'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
// Accepts anything (it may come from storage) and always leaves eleven usable, differently named players
export function setSquad(id, list) {
  const i = TEAMS.findIndex(t => t.id === id), base = stock[i], used = new Set(); if (i < 0) return;
  const p = base.map((b, k) => {
    const q = Array.isArray(list) && list[k] || {}, n = Math.round(Number(q.num)); let name = cleanName(q.name) || b.name; const root = name;
    for (let c = 2; used.has(name.toLowerCase()); c++) name = `${root.slice(0, 11)} ${'I'.repeat(c)}`; used.add(name.toLowerCase());
    return { name, num: q.num !== '' && q.num != null && n >= 0 && n <= 999 ? n : b.num, tone: TONE_KEYS.includes(q.tone || '?') ? q.tone : b.tone, kit: KITS.includes(q.kit) ? q.kit : b.kit };
  });
  Object.assign(TEAMS[i], { squad: p, names: p.map(x => x.name) }); return p;
}
TEAMS.forEach(t => setSquad(t.id));

export const team = id => TEAMS.find(t => t.id === id);

export const DELIVERIES = {
  fast:   { name: 'Fast',      kind: 'pace', v: 26,   ax: 0,    dev: 0 },
  inswing:{ name: 'Inswing',   kind: 'pace', v: 24.5, ax: -4.2, dev: -0.7 },
  outswing:{ name: 'Outswing', kind: 'pace', v: 24.5, ax: 4.2,  dev: 0.7 },
  slower: { name: 'Slower',    kind: 'pace', v: 18.5, ax: 0,    dev: 0 },
  offbreak:{ name: 'Off break', kind: 'spin', v: 15.5, ax: 0,   dev: -2.0 },
  legbreak:{ name: 'Leg break', kind: 'spin', v: 15,  ax: 0,    dev: 2.0 },
  arm:    { name: 'Arm ball',  kind: 'spin', v: 18,   ax: 0,    dev: 0 },
};

export const LEVELS = {
  easy:   { name: 'Easy',   window: 1.45, pace: 0.86, aiSigma: 0.088, aiSpread: 0.75, ring: true },
  medium: { name: 'Medium', window: 1.12, pace: 0.96, aiSigma: 0.072, aiSpread: 0.55, ring: true },
  hard:   { name: 'Hard',   window: 0.88, pace: 1.08, aiSigma: 0.058, aiSpread: 0.35, ring: false },
};

export const WICKETS = { 1: 3, 2: 5, 5: 7, 10: 10 };

export const LINES = {
  six: ['That is out of here!', 'Huge. Into the crowd.', 'All the way for six!', 'Clean as you like.'],
  four: ['Races away to the rope.', 'No stopping that one.', 'Pierced the gap. Four.', 'Beautifully placed.'],
  dot: ['Good ball, no run.', 'Straight to the fielder.', 'Nothing doing.', 'Dot ball. Pressure builds.'],
  miss: ['Past the bat!', 'Beaten!', 'Swing and a miss.', 'How did that miss everything?'],
  run: ['Good running.', 'Worked away.', 'Turns the strike over.', 'Pushed into the gap.'],
  bowled: ['Stumps everywhere!', 'Timber!', 'Through the gate!'],
  lbw: ['Trapped in front!', 'That looked plumb.'],
  caught: ['Taken! Safe hands.', 'Straight down the throat.', 'Up it goes... and held!'],
  runout: ['Short of the crease!', 'Brilliant throw, run out!'],
  wide: ['Too wide.', 'Down the side, extra run.'],
  noball: ['Overstepped. Free hit coming.', 'No ball! Free hit next.'],
};
