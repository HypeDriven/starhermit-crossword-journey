// First-time phone player: solves the tutorial puzzle by touch.
import { open } from './lib.mjs';
const g = await open({ persona: 'phone', phone: true });
const keys = {};
for (const [s, xs, y] of [['QWERTYUIOP', [28,65,102,139,177,213,251,288,324,361], 613], ['ASDFGHJKL', [47,84,122,158,195,232,269,306,343], 657], ['ZXCVBNM', [55,92,130,166,204,240,277], 701]]) [...s].forEach((c, i) => keys[c] = [xs[i], y]);
const body = () => g.page.evaluate(() => document.body.innerText);
const log = async (l) => console.log(l, JSON.stringify((await body()).slice(0, 500)));
const type = async (t) => { for (const c of t) await g.tap(...keys[c]); await g.wait(12000); };
const btn = async (name, x, y) => { await g.tap(x, y); await g.wait(8000); await g.shot(name); await log(name); };
const cx = [79, 137, 195, 253, 311], cy = [157, 215, 273, 331, 389];
const t0 = Date.now();
const stamp = (m) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
const label = async () => ((await body()).match(/^(\d) (Across|Down) —/m) || []).slice(1, 3).join(' ');
const P = {
  learn: { '1 Across': ['COW', 0, 2, 0], '4 Across': ['TRAIL', 2, 0, 0], '5 Across': ['RAT', 4, 0, 0], '3 Down': ['STAR', 1, 0, 1], '1 Down': ['COAST', 0, 2, 1], '2 Down': ['WOLF', 0, 4, 1] },
  j1: { '1 Across': ['CAT', 0, 2, 0], '4 Across': ['ACORN', 2, 0, 0], '5 Across': ['PEN', 4, 0, 0], '3 Down': ['LAMP', 1, 0, 1], '1 Down': ['CROWN', 0, 2, 1], '2 Down': ['TENT', 0, 4, 1] },
  j2: { '1 Across': ['CAFE', 0, 0, 0], '2 Across': ['ARCH', 1, 0, 0], '4 Across': ['ROSE', 3, 1, 0], '5 Across': ['CREW', 4, 1, 0], '1 Down': ['CAT', 0, 0, 1], '3 Down': ['DEW', 2, 4, 1] },
};
const cellsOf = ([w, r, c, down]) => [...w].map((ch, k) => ({ ch, r: r + (down ? k : 0), c: c + (down ? 0 : k) }));
async function solve(name, { lesson = false, mistake = false } = {}) {
  const filled = new Set(), sol = P[name], id = (x) => `${x.r},${x.c}`;
  let checked = false, revealed = false, words = 0;
  for (let i = 0; i < 12; i++) {
    let l = await label();
    let rest = sol[l] ? cellsOf(sol[l]).filter((x) => !filled.has(id(x))) : [];
    if (!rest.length) {
      const other = Object.values(sol).flatMap(cellsOf).find((x) => !filled.has(id(x)));
      if (!other) break;
      stamp(`cursor on finished/unknown "${l}", tapping a free square`);
      await g.tap(cx[other.c], cy[other.r]); await g.wait(4000);
      l = await label(); rest = sol[l] ? cellsOf(sol[l]).filter((x) => !filled.has(id(x))) : [];
      if (!rest.length) { await g.tap(cx[other.c], cy[other.r]); await g.wait(4000); continue; }
    }
    if (lesson && words >= 2 && !checked) { await btn(`${name}-check`, 146, 749); checked = true; }
    if (lesson && checked && !revealed) { await btn(`${name}-reveal`, 240, 749); revealed = true; filled.add(id(rest[0])); continue; }
    let text = rest.map((x) => x.ch).join('');
    stamp(`solve ${l} ${text}`);
    if (mistake && i === 0) {
      await type(text.slice(0, -1) + 'A'); await g.shot(`${name}-wrong`); await log('wrong');
      await btn(`${name}-wrong-checked`, 146, 749);
      await type(text.slice(-1)); await g.shot(`${name}-fixed`); await log('fixed');
    } else await type(text);
    rest.forEach((x) => filled.add(id(x))); words++;
    await log(`after ${l}`);
    if (words === 1 || words === 3) await g.shot(`${name}-w${words}`);
  }
  await g.wait(15000); await g.shot(`${name}-results`); await log(`${name} results`); stamp(`${name} done`);
}
const next = async (name) => { await g.tap(195, 741); await g.wait(25000); await g.shot(name); await log(name); };
await g.shot('title'); await log('title');
await g.tap(125, 403); await g.wait(25000); await g.shot('start'); await log('start');
await solve('learn', { lesson: true });
await next('j1');
await solve('j1');
await next('j2');
await solve('j2', { mistake: true });
await next('j3');
await g.close();
