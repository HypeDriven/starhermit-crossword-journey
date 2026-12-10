// Competitive desktop persona: Journey page 1 via clue-rail clicks.
import { open } from './lib.mjs';
const g = await open({ persona: 'desktop' });
const body = () => g.page.evaluate(() => document.body.innerText);
const log = async (l) => console.log(l, JSON.stringify((await body()).slice(0, 900)));
await g.shot('title'); await log('title');
await g.click(720, 623); await g.wait(30000); await g.shot('map'); await log('map');
await g.click(715, 236); await g.wait(60000); await g.shot('puzzle'); await log('puzzle');
const A = [[150,348,'CAT'],[150,396,'ACORN'],[150,445,'PEN'],[150,512,'CROWN'],[150,560,'TENT'],[150,608,'LAMP']];
for (const [x, y, w] of A) { await g.click(x, y); await g.wait(4000); await g.type(w); await g.wait(4000); await g.shot(`w-${w}`); await log(w); }
await g.wait(30000); await g.shot('results'); await log('results');
await g.wait(20000); await g.shot('results-later');
await g.close();
