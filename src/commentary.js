// Spoken commentary through the browser's own speech voices: one voice calls the play, a second adds the analysis.
const recent = []; // lines used lately, so the same one does not come straight back
const pick = a => { const fresh = a.filter(x => !recent.includes(x)), l = fresh.length ? fresh : a, x = l[Math.floor(Math.random() * l.length)]; recent.push(x); if (recent.length > 40) recent.shift(); return x; };
const cap = s => s.replace(/^./, c => c.toUpperCase());
export const region = a => { const d = a * 180 / Math.PI, m = Math.abs(d); return m < 9 ? 'straight down the ground' : d > 0 ? (d < 32 ? 'past mid-off' : d < 68 ? 'through the covers' : d < 105 ? 'square on the off side' : 'down to third man') : (m < 32 ? 'past mid-on' : m < 72 ? 'through midwicket' : m < 110 ? 'behind square leg' : 'fine down the leg side'); };

// What a commentator would call it. aim: radians, + = off side; y: height of the ball at the bat
export function shotName({ kind, aim, loft, y = 0.6 }) {
  const a = aim * 180 / Math.PI;
  if (kind === 'defend') return aim < -0.3 ? 'leg-side block' : 'forward defence';
  if (kind === 'sweep') return loft ? 'slog sweep' : a < -110 ? 'paddle sweep' : 'sweep';
  if (kind === 'pull') return y > 1.2 ? 'hook shot' : 'pull shot';
  if (kind === 'late') return loft ? 'ramp shot' : 'late cut';
  if (kind === 'cut') return loft ? 'upper cut' : 'square cut';
  if (kind === 'flick') return a < -100 ? 'leg glance' : loft ? 'pick-up shot' : 'flick';
  if (kind === 'slog' && a < -28) return 'slog over midwicket';
  const w = a > 24 ? 'cover drive' : a > 9 ? 'off drive' : a < -9 ? 'on drive' : 'straight drive';
  return loft ? `lofted ${w}` : w;
}
export const lengthName = z => (z > 7 ? 'yorker' : z > 4.6 ? 'full ball' : z > 1.6 ? 'good length ball' : 'short ball');
const an = s => `${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${s}`;
const TIME = { perfect: ['perfectly timed', 'right out of the middle'], good: ['nicely timed', 'good contact'], early: ['a little early on it', 'through the shot too soon'], late: ['a little late on it', 'rushed for time'] };

export function call(k, x) {
  const s = x.shot || 'shot', w = x.where, t = pick(TIME[x.grade] || TIME.good), edge = x.edge;
  if (edge && (k === 'four' || k === 'run')) return pick([`Off the edge! It runs away ${w}${k === 'four' ? ' for four' : ''}.`, `Thick edge, ${w}. ${x.bat} will take ${k === 'four' ? 'four' : 'that'}.`]);
  return cap(pick({
    six: [`That is massive! A ${s} from ${x.bat}, ${w}, and it is six!`, `Up, up and away! ${an(s)}, ${t}, all the way for six!`, `${x.bat} goes big! Over the rope ${w}! Six runs!`, `Into the crowd! ${x.bat} got every bit of that ${s}!`, `Oh, that is out of here! What ${an(s)}!`],
    four: [`Shot! ${an(s)} from ${x.bat}, ${w}, and that is four!`, `${t}! The ${s} races away ${w}. Four runs.`, `Glorious ${s}! No need to run for those.`, `${x.bat} finds the gap ${w}. The fielders can only watch. Four!`, `That is a beautiful ${s}, and it beats everyone to the rope!`],
    bowled: [`Bowled! ${x.bowl} knocks over the stumps, and ${x.bat} has to go!`, `Through the gate! ${x.bat} is bowled for ${x.score}!`, `Timber! What ${an(x.ball)} from ${x.bowl}!`, `Clean bowled! The ${x.ball} was too good for ${x.bat}!`],
    lbw: [`Huge appeal... and up goes the finger! ${x.bat} is out, leg before wicket!`, `That looks plumb! And it is given! ${x.bowl} gets the breakthrough!`, `Trapped in front by the ${x.ball}! ${x.bat} is gone for ${x.score}!`],
    caught: edge ? [`Edged, and taken! ${x.by} holds on, and ${x.bat} is gone for ${x.score}!`, `Got the edge! ${x.by} takes the catch. ${x.bowl} is delighted!`] : [`In the air... and taken! ${x.by} holds on, and ${x.bat} is gone for ${x.score}!`, `Caught! The ${s} goes straight to ${x.by}. ${x.bowl} has the wicket!`, `${x.bat} went for the ${s}, and has picked out ${x.by}!`],
    runout: ['Direct hit! Short of the crease! That is run out!', `Oh, there was never a run there! ${x.bat} is run out!`, 'Brilliant fielding! The bails are off, and the batter is miles short!'],
    dot: x.kind === 'defend' ? ['Solid defence.', `Watchfully played by ${x.bat}.`, `Good ${x.ball} from ${x.bowl}. Well kept out.`, 'Right behind the line. No run.'] : [`${an(s)}, but straight to the fielder.`, 'Good fielding. No run.', `Another dot ball. ${x.bowl} is keeping it tight.`, `${t}, but no gap there.`],
    miss: x.left ? [`Left alone. Through to the keeper.`, `${x.bat} lets that one go.`] : ['Beaten! That went past the outside edge.', ['early', 'late'].includes(x.grade) ? `Swing and a miss! ${x.bat} was too ${x.grade} on that.` : 'Swing and a miss!', `Lovely ${x.ball} from ${x.bowl}. No contact.`],
    run: x.runs === 1 ? [`${s}, ${w}, for a single.`, `${x.bat} works it ${w}. One run.`, `Just the one, ${w}.`, 'Good call, quick single.'] : [`${s} ${w}, and they come back for ${x.runs}.`, `Good running between the wickets. ${x.runs} runs.`, `${t}, ${w}. They get ${x.runs}.`],
    wide: ['That is a wide. An extra run.', 'Too far from the batter. Wide ball.', `${x.bowl} strays, and the umpire calls it wide.`], noball: ['No ball! Overstepped, and a free hit is coming.'], drop: ['Oh, that has been put down! Dropped!', 'Chance... no! It is on the ground!'],
  }[k]));
}
// The second voice, over the replay
export function analysis(k, x) {
  const s = x.shot || 'shot', t = { perfect: 'The timing was perfect.', good: 'Good, clean contact.', early: 'Through the shot early.', late: 'Late on it.' }[x.grade] || '';
  return pick({
    six: [`Watch the hands go right through the ball. ${t}`, `Clears the front leg, and swings freely. That is ${an(s)} to remember.`, `${an(x.ball)}, and ${x.bat} was waiting for it. ${t}`],
    four: [`Look at the balance. Head still, and full face of the bat. ${t}`, `${cap(an(x.ball))}, and that is exactly how to play the ${s}.`, `The gap was there, and ${x.bat} found it. ${t}`],
    bowled: [`${an(x.ball)} at ${x.kmh}. It just beats the bat and hits the stumps.`, 'Look at the gap between bat and pad. That is all a good bowler needs.'],
    lbw: ['Hits the pad right in front. No bat on that at all.', 'It was going on to hit the stumps. The umpire got that right.'],
    caught: [`${x.edge ? 'You can see the thin edge there.' : t} And safe hands from ${x.by}.`, 'Watch the eyes. They never leave the ball. Super catch.'],
    runout: ['Look where the bat is when the bails come off. Well short.', 'The throw is so quick. No chance of getting back.'],
  }[k] || ['']);
}
export const runIn = x => pick([`${x.bowl} to ${x.bat}.`, `In comes ${x.bowl}.`, x.kind === 'spin' ? `${x.bowl}, a few steps, and bowls.` : `${x.bowl}, steaming in.`, `${x.bat}, ready and waiting.`]);

export class Commentator {
  constructor() {
    this.on = true; this.s = window.speechSynthesis; if (!this.s) return;
    const f = () => {
      const v = this.s.getVoices().filter(q => /^en/i.test(q.lang)), local = v.filter(q => /en[-_](GB|IN|AU|ZA|NZ)/i.test(q.lang)), best = l => l.find(q => /natural|neural|premium|enhanced|siri/i.test(q.name));
      this.v = best(local) || v.find(q => /Daniel|Rishi|Google UK English Male|Ryan/i.test(q.name)) || best(v) || local[0] || v[0];
      const o = [...local, ...v].filter(q => q !== this.v); this.v2 = best(o) || o.find(q => /Rishi|Karen|Oliver|Google UK English/i.test(q.name)) || o[0] || this.v;
    };
    f(); this.s.addEventListener?.('voiceschanged', f);
  }
  get busy() { return !!this.s && (this.s.speaking || this.s.pending); }
  // hype: 0 calm .. 1 shouting; cut: stop what is being said; second: use the other voice
  say(text, hype = 0, cut = true, second = false) {
    if (!this.s || !this.on || !text) return; if (cut) this.s.cancel();
    const u = this.u = new SpeechSynthesisUtterance(text), v = second ? this.v2 : this.v; if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = (second ? 1.0 : 1.05) + hype * 0.14; u.pitch = (second ? 0.94 : 1) + hype * 0.2; u.volume = 1; this.s.speak(u);
  }
  stop() { this.s?.cancel(); }
}
