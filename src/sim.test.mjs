// Plays computer-v-computer innings headlessly to check rules and balance.
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Innings } from './match.js';
import { LEVELS } from './data.js';
import * as S from './sim.js';

function ball(inn, lvl, human) {
  const kind = inn.bw.kind, field = S.makeField(inn.balls < 12 ? 'balanced' : 'defend', kind);
  const d = S.makeDelivery({ ...S.aiDelivery(kind, lvl, {}), paceMul: lvl.pace });
  let s = human ? { shot: S.rand(0, 1) < .4 ? 'loft' : 'ground', err: S.gauss() * human, aim: S.rand(-1.2, 1.2) }
    : S.aiShot(d, lvl, { aggression: .15, field, faced: inn.st.b, quality: .5 });
  let o = s.shot === 'leave' ? { kind: 'miss' } : S.resolveShot({ ...s, d, window: human ? lvl.window : 1 });
  if (o.kind === 'miss') {
    if (S.hitsStumps(d)) return { runs: 0, out: 'bowled', who: 'striker' };
    return { runs: 0, wide: S.isWide(d) };
  }
  const p = new S.Play({ pos: d.contact, vel: o.vel, field, edge: o.kind === 'edge' });
  let n = 0; while (!p.done) { p.step(1 / 120); assert(++n < 120 * 40, 'play never ends'); }
  assert(Number.isFinite(p.ball.p.x + p.ball.p.y + p.ball.p.z));
  return p.done;
}
const only = process.argv[2], N = 150;
if (!only) { // one process per level, side by side
  const codes = await Promise.all(Object.keys(LEVELS).map(k => new Promise(done =>
    spawn(process.execPath, [fileURLToPath(import.meta.url), k], { stdio: 'inherit' }).on('exit', done))));
  if (codes.some(c => c !== 0)) process.exit(1);
  console.log('ok'); process.exit(0);
}
for (const [k, lvl] of [[only, LEVELS[only]]]) for (const human of [0, .05, .08]) {
  let R = 0, W = 0, B = 0, how = {}, tags = {};
  for (let i = 0; i < N; i++) {
    const inn = new Innings('SL', 'IND', 5);
    while (!inn.over) {
      const r = ball(inn, lvl, human); inn.record(r); if (r.overEnd) inn.newOver();
      if (r.out) how[r.out] = (how[r.out] || 0) + 1;
      const t = inn.thisOver.at(-1) ?? '-'; tags[t] = (tags[t] || 0) + 1;
      assert(inn.striker !== inn.nonStriker);
      assert(!inn.st.out || inn.over);
    }
    assert.equal(inn.runs, inn.batters.reduce((s, b) => s + b.r, 0) + inn.extras);
    assert.equal(inn.runs, inn.bowlers.reduce((s, b) => s + b.r, 0));
    R += inn.runs; W += inn.wkts; B += inn.balls;
  }
  console.log(k, human ? `player(sd ${human})` : 'computer', 'rpo', (R / B * 6).toFixed(1), 'wkts/5ov', (W / N).toFixed(1), JSON.stringify(how), JSON.stringify(tags));
}
