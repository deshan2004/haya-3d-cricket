import { team, WICKETS } from './data.js';

export class Innings {
  constructor(batId, bowlId, overs, target = null) {
    this.bat = team(batId); this.bowl = team(bowlId);
    this.overs = overs; this.maxBalls = overs * 6; this.maxWkts = WICKETS[overs]; this.target = target;
    this.runs = 0; this.wkts = 0; this.balls = 0; this.extras = 0; this.thisOver = []; this.freeHit = false;
    this.batters = this.bat.names.map(n => ({ name: n, r: 0, b: 0, f: 0, s: 0, out: null, in: false }));
    this.striker = 0; this.nonStriker = 1; this.next = 2;
    this.batters[0].in = this.batters[1].in = true;
    // five bowlers: three quicks, two spinners
    this.bowlers = [10, 9, 6, 8, 7].map((n, i) => ({ name: this.bowl.names[n], kind: i % 2 ? 'spin' : 'pace', b: 0, r: 0, w: 0 }));
    this.bowler = 0; this.shots = []; this.fours = 0; this.sixes = 0;
  }
  get st() { return this.batters[this.striker]; }
  get ns() { return this.batters[this.nonStriker]; }
  get bw() { return this.bowlers[this.bowler]; }
  get oversText() { return `${Math.floor(this.balls / 6)}.${this.balls % 6}`; }
  get over() { return this.wkts >= this.maxWkts || this.balls >= this.maxBalls || (this.target !== null && this.runs >= this.target); }
  get need() { return this.target === null ? null : Math.max(0, this.target - this.runs); }
  get left() { return this.maxBalls - this.balls; }
  swap() { [this.striker, this.nonStriker] = [this.nonStriker, this.striker]; }
  // r: {runs, boundary, out, who, by, wide, noball}
  record(r) {
    const s = this.st, b = this.bw, extra = (r.wide || r.noball) ? 1 : 0;
    const legal = !extra;
    this.runs += r.runs + extra; this.extras += extra; b.r += r.runs + extra;
    if (!r.wide) { s.b++; s.r += r.runs; if (r.boundary === 4) { s.f++; this.fours++; } if (r.boundary === 6) { s.s++; this.sixes++; } }
    if (legal) { this.balls++; b.b++; }
    this.freeHit = !!r.noball || (this.freeHit && !legal);
    let tag = r.out ? 'W' : r.wide ? (r.runs ? `${r.runs}wd` : 'wd') : r.noball ? (r.runs ? `${r.runs}nb` : 'nb') : String(r.runs);
    this.thisOver.push(tag);
    if (!r.boundary && r.runs % 2) this.swap();
    if (r.out) {
      this.wkts++;
      // record() may have swapped ends above, so resolve who is out from the original striker
      const original = this.batters.indexOf(s);
      const idx = r.who === 'nonStriker' ? (this.striker === original ? this.nonStriker : this.striker) : original;
      const o = this.batters[idx];
      if (r.out !== 'runout') b.w++;
      o.out = { caught: `c ${r.byName || 'fielder'} b ${b.name}`, bowled: `b ${b.name}`, lbw: `lbw b ${b.name}`, runout: 'run out' }[r.out];
      r.outName = o.name; r.outScore = `${o.r} (${o.b})`;
      if (this.wkts < this.maxWkts && this.next < 11) {
        const n = this.next++; this.batters[n].in = true;
        if (this.striker === idx) this.striker = n; else this.nonStriker = n;
      }
    }
    r.overEnd = legal && this.balls % 6 === 0 && !this.over;
    if (r.overEnd) this.swap();
  }
  newOver() { this.thisOver = []; this.bowler = (this.bowler + 1) % 5; }
}

export function resultText(a, b) { // a batted first
  if (b.runs > a.runs) return { win: b.bat, text: `${b.bat.name} won by ${b.maxWkts - b.wkts} wicket${b.maxWkts - b.wkts === 1 ? '' : 's'}` };
  if (b.runs < a.runs) return { win: a.bat, text: `${a.bat.name} won by ${a.runs - b.runs} run${a.runs - b.runs === 1 ? '' : 's'}` };
  return { win: null, text: 'Match tied' };
}
