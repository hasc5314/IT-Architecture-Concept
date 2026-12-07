// Plays the whole campaign headless with three strategies and prints the average score.
// Usage: node tools/game/smoke.js
const path = require('path');
global.window = {};
require(path.join(__dirname, '../../docs/game/data.js'));
const M = require(path.join(__dirname, '../../docs/game/model.js'));
function run(pick, manage) {
  const st = M.newGame(window.GAME_DATA);
  while (!st.done) {
    const { cards } = M.cardsForQuarter(st);
    for (const c of cards) { if (c.onShow) c.onShow(st); M.choose(st, c, pick(c.options).id); }
    const lr = st.lastReport;
    if (manage && lr) {
      for (const [k, t] of Object.entries(lr.teams)) if (t.load > 1) st.teams[k].staff = Math.ceil(st.teams[k].staff * Math.min(1.25, t.load));
      for (const s of st.sites) if (lr.sites[s.code].load > 1) s.staff += 1;
      st.levers.discovery = 1;
    }
    M.step(st);
  }
  return Math.round(st.history.reduce((a, h) => a + h.score, 0) / st.history.length);
}
const res = { activeManaged: run((o) => o[0], true), firstOptionOnly: run((o) => o[0], false), alwaysPostpone: run((o) => o[o.length - 1], false) };
console.log(res);
if (!(res.activeManaged > res.alwaysPostpone)) { console.error('balance check failed'); process.exit(1); }
