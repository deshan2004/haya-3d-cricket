import * as THREE from 'three';
import { Finish } from './post.js';
import { TEAMS, team, DELIVERIES, LEVELS, LINES, KITS, ROLES, TONE_KEYS, setSquad } from './data.js';
import * as S from './sim.js';
import { Innings, resultText } from './match.js';
import { World } from './world.js';
import { Player, TONE, Poses, Bat, sculptPlayers, bowlerZ } from './player.js';
import { brandFor, chip } from './gear.js';
import { Commentator, call, region, shotName, lengthName, analysis, runIn } from './commentary.js';
import { Sound } from './audio.js';
import { logo } from './logo.js';
import { Replay } from './replay.js';
import { preset, moveTo, placeName, cleanFields, outCount, useField, MAX_OUT, MAX_FIELDS } from './fields.js';
import { filmShot, tossShot, cardShot, Coin, FLIP, LOOKED } from './show.js';
import { VIEWS, DIALS, cleanCams, adjust, flat } from './views.js';

const $ = s => document.querySelector(s), { clamp, rand } = S, pick = a => a[Math.floor(Math.random() * a.length)];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const touch = matchMedia('(pointer: coarse)').matches, upright = matchMedia('(max-width:760px) and (max-aspect-ratio:3/2)');

/* ---------- saved options ---------- */
const opt = { me: 'SL', opp: 'IND', overs: 2, level: 'easy', start: 'toss', time: 'night', autoRun: true, replay: true, mute: false, voice: true, quality: touch ? 'low' : 'high', seen: false };
try { Object.assign(opt, JSON.parse(localStorage.getItem('sixer') || '{}')); } catch { /* private mode */ }
if (!opt.squads || typeof opt.squads !== 'object' || Array.isArray(opt.squads)) opt.squads = {}; for (const t of TEAMS) if (opt.squads[t.id]) setSquad(t.id, opt.squads[t.id]);
if (!team(opt.me)) opt.me = 'SL'; if (!team(opt.opp) || opt.opp === opt.me) opt.opp = TEAMS.find(t => t.id !== opt.me).id;
if (!['toss', 'bat', 'bowl'].includes(opt.start)) opt.start = 'toss'; opt.cams = cleanCams(opt.cams); opt.fields = cleanFields(opt.fields);
const save = () => { try { localStorage.setItem('sixer', JSON.stringify(opt)); } catch { /* ignore */ } };

/* ---------- renderer ---------- */
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: opt.quality !== 'high', powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const cam = new THREE.PerspectiveCamera(40, 1, 0.3, 1500), cam2 = new THREE.PerspectiveCamera(40, 1.8, 0.3, 1500), snd = new Sound(); snd.on = !opt.mute;
const com = new Commentator(); com.on = opt.voice && !opt.mute;
let world, film, tape, coin, ratio = 1;
const fielders = [], cast = {};
function size() {
  const w = innerWidth, h = innerHeight; ratio = Math.min(devicePixelRatio, opt.quality === 'high' ? Math.max(1, Math.min(2, Math.sqrt(2.6e6 / (w * h)))) : 1.25) * G.scale; // about 2.6 million pixels at most
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  film?.setSize(canvas.width, canvas.height); pip.r = null;
}

const pip = { on: false, r: null, end: 1 }; // the small second picture

/* ---------- state ---------- */
const G = { phase: 'menu', t: 0, slow: 1, slowT: 0, scale: 1, aim: 0, clock: 0, paused: false, mode: 'menu', home: true, raise: false, field: [], keys: {}, tx: 0.15, tz: 4, type: 'fast', fieldName: 'balanced' };
const setField = () => { const own = /^my\d$/.test(G.fieldName) && opt.fields[G.fieldName[2]]; if (!own && !S.FIELDS[G.fieldName]) G.fieldName = 'balanced'; G.field = own ? useField(own, G.kind) : S.makeField(G.fieldName, G.kind); };
const lvl = () => LEVELS[opt.level];
const userBats = () => !!G.inn && G.inn.bat.id === opt.me;
// Away kit: swap colours when the two shirts would look alike.
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const gap = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const strip = id => { const t = team(id), h = team(opt.me); return id !== opt.me && gap(t.kit, h.kit) < 150 ? { ...t, kit: t.trim, trim: t.kit, pants: t.kit } : t; };

function buildWorld() {
  world = new World(renderer, opt.quality); sculptPlayers(opt.quality === 'high');
  for (let i = 0; i < 11; i++) fielders.push(new Player(world.scene, i === 1 ? 'keeper' : 'field', i));
  cast.st = new Player(world.scene, 'bat', 3); cast.ns = new Player(world.scene, 'bat', 6);
  cast.ump = new Player(world.scene, 'ump', 4); cast.ump2 = new Player(world.scene, 'ump', 9);
  tape = new Replay(world, [...fielders, cast.st, cast.ns, cast.ump, cast.ump2]);
  cast.ump.dress(); cast.ump2.dress(); cast.ump.at(-0.75, -13.4, 0); cast.ump2.at(-23, 9, Math.PI / 2);
  film = new Finish(renderer, world.scene, cam); coin = new Coin(world.scene);
}
const squad = inn => [inn.bw.name, inn.bowl.names[4], ...inn.bowl.names.filter(n => n !== inn.bw.name && n !== inn.bowl.names[4])]; // bowler, keeper, the rest
function dressTeams(bat, bowl, inn) {
  const f = inn ? squad(inn) : bowl.names; fielders.forEach((p, i) => p.dress(bowl, f[i], bowl.names.indexOf(f[i])));
  cast.st.dress(bat, bat.names[inn?.striker ?? 0], inn?.striker ?? 0); cast.ns.dress(bat, bat.names[inn?.nonStriker ?? 1], inn?.nonStriker ?? 1);
}
function showcase() { // what is behind the menu
  const a = team(opt.me), b = team(opt.opp); dressTeams(strip(a.id), strip(b.id)); world.setCrowd(strip(a.id), strip(b.id)); world.setTime(G.home ? 'dusk' : opt.time); world.screen(G.home ? ' ' : `${a.id} v ${b.id}`, G.home ? ' ' : 'Haya', a.kit); menuUI();
  G.field = S.makeField('balanced', 'pace'); placeAll(); world.resetStumps(); world.setBall(0, -5, 0, false, cam);
}
function placeAll() {
  G.field.forEach((f, i) => { f.yaw = Math.atan2(-f.x, S.CREASE_Z - f.z); fielders[i].at(f.x, f.z, f.yaw); });
  cast.st.at(-0.62, 8.95, Math.PI / 2); cast.ns.at(-1.45, -9.3, 0.1); cast.st.oneHand = false; cast.ns.oneHand = true;
}

/* ---------- match flow ---------- */
function startMatch() {
  endFilm(); snd.start(); snd.click(); save();
  if (!opt.seen) { opt.seen = true; save(); return howTo(startMatch); }
  G.home = false; $('#home').hidden = $('#menu').hidden = true; $('#modal').hidden = true;
  world.setTime(opt.time); world.setCrowd(strip(opt.me), strip(opt.opp)); G.inn = G.play = G.d = G.press = null; world.resetStumps(); placeAll(); world.setBall(0, -5, 0, false, cam);
  const a = team(opt.me), b = team(opt.opp); world.screen(`${a.id} v ${b.id}`, 'Haya', a.kit); G.toss = { st: 'card', t: 0 }; G.phase = G.mode = 'toss'; tossUI();
}

/* ---------- match card and toss ---------- */
function beginPlay(meBat) {
  G.toss = null; G.scene = null; coin.g.visible = false; $('#toss').hidden = true; cast.ump.at(-0.75, -13.4, 0); placeAll();
  G.inns = []; startInnings(new Innings(meBat ? opt.me : opt.opp, meBat ? opt.opp : opt.me, opt.overs));
}
function tossStage(st) {
  const x = G.toss; if (!x || x.busy) return; x.busy = true; $('#fade').style.opacity = 1;
  setTimeout(() => {
    if (G.toss !== x) return; x.busy = false; $('#fade').style.opacity = 0; if (st === 'play') return beginPlay(opt.start === 'bat'); Object.assign(x, { st, t: 0 });
    if (st === 'call') { // the two captains, with some of their side behind them
      const me = team(opt.me), op = team(opt.opp), A = strip(me.id), B = strip(op.id); [2, 4, 5, 6, 0].forEach((n, i) => fielders[n].dress(A, me.names[i + 1], i + 1)); [3, 7, 8, 9, 10].forEach((n, i) => fielders[n].dress(B, op.names[i + 1], i + 1));
      com.say(`Time for the toss. ${me.name}, it is your call.`, 0.1);
    }
    tossUI();
  }, 300);
}
function flipCoin(call) {
  const x = G.toss; if (x?.st !== 'call' || x.busy) return; Object.assign(x, { st: 'flip', t: 0, call, res: Math.random() < 0.5 ? 'heads' : 'tails', down: false }); x.won = call === x.res; x.first = Math.random() < 0.55 ? 'bowl' : 'bat'; // what the computer would choose
  snd.tone(2300, 2900, 0.22, 0.5); snd.tone(4100, 4300, 0.1, 0.7); tossUI();
}
function tossTime(dt) {
  const x = G.toss; x.t += dt; if (x.busy) return; if (x.st === 'card' && x.t > 4) tossStage(opt.start === 'toss' ? 'call' : 'play');
  if (x.st === 'flip' && !x.down && x.t >= FLIP) { x.down = true; snd.bounce(); }
  if (x.st === 'flip' && x.t > LOOKED) { x.st = 'end'; x.t = 0; const o = team(opt.opp).name; com.say(x.won ? `${x.res === 'heads' ? 'Heads' : 'Tails'}! ${team(opt.me).name} have won the toss.` : `It is ${x.res}. ${o} have won the toss, and they will ${x.first} first.`, 0.5); snd.cheer(0.5, 1.4); tossUI(); }
}
function tossUI() {
  const x = G.toss, el = $('#toss'), me = team(opt.me), op = team(opt.opp), side = (t, c) => { const k = strip(t.id); return `<div class="${c}" style="background:${k.kit};color:${t.ink === k.kit ? '#fff' : t.ink};--t:${k.trim}"><small>${t.id}</small><b>${t.name}</b></div>`; }, cap = (w = '') => w.charAt(0).toUpperCase() + w.slice(1);
  el.hidden = false; el.className = `s-${x.st}`;
  if (x.st === 'card') { el.innerHTML = `<div class="mc">${side(me, 'l')}<i>v</i>${side(op, 'r')}</div><p>${opt.overs} over${opt.overs > 1 ? 's' : ''} a side</p>`; return; }
  const v = { call: ['The toss', `${me.name}, make your call.`, [['heads', 'Heads'], ['tails', 'Tails']]], flip: [`You called ${x.call}`, '', []], end: x.won ? [`${cap(x.res)}. You won the toss`, 'What will you do first?', [['bat', 'Bat'], ['bowl', 'Bowl']]] : [`${cap(x.res)}. ${op.name} won the toss`, `They will ${x.first} first, so you will ${x.first === 'bat' ? 'bowl' : 'bat'}.`, [['go', 'Start match']]] }[x.st];
  el.innerHTML = `<div class="tb" role="status"><h2>${v[0]}</h2>${v[1] ? `<p>${v[1]}</p>` : ''}${v[2].length ? `<div>${v[2].map(([k, t]) => `<button data-k="${k}">${t}</button>`).join('')}</div>` : ''}</div>`; el.querySelector('button')?.focus({ preventScroll: true });
}
$('#toss').onclick = e => {
  const x = G.toss; if (!x || x.busy) return; if (x.st === 'card') { if (x.t > 0.4) x.t = 9; return; } if (x.st === 'flip' && x.t > FLIP + 0.6) { x.t = 9; return; }
  const k = e.target.closest('button')?.dataset.k; if (!k) return; snd.click(); if (k === 'heads' || k === 'tails') flipCoin(k); else beginPlay(k === 'go' ? x.first === 'bowl' : k === 'bat');
};
function startInnings(inn) {
  G.inn = inn; G.inns.push(inn); G.balls = 0; G.lastType = null; G.aim = 0; G.fieldName = 'balanced';
  fade(() => { $('#hud').hidden = false; newBall(); say(userBats() ? `You are batting${inn.target ? `. Target ${inn.target}` : ''}` : `You are bowling${inn.target ? `. Defend ${inn.target - 1}` : ''}`, 3.5); com.say(`${inn.target ? 'Time for the chase.' : 'Welcome to the ground.'} ${inn.bat.name} are batting, and ${inn.st.name} is on strike. ${inn.bw.name} has the new ball.${inn.target ? ` The target is ${inn.target}.` : ''}`, 0.1); });
}
function fade(fn) { $('#fade').style.opacity = 1; G.phase = 'wait'; setTimeout(() => { fn(); $('#fade').style.opacity = 0; }, 360); }
function newBall() {
  const inn = G.inn, kind = inn.bw.kind; world.resetStumps(); banner(); $('#timing').hidden = true; $('#speed').textContent = '';
  if (userBats()) {
    const last = inn.left <= 12; G.fieldName = inn.runs / Math.max(1, inn.balls) > 1.6 || last ? 'defend' : inn.balls < 6 && inn.maxBalls > 12 ? 'attack' : 'balanced';
  } else if (DELIVERIES[G.type].kind !== kind) { G.type = kind === 'spin' ? 'offbreak' : 'fast'; G.tz = kind === 'spin' ? 5 : 4; }
  dressTeams(strip(inn.bat.id), strip(inn.bowl.id), inn); G.kind = kind; setField(); placeAll();
  Object.assign(G, { facing: null, bz: undefined, phase: userBats() ? 'set' : 'aim', t: 0, d: null, press: null, out: null, play: null, res: null, slow: 1, slowT: 0, runDur: kind === 'spin' ? 1.5 : 1.9, meter: null, passed: false, cel: null, sig: null, drop: null, flown: false, camCut: true, nb: false, skip: false, lbw: undefined, stopAt: undefined });
  tape.clear(); G.runFrom = kind === 'spin' ? -14.8 : -20; bowlerPos(0);
  if (userBats()) { G.plan = S.aiDelivery(kind, lvl(), { death: inn.left <= 6 }); G.tx = G.plan.x; G.tz = G.plan.z; }
  G.mode = userBats() ? 'bat' : 'bowl'; controls(); hud(); draw(0);
}
// Ease into the run-up, then follow the bowler's own path through the crease.
function bowlerPos(k) {
  const u = (k - 1) * G.runDur, end = bowlerZ(-0.62, G.kind), T = G.runDur - 0.62, t = u + G.runDur, a = 0.35, v = (end - G.runFrom) / (T - a / 2), z = u >= -0.62 ? bowlerZ(u, G.kind) : G.runFrom + (t < a ? v * t * t / (2 * a) : v * (t - a / 2)); fielders[0].at(0.56, z, 0); return z;
}
function introduce() { const i = G.inn; if (!com.busy && Math.random() < 0.45) com.say(runIn({ bowl: i.bw.name, bat: i.st.name, kind: i.bw.kind }), 0, false); }
function release() {
  const inn = G.inn; let paceMul = userBats() ? lvl().pace * rand(0.96, 1.05) : 0.98, x = G.tx, z = G.tz, type = userBats() ? G.plan.type : G.type; G.quality = 0.4;
  if (!userBats()) {
    const m = G.meter ?? 0.5; let miss = m > 0.76 && m < 0.91 ? 0 : clamp(m <= 0.76 ? (0.76 - m) * 1.6 : (m - 0.91) * 5, 0.1, 0.8);
    if (m >= 0.96) { G.nb = true; miss = 0.35; } G.quality = 1 - miss * 1.6; paceMul *= 1.06 - miss * 0.18; x += S.gauss() * miss * 0.42; z += S.gauss() * miss * 2.4;
  } else if (Math.random() < 0.018) G.nb = true;
  G.d = S.makeDelivery({ type, x: clamp(x, -1.3, 1.5), z: clamp(z, -2.5, 8.4), paceMul }); G.phase = 'flight'; G.t = 0; G.bounced = false;
  $('#speed').textContent = `${G.d.kmh} km/h`; world.target.visible = false; $('#meter').hidden = true;
  if (!userBats()) {
    const need = inn.target ? inn.need / Math.max(1, inn.left) * 6 : 9, s = S.aiShot(G.d, lvl(), { aggression: clamp((need - 8) * 0.045, -0.15, 0.5) + (inn.left <= 6 ? 0.18 : 0) - (inn.wkts >= inn.maxWkts - 1 ? 0.15 : 0), field: G.field, faced: inn.st.b, quality: G.quality, surprise: G.lastType && G.lastType !== type, tail: inn.striker > 7 });
    G.lastType = type; if (s.shot !== 'leave') swing(s.shot, s.aim, s.err);
  }
}
// The outcome is known at the press; the bat then swings to meet (or miss) the ball.
function swing(shot, aim, err) {
  if (G.press) return; const d = G.d, tHit = d.tContact - S.SWING + err; if (err === undefined) return;
  const o = S.resolveShot({ err, aim, shot, d, window: userBats() ? lvl().window : 1 });
  const met = o.kind !== 'miss', end = met ? d.tContact : tHit + S.SWING, a = Math.abs(aim) > 2 ? Math.sign(aim) * 1.2 : aim;
  G.press = { shot, aim, err, t: Math.max(0, tHit), end: Math.max(end, tHit + 0.05), kind: shot === 'defend' ? 'defend' : aim > 1.75 ? 'late' : a > 0.85 ? 'cut' : a < -0.6 ? (d.z < 4.6 ? 'pull' : d.kind === 'spin' && a < -0.8 && d.contact.y < 0.75 ? 'sweep' : shot === 'loft' ? 'slog' : 'flick') : shot === 'loft' && a < 0.35 ? 'slog' : 'drive', o };
}
function userSwing(shot) { if (G.phase !== 'flight' || G.press || !userBats() || G.t > G.d.tContact) return; swing(shot, G.aim, G.t + S.SWING - G.d.tContact); }

// what the commentators know about this ball
function facts(r = {}) {
  const pr = G.press, d = G.d, v = G.play?.path, e = v?.[v.length - 1], inn = G.inn;
  return { bat: r.outName || G.facing || inn.st.name, bowl: inn.bw.name, by: r.byName, score: r.outScore?.split(' ')[0], runs: r.runs, kind: pr?.kind, left: !pr, shot: pr ? shotName({ kind: pr.kind, aim: pr.aim, loft: pr.shot === 'loft', y: d.contact.y }) : '', grade: G.out?.grade, edge: G.out?.kind === 'edge', ball: d ? (lengthName(d.z) === 'yorker' ? 'yorker' : { inswing: 'inswinger', outswing: 'outswinger', slower: 'slower ball', offbreak: 'off break', legbreak: 'leg break', arm: 'arm ball' }[d.type] || lengthName(d.z)) : 'ball', kmh: d ? `${d.kmh} kilometres an hour` : '', where: e ? region(Math.atan2(e.x, S.CREASE_Z - e.z)) : '' };
}
function contact() {
  const o = G.press.o, d = G.d; G.out = o; tape.mark('hit');
  if (o.kind === 'miss') return;
  o.kind === 'edge' ? snd.edge() : snd.bat(o.power ?? 0.25);
  if (o.grade === 'perfect' && G.press.shot !== 'defend') { G.slow = 0.25; G.slowT = 0.22; }
  G.play = new S.Play({ pos: d.contact, vel: o.vel, field: G.field, autoRun: userBats() ? opt.autoRun : true, margin: userBats() ? 0.45 : 0.32, edge: o.kind === 'edge' });
  G.play.noCatch = G.inn.freeHit || G.nb; G.phase = 'play'; G.t = 0; G.mode = 'play'; G.camCut = false; controls();
  const l = G.play.landing; if (l && l.t > 1.3 && Math.hypot(l.x, l.z) < 74) { G.drop = l; com.say(pick(['That is in the air!', 'He has gone big!'.replace('He has', 'They have'), 'Up in the air, is there a fielder?']), 0.8); }
  if (o.vel.y > 9 || G.play.boundaryT) { snd.cheer(0.45, 1); world.hype.value = Math.max(world.hype.value, 0.35); }
  if (userBats()) timing(G.press.err / lvl().window, o.kind === 'edge' ? 'Edged' : o.grade);
}
function finish(r) { // r: outcome of the ball
  const inn = G.inn; if (G.phase === 'result') return; const mine = userBats();
  if (G.nb) r.noball = true; if (r.by) r.byName = squad(inn)[r.by.i];
  if (G.play) inn.shots.push({ path: G.play.path, r: r.boundary || r.runs, w: !!r.out });
  G.facing = inn.st.name; inn.record(r); G.res = r; G.phase = 'result'; G.t = 0; tape.mark('hit'); tape.mark('end'); G.hold = 1.7; G.skip = false; let l = r.runs ? 'run' : G.out && G.out.kind !== 'miss' ? 'dot' : 'miss';
  if (r.out) {
    l = r.out; G.hold = 3.6; G.cel = 'wicket'; G.sig = r.out === 'bowled' ? null : 'sigOut'; banner('OUT', `${r.outName} ${r.outScore}`, '#d23a22'); snd.cheer(mine ? 0.55 : 1, 2.4); world.hype.value = mine ? 0.55 : 1;
    if (r.out !== 'caught') G.mode = 'wicket';
  } else if (r.boundary === 6) { l = 'six'; G.hold = 3.6; G.sig = 'sig6'; banner('SIX', '', '#e39a12'); snd.cheer(1, 2.8); world.hype.value = 1; for (let i = 0; i < 6; i++) setTimeout(() => world.firework(inn.bat), 350 + i * 330); }
  else if (r.boundary === 4) { l = 'four'; G.hold = 2.9; G.sig = 'sig4'; banner('FOUR', '', '#2b8c4e'); snd.cheer(0.8, 2); world.hype.value = 0.75; }
  else if (r.wide) { l = 'wide'; G.sig = 'sigWide'; }
  if (r.noball) { G.sig = 'sigNB'; if (!r.boundary && !r.out) l = 'noball'; }
  G.again = opt.replay && (r.out || (r.boundary === 6 ? 'six' : r.boundary === 4 ? 'four' : null)); if (G.again) G.hold = r.out ? 2.8 : 2.4;
  const x = G.facts = facts(r), who = inn.batters.find(b => b.name === G.facing), was = who ? who.r - r.runs : 0, mile = who && !r.wide && [100, 50].find(m => was < m && who.r >= m), hat = r.out && r.out !== 'runout' && inn.bw.w === 3;
  com.say(call(l, x) + (r.out ? ` ${inn.bat.name} are ${inn.runs} for ${inn.wkts}.` : l === 'six' || l === 'four' || !inn.target || inn.over || inn.left > 6 ? '' : ` ${inn.need} needed from ${inn.left}.`) + (mile ? ` And that is ${mile === 50 ? 'fifty' : 'a hundred'} for ${G.facing}! Take a bow!` : '') + (hat ? ` Three wickets for ${inn.bw.name}!` : ''), r.out || r.boundary === 6 ? 1 : r.boundary ? 0.6 : 0.1);
  const nm = x.shot && G.play && !x.edge && !r.out && x.kind !== 'defend' ? `${x.shot[0].toUpperCase()}${x.shot.slice(1)}. ` : '';
  say(nm + pick(LINES[l]) + (r.runs && !r.boundary ? ` ${r.runs} run${r.runs > 1 ? 's' : ''}.` : ''), G.hold);
  hud(); controls();
}
// The replay shows a finished ball again, so the score is already settled when it starts.
function startReplay() {
  const r = G.res, k = strip(G.inn.bat.id); if (!tape.plan(G.again, { by: r.out === 'caught' ? r.by.i : 0 }, r.end)) return false;
  banner(); setTimeout(() => { if (G.phase === 'replay' && G.facts) com.say(analysis(G.again, G.facts), 0, false, true); }, 500); G.phase = 'replay'; G.mode = 'replay'; G.t = 0; G.skip = false; G.drop = null; G.slow = 1; G.slowT = 0; controls();
  const w = $('#wipe'); w.style.setProperty('--w1', k.kit); w.style.setProperty('--w2', k.trim); w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); setTimeout(() => w.classList.remove('on'), 800); return true;
}
function drawReplay(dt) {
  const f = G.skip ? null : tape.step(dt, k => { if (k === 'end' && ['bowled', 'runout'].includes(G.again)) snd.stumps(); else if (k === 'hit' && G.play) snd.bat(0.5); else if (k === 'end' && G.again === 'caught') snd.catch(); });
  if (f === 'wait') { world.setBall(ballPos.x, ballPos.y, ballPos.z, false, cam); return; }
  if (!f) { G.phase = 'wait'; controls(); return next(); }
  if (f.cut) { cp.copy(f.p); cl.copy(f.l); } else { const e = 1 - Math.exp(-14 * dt); cp.lerp(f.p, e); cl.lerp(f.l, e); }
  if (pip.on) runCam(false, 1); fov = f.f * clamp(1.15 / cam.aspect, 1, 1.5); aimCam(); ballPos.copy(f.ball); world.setBall(f.ball.x, f.ball.y, f.ball.z, f.trail, cam);
  for (const q of tape.pl) q.detail(cam); world.shadowAt(clamp(cl.x * 0.95, -60, 60), clamp(cl.z * 0.95, -60, 60)); overlays('replay');
}
function next() {
  const inn = G.inn; G.balls++;
  if (inn.over) return endInnings();
  if (G.res.overEnd) { const o = inn.thisOver; const r = o.map(t => parseInt(t) || 0).reduce((a, b) => a + b, 0) + o.filter(t => /wd|nb/.test(t) && !/^\d/.test(t)).length + o.filter(t => /^\d+(wd|nb)/.test(t)).length; const prev = inn.bw.name; inn.newOver(); say(`End of over: ${r} runs off ${prev}. ${inn.bw.name} to bowl ${inn.bw.kind}.`, 3); com.say(`End of the over. ${inn.bat.name} ${inn.runs} for ${inn.wkts}. ${inn.bw.name} comes into the attack.`, 0, false); }
  fade(newBall);
}
function endInnings() {
  G.phase = 'over'; G.mode = 'menu'; banner(); controls(); $('#hud').hidden = true; const a = G.inns[0], b = G.inns[1];
  if (!b) { const mine = a.bat.id === opt.me; summary(`${mine ? opt.opp === a.bowl.id && a.bowl.name : 'You'} need${mine ? 's' : ''} ${a.runs + 1} to win`, `${a.bat.name} made ${a.runs}/${a.wkts} in ${a.oversText} overs.`, [['Start chase', () => { close(); startInnings(new Innings(a.bowl.id, a.bat.id, opt.overs, a.runs + 1)); }]]); return; }
  const r = resultText(a, b), won = r.win?.id === opt.me; if (won) { snd.cheer(1, 4); world.hype.value = 1; for (let i = 0; i < 14; i++) setTimeout(() => world.firework(team(opt.me)), i * 380); }
  com.say(`${r.text}. What a game of cricket!`, 0.7); summary(r.win ? (won ? 'You won!' : 'You lost') : 'Match tied', `${r.text}.`, [['Play again', () => { close(); startMatch(); }], ['Main menu', menu]]);
}
function menu() { com.stop(); close(); banner(); G.paused = false; G.phase = 'menu'; G.mode = 'menu'; G.inn = null; G.play = null; controls(); $('#hud').hidden = true; [world.target, world.aim, world.ringIn, world.ringOut, world.drop].forEach(m => (m.visible = false)); landing(true); }
// The landing page (on) or the match setup panel in front of the ground (off)
function landing(on) { G.home = on; $('#home').hidden = !on; $('#menu').hidden = on; showcase(); }

/* ---------- HUD ---------- */
function say(t, s = 2.5) { const e = $('#line'); e.textContent = t; e.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => e.classList.remove('on'), s * 1000); }
function banner(b, s = '', c) { const e = $('#banner'); if (!b) return e.classList.remove('on'); e.style.setProperty('--bc', c); e.children[0].textContent = b; e.children[1].textContent = s; e.classList.add('on'); }
function timing(e, txt) { const nm = G.press && G.out?.kind === 'hit' ? facts().shot : ''; const T = $('#timing'); T.hidden = false; T.querySelector('i').style.left = `${50 + clamp(e / 0.165, -1, 1) * 48}%`; T.querySelector('b').textContent = (t => (nm ? `${nm[0].toUpperCase()}${nm.slice(1)}: ${t.toLowerCase()}` : t))({ perfect: 'Perfect timing', good: 'Good timing', early: nm ? 'A bit early' : 'Too early', late: nm ? 'A bit late' : 'Too late', reach: 'Out of reach' }[txt] || txt); }
function hud() {
  const i = G.inn; if (!i) return; const bat = (id, b, on) => { const e = $(id); e.className = on ? 'on' : ''; e.innerHTML = `<span>${b.name}${on ? ' *' : ''}</span><em>${b.r} (${b.b})</em>`; };
  $('#b-chip').style.background = strip(i.bat.id).kit; $('#b-team').textContent = i.bat.id; $('#b-score').textContent = `${i.runs}/${i.wkts}`; $('#b-overs').textContent = `${i.oversText}/${i.overs}`;
  bat('#b-st', i.st, true); bat('#b-ns', i.ns, false); $('#b-bw').className = 'on'; $('#b-bw').innerHTML = `<span>${i.bw.name}</span><em>${i.bw.w}/${i.bw.r}</em>`;
  $('#b-balls').innerHTML = i.thisOver.slice(-8).map(t => `<u class="${t === 'W' ? 'w' : t === '4' || t === '6' ? 'x' : ''}">${t === '0' ? '•' : t}</u>`).join('');
  $('#b-need').textContent = i.freeHit ? 'Free hit' : i.target ? `${i.need} off ${i.left}` : '';
  world.screen(`${i.bat.id} ${i.runs}/${i.wkts}`, i.target ? `Need ${i.need} off ${i.left} balls` : `Overs ${i.oversText}`, i.bat.kit);
}
function controls() {
  $('#rtag').hidden = G.phase !== 'replay'; $('#hud').classList.toggle('rp', G.phase === 'replay');
  const u = userBats(), ph = G.phase, on = (id, v) => $(id).classList.toggle('on', !!v), b = u && (ph === 'set' || ph === 'runup' || ph === 'flight');
  on('#k-def', b); on('#k-gr', b); on('#k-lo', b); on('#k-run', u && ph === 'play'); on('#k-bowl', !u && (ph === 'aim' || ph === 'runup')); $('#pick').hidden = !(ph === 'aim' && !u); $('#meter').hidden = !(ph === 'runup' && !u);
  on('#k-skip', ph === 'replay'); $('#k-bowl').firstChild.textContent = ph === 'runup' ? 'Release' : 'Bowl';
  if (!$('#pick').hidden) {
    const inn = G.inn; $('#p-type').innerHTML = Object.entries(DELIVERIES).filter(([, d]) => d.kind === inn.bw.kind).map(([k, d]) => `<button data-t="${k}" class="${k === G.type ? 'on' : ''}">${d.name}</button>`).join('');
    $('#p-field').innerHTML = [...Object.entries(S.FIELDS), ...opt.fields.map((f, i) => [`my${i}`, f])].map(([k, f]) => `<button data-f="${k}" class="${k === G.fieldName ? 'on' : ''}">${esc(f.name)}</button>`).join('') + '<button data-e="1" class="ed">Edit field</button>';
  }
  const h = $('#hint'), early = G.balls < 4;
  h.hidden = !early || !(b || (!u && (ph === 'aim' || ph === 'runup'))); h.textContent = !early ? '' : b ? (touch ? `Drag to aim the arrow. Tap a shot when the white ring meets the yellow one.${G.balls === 0 && upright.matches ? ' Turn the phone sideways for a wider view.' : ''}` : `Aim with the mouse. Click to play along the ground, right-click to loft${lvl().ring ? ', as the white ring meets the yellow one' : ''}.`)
    : !u && ph === 'aim' ? (touch ? 'Tap the pitch where the ball should land, then press Bowl.' : 'Point at the pitch where the ball should land, then click to run in.')
    : !u && ph === 'runup' ? `${touch ? 'Press Release' : 'Click'} when the bar is in the green. Red is a no-ball.` : '';
}
const rc = $('#radar canvas').getContext('2d');
function radar() {
  const c = rc, s = 260 / 138, f = side(), X = x => 130 + f * x * s * 0.98, Y = z => 130 + f * z * s * 0.98; c.clearRect(0, 0, 260, 260);
  c.fillStyle = 'rgba(28,84,40,.9)'; c.beginPath(); c.arc(130, 130, 124, 0, 7); c.fill(); c.strokeStyle = '#f6f2e6'; c.lineWidth = 3; c.stroke();
  if (userBats() && ['set', 'runup', 'flight'].includes(G.phase)) { c.fillStyle = 'rgba(255,211,61,.45)'; c.beginPath(); c.moveTo(X(0), Y(8.9)); const a = G.aim - f * Math.PI / 2; c.save(); c.beginPath(); c.arc(130, 130, 122, 0, 7); c.clip(); c.beginPath(); c.moveTo(X(0), Y(8.9)); c.arc(X(0), Y(8.9), 190, a - 0.13, a + 0.13); c.fill(); c.restore(); }
  c.fillStyle = '#d8c08c'; c.fillRect(126, 130 - 20, 8, 40); c.fillStyle = '#fff'; G.field.forEach((p, i) => { c.beginPath(); c.arc(X(fielders[i].g.position.x), Y(fielders[i].g.position.z), 5.5, 0, 7); c.fill(); });
  if (G.play) { const b = G.play.ball.p; c.fillStyle = '#ff4a2c'; c.beginPath(); c.arc(X(clamp(b.x, -66, 66)), Y(clamp(b.z, -66, 66)), 6.5, 0, 7); c.fill(); }
}

const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/* ---------- dialogs ---------- */
const close = () => { $('#modal').hidden = true; };
function dialog(html, btns, small) {
  const d = $('#modal .card'); d.className = `sheet card${small ? ' sm' : ''}`; d.innerHTML = `${html}<div class="btns"></div>`; const w = d.querySelector('.btns');
  btns.forEach(([t, fn], i) => { const b = document.createElement('button'); b.className = `go${i ? ' alt' : ''}`; b.textContent = t; b.onclick = () => { snd.click(); fn(); }; w.append(b); }); $('#modal').hidden = false; w.firstChild?.focus({ preventScroll: true });
}
function howTo(then) {
  const li = a => a.map(([k, t]) => `<li><b>${k}</b><br>${t}</li>`).join('');
  dialog(`<h2>How to play</h2><div class="two"><div><h3>Batting</h3><ul>${li(touch
    ? [['Drag on the field', 'Aim the yellow arrow at a gap. The map shows every fielder.'], ['Ground, Loft, Defend', 'Tap as the white ring closes on the yellow ring.'], ['Run', 'Tap for an extra run. Safe runs are taken for you.']]
    : [['Move the mouse', 'Aim the yellow arrow at a gap. The map shows every fielder.'], ['Click or Space', 'Hit along the ground. Press as the white ring closes on the yellow ring.'], ['Right-click or W', 'Loft it. More sixes, more catches.'], ['S', 'Defend. The safest way to face a good ball.'], ['R', 'Take an extra run. Safe runs are taken for you.'], ['C', 'Change the camera. Adjust every angle with the camera button.']])}</ul></div>
    <div><h3>Bowling</h3><ul>${li([['Choose', 'Pick a delivery and a field.'], [touch ? 'Tap the pitch' : 'Point at the pitch', 'Set where the ball lands.'], [touch ? 'Bowl, then Release' : 'Click, then click again', 'Release in the green for pace and accuracy. Red is a no-ball.'], ['Mix it up', 'Yorkers and changes of pace fool the batter.']])}</ul></div></div>`, [[then ? 'Start match' : 'Got it', then || close]]);
}
function pause() {
  if (G.paused || !G.inn || ['over', 'menu'].includes(G.phase)) return; G.paused = true; snd.pause(true); com.stop();
  const seg = (k, v) => `<div class="seg" data-p="${k}">${v.map(([x, t]) => `<button data-v="${x}" class="${String(opt[k]) === String(x) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  dialog(`<h2>Paused</h2><div class="opt">Safe runs ${seg('autoRun', [[true, 'Automatic'], [false, 'I decide']])}</div><div class="opt">Replays ${seg('replay', [[true, 'On'], [false, 'Off']])}</div><div class="opt">Commentary ${seg('voice', [[true, 'On'], [false, 'Off']])}</div><div class="opt">Graphics ${seg('quality', [['high', 'High'], ['low', 'Fast']])}</div><div class="opt">Time ${seg('time', [['day', 'Day'], ['dusk', 'Sunset'], ['night', 'Night']])}</div>`, [['Resume', resume], ['Camera', () => editCams()], ['Quit match', () => { snd.pause(false); menu(); }]], true);
  $('#modal .card').querySelectorAll('.seg').forEach(s => (s.onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = s.dataset.p; opt[k] = ['autoRun', 'voice', 'replay'].includes(k) ? b.dataset.v === 'true' : b.dataset.v; s.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); if (k === 'quality') { G.scale = 1; size(); } if (k === 'time') world.setTime(opt.time); com.on = opt.voice && !opt.mute; save(); }));
}
function resume() { close(); G.paused = false; snd.pause(false); last = performance.now(); }
function summary(title, sub, btns) {
  const card = i => {
    const bt = i.batters.filter(b => b.in).map(b => `<tr><td>${b.name}<small>${b.out || 'not out'}</small></td><td>${b.r}</td><td>${b.b}</td><td>${b.f}</td><td>${b.s}</td></tr>`).join(''), bw = i.bowlers.filter(b => b.b || b.r).map(b => `<tr><td>${b.name}</td><td>${Math.floor(b.b / 6)}.${b.b % 6}</td><td>${b.r}</td><td>${b.w}</td></tr>`).join('');
    return `<div class="sum"><div><h3>${i.bat.name} ${i.runs}/${i.wkts} (${i.oversText})</h3><table><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th></tr>${bt}</table><h3>${i.bowl.name} bowling</h3><table><tr><th>Bowler</th><th>O</th><th>R</th><th>W</th></tr>${bw}</table></div><figure><canvas width="400" height="400"></canvas><figcaption>Every shot: gold for boundaries, red for wickets</figcaption></figure></div>`;
  };
  const show = k => { const i = G.inns[k], b = $('#sc'); b.innerHTML = card(i); const c = b.querySelector('canvas').getContext('2d'); c.fillStyle = '#1c5428'; c.beginPath(); c.arc(200, 200, 194, 0, 7); c.fill(); c.lineWidth = 4; c.strokeStyle = '#f6f2e6'; c.stroke(); c.fillStyle = '#d8c08c'; c.fillRect(194, 170, 12, 60); i.shots.forEach(s => { c.strokeStyle = s.w ? '#ff5a3c' : s.r >= 4 ? '#ffd33d' : 'rgba(246,242,230,.55)'; c.lineWidth = s.r >= 4 ? 4 : 2.5; c.beginPath(); s.path.forEach((p, n) => c[n ? 'lineTo' : 'moveTo'](200 + p.x * 2.95, 200 + p.z * 2.95)); c.stroke(); }); };
  dialog(`<h2>${title}</h2><p>${sub}</p>${G.inns.length > 1 ? `<div class="seg tabs">${G.inns.map((i, k) => `<button data-k="${k}" class="${k ? 'on' : ''}">${i.bat.name}</button>`).join('')}</div>` : ''}<div id="sc"></div>`, btns); show(G.inns.length - 1);
  const t = $('#modal .tabs'); if (t) t.onclick = e => { const b = e.target.closest('button'); if (b) { t.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); show(+b.dataset.k); } };
}

/* ---------- squad editor ---------- */
function editor(id = opt.me) {
  let sq = team(id).squad.map(p => ({ ...p })); 
  const keep = () => { sq = setSquad(id, sq).map(p => ({ ...p })); opt.squads[id] = sq; save(); showcase(); };
  dialog(`<h2>Edit squads</h2><p>Change names, shirt numbers and kit. The place in the list sets the job: 5 keeps wicket; 7, 8 and 11 bowl pace; 9 and 10 bowl spin.</p><div class="seg teams">${TEAMS.map(t => `<button data-id="${t.id}">${t.id}</button>`).join('')}</div><div id="sq"></div>`, [['Done', () => { keep(); close(); menuUI(); }], ['Reset this team', () => { delete opt.squads[id]; sq = setSquad(id).map(p => ({ ...p })); save(); showcase(); rows(); }]]);
  const box = $('#sq');
  function rows() {
    $('#modal .teams').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.id === id));
    box.innerHTML = sq.map((p, i) => `<div class="pl" data-i="${i}"><span class="mv"><button data-m="-1" aria-label="Move ${esc(p.name)} up"${i ? '' : ' disabled'}>▲</button><button data-m="1" aria-label="Move ${esc(p.name)} down"${i < 10 ? '' : ' disabled'}>▼</button></span><small>${i + 1} ${ROLES[i]}</small><input class="nm" value="${esc(p.name)}" maxlength="14" aria-label="Name of player ${i + 1}" autocomplete="off" spellcheck="false"><input class="no" value="${p.num}" inputmode="numeric" maxlength="3" aria-label="Shirt number of ${esc(p.name)}"><button class="tn" style="background:${TONE[p.tone]}" aria-label="Change skin tone of ${esc(p.name)}"></button><img src="${chip(brandFor(p.kit))}" alt=""><select aria-label="Bat and kit of ${esc(p.name)}">${KITS.map(k => `<option${k === p.kit ? ' selected' : ''}>${k}</option>`).join('')}</select></div>`).join('');
  }
  const row = e => e.target.closest('.pl');
  box.oninput = e => { const p = sq[row(e).dataset.i], t = e.target; if (t.classList.contains('nm')) p.name = t.value; else if (t.classList.contains('no')) { t.value = t.value.replace(/\D/g, ''); p.num = t.value; } };
  box.onchange = e => { const p = sq[row(e).dataset.i], t = e.target; if (t.tagName === 'SELECT') { p.kit = t.value; row(e).querySelector('img').src = chip(brandFor(p.kit)); keep(); } else { keep(); const q = sq[row(e).dataset.i]; t.value = t.classList.contains('nm') ? q.name : q.num; } };
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const i = +row(e).dataset.i; snd.click();
    if (b.dataset.m) { const j = i + +b.dataset.m; [sq[i], sq[j]] = [sq[j], sq[i]]; keep(); rows(); box.children[j].querySelector(`[data-m="${b.dataset.m}"]`)?.focus(); }
    else { sq[i].tone = TONE_KEYS[(TONE_KEYS.indexOf(sq[i].tone) + 1) % TONE_KEYS.length]; b.style.background = TONE[sq[i].tone]; keep(); }
  };
  $('#modal .teams').onclick = e => { const b = e.target.closest('button'); if (!b) return; snd.click(); keep(); id = b.dataset.id; sq = team(id).squad.map(p => ({ ...p })); rows(); };
  rows();
}

/* ---------- field editor ---------- */
// A map of the ground. Drag a fielder, or pick one with Tab and use the arrow keys. Every change is kept.
const fe = { done: null };
function fieldEditor() {
  if (ed.on || G.phase === 'runup') return; const live = !!G.inn, f = chosen('bowl').p[2] > 0 ? 1 : -1, R = 3.7, sx = x => 250 + f * x * R, sy = z => 250 + f * z * R;
  let cur = live && G.fieldName.startsWith('my') ? +G.fieldName[2] : opt.fields.length ? 0 : -1, pick = 0, drag = false;
  const add = from => { opt.fields.push({ name: ['My field', 'My field 2', 'My field 3'].find(n => !opt.fields.some(q => q.name === n)) || 'My field', pos: preset(from) }); cur = opt.fields.length - 1; save(); };
  if (cur < 0) add(live && S.FIELDS[G.fieldName] ? G.fieldName : 'balanced');
  fe.done = () => { fe.done = null; save(); close(); if (live && G.phase === 'aim') { G.fieldName = `my${cur}`; setField(); placeAll(); bowlerPos(0); controls(); } else if (!live) menuUI(); };
  dialog(`<h2>Set your field</h2><div class="fe"><div class="map"></div><div class="sd"><div class="seg fs"></div><label>Name<input class="nm" maxlength="12" autocomplete="off" spellcheck="false"></label><div class="st"><span>Start again from</span><div class="seg pr">${Object.entries(S.FIELDS).map(([k, q]) => `<button data-k="${k}">${q.name}</button>`).join('')}</div></div><p class="inf" role="status"></p><button class="del txt">Delete this field</button></div></div>`, [['Done', () => fe.done()]]);
  $('#modal .card').classList.add('wide'); const M = $('#modal'), q = s => M.querySelector(s), pos = () => opt.fields[cur].pos;
  const info = full => { const n = outCount(pos()); q('.inf').innerHTML = `<b>${placeName(...pos()[pick])}</b><span${full ? ' class="full"' : ''}>${n} of ${MAX_OUT} outside the circle${full ? '. No more can go out.' : ''}</span>`; };
  const spot = i => { const [x, z] = pos()[i], g = q(`[data-i="${i}"]`), n = placeName(x, z), t = g.querySelector('text'), X = sx(x); g.setAttribute('transform', `translate(${X} ${sy(z)})`); g.setAttribute('aria-label', n); g.classList.toggle('on', i === pick); t.textContent = n; t.setAttribute('x', X < 62 ? 62 - X : X > 438 ? 438 - X : 0); };
  const all = full => { pos().forEach((_, i) => spot(i)); info(full); };
  const rows = () => { q('.fs').innerHTML = opt.fields.map((o, i) => `<button data-n="${i}" class="${i === cur ? 'on' : ''}">${esc(o.name)}</button>`).join('') + (opt.fields.length < MAX_FIELDS ? '<button data-n="new">+ New</button>' : ''); q('.nm').value = opt.fields[cur].name; all(); };
  const c = 27.4 * R, e = 10.06 * R;
  q('.map').innerHTML = `<svg viewBox="0 0 500 500"><circle class="gr" cx="250" cy="250" r="${65 * R}"/><path class="ci" d="M${250 - c} ${250 - e}A${c} ${c} 0 0 1 ${250 + c} ${250 - e}V${250 + e}A${c} ${c} 0 0 1 ${250 - c} ${250 + e}Z"/><rect class="pi" x="${250 - 1.6 * R}" y="${250 - 11 * R}" width="${3.2 * R}" height="${22 * R}"/><text class="sde" x="${f > 0 ? 458 : 42}" y="486">Off side</text><text class="sde" x="${f > 0 ? 42 : 458}" y="486">Leg side</text>${[['Batter', 0, 8.95], ['Bowler', 0.6, -14], ['Keeper', 0.5, 17]].map(([n, x, z]) => `<g class="fx" transform="translate(${sx(x)} ${sy(z)})"><circle r="6"/><text x="${n === 'Bowler' ? 0 : 11}" y="${n === 'Bowler' ? 19 : 5}"${n === 'Bowler' ? ' text-anchor="middle" class="mid"' : ''}>${n}</text></g>`).join('')}${pos().map((_, i) => `<g class="fd" data-i="${i}" tabindex="0" role="button"><circle class="hit" r="26"/><circle class="dot" r="10"/><text y="-15"></text></g>`).join('')}</svg>`;
  const svg = q('svg'), go = (x, z) => { const r = moveTo(pos(), pick, x, z); if (r) pos()[pick] = [Math.round(r.x * 1000) / 1000, Math.round(r.z * 1000) / 1000]; spot(pick); info(r?.full); };
  const at = ev => { const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [(p.x - 250) / R * f, (p.y - 250) / R * f]; };
  svg.onpointerdown = ev => { const [x, z] = at(ev); let b = -1, m = 8; pos().forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < m) { m = d; b = i; } }); if (b < 0) return; ev.preventDefault(); pick = b; drag = true; svg.setPointerCapture(ev.pointerId); svg.append(q(`[data-i="${b}"]`)); q(`[data-i="${b}"]`).focus({ preventScroll: true }); all(); };
  svg.onpointermove = ev => { if (drag) go(...at(ev)); }; svg.onpointerup = svg.onpointercancel = () => { if (drag) save(); drag = false; };
  svg.onfocusin = ev => { const g = ev.target.closest('.fd'); if (g) { pick = +g.dataset.i; all(); } };
  svg.onkeydown = ev => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (!d) return; ev.preventDefault(); const p = pos()[pick]; go(p[0] + d[0] * f, p[1] + d[1] * f); save(); };
  q('.nm').oninput = ev => { opt.fields[cur].name = ev.target.value.trim() || `Field ${cur + 1}`; q('.fs .on').textContent = opt.fields[cur].name; save(); };
  q('.fs').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; snd.click(); if (b.dataset.n === 'new') add('balanced'); else cur = +b.dataset.n; pick = 0; rows(); };
  q('.pr').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; snd.click(); opt.fields[cur].pos = preset(b.dataset.k); save(); all(); };
  q('.del').onclick = () => { snd.click(); opt.fields.splice(cur, 1); cur = Math.max(0, cur - 1); if (!opt.fields.length) add('balanced'); pick = 0; save(); rows(); };
  rows();
}

/* ---------- menu wiring ---------- */
function menuUI() {
  document.querySelectorAll('.tp').forEach(el => { const t = team(opt[el.dataset.k]), c = el.querySelector('.crest'); c.textContent = t.id; c.style.background = `linear-gradient(${t.trim} 0 14%, ${t.kit} 14%)`; c.style.color = t.id === 'AUS' ? '#0b3d23' : '#fff'; el.querySelector('b').textContent = t.name; });
  $('#setup').innerHTML = [`${team(opt.me).name} v ${team(opt.opp).name}`, `${opt.overs} over${opt.overs > 1 ? 's' : ''}`, LEVELS[opt.level].name].map(t => `<span>${t}</span>`).join('');
  document.querySelectorAll('#menu .seg').forEach(s => { const k = s.dataset.o; s.innerHTML = s.dataset.v.split(',').map(p => { const [v, t] = p.split(':'); return `<button data-v="${v}" class="${String(opt[k]) === v ? 'on' : ''}">${t}</button>`; }).join(''); });
}
$('#menu').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; snd.start();
  if (b.dataset.d) { const k = b.closest('.tp').dataset.k, o = k === 'me' ? 'opp' : 'me'; let i = TEAMS.findIndex(t => t.id === opt[k]); do i = (i + +b.dataset.d + TEAMS.length) % TEAMS.length; while (TEAMS[i].id === opt[o]); opt[k] = TEAMS[i].id; showcase(); }
  else if (b.dataset.v) { const k = b.parentNode.dataset.o; opt[k] = k === 'overs' ? +b.dataset.v : b.dataset.v; if (k === 'time') world.setTime(opt.time); } else return;
  snd.click(); save(); menuUI();
});
$('#play').onclick = $('#go').onclick = startMatch; $('#setup').onclick = $('#change').onclick = () => { snd.start(); snd.click(); landing(false); }; $('#back').onclick = () => landing(true); $('#how').onclick = () => howTo(); $('#squads').onclick = () => { snd.start(); snd.click(); editor(); };
const icon = () => ($('#t-sound').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6L8 10z"/>${opt.mute ? '<path d="M17 10l4 4M21 10l-4 4"/>' : '<path d="M17 9a4 4 0 010 6"/>'}</svg>`); icon();
$('#t-sound').onclick = () => { opt.mute = !opt.mute; snd.mute(opt.mute); com.on = opt.voice && !opt.mute; if (opt.mute) com.stop(); icon(); save(); }; $('#t-pause').onclick = pause; $('#fields').onclick = () => { snd.start(); snd.click(); fieldEditor(); }; $('#t-cam').onclick = $('#angles').onclick = () => { snd.start(); editCams(); };

/* ---------- input ---------- */
const ray = new THREE.Raycaster(), floor = new THREE.Plane(V(0, 1, 0), 0), hit = V(0, 0, 0);
function point(e) {
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam);
  if (!ray.ray.intersectPlane(floor, hit)) { hit.copy(ray.ray.direction).multiplyScalar(200).add(cam.position); }
  if (G.phase === 'aim') { G.tx = clamp(hit.x, -1.25, 1.4); G.tz = clamp(hit.z, -1.5, 8.2); }
  else if (userBats() && ['set', 'runup', 'flight'].includes(G.phase) && !G.press) { const x = hit.x + 0.1, z = S.CREASE_Z - hit.z; if (Math.hypot(x, z) > 0.7) G.aim = Math.atan2(x, z); }
}
function action(shot = 'ground') {
  if (G.paused || ed.on || !$('#modal').hidden) return; const ph = G.phase;
  if (ph === 'result' || ph === 'replay') { if (G.t > 0.7) G.skip = true; return; }
  if (userBats()) return userSwing(shot);
  if (ph === 'aim') { G.phase = 'runup'; G.t = 0; introduce(); controls(); snd.click(); } else if (ph === 'runup' && G.meter === null && G.t > 0.4) { G.meter = clamp(G.t / G.runDur, 0, 1); snd.click(); }
}
const run = () => { if (userBats() && G.phase === 'play' && G.t > 0.25) G.play.requestRun(); };
canvas.addEventListener('pointermove', e => { if (!G.paused) point(e); });
canvas.addEventListener('pointerdown', e => { snd.start(); if (G.paused) return; point(e); if (e.pointerType === 'mouse') action(e.button === 2 ? 'loft' : 'ground'); else if (G.phase === 'result' || G.phase === 'replay') action(); });
addEventListener('contextmenu', e => e.preventDefault());
const tap = (id, fn) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); fn(); });
tap('#k-def', () => action('defend')); tap('#k-gr', () => action('ground')); tap('#k-lo', () => action('loft')); tap('#k-run', run); tap('#k-bowl', () => action()); tap('#k-skip', () => action());
$('#pick').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; snd.click(); if (b.dataset.e) return fieldEditor(); if (b.dataset.t) G.type = b.dataset.t; else { G.fieldName = b.dataset.f; setField(); placeAll(); bowlerPos(0); } controls(); b.blur(); });
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); if (G.film) { e.preventDefault(); return endFilm(); } if (G.toss) { if (k === 'escape') { G.toss = null; coin.g.visible = false; $('#toss').hidden = true; cast.ump.at(-0.75, -13.4, 0); menu(); } else if (G.toss.st === 'card' && (k === ' ' || k === 'enter')) G.toss.t = 9; else if (k === 'h') flipCoin('heads'); else if (k === 't') flipCoin('tails'); return; } if (fe.done) { if (k === 'escape') fe.done(); return; } if (ed.on) { if (k === 'escape') closeCams(); return; } if (!G.inn) return; if (k === 'escape' || k === 'p') return G.paused ? resume() : pause(); if (!$('#modal').hidden) return;
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault(); G.keys[k] = true; if (e.repeat) return;
  if (k === ' ') action('ground'); else if (k === 'w' || k === 'l') action('loft'); else if (k === 's') action('defend'); else if (k === 'r') run(); else if (k === 'c') { if (['bat', 'bowl', 'play'].includes(G.mode)) nextCam(); }
  else if (/^[1-4]$/.test(k) && G.phase === 'aim') { const t = Object.keys(DELIVERIES).filter(x => DELIVERIES[x].kind === G.kind)[k - 1]; if (t) { G.type = t; controls(); } }
});
addEventListener('keyup', e => { G.keys[e.key.toLowerCase()] = false; }); addEventListener('blur', () => { G.keys = {}; }); addEventListener('resize', size);
// Some phones report the old size while they are still turning, so measure again when they have settled.
const turned = () => { scrollTo(0, 0); size(); }; screen.orientation?.addEventListener?.('change', () => setTimeout(turned, 350)); addEventListener('orientationchange', () => setTimeout(turned, 350));
// Full screen, held sideways. Android can do this from a button; on an iPhone turning the phone is enough.
const canTurn = touch && document.fullscreenEnabled && !!screen.orientation?.lock;
async function sideways() {
  snd.start(); if (document.fullscreenElement) return document.exitFullscreen().catch(() => {});
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch { say('Turn your phone sideways', 2.5); }
}
if (canTurn) { $('#t-full').hidden = $('#full').hidden = false; $('#t-full').onclick = $('#full').onclick = sideways; }
document.addEventListener('visibilitychange', () => { if (document.hidden && G.phase !== 'menu' && !fe.done && !ed.on) pause(); });

/* ---------- per-frame ---------- */
function update(dt) {
  G.t += dt; const ph = G.phase, K = G.keys;
  if (ph === 'aim') { const v = -2.2 * dt * side(); if (K.arrowleft) G.tx += v; if (K.arrowright) G.tx -= v; if (K.arrowup) G.tz += v * 2; if (K.arrowdown) G.tz -= v * 2; G.tx = clamp(G.tx, -1.25, 1.4); G.tz = clamp(G.tz, -1.5, 8.2); }
  else if (userBats() && !G.press) { const v = 2.4 * dt * side(); if (K.arrowleft) G.aim -= v; if (K.arrowright) G.aim += v; G.aim = Math.atan2(Math.sin(G.aim), Math.cos(G.aim)); }
  if (ph === 'set' && G.t > 0.9) { G.phase = 'runup'; G.t = 0; introduce(); }
  else if (ph === 'runup') { const k = clamp(G.t / G.runDur, 0, 1); bowlerPos(k); if (!userBats()) $('#meter .fill').style.width = `${(G.meter ?? k) * 100}%`; if (k >= 1) release(); }
  else if (ph === 'flight') flight();
  else if (ph === 'play') {
    const p = G.play; p.step(dt);
    for (const e of p.events.splice(0)) {
      if (e === 'bounce') { snd.bounce(); G.drop = null; if (Math.hypot(p.ball.p.x, p.ball.p.z) > 12) world.dust(p.ball.p.x, p.ball.p.z, 6, '#8fae62'); } if (e === 'field') snd.catch(); if (e === 'drop') { say('Dropped!', 2); com.say(call('drop', {}), 0.8); snd.cheer(0.5, 0.8); } if (e === 'fumble') say('Misfield!', 1.5);
      if (e === 'done') { G.drop = null; const d = p.done; if (d.out === 'runout') { world.breakStumps(d.end, 0.6); snd.stumps(); } if (d.out === 'caught') snd.catch(); finish(d); }
    }
  } else if (ph === 'result') {
    const p = G.play; if (p && p.done.boundary) { const b = p.ball, r = Math.hypot(b.p.x, b.p.z); if (r < (p.done.boundary === 6 ? 77 : 68) || (p.done.boundary === 6 && b.p.y > 9 && r < 96)) S.stepBall(b, dt); }
    if (!p) flightAfter(); if (G.t > G.hold || (G.skip && (!G.again || G.t > 1.4))) { if (G.again && startReplay()) return; G.phase = 'wait'; next(); }
  }
}
function flight() {
  const d = G.d, t = G.t;
  if (!G.bounced && t >= d.t1) { G.bounced = true; snd.bounce(); world.dust(d.x, d.z, 12); }
  if (!G.passed && t >= d.tContact) { G.passed = true; if (G.press) { contact(); if (G.play) return; } if (userBats() && G.press) timing(G.press.err / lvl().window, G.out.grade); }
  if (G.passed) {
    const safe = G.inn.freeHit || G.nb, on = S.hitsStumps(d);
    if (on && G.lbw === undefined) G.lbw = !safe && Math.random() < 0.25;
    if (on && G.lbw && t >= d.timeAt(8.95)) { G.stopAt = d.timeAt(8.95); snd.catch(); finish({ runs: 0, out: 'lbw', who: 'striker' }); G.lbw = undefined; return; }
    if (on && t >= d.timeAt(S.STUMP_Z)) { world.breakStumps(1, clamp(d.v / 22, 0.6, 1.2)); snd.stumps(); G.stopAt = d.timeAt(S.STUMP_Z); G.lbw = undefined; G.slow = 0.3; G.slowT = 0.35; finish(safe ? { runs: 0 } : { runs: 0, out: 'bowled', who: 'striker' }); return; }
    const kz = G.field[1].z - 0.5; if (!on && t >= d.timeAt(kz)) { G.stopAt = d.timeAt(kz); snd.catch(); finish({ runs: 0, wide: !G.nb && S.isWide(d) }); }
  }
}
function flightAfter() { /* ball stays where flight() stopped it */ }

const ballPos = V(0, -5, 0);
function draw(dt) {
  if (G.phase === 'replay') return drawReplay(dt);
  if (G.toss) tossTime(dt); G.scene = null; const T = G.clock, ph = G.phase, d = G.d, p = G.play; let trail = false;
  // ball
  const age = f => p.t - f.stateT + (ph === 'result' ? G.t : 0); // seconds since a fielder took or threw the ball
  if (p) {
    ballPos.copy(p.done?.boundary ? p.ball.p : p.look()); trail = (p.mode === 'free' || p.mode === 'throw') && !p.done?.by;
    if (p.holder && p.mode === 'held') { const m = fielders[p.holder.i], a = age(p.holder); ballPos.copy(p.from).lerp(m.cup().lerp(m.handWorld('r'), p.done?.by ? clamp((a - 0.8) / 0.2, 0, 1) : clamp((a - 0.2) / 0.12, 0, 1)), clamp(a / 0.1, 0, 1)); }
    else if (p.recv && (p.mode === 'back' || p.recv === p.holder)) { ballPos.copy(fielders[p.recv.i].cup()); trail = false; }
    else if (p.mode === 'throw') ballPos.lerpVectors(fielders[p.holder.i].handWorld('r'), ballPos.clone(), clamp((p.t - p.throw.t0) / 0.1, 0, 1));
  }
  else if (d && ph === 'flight') { const b = d.at(G.t); ballPos.copy(b); trail = true; }
  else if (d && ph === 'result') { ballPos.copy(d.at(G.stopAt ?? 0)); if (!G.res?.out && !S.hitsStumps(d)) ballPos.lerp(fielders[1].cup(), clamp(G.t / 0.12, 0, 1)); }
  else if (['set', 'aim', 'runup'].includes(ph)) ballPos.copy(fielders[0].handWorld('r'));

  // bowler
  const bw = fielders[0];
  if (ph === 'set' || ph === 'aim') bw.to(Poses.hold(), dt, 8);
  else if (ph === 'runup') { const u = G.t - G.runDur; const v = (bw.g.position.z - (G.bz ?? bw.g.position.z)) / (dt || 1); G.bz = bw.g.position.z; u > -0.62 ? bw.to(Poses.bowl(u, G.kind), dt, 45) : bw.to(bw.runStep(dt, clamp(v, 1.5, 7.5)), dt, 22); }
  else if (ph === 'flight') { const k = clamp(G.t / 0.75, 0, 1); bw.at(0.56, bowlerZ(G.t, G.kind), 0); G.t < 0.5 ? bw.to(Poses.bowl(G.t, G.kind), dt, 45) : bw.to(k < 1 ? bw.runStep(dt, 3.4) : Poses.ready(T), dt, 9); const f = G.field[0]; f.x = bw.g.position.x; f.z = bw.g.position.z; }
  // fielders
  G.field.forEach((f, i) => {
    const m = fielders[i]; if (i === 0 && ['set', 'aim', 'runup', 'flight'].includes(ph)) return;
    m.g.position.x = f.x; m.g.position.z = f.z; const look = Math.atan2(ballPos.x - f.x, ballPos.z - f.z);
    if (ph === 'result' && G.cel === 'wicket' && G.t > (p?.done?.by === f ? 0.8 : 0.25)) { m.face(Math.atan2(-f.x, -f.z), dt, 4); return m.to(Poses.cheer(T + i * 0.4), dt, 10); }
    if (p && ph !== 'menu') {
      if (p.holder === f && p.mode === 'held') { // take it, get up, wind up
        const a = age(f), l = m.toLocal(V(p.from.x, p.from.y, p.from.z)), x = clamp(l.x, -1, 1), wait = f.dive ? 0.55 : 0.2;
        if (a < wait) return m.to(f.dive ? Poses.dive(x, l.y) : Poses.grab(clamp(x, -0.7, 0.7), clamp(l.y, 0.1, 2.1), clamp(l.z, 0.3, 0.55)), dt, 22);
        if (p.done?.by) return m.to(Poses.hold(), dt, 8);
        m.face(Math.atan2(-f.x, 0.1 - f.z), dt, 12); return m.to(Poses.throwing(clamp(0.5 - (p.releaseT - p.t) * 1.6, 0, 0.5)), dt, 16);
      }
      if (p.recv === f && (p.mode === 'back' || p.holder === f)) return m.to(Poses.hold(), dt, 9);
      if (p.recv === f && p.mode === 'throw' && !f.moving) { m.face(look, dt, 12); return m.to(Poses.grab(0, 1.05, 0.5), dt, 10); }
      if (f.state === 'throw' && p.t - f.stateT < 0.4) return m.to(Poses.throwing(0.5 + (p.t - f.stateT) * 2), dt, 25);
      const near = Math.hypot(ballPos.x - f.x, ballPos.z - f.z);
      if (p.mode === 'free' && near < (f.moving ? 1.5 : 4.5) && ballPos.y < 3.2 && (f.state === 'chase' || near < 1.6)) { m.face(look, dt, near < 0.8 ? 3 : 14); const l = m.toLocal(ballPos); return m.to(Poses.grab(clamp(l.x, -0.8, 0.8), clamp(l.y, 0.1, 2.1), clamp(l.z, 0.3, 0.55)), dt, 14); }
      if (f.moving && !p.done) { m.face(f.yaw, dt, 10); return m.to(m.runStep(dt, 6.6), dt, 16); }
    }
    m.face(look, dt, 5); const set = ph === 'runup' || ph === 'flight' || ph === 'play';
    if (i === 1) { if (ph === 'flight' && G.passed || (ph === 'result' && !p && !G.res?.out)) { const l = m.toLocal(ballPos); if (l.z < 5 && !S.hitsStumps(d)) return m.to(Poses.grab(clamp(l.x, -0.9, 0.9), clamp(l.y, 0.3, 1.9), 0.42), dt, 14); } return m.to(ph === 'menu' || set || ph === 'aim' || ph === 'set' ? Poses.keeper(T) : Poses.stand(T), dt, 8); }
    m.to(set ? Poses.ready(T + i) : ph === 'result' && G.res?.boundary ? Poses.dejected() : Poses.stand(T + i), dt, 6);
  });
  batters(dt, T);
  // umpires
  cast.ump2.to(Poses.stand(T), dt); const sg = ph === 'result' && G.sig && G.t > 0.35; cast.ump.to(G.home && G.raise ? Poses.sig6(T) : sg ? Poses[G.sig](T) : Poses.stand(T), dt, G.home ? 5 : 8);

  if (G.film?.on) { G.film.t += dt; const s = G.scene = filmShot(G.film.t, { fielders, cast }, dt); if (!s) endFilm(); else { const w = $('#cine b'); if (w.textContent !== (s.word || '')) { w.textContent = s.word || ''; w.classList.remove('on'); void w.offsetWidth; if (s.word) w.classList.add('on'); } if (s.hit && !G.film.hit) { G.film.hit = true; snd.bat(1); snd.cheer(0.8, 2); } } }
  else if (G.toss) G.scene = G.toss.st === 'card' ? cardShot(G.toss.t) : tossShot(G.toss, T, { fielders, cast }, coin);
  if (G.scene) { ballPos.copy(G.scene.ball); trail = !!G.scene.trail; }
  world.setBall(ballPos.x, ballPos.y, ballPos.z, trail, cam); overlays(ph); camera(dt); runners(); for (const q of fielders) q.detail(cam); for (const q of Object.values(cast)) q.detail(pip.on && opt.cams.run.view === 'window' && (q === cast.st || q === cast.ns) ? cam2 : cam); world.shadowAt(ph === 'play' || (ph === 'result' && p) ? clamp(ballPos.x * 0.8, -50, 50) : 0, ph === 'play' || (ph === 'result' && p) ? clamp(ballPos.z * 0.8, -50, 50) : G.home ? -13 : 2);
  if (G.scene) world.shadowAt(clamp(G.scene.l.x, -40, 40), clamp(G.scene.l.z, -40, 40));
  if (dt && ((ph === 'runup' && G.t > G.runDur - 0.8) || ['flight', 'play', 'result'].includes(ph))) tape.record(dt, ballPos, trail);
}
function batters(dt, T) {
  const { st, ns } = cast, p = G.play, ph = G.phase, pr = G.press;
  if (p && (p.run.active || p.run.count) && p.t > 0.3) {
    const c = p.run.count, k = p.run.p, A = 8.9, pos = (e, x, m) => { const from = c % 2 ? -e : e, z = from * A * (1 - 2 * k); m.oneHand = true; m.g.position.x += (x - m.g.position.x) * Math.min(1, dt * 5);
      if (p.run.active && !p.done) { m.g.position.z = z; m.face(from > 0 ? Math.PI : 0, dt, 12); m.to(Bat.run(m.runStep(dt, 6.3), clamp((k - 0.84) / 0.1, 0, 1)), dt, 22); }
      else { const s = Bat.nonStriker(T); m.face(Math.atan2(ballPos.x - m.g.position.x, ballPos.z - m.g.position.z), dt, 4); m.to(s, dt, 8); } };
    pos(1, -1.25, st); pos(-1, 1.45, ns); return;
  }
  const lost = ph === 'result' && G.res?.out; ns.to(Bat.nonStriker(T), dt, 8); st.oneHand = false;
  if (lost && G.t > 0.7) { st.oneHand = true; const s = Bat.nonStriker(T); s.hp = 0.5; return st.to(s, dt, 5); }
  if (pr) {
    const t = ph === 'flight' ? G.t : G.d.tContact + (ph === 'play' ? G.t : 9);
    if (t < pr.t) return st.to(Bat.lift(), dt, 14);
    const c = G.d.contact, local = [8.95 - c.z, clamp(c.y, 0.15, 1.7), clamp(c.x + 0.62, 0.1, 1.5)]; let k = (t - pr.t) / (pr.end - pr.t); if (k > 1) k = 1 + (t - pr.end) / 0.42;
    return st.to(Bat.swing(pr.kind, local, Math.min(k, 2), pr.shot === 'loft', pr.aim), dt, ph === 'result' ? 10 : 60);
  }
  st.to(ph === 'flight' || (ph === 'runup' && G.t > G.runDur - 0.45) ? Bat.lift() : Bat.stance(T), dt, 9);
}
function overlays(ph) {
  const w = world, u = userBats(), pre = ph === 'set' || ph === 'runup' || ph === 'flight';
  w.target.visible = (u && pre && !(ph === 'flight' && G.bounced)) || (!u && (ph === 'aim' || ph === 'runup')); w.target.position.x = G.d ? G.d.x : G.tx; w.target.position.z = G.d ? G.d.z : G.tz; w.target.scale.setScalar(1 + Math.sin(G.clock * 6) * 0.08);
  w.aim.visible = u && pre; w.aim.position.set(0, 0.035, S.CREASE_Z); w.aim.rotation.y = -G.aim;
  const r = u && ph === 'flight' && !G.press && lvl().ring; w.ringIn.visible = w.ringOut.visible = r;
  if (r) { const c = G.d.contact, left = G.d.tContact - S.SWING - G.t; for (const m of [w.ringIn, w.ringOut]) { m.position.set(c.x, c.y, c.z); m.quaternion.copy(cam.quaternion); } w.ringIn.scale.setScalar(0.24); w.ringOut.scale.setScalar(Math.max(0.05, 0.24 + left * 2.1)); w.ringOut.material.color.set(Math.abs(left) < 0.05 * lvl().window ? '#53e07f' : '#ffffff'); }
  w.drop.visible = !!G.drop && ph === 'play'; if (G.drop) { w.drop.position.set(G.drop.x, 0.06, G.drop.z); w.drop.scale.setScalar(1.6 + Math.sin(G.clock * 8) * 0.2); }
}
const cp = V(0, 20, 60), cl = V(0, 0, 0), wp = V(0, 0, 0), wl = V(0, 0, 0); let fov = 40;
function camera(dt) {
  let k = 4, f = 40;
  if (G.scene) { const s = G.scene; cp.copy(s.p); cl.copy(s.l); fov = s.f * Math.min(tall(), s.c); return void aimCam(); }
  if (G.home) return homeCam();
  if (G.mode === 'menu') { const a = G.clock * 0.05 + 2.6; wp.set(Math.sin(a) * 40, 11 + Math.sin(a * 0.7) * 3, Math.cos(a) * 40); wl.set(0, 5, 0); f = 52; k = 2; if (cam.aspect > 1.1) wl.add(V(-Math.cos(a), 0, Math.sin(a)).multiplyScalar(11)); }
  else if (G.mode === 'bat' || G.mode === 'bowl') { f = still(G.mode); if (chosen(G.mode).run) k = 9; }
  else if (G.mode === 'wicket') { const e = G.res?.end === -1 ? -1 : 1; wp.set(5.2, 1.9, e * 4.2); wl.set(0, 0.8, e * 9.6); f = 36; if (!G.camCut) { cp.copy(wp); cl.copy(wl); G.camCut = true; } }
  else if (G.mode === 'play') {
    f = follow(ballPos, G.play.landing || ballPos); k = opt.cams.ball.view === 'close' ? 7 : 5;
    if (!G.camCut && G.t > 0.18) { G.camCut = true; if (cp.clone().setY(0).normalize().dot(V(wp.x, 0, wp.z).normalize()) < 0.45) { cp.copy(wp); cl.copy(wl); fov = f; } } if (!G.camCut) return void aimCam();
  }
  if (G.camCut && (G.mode === 'bat' || G.mode === 'bowl')) { cp.copy(wp); cl.copy(wl); fov = f; G.camCut = false; }
  const e = 1 - Math.exp(-k * dt); cp.lerp(wp, e); cl.lerp(wl, 1 - Math.exp(-k * 1.8 * dt)); fov += (f - fov) * e; aimCam();
}
const chosen = w => VIEWS[w][opt.cams[w].view], tall = () => clamp(1.25 / cam.aspect, 1, 2.1);
const side = () => (chosen(userBats() ? 'bat' : 'bowl').p[2] > 0 ? 1 : -1); // which end the camera is at
const tune = (w, f) => adjust({ p: wp, l: wl, f }, opt.cams[w].adj[opt.cams[w].view]).f;
// the camera for facing or bowling a ball
function still(w) {
  const v = chosen(w); wp.set(...v.p); wl.set(...v.l); if (v.run) wp.z += Math.min(fielders[0].g.position.z, -10);
  return tune(w, v.f * Math.min(tall(), v.c));
}
// the camera that goes with the ball after a hit; l: where it will land
function follow(b, l) {
  const v = opt.cams.ball.view, tgt = Math.hypot(b.x, b.z) > 14 ? b : l, h = Math.hypot(tgt.x, tgt.z) || 1, dx = tgt.x / h, dz = tgt.z / h, far = Math.hypot(b.x, b.z), w = Math.min(tall(), 1.5); let f;
  wl.set(b.x, Math.max(0.5, b.y * 0.85), b.z);
  if (v === 'tv') { wp.set(0, 15, -58); f = clamp(Math.atan(6 / wp.distanceTo(wl)) * 114.6, 8, 34) * w; }
  else if (v === 'high') { wp.set(b.x * 0.55, 34, b.z * 0.55 + 24); f = 40 * w; }
  else if (v === 'close') { wp.set(b.x - dx * 11, 3.4 + b.y * 0.6, b.z - dz * 11); f = 42 * w; }
  else { wp.set(-dx * 13, 7.5 + far * 0.05, -dz * 13 + (dz < 0 ? 3 : 0)); wp.lerp(V(b.x, wp.y, b.z), clamp((far - 20) / 130, 0, 0.32)); f = clamp(46 - far * 0.3, 27, 46) * w; }
  return tune('ball', f);
}
// The runners have a camera of their own, low beside the crease that is in danger. It is a small window over
// the main picture, or the main picture itself, with the ball in the window.
function runCam(show, end) {
  const el = $('#pip'), v = opt.cams.run.view; show = show && v !== 'off';
  if (show !== pip.on) { pip.on = show; el.hidden = !show; pip.r = null; } if (!show) return;
  pip.r ||= el.getBoundingClientRect(); const full = v === 'full', a = full ? cam.aspect : pip.r.width / pip.r.height, c = full ? cam : cam2;
  if (full) { cam2.position.copy(cp); cam2.lookAt(cl); cam2.fov = fov; cam2.aspect = pip.r.width / pip.r.height; }
  wp.set(4.6, 3.1, end * 15.6); wl.set(-0.3, full ? 1.9 : 0.75, end * 2.5); const f = tune('run', (full ? 38 : 30) * clamp(1.6 / a, 1, 1.7)); c.position.copy(wp); c.lookAt(wl); c.fov = f; c.aspect = a; cam2.updateProjectionMatrix(); cam.updateProjectionMatrix(); if (full) pip.back = true;
  $('#pip span').textContent = full ? 'Ball' : 'Runners';
}
function runners() {
  const p = G.play, ph = G.phase, on = p && (p.run.active || p.run.count) && p.t > 0.3 && !p.done?.boundary && !G.res?.out && (ph === 'play' || (ph === 'result' && G.t < 0.9));
  if (p?.throw) pip.end = p.throw.end; else if (!on) pip.end = 1; runCam(!!on, pip.end);
}
function drawPip() {
  if (!pip.on) return; pip.r ||= $('#pip').getBoundingClientRect(); if (!pip.r.width) { pip.r = null; return; } const { left: x, top: y, width: w, height: h } = pip.r, sh = renderer.shadowMap.autoUpdate;
  renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = false; renderer.setScissorTest(true); renderer.setScissor(x, innerHeight - y - h, w, h); renderer.setViewport(x, innerHeight - y - h, w, h);
  renderer.render(world.scene, cam2); renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.shadowMap.autoUpdate = sh;
}

/* ---------- camera editor ---------- */
// The match stands still behind the panel, and the picture changes as the dials move.
const ed = { on: false, w: 'bat', t: 0 };
function editCams(w) {
  if (ed.on || G.toss || ['over', 'replay'].includes(G.phase)) return; const was = G.paused; snd.pause(true); com.stop(); close();
  const st = cast.st.g, ns = cast.ns.g; Object.assign(ed, { on: true, t: 0, w: w || (G.inn && !userBats() ? 'bowl' : 'bat'), was, keep: { cp: cp.clone(), cl: cl.clone(), fov, ball: ballPos.clone(), pip: pip.on, m: [st, ns].map(g => [g.position.x, g.position.z, g.rotation.y]) } });
  G.paused = true; $('#cams').hidden = false; document.body.classList.add('edit'); camPanel(); $('#cams .tabs button.on').focus({ preventScroll: true });
}
function closeCams() {
  if (!ed.on) return; ed.on = false; cam.clearViewOffset(); $('#cams').hidden = true; document.body.classList.remove('edit'); save(); const k = ed.keep, still = G.mode === 'bat' || G.mode === 'bowl';
  [cast.st, cast.ns].forEach((m, i) => m.at(...(still ? [[-0.62, 8.95, Math.PI / 2], [-1.45, -9.3, 0.1]][i] : k.m[i]))); cp.copy(k.cp); cl.copy(k.cl); fov = k.fov; ballPos.copy(k.ball); if (still) G.camCut = true;
  runCam(false, 1); aimCam(); draw(0); controls(); G.paused = false; snd.pause(false); last = performance.now();
}
function camPanel() {
  const w = ed.w, c = opt.cams[w], a = c.adj[c.view] || flat(), btn = (k, n, on) => `<button data-k="${k}" class="${on ? 'on' : ''}" aria-pressed="${!!on}">${n}</button>`;
  $('#cams .tabs').innerHTML = [['bat', 'Batting'], ['bowl', 'Bowling'], ['ball', 'Ball'], ['run', 'Running']].map(([k, n]) => btn(k, n, k === w)).join(''); $('#cams .vw').innerHTML = Object.entries(VIEWS[w]).map(([k, v]) => btn(k, v.n, k === c.view)).join('');
  $('#cams .dl').innerHTML = c.view === 'off' ? '<p>The runners are not shown on their own.</p>' : Object.entries(DIALS).map(([k, d]) => `<label><span>${d[0]}</span><input type="range" data-k="${k}" min="${d[1]}" max="${d[2]}" step="${d[3]}" value="${a[k]}"></label>`).join('');
  $('#cams .rs').disabled = !c.adj[c.view];
}
function preview(dt) {
  // the panel is under the picture on an upright phone and beside it on a phone held sideways
  const up = upright.matches, x = !up && innerWidth < 1100 ? -$('#cams').offsetWidth / 2 : 0, y = up ? $('#cams').offsetHeight * 0.62 : 0; if (x || y) cam.setViewOffset(innerWidth, innerHeight, x, y, innerWidth, innerHeight); else if (cam.view) cam.clearViewOffset();
  ed.t += dt; const u = ed.t % 4 / 3.2, w = ed.w; let f;
  if (w === 'ball') { const d = Math.min(1, u) * 52, b = V(d * 0.75, 0.06 + Math.max(0, d * (44 - d)) * 0.018, 8.5 - d * 0.8); f = follow(b, V(33, 0, -26.7)); world.setBall(b.x, b.y, b.z, false, cam); if (u * 3.2 < dt * 2) { cp.copy(wp); cl.copy(wl); fov = f; } }
  else f = still(w === 'run' ? (G.inn && !userBats() ? 'bowl' : 'bat') : w);
  if (w === 'run') { const q = ed.t % 6 / 3, back = q > 1, z = 8.9 * (1 - 2 * (back ? 2 - q : q)); [[cast.st, z, -1.25], [cast.ns, -z, 1.45]].forEach(([m, z2, x], i) => { m.at(x, z2, (i === 0) !== back ? Math.PI : 0); m.oneHand = true; m.to(Bat.run(m.runStep(dt, 6.3), 0), dt, 22); }); }
  const e = 1 - Math.exp(-10 * dt); cp.lerp(wp, e); cl.lerp(wl, e); fov += (f - fov) * e; aimCam(); runCam(w === 'run', 1); for (const q of [...fielders, ...Object.values(cast)]) q.detail(pip.on && (q === cast.st || q === cast.ns) ? cam2 : cam);
}
$('#cams').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; snd.click(); const c = opt.cams[ed.w];
  if (b.classList.contains('dn')) return closeCams(); if (b.classList.contains('rs')) delete c.adj[c.view]; else if (b.parentNode.classList.contains('tabs')) { ed.w = b.dataset.k; ed.t = 0; } else c.view = b.dataset.k;
  const q = b.dataset.k, box = b.parentNode.className; save(); camPanel(); if (q) $(`#cams [class="${box}"] [data-k="${q}"]`)?.focus({ preventScroll: true });
};
$('#cams').oninput = e => { const c = opt.cams[ed.w]; (c.adj[c.view] ||= flat())[e.target.dataset.k] = +e.target.value; $('#cams .rs').disabled = false; };
$('#cams').onchange = save;
function nextCam() { // C: the next angle, without stopping play
  const w = G.mode === 'play' ? 'ball' : userBats() ? 'bat' : 'bowl', ks = Object.keys(VIEWS[w]), c = opt.cams[w]; c.view = ks[(ks.indexOf(c.view) + 1) % ks.length]; if (w !== 'ball') G.camCut = true; save(); say(`${VIEWS[w][c.view].n} camera`, 1.5);
}
$('#pip').onclick = () => { if (ed.on) return; const c = opt.cams.run; c.view = c.view === 'full' ? 'window' : 'full'; pip.r = null; save(); runners(); };
// Low in front of the umpire, who stands to the right of the logo, or under it on a tall screen
function homeCam() {
  const w = clamp((cam.aspect - 0.5) / 1.1, 0.12, 1.15), s = Math.sin(G.clock * 0.35) * 0.1; cp.set(-0.75 - 0.25 * w + s, 0.7 + Math.sin(G.clock * 0.23) * 0.04, -9.9); cl.set(-0.75 - w, 1.75, -13.4); fov = 42; aimCam();
}
function aimCam() { if (pip.back) { pip.back = false; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } cam.position.copy(cp); cam.lookAt(cl); if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); } }

/* ---------- loop ---------- */
let last = performance.now(), sum = 0, count = 0, before = null, adapt = true;
function tick(real) {
  G.clock += real; if (G.slowT > 0) { G.slowT -= real; if (G.slowT <= 0) G.slow = 1; } const dt = real * G.slow;
  update(dt); draw(dt); world.update(dt); if (G.inn && !$('#hud').hidden) radar();
}
function frame(now) {
  requestAnimationFrame(frame); const real = Math.min(0.05, (now - last) / 1000); const raw = now - last; last = now; if (!G.paused) tick(real); else if (ed.on) preview(real);
  // Lower the resolution if the device struggles. If that does not help, the browser itself is
  // capping the frame rate (battery saver, for example), so put the sharp picture back.
  if (!G.paused && adapt && raw < 120) {
    sum += raw; if (++count === 90) {
      const avg = sum / 90; sum = count = 0;
      if (before && avg > before.avg * 0.92) { G.scale = before.scale; adapt = false; size(); }
      else if (avg > 24 && G.scale > 0.65) { before = { avg, scale: before?.scale ?? G.scale }; G.scale *= 0.8; size(); }
      else before = null;
    }
  }
  world.tufts(cam); film.glow = !G.home && opt.time === 'day' ? 0.1 : 0.3; film.contact = G.scale > 0.6;
  opt.quality === 'high' ? film.render() : renderer.render(world.scene, cam); drawPip();
}
// The logo is already on screen while the ground is being built; it moves once there is time to animate.
$('.logo').innerHTML = $('#intro').innerHTML = logo();
// Logo, then a short film of the ground, a ball bowled and a ball hit, then the landing page. A tap or a key skips it.
function opening() {
  const i = $('#intro'), home = $('#home'); if (!i) return; if (G.phase !== 'menu' || matchMedia('(prefers-reduced-motion: reduce)').matches) { i.remove(); G.raise = true; return; }
  home.hidden = true; G.film = { t: 0, on: false, hit: false }; i.classList.add('run');
  const roll = () => { i.remove(); if (!G.film) return; G.film.on = true; $('#cine').hidden = false; }; i.onclick = () => { i.remove(); endFilm(); }; i.addEventListener('animationend', e => { if (e.target === i) roll(); });
}
function endFilm() {
  if (!G.film) return; const run = G.home; G.film = null; G.scene = null; $('#intro')?.remove(); $('#cine').hidden = true; placeAll(); world.setBall(0, -5, 0, false, cam); ballPos.set(0, -5, 0); if (!run) return;
  const h = $('#home'); h.hidden = false; h.classList.add('enter'); setTimeout(() => h.classList.remove('enter'), 1500); setTimeout(() => (G.raise = true), 250); for (let n = 0; n < 6; n++) setTimeout(() => G.home && world.firework(team(n % 2 ? opt.opp : opt.me)), 300 + n * 380);
}
$('#cine').onclick = () => { snd.start(); endFilm(); };
document.fonts.load('800 40px "Barlow Condensed"').catch(() => {}).finally(async () => {
  await document.fonts.load('600 40px "Barlow Condensed"').catch(() => {});
  buildWorld(); size(); showcase(); requestAnimationFrame(t => { last = t; frame(t); requestAnimationFrame(opening); }); $('#fade').style.opacity = 0;
});
window.__sixer = { draw: () => { film.render(); drawPip(); }, pip, preview, film: () => film, G, opt, cam, tick, action, userSwing, world: () => world, renderer, flipCoin, beginPlay, cast, fielders, Bat, Poses, com, tape: () => tape };
