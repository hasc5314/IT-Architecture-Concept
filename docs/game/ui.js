/* IT Estate Simulator: user interface (canvas stage, layer panel, levers, modals). */
(function () {
  'use strict';
  const M = window.SimModel, DATA = window.GAME_DATA;
  const SAVE = 'it-estate-sim-v1';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const pct = (n) => Math.round(n * 100) + ' %';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const COL = { std: '#3fcf7f', old: '#6c9cff', eol: '#ff6b5e', shadow: '#b77cff', age: '#ffb547', floor: '#18253f', wall: '#2a3a5c', text: '#cfd8ea' };
  const TEAMCOL = { SD: '#7ea2ff', WPS: '#3fcf7f', SRV: '#ffb547', NET: '#4fd1e0', OT: '#e08a4f', SEC: '#ff6b5e', AMP: '#c3a6ff', ARC: '#f0f0f0' };

  let st = null, queue = { cards: [], news: [] }, tab = 'levers';
  const view = { mode: 'world', site: null, sel: null, zoom: 1, ox: 0, oy: 0 };
  const anim = { playing: false, t0: 0, dur: 0, rep: null, particles: [], pulses: [], people: [], layoutKey: '', zones: [], blink: [] };

  // ---------- persistence ----------
  function save() { try { localStorage.setItem(SAVE, JSON.stringify(st)); } catch (e) { /* private mode */ } }
  function load() { try { const s = JSON.parse(localStorage.getItem(SAVE)); if (s && s.version === 1 && s.sites) return s; } catch (e) { /* ignore */ } return null; }

  // ---------- quarter flow ----------
  function startQuarter() {
    queue = M.cardsForQuarter(st);
    queue.cards.forEach((c) => { if (c.onShow) c.onShow(st); });
    queue.news.forEach((n, i) => setTimeout(() => ticker(n.ev.title + (n.note ? ' · ' + n.note : ''), n.ev.cat === 'SEC' || n.ev.cat === 'OUT' ? 'bad' : ''), 400 + i * 900));
    renderAll();
    if (queue.cards.length) setTimeout(showNextCard, 300);
  }

  function showNextCard() {
    const c = queue.cards[0];
    if (!c) { closeModal(); renderAll(); return; }
    const ev = c.ev;
    modal(`<div><span class="cat ${ev.cat}">${catName(ev.cat)}</span><span class="muted small">${esc(ev.date)} · decision ${st.adrs.filter((a) => a.q === st.q).length + 1} of ${st.adrs.filter((a) => a.q === st.q).length + queue.cards.length} this quarter</span></div>
      <h2>${esc(ev.title)}</h2><p>${esc(ev.desc)}</p>
      <div class="ctx">${c.ctx.map((l) => `<p>${esc(l)}</p>`).join('')}${ev.effect ? `<p class="muted small">What happened in reality: ${esc(ev.effect)}</p>` : ''}</div>
      ${ev.adr ? `<p class="small muted">Your choice is logged as an architecture decision record: <b>${esc(ev.adr.replace(/^ADR:\s*/, ''))}</b></p>` : ''}
      <div class="opts">${c.options.map((o) => `<button class="opt" data-o="${o.id}"><b>${esc(o.label)}</b><span>${esc(o.detail)}</span></button>`).join('')}</div>
      ${ev.source ? `<p class="small" style="margin-top:12px"><a href="${esc(ev.source)}" target="_blank" rel="noopener">Source</a></p>` : ''}`);
    $('modal-card').querySelectorAll('.opt').forEach((b) => b.onclick = () => {
      M.choose(st, c, b.dataset.o);
      queue.cards.shift();
      ticker('Decided: ' + c.options.find((o) => o.id === b.dataset.o).label, 'ok');
      save(); renderAll();
      if (queue.cards.length) showNextCard(); else closeModal();
    });
  }

  function play() {
    if (anim.playing || st.done) return;
    if (queue.cards.length) { showNextCard(); return; }
    const before = st.history[st.history.length - 1];
    const rep = M.step(st);
    save();
    const dur = +$('speed').value * 1000;
    anim.rep = rep; anim.before = before;
    if (!dur) { endPlayback(); return; }
    anim.playing = true; anim.t0 = performance.now(); anim.dur = dur;
    $('btn-play').disabled = true;
    rep.major.forEach((m, i) => setTimeout(() => { anim.pulses.push({ site: m.site, t0: performance.now(), dur: 3500 }); ticker('Major incident at ' + m.site + ': ' + m.why + ' (' + Math.round(m.hours) + ' h)', 'bad'); }, (i + 0.5) / (rep.major.length + 1) * dur * 0.9));
  }

  function endPlayback() {
    anim.playing = false; $('btn-play').disabled = false;
    renderAll();
    showReport(anim.rep, anim.before);
  }

  // ---------- modals ----------
  function modal(html) { $('modal-card').innerHTML = html; $('modal').classList.add('on'); }
  function closeModal() { $('modal').classList.remove('on'); }
  const catName = (c) => ({ EOL: 'End of life', SEC: 'Security', REG: 'Regulation', VEN: 'Vendor', REL: 'Release', SUP: 'Supply chain', GEO: 'World event', OUT: 'Outage', BIZ: 'Business' }[c] || c);

  function showReport(rep, before) {
    const k = rep.kpi, b = before || k;
    const row = (l, v, d, good) => `<tr><td>${l}</td><td class="num"><b>${v}</b></td><td class="num ${d === 0 ? '' : (d > 0) === good ? 'd up' : 'd down'}">${d === 0 ? '' : (d > 0 ? '+' : '') + d}</td></tr>`;
    const c = rep.cost;
    const lesson = lessonFor(rep);
    modal(`<h2>${M.qLabel(rep.q)}: quarterly report</h2>
      <div class="cols" style="gap:18px;margin-top:10px">
        <div><table class="rep">
          ${row('Score', k.score, k.score - b.score, true)}
          ${row('User satisfaction', k.sat, k.sat - b.sat, true)}
          ${row('Availability %', k.avail.toFixed(2), Math.round((k.avail - b.avail) * 100) / 100, true)}
          ${row('Risk', k.risk, k.risk - b.risk, false)}
          ${row('Unsupported (EoL) %', k.eol, Math.round((k.eol - b.eol) * 10) / 10, false)}
          ${row('Shadow IT devices', fmt(k.shadow), k.shadow - b.shadow, false)}
          ${row('CMDB accuracy %', k.cmdb, k.cmdb - b.cmdb, true)}
          ${row('Major incidents', k.major, k.major - b.major, false)}
        </table></div>
        <div><table class="rep">
          <tr><td>Staff</td><td class="num">${M.fmtEur(c.staff)}</td></tr>
          <tr><td>Run and licences</td><td class="num">${M.fmtEur(c.run)}</td></tr>
          <tr><td>Hardware refresh</td><td class="num">${M.fmtEur(c.capex)}</td></tr>
          <tr><td>Projects and one-offs</td><td class="num">${M.fmtEur(c.proj + c.oneOff + c.ext)}</td></tr>
          <tr><td>Discovery and training</td><td class="num">${M.fmtEur(c.disc + c.training)}</td></tr>
          <tr><td><b>Total</b> (budget ${M.fmtEur(c.budget)})</td><td class="num"><b class="${c.total > c.budget * 1.05 ? 'bad' : ''}">${M.fmtEur(c.total)}</b></td></tr>
        </table>
        <p class="small muted">${fmt(k.inc)} incidents, ${fmt(k.req)} requests, ${fmt(k.chg)} changes this quarter.</p></div>
      </div>
      <h3>What happened and why</h3>
      <ul class="drivers">${rep.drivers.slice(0, 5).map((d) => `<li>${esc(d.text)}</li>`).join('') || '<li>A quiet quarter. Everything ran within capacity.</li>'}</ul>
      ${rep.yearEnd ? `<div class="ctx"><b>Year end ${M.START_YEAR + Math.floor(rep.q / 4)}:</b> spent ${M.fmtEur(rep.yearEnd.spent)} of ${M.fmtEur(rep.yearEnd.budget)}. ${rep.yearEnd.over > 0.05 * rep.yearEnd.budget ? 'Overspent. Finance trims next year\'s budget.' : 'Within budget.'} Next year: ${M.fmtEur(st.budgetYear)}.</div>` : ''}
      ${lesson ? `<div class="lesson"><b>Why this matters:</b> ${esc(lesson)}</div>` : ''}
      <div class="actions"><button id="btn-cont">${st.done ? 'See final result' : 'Continue to ' + M.qLabel(st.q)}</button></div>`);
    $('btn-cont').onclick = () => { closeModal(); if (st.done) showEnd(); else startQuarter(); };
  }

  function lessonFor(rep) {
    const t = rep.drivers.map((d) => d.text).join(' ');
    if (/Ransomware|exploited/.test(t)) return 'Security incidents hit hardest where systems are unsupported and nobody knows exactly what runs where. Lifecycle management and an accurate CMDB are not paperwork, they decide how long recovery takes.';
    if (/changes failed/.test(t)) return 'Change enablement exists to catch the changes that break things. Too light and outages pile up, too strict and people route around it with shadow IT.';
    if (/shadow IT/.test(t)) return 'When requests take weeks, people help themselves. Unmanaged devices are invisible to patching and inventory. Site IT owns them, but the cause is often central lead time.';
    if (/Overloaded|overloaded/.test(t)) return 'Run work always wins over change work. An overloaded team keeps the lights on but stops modernising, and the backlog of old systems grows quietly.';
    if (/unsupported/.test(t)) return 'End of life is known years in advance. Without a funded migration and a current standard, the estate drifts into risk one quarter at a time.';
    if (/CMDB/.test(t)) return 'An inaccurate CMDB turns every impact analysis into a guess. Discovery and asset management pay off when the next crisis arrives.';
    return '';
  }

  function showEnd() {
    const h = st.history, avg = Math.round(h.reduce((a, x) => a + x.score, 0) / h.length);
    const grade = avg >= 80 ? 'Excellent' : avg >= 70 ? 'Solid' : avg >= 55 ? 'Bumpy' : 'Crisis mode';
    const last = h[h.length - 1];
    modal(`<h2>End of 2026: ${grade}</h2>
      <p>Average score over ${h.length} quarters: <b>${avg}</b>. Final state: satisfaction ${last.sat}, risk ${last.risk}, ${last.eol} % unsupported, ${fmt(last.shadow)} shadow IT devices, CMDB ${last.cmdb} %.</p>
      <p>You took ${st.adrs.length} architecture decisions. Export them as Markdown and compare with what really happened in your company.</p>
      <p class="muted small">The continuation from 2027 to 2036 with the strategy scenarios is planned.</p>
      <div class="actions"><button id="btn-exp">Export ADR log</button><button class="ghost" id="btn-again">New game</button><button class="ghost" id="btn-close">Close</button></div>`);
    $('btn-exp').onclick = exportAdrs; $('btn-again').onclick = newGame; $('btn-close').onclick = closeModal;
  }

  function showHelp(first) {
    modal(`<h2>IT Estate Simulator</h2>
      <p>You are the <b>CIO of Example AG</b>: 30 sites worldwide, offices, plants, R&amp;D centres and datacenters, about ${fmt(st.sites.reduce((a, s) => a + M.devicesAt(s), 0))} managed CIs. You play from 2010 to the end of 2026, one quarter per round.</p>
      <h3>Each round</h3>
      <ol><li><b>Decide.</b> Real events from 2010 to 2026 arrive as decision cards: end of life dates, security waves, vendor deals, regulation, supply shocks. Every choice is logged as an ADR.</li>
      <li><b>Set the levers.</b> Staff per team, refresh cycles, standard building blocks and migrations, change control, patch rollout, central or local governance, discovery, process training.</li>
      <li><b>Play the quarter.</b> Watch tickets flow between sites and the central teams. Click a site to zoom into its floor: green is on standard, blue older but supported, red unsupported, purple shadow IT, amber dots mean old hardware.</li>
      <li><b>Read the report.</b> It explains what happened and why.</li></ol>
      <h3>Who does what</h3>
      <p><b>Central management</b> (you) sets budget, standards and rules. <b>Central departments</b> (service desk, workplace, server, network, OT, security, asset &amp; procurement, architecture) run the technology services. <b>Site IT teams</b> fix things on site and are accountable for non-compliant devices at their site. Service owners own compliance drift from the standard.</p>
      <h3>Layers</h3>
      <p>The panel on the right follows the concept: business capability, business service, business application, technology service (ABB with its SBB versions), rule-based CI collection (service × site), CI and asset. Click a technology service to highlight it on the floor.</p>
      <div class="actions"><button id="btn-go">${first ? 'Start in 2010' : 'Back to the game'}</button></div>`);
    $('btn-go').onclick = () => { closeModal(); if (first) startQuarter(); };
  }

  function newGame() {
    if (st && st.q > 0 && !st.done && !confirmInline()) return;
    st = M.newGame(DATA, (Date.now() % 1e6) + 1);
    view.mode = 'world'; view.site = null; view.sel = null;
    save(); renderAll(); showHelp(true);
  }
  let confirmArmed = 0;
  function confirmInline() { if (Date.now() - confirmArmed < 4000) return true; confirmArmed = Date.now(); ticker('Click "New game" again within 4 seconds to discard the current game.', 'bad'); return false; }

  function exportAdrs() {
    const md = ['# Architecture decision log', '', 'IT Estate Simulator, played ' + new Date().toISOString().slice(0, 10), ''].concat(st.adrs.map((a, i) => [
      '## ADR-' + String(i + 1).padStart(3, '0') + ': ' + a.title.replace(/^ADR:\s*/, ''), '', '- Date: ' + M.qLabel(a.q), '- Trigger: ' + a.id, '', '**Context.** ' + a.context, '', '**Decision.** ' + a.decision, '', '**Consequences.** ' + a.consequence, '', '**Alternatives considered.** ' + a.alternatives.join('; '), ''].join('\n')));
    const text = md.join('\n');
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' })); a.download = 'adr-log.md'; a.click(); } catch (e) { /* sandboxed viewer */ }
    modal(`<h2>ADR log</h2><p class="small muted">If the download did not start, copy the Markdown below.</p><textarea id="adr-md" rows="16" style="font-family:monospace;font-size:12px">${esc(text)}</textarea><div class="actions"><button id="btn-copy">Copy</button><button class="ghost" id="btn-close2">Close</button></div>`);
    $('btn-copy').onclick = () => { const t = $('adr-md'); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(() => { $('btn-copy').textContent = 'Copied'; }, () => { document.execCommand('copy'); $('btn-copy').textContent = 'Copied'; }); };
    $('btn-close2').onclick = () => { closeModal(); if (st.done) showEnd(); };
  }

  function ticker(text, cls) {
    const d = document.createElement('div'); d.textContent = text; if (cls) d.className = cls;
    const t = $('ticker'); t.appendChild(d); while (t.children.length > 4) t.removeChild(t.firstChild);
    setTimeout(() => d.remove(), 6200);
  }

  // ---------- HUD ----------
  function renderHud() {
    $('hud-date').textContent = M.qLabel(Math.min(st.q, M.LAST_Q));
    const h = st.history, k = h[h.length - 1], p = h[h.length - 2];
    const tile = (l, v, d, cls, tip) => `<div class="kpi ${cls}" title="${esc(tip)}"><div class="l">${l}</div><div class="v">${v}${d || ''}</div></div>`;
    const dl = (a, b, good, dec) => { if (b == null) return ''; const x = Math.round((a - b) * (dec || 1)) / (dec || 1); if (!x) return ''; return `<span class="d ${(x > 0) === good ? 'up' : 'down'}">${x > 0 ? '+' : ''}${x}</span>`; };
    if (!k) {
      $('kpis').innerHTML = tile('Budget ' + (M.START_YEAR + Math.floor(st.q / 4)), M.fmtEur(st.budgetYear), '', '', 'Annual IT budget') + tile('Score', '–', '', '', 'Played quarters show a score') + '<span class="muted small" style="align-self:center">Make your decisions, set the levers and play the first quarter.</span>';
      return;
    }
    const spend = k.cost / k.budget;
    $('kpis').innerHTML = [
      tile('Spend vs budget', pct(spend), '', spend > 1.08 ? 'bad' : spend > 1 ? 'warn' : 'ok', 'Last quarter: ' + M.fmtEur(k.cost) + ' of ' + M.fmtEur(k.budget) + '. Annual budget ' + M.fmtEur(st.budgetYear)),
      tile('Satisfaction', k.sat, dl(k.sat, p && p.sat, true), k.sat >= 70 ? 'ok' : k.sat >= 50 ? 'warn' : 'bad', 'User satisfaction 0 to 100: resolution time, request lead time, availability, device age'),
      tile('Availability', k.avail.toFixed(2) + ' %', '', k.avail >= 99.8 ? 'ok' : k.avail >= 99.3 ? 'warn' : 'bad', 'Weighted by users affected by major incidents'),
      tile('Risk', k.risk, dl(k.risk, p && p.risk, false), k.risk <= 30 ? 'ok' : k.risk <= 55 ? 'warn' : 'bad', 'Unsupported versions, open vulnerabilities, shadow IT, CMDB gaps, compliance debt'),
      tile('Unsupported', k.eol + ' %', '', k.eol <= 5 ? 'ok' : k.eol <= 15 ? 'warn' : 'bad', 'Share of the estate on end-of-life versions (servers and network weighted x3)'),
      tile('Shadow IT', fmt(k.shadow), dl(k.shadow, p && p.shadow, false), k.shadow / k.devices < 0.02 ? 'ok' : k.shadow / k.devices < 0.05 ? 'warn' : 'bad', 'Unmanaged devices at the sites. Site IT is accountable'),
      tile('CMDB accuracy', k.cmdb + ' %', '', k.cmdb >= 80 ? 'ok' : k.cmdb >= 60 ? 'warn' : 'bad', 'How well the CMDB matches reality. Drives impact analysis and patch coverage'),
      tile('Score', k.score, dl(k.score, p && p.score, true), k.score >= 75 ? 'ok' : k.score >= 55 ? 'warn' : 'bad', 'Satisfaction, risk, availability and budget combined'),
    ].join('');
    $('btn-play').textContent = st.done ? 'Game over' : queue.cards.length ? 'Decide (' + queue.cards.length + ') first' : 'Play ' + M.qLabel(st.q) + ' ▶';
  }

  // ---------- layer panel ----------
  function collectionName(site, id) {
    const sfx = { MWC: '-MWC-OFFICE', SHOP: '-SHOP-PROD', RDW: '-RDW-RD' }[id];
    return site.code + (sfx || '-' + M.SVC[id].abb.replace('ABB-', ''));
  }
  function healthChip(h, text) { return `<span class="chip ${h >= 0.75 ? 'ok' : h >= 0.45 ? 'warn' : 'bad'}">${esc(text)}</span>`; }
  function renderLayers() {
    const site = view.site ? st.sites.find((s) => s.code === view.site) : null;
    const L = M.layers(st, site);
    const caps = {}, bsv = {}, apps = {};
    L.forEach((x) => { x.sv.caps.forEach((c) => { caps[c] = Math.min(caps[c] == null ? 1 : caps[c], x.health); }); bsv[x.sv.bsvc] = Math.min(bsv[x.sv.bsvc] == null ? 1 : bsv[x.sv.bsvc], x.health); x.sv.apps.forEach((a) => { apps[a] = Math.min(apps[a] == null ? 1 : apps[a], x.health); }); });
    const chips = (o) => Object.entries(o).map(([k, h]) => healthChip(h, k)).join(' ');
    const sites = site ? [site] : st.sites;
    const shadow = sites.reduce((a, s) => a + s.shadow, 0);
    let phys = 0, virt = 0, sw = 0, hw = 0;
    L.forEach((x) => { if (x.sv.ciClass === 'virtual') virt += x.n; else phys += x.n; sw += x.n; if (!x.sv.virtual) hw += x.n; });
    const ext = Object.entries(st.ext).filter(([, u]) => u > st.q).length;
    const bar = (x) => { const std = st.levers.standard[x.sv.id]; return `<div class="bar">${x.byV.map((c, i) => c > 0.5 ? `<span title="${esc(x.sv.sbb[i].v)}: ${fmt(c)}" style="width:${c / x.n * 100}%;background:${x.sv.sbb[i].eol <= st.q ? COL.eol : i >= std ? COL.std : COL.old}"></span>` : '').join('')}</div>`; };
    const svc = L.map((x) => `<div class="svcrow" data-svc="${x.sv.id}" style="${view.sel === x.sv.id ? 'outline:2px solid #2753c9;border-radius:4px;' : ''}cursor:pointer"><div class="n"><span><b>${esc(x.sv.name)}</b> <span class="muted">${x.sv.abb}</span></span><span>${fmt(x.n)}</span></div>${bar(x)}<div class="muted small">Standard SBB: ${esc(x.sv.sbb[st.levers.standard[x.sv.id]].v)} · drift ${pct(x.nonStd / x.n)} · EoL ${fmt(x.eol)}${st.levers.migrate[x.sv.id] ? ' · migration running' : ''}</div></div>`).join('');
    const coll = site ? L.map((x) => `<span class="chip">${esc(collectionName(site, x.sv.id))} · ${fmt(x.n)}</span>`).join(' ') + (shadow >= 0.5 ? ` <span class="chip bad">${site.code}-CLIENT-NC · ${fmt(shadow)}</span>` : '')
      : `${L.reduce((a, x) => a + x.collections, 0)} collections across ${st.sites.length} sites, named &lt;LOC&gt;-&lt;CODE&gt;. Plus ${fmt(shadow)} non-compliant clients in &lt;LOC&gt;-CLIENT-NC. Click a site to see its collections.`;
    $('layers').innerHTML = `<h3>Layers · ${site ? esc(site.name) : 'whole estate'}</h3>
      <div class="layer"><div class="t"><span>Business capability</span></div><div class="b">${chips(caps)}</div></div>
      <div class="layer"><div class="t"><span>Business service &amp; offering</span></div><div class="b">${chips(bsv)}</div></div>
      <div class="layer"><div class="t"><span>Business application</span></div><div class="b">${chips(apps)}</div></div>
      <div class="layer sel"><div class="t"><span>Technology service (ABB → SBB)</span><span>click to highlight</span></div><div class="b">${svc}</div></div>
      <div class="layer"><div class="t"><span>Rule-based CI collection (service × site)</span></div><div class="b">${coll}</div></div>
      <div class="layer"><div class="t"><span>CI</span></div><div class="b">${fmt(phys)} physical · ${fmt(virt)} virtual · ${fmt(sw)} operating system (software) CIs</div></div>
      <div class="layer"><div class="t"><span>Asset</span></div><div class="b">${fmt(hw)} hardware assets · ${fmt(sw)} OS licences · ${ext} extended support contracts${st.stock > st.q ? ' · stock on hand' : ''}</div></div>
      <p class="muted small">Health colours flow upwards: unsupported versions and drift in a technology service colour the applications, services and capabilities that depend on it.</p>`;
    $('layers').querySelectorAll('[data-svc]').forEach((el) => el.onclick = () => { view.sel = view.sel === el.dataset.svc ? null : el.dataset.svc; renderLayers(); });
  }

  // ---------- tabs ----------
  function seg(key, opts, cur) { return `<div class="seg" data-seg="${key}">${Object.entries(opts).map(([k, o]) => `<button data-v="${k}" class="${k === String(cur) ? 'on' : ''}">${esc(o.label || o)}</button>`).join('')}</div>`; }
  function loadBar(l) { const c = l > 1.05 ? '#b42318' : l > 0.9 ? '#e0a100' : '#1e8a4c'; return `<span class="loadbar"><span style="width:${Math.min(100, l * 80)}%;background:${c}"></span></span> ${pct(l)}`; }

  function renderTab() {
    document.querySelectorAll('#tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    const L = st.levers, el = $('tabbody');
    if (tab === 'levers') {
      const cyc = (key, from, to) => `<select data-lever="${key}">${Array.from({ length: to - from + 1 }, (_, i) => from + i).map((y) => `<option ${L[key] === y ? 'selected' : ''}>${y}</option>`).join('')}</select>`;
      const std = M.SERVICES.map((sv) => { const rel = sv.sbb.map((b, i) => ({ b, i })).filter((x) => x.b.rel <= st.q); return `<div class="row"><span class="grow">${esc(sv.name)}</span><select data-std="${sv.id}">${rel.map((x) => `<option value="${x.i}" ${L.standard[sv.id] === x.i ? 'selected' : ''}>${esc(x.b.v)}${x.b.eol <= st.q ? ' (EoL)' : ''}</option>`).join('')}</select><label class="small"><input type="checkbox" data-mig="${sv.id}" ${L.migrate[sv.id] ? 'checked' : ''} style="width:auto"> migrate</label></div>`; }).join('');
      el.innerHTML = `<div class="grid3">
        <div class="lever"><h4>Refresh cycles (years)</h4>
          <div class="row"><span class="grow">Clients (shop floor +2)</span>${cyc('cycleClient', 3, 8)}</div>
          <div class="row"><span class="grow">Servers and virtualization hosts</span>${cyc('cycleServer', 3, 9)}</div>
          <div class="row"><span class="grow">Network</span>${cyc('cycleNet', 5, 12)}</div>
          <div class="hint">Shorter cycles cost capex but keep hardware young and lift every device to the current standard on replacement.</div></div>
        <div class="lever"><h4>Standards (SBB) and migrations</h4>${std}
          <div class="hint">The standard is what refreshes install and migrations move to. Migrations need team and site IT capacity. Everything not on the standard is compliance drift for the service owner.</div></div>
        <div class="lever"><h4>Change enablement (CAB)</h4>${seg('cab', M.CAB, L.cab)}
          <div class="hint">Light: fast, more failed changes. Strict: few failures, long lead times, people work around you.</div>
          <h4 style="margin-top:12px">Patch and update rollout</h4>${seg('patch', M.PATCH, L.patch)}
          <div class="hint">Quarterly leaves vulnerabilities open longer. Immediate closes them fast, but a bad update hits everyone at once.</div></div>
        <div class="lever"><h4>Governance: central or local</h4>${seg('gov', M.GOV, L.gov)}
          <div class="hint">Site autonomy keeps sites happy but lets shadow IT grow. Central enforcement finds and removes non-compliant devices, sites grumble.</div></div>
        <div class="lever"><h4>Discovery and CMDB</h4>${seg('discovery', { 0: 'None', 1: 'Basic (60 k€/q)', 2: 'Full (180 k€/q)' }, L.discovery)}
          <div class="hint">Discovery feeds the CMDB from network, endpoint management and virtualization. Accuracy decides impact analysis, patch coverage and audit cost.</div></div>
        <div class="lever"><h4>Budget</h4><p class="small">Annual budget ${M.START_YEAR + Math.floor(st.q / 4)}: <b>${M.fmtEur(st.budgetYear)}</b>, spent so far ${M.fmtEur(st.spentYear)}.</p>
          <p class="small">Running projects: ${st.projects.length ? st.projects.map((p) => esc(p.name) + ' (' + Math.ceil(p.left) + ' q left)').join(', ') : 'none'}.</p>
          <div class="hint">Overspending more than 5 % in a year makes finance trim next year's budget. Staff and process training are in the next two tabs.</div></div>
      </div>`;
      el.querySelectorAll('[data-lever]').forEach((s) => s.onchange = () => { L[s.dataset.lever] = +s.value; changed(); });
      el.querySelectorAll('[data-std]').forEach((s) => s.onchange = () => { L.standard[s.dataset.std] = +s.value; changed(); });
      el.querySelectorAll('[data-mig]').forEach((s) => s.onchange = () => { L.migrate[s.dataset.mig] = s.checked; changed(); });
      el.querySelectorAll('[data-seg]').forEach((g) => g.querySelectorAll('button').forEach((b) => b.onclick = () => { const k = g.dataset.seg; L[k] = k === 'discovery' ? +b.dataset.v : b.dataset.v; changed(); }));
    } else if (tab === 'teams') {
      const rep = st.lastReport;
      const people = (n, load) => { const busy = Math.round(Math.min(1, load) * n); return `<div class="people">${Array.from({ length: Math.min(n, 60) }, (_, i) => `<i class="${load > 1.05 ? 'over' : i < busy ? 'busy' : ''}"></i>`).join('')}</div>`; };
      const central = Object.entries(M.TEAMS).map(([k, t]) => { const tt = st.teams[k], l = rep ? rep.teams[k].load : tt.load; return `<div class="teamrow"><div><b>${esc(t.name)}</b><div class="muted small">${esc(t.what)}</div></div><div class="stepper"><button class="ghost small" data-team="${k}" data-d="-1">−</button><b>${tt.staff}</b><button class="ghost small" data-team="${k}" data-d="1">+</button></div>${people(tt.staff, l)}<div>${loadBar(l)}</div></div>`; }).join('');
      const sites = st.sites.slice().sort((a, b) => (b.load || 0) - (a.load || 0)).map((s) => `<div class="teamrow"><div><a data-goto="${s.code}">${esc(s.name)}</a><div class="muted small">${s.code} · lead time ${Math.round(s.lead)} d · shadow ${fmt(s.shadow)}</div></div><div class="stepper"><button class="ghost small" data-site="${s.code}" data-d="-1">−</button><b>${s.staff}</b><button class="ghost small" data-site="${s.code}" data-d="1">+</button></div>${people(s.staff, s.load || 0.8)}<div>${loadBar(s.load || 0.8)}</div></div>`).join('');
      el.innerHTML = `<div class="cols"><div><h3>Central departments</h3>${central}<p class="muted small">One person costs about ${M.fmtEur(M.COST.central)} per quarter. Above 100 % load, incidents still get fixed (late) but planned changes stall.</p></div>
        <div><h3>Site IT teams</h3><div style="max-height:520px;overflow:auto">${sites}</div><p class="muted small">Site IT fixes incidents and requests on site, rolls out new devices and is accountable for non-compliant devices at its site. About ${M.fmtEur(M.COST.site)} per person and quarter.</p></div></div>`;
      el.querySelectorAll('[data-team]').forEach((b) => b.onclick = () => { const t = st.teams[b.dataset.team]; t.staff = Math.max(1, t.staff + +b.dataset.d); changed(); });
      el.querySelectorAll('[data-site]').forEach((b) => b.onclick = () => { const s = st.sites.find((x) => x.code === b.dataset.site); s.staff = Math.max(1, s.staff + +b.dataset.d); changed(); });
      el.querySelectorAll('[data-goto]').forEach((a) => a.onclick = () => goSite(a.dataset.goto));
    } else if (tab === 'processes') {
      const k = st.history[st.history.length - 1] || {};
      const why = {
        inc: ['Restores service fast. Higher maturity means less effort per incident and faster recovery from attacks.', k.inc != null ? fmt(k.inc) + ' incidents last quarter' : ''],
        req: ['Standard requests via a catalogue. Higher maturity shortens lead times, which keeps people from buying their own IT.', 'Average lead time ' + Math.round(st.sites.reduce((a, s) => a + s.lead, 0) / st.sites.length) + ' days'],
        chg: ['Assesses and schedules changes. Higher maturity means fewer failed changes without slowing everything down.', k.major != null ? k.major + ' major incidents last quarter' : ''],
        prb: ['Finds root causes so incidents stop recurring. Higher maturity lowers the incident rate across the estate.', ''],
        ast: ['Keeps assets and CIs accurate from purchase to disposal. Higher maturity lifts CMDB accuracy.', 'CMDB accuracy ' + Math.round(st.cmdb * 100) + ' %'],
      };
      const mat = (m) => `<span class="mat">${[1, 2, 3, 4, 5].map((i) => `<i class="${m >= i ? 'on' : m >= i - 0.5 ? 'half' : ''}"></i>`).join('')}</span>`;
      el.innerHTML = Object.entries(M.PROCESSES).map(([p, name]) => `<div class="teamrow" style="grid-template-columns:220px 140px 1fr 200px"><div><b>${esc(name)}</b></div><div>${mat(st.maturity[p])} ${st.maturity[p].toFixed(2)}</div><div class="small">${esc(why[p][0])}<div class="muted">${esc(why[p][1])}</div></div><label class="small"><input type="checkbox" data-train="${p}" ${st.levers.train[p] ? 'checked' : ''} style="width:auto"> improve (${M.fmtEur(M.COST.training)}/q, +0.25)</label></div>`).join('') +
        `<p class="muted small">Maturity 1: ad hoc. 3: defined and measured. 5: optimised. Improvement keeps running every quarter until you untick it or it reaches 5.</p>`;
      el.querySelectorAll('[data-train]').forEach((c) => c.onchange = () => { st.levers.train[c.dataset.train] = c.checked; changed(); });
    } else if (tab === 'decisions') {
      el.innerHTML = `<div class="toolbar"><b>${st.adrs.length} decisions</b><span class="spacer"></span><button class="ghost small" id="btn-exp2">Export as Markdown</button></div>` +
        (st.adrs.slice().reverse().map((a) => `<div class="adr"><div class="h"><span>${esc(a.title.replace(/^ADR:\s*/, ''))}</span><span class="muted">${M.qLabel(a.q)} · ${a.id}</span></div><div><b>Decision:</b> ${esc(a.decision)}. <span class="muted">${esc(a.consequence)}</span></div></div>`).join('') || '<p class="muted">No decisions yet.</p>');
      $('btn-exp2').onclick = exportAdrs;
    } else if (tab === 'trend') {
      el.innerHTML = '<div class="trend"><canvas id="trend"></canvas></div><p class="small muted">Score (blue), satisfaction (green), risk (red), unsupported % (amber), spend vs budget % (grey).</p>';
      drawTrend($('trend'));
    }
  }
  function changed() { save(); renderTab(); renderLayers(); }

  function drawTrend(cv) {
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    cv.width = r.width * dpr; cv.height = r.height * dpr;
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const W = r.width, H = r.height, P = 30, h = st.history, n = M.LAST_Q + 1;
    g.strokeStyle = '#e3e6ec'; g.fillStyle = '#6b7385'; g.font = '11px sans-serif';
    for (let y = 0; y <= 100; y += 25) { const yy = H - P - y / 100 * (H - 2 * P); g.beginPath(); g.moveTo(P, yy); g.lineTo(W - 10, yy); g.stroke(); g.fillText(y, 4, yy + 4); }
    for (let yr = 0; yr <= 16; yr += 2) { const x = P + yr * 4 / n * (W - P - 10); g.fillText(2010 + yr, x - 12, H - 10); }
    const line = (f, col) => { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); h.forEach((k, i) => { const x = P + k.q / n * (W - P - 10), y = H - P - Math.max(0, Math.min(100, f(k))) / 100 * (H - 2 * P); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
    line((k) => k.cost / k.budget * 50, '#9aa3b5'); line((k) => k.eol, '#e0a100'); line((k) => k.risk, '#b42318'); line((k) => k.sat, '#1e8a4c'); line((k) => k.score, '#2753c9');
    st.adrs.forEach((a) => { const x = P + a.q / n * (W - P - 10); g.fillStyle = '#6b3fa0'; g.fillRect(x - 1, H - P, 2, 5); });
  }

  // ---------- stage: world map and site floor ----------
  const cv = $('stage'), g = cv.getContext('2d');
  let W = 0, H = 0, land = null;
  function resize() {
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    anim.layoutKey = '';
  }
  function proj(lon, lat) { const x = (lon + 170) / 360 * W, y = (78 - lat) / 135 * H; return [(x - W / 2) * view.zoom + W / 2 + view.ox, (y - H / 2) * view.zoom + H / 2 + view.oy]; }
  const hq = () => st.sites.find((s) => s.code === 'MUC-OF');

  function siteColor(s) { const h = Math.max(0, Math.min(1, s.health == null ? 1 : s.health)); return `hsl(${Math.round(h * 125)},70%,55%)`; }

  function drawWorld(now) {
    g.fillStyle = '#0f1a2e'; g.fillRect(0, 0, W, H);
    if (land) { g.fillStyle = '#1f2f4d'; g.strokeStyle = '#2b3f66'; g.lineWidth = 0.6; for (const poly of land) { g.beginPath(); poly.forEach(([lo, la], i) => { const [x, y] = proj(lo, la); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill(); g.stroke(); } }
    const H0 = hq(), [hx, hy] = proj(H0.lon, H0.lat);
    // links to central IT
    g.strokeStyle = 'rgba(126,162,255,.10)'; g.lineWidth = 1;
    for (const s of st.sites) { const [x, y] = proj(s.lon, s.lat); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + hx) / 2, Math.min(y, hy) - 30, hx, hy); g.stroke(); }
    // particles
    anim.particles = anim.particles.filter((p) => now - p.t0 < p.dur);
    for (const p of anim.particles) {
      const t = (now - p.t0) / p.dur, mx = (p.x0 + p.x1) / 2, my = Math.min(p.y0, p.y1) - 30;
      const x = (1 - t) * (1 - t) * p.x0 + 2 * (1 - t) * t * mx + t * t * p.x1, y = (1 - t) * (1 - t) * p.y0 + 2 * (1 - t) * t * my + t * t * p.y1;
      g.fillStyle = p.c; g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill();
    }
    // pulses
    anim.pulses = anim.pulses.filter((p) => now - p.t0 < p.dur);
    for (const p of anim.pulses) { const s = st.sites.find((x) => x.code === p.site); const [x, y] = proj(s.lon, s.lat); const t = (now - p.t0) / p.dur; g.strokeStyle = `rgba(255,107,94,${1 - t})`; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 8 + t * 40, 0, 7); g.stroke(); }
    // sites as clusters of device icons; one icon stands for kW devices, depending on the map zoom
    const maxDev = Math.max.apply(null, st.sites.map(M.devicesAt));
    const kW = Iso.niceCeil(maxDev / Math.max(9, Math.min(49, 9 * view.zoom * view.zoom)));
    if (view.kWorld !== kW) { view.kWorld = kW; setTimeout(renderScale, 0); }
    const tws = Math.min(28, 11 * Math.sqrt(view.zoom));
    const typeOf = (s) => (s.type === 'Datacenter' ? 'rack' : s.type === 'Plant' ? 'ipc' : s.type === 'R&D Lab' ? 'workstation' : 'laptop');
    const order = st.sites.map((s) => ({ s, p: proj(s.lon, s.lat) })).sort((x, y) => x.p[1] - y.p[1]);
    for (const { s, p: [x, y] } of order) {
      const dev = M.devicesAt(s), n = Math.max(1, Math.ceil(dev / kW)), cols = Math.ceil(Math.sqrt(n));
      const eolN = Math.round(n * M.siteEol(st, s)), shadowIcon = s.shadow / Math.max(1, dev) > 0.03;
      s._r = Math.max(12, cols * tws * 0.6);
      g.fillStyle = siteColor(s); g.globalAlpha = 0.55; g.beginPath(); g.ellipse(x, y, cols * tws * 0.62 + 4, cols * tws * 0.31 + 3, 0, 0, 7); g.fill(); g.globalAlpha = 1;
      g.strokeStyle = siteColor(s); g.lineWidth = 1.5; g.stroke();
      const items = [];
      for (let i = 0; i < n + (shadowIcon ? 1 : 0); i++) { const gx = (i % cols) - (cols - 1) / 2, gy = Math.floor(i / cols) - (cols - 1) / 2; items.push({ gx, gy, t: i >= n ? 'shadow' : typeOf(s), st: i >= n ? 'shadow' : i < eolN ? 'eol' : 'std' }); }
      items.sort((u, v) => u.gx + u.gy - v.gx - v.gy);
      for (const it of items) Iso.draw(g, it.t, it.st, false, tws, x + (it.gx - it.gy) * tws / 2, y + (it.gx + it.gy) * tws / 4);
      if (view.zoom > 1.6 || hover && hover.site === s.code) { g.fillStyle = COL.text; g.font = '11px sans-serif'; g.fillText(s.code, x + s._r + 3, y + 4); }
    }
    g.fillStyle = '#fff'; g.font = 'bold 11px sans-serif'; g.fillText('Central IT', hx + 10, hy - 8);
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.strokeRect(hx - 5, hy - 5, 10, 10);
    // spawn particles during playback
    if (anim.playing) {
      const rep = anim.rep;
      for (const s of st.sites) {
        const rs = rep.sites[s.code]; if (!rs) continue;
        const [x, y] = proj(s.lon, s.lat);
        if (Math.random() < (rs.inc + rs.req) / 9000) anim.particles.push({ x0: x, y0: y, x1: hx, y1: hy, t0: now, dur: 1600 + Math.random() * 800, c: Math.random() < rs.inc / (rs.inc + rs.req) ? COL.eol : COL.old });
        if (Math.random() < 0.02 * (rep.tickets.chg / 60)) anim.particles.push({ x0: hx, y0: hy, x1: x, y1: y, t0: now, dur: 2200, c: COL.std });
      }
    }
  }

  // ---------- site view: isometric floor, one icon stands for view.k devices ----------
  const ZONE_FLOOR = { MWC: '#2c3d63', RDW: '#33405e', SHOP: '#3a4052', VIRT: '#1f2b45', MWS: '#1f2b45', NET: '#263450', IT: '#3b3355', CENTRAL: '#2d3f6b', NC: '#3a2752' };
  const SPRITE = { MWC: 'laptop', RDW: 'workstation', SHOP: 'ipc', VIRT: 'rack', MWS: 'vm' };
  const NET_MIX = ['firewall', 'router', 'ap', 'ap', 'switch', 'switch', 'switch', 'switch', 'ap', 'switch'];
  function autoK(site) { return Iso.niceCeil((M.devicesAt(site) + site.shadow) / 220); }
  function buildLayout(site) {
    const K = view.k || autoK(site); view.k = K;
    const zones = [];
    const mk = (id, count, extra) => { const cols = Math.max(extra ? extra.minC || 1 : 1, Math.ceil(Math.sqrt(count * 1.4))); const rows = Math.max(extra ? extra.minR || 1 : 1, Math.ceil(count / cols)); zones.push(Object.assign({ id, kind: id, count, cols, rows, items: [] }, extra || {})); };
    for (const id of ['MWC', 'RDW', 'SHOP', 'VIRT', 'MWS', 'NET']) { const f = site.fleet[id]; if (f) mk(id, Math.max(1, Math.ceil(f.n / K))); }
    mk('IT', 0, { minC: Math.max(3, Math.ceil(Math.sqrt(Math.min(12, site.staff) * 2))), minR: 2 });
    if (site.code === 'MUC-OF') mk('CENTRAL', 0, { minC: 6, minR: 3 });
    if (site.shadow >= 0.5) mk('NC', Math.max(1, Math.ceil(site.shadow / K)));
    // shelf packing on the grid, fleets first by size
    const order = zones.filter((z) => M.SVC[z.id]).sort((a, b) => b.count - a.count).concat(zones.filter((z) => !M.SVC[z.id]));
    const area = order.reduce((a, z) => a + (z.cols + 1) * (z.rows + 1), 0);
    const width = Math.max(Math.max.apply(null, order.map((z) => z.cols)), Math.ceil(Math.sqrt(area) * 1.15));
    let x = 1, y = 1, rowH = 0, GW = 0;
    for (const z of order) { if (x > 1 && x + z.cols > width + 1) { x = 1; y += rowH + 1; rowH = 0; } z.gx = x; z.gy = y; x += z.cols + 1; rowH = Math.max(rowH, z.rows); GW = Math.max(GW, x); }
    const GH = y + rowH + 1;
    // items with state from the version mix
    for (const z of zones) {
      const f = site.fleet[z.id];
      const cats = [];
      if (f) {
        const sv = M.SVC[z.id], std = st.levers.standard[z.id];
        const shares = f.v.map((c, i) => ({ c, cat: sv.sbb[i].eol <= st.q && !(st.ext[z.id + ':' + i] > st.q) ? 'eol' : i >= std ? 'std' : 'old', v: sv.sbb[i].v }));
        const ord = ['std', 'old', 'eol']; shares.sort((a, b) => ord.indexOf(a.cat) - ord.indexOf(b.cat));
        let acc = 0, si = 0;
        for (let t = 0; t < z.count; t++) { const target = (t + 0.5) / z.count * f.n; while (si < shares.length - 1 && acc + shares[si].c < target) { acc += shares[si].c; si++; } cats.push(shares[si]); }
      }
      const aged = f && !M.SVC[z.id].virtual ? Math.min(1, Math.max(0, (f.age - M.SVC[z.id].life * 0.75) / M.SVC[z.id].life)) : 0;
      for (let t = 0; t < z.count; t++) {
        const type = z.kind === 'NC' ? 'shadow' : z.kind === 'NET' ? NET_MIX[t % NET_MIX.length] : SPRITE[z.kind];
        z.items.push({ gx: z.gx + (t % z.cols) + 0.5, gy: z.gy + Math.floor(t / z.cols) + 0.5, type, cat: f ? cats[t].cat : 'shadow', aged: ((t * 37) % 100) / 100 < aged, z });
      }
    }
    // fit the diamond into the stage
    const tw = Math.max(10, Math.min(72, (W - 40) * 2 / (GW + GH), (H - 70) / ((GW + GH) / 4 + 1.7)));
    const L = { zones, GW, GH, tw, ox: W / 2 - (GW - GH) * tw / 4, oy: 0, K };
    L.oy = Math.max(40 + tw * 1.3, (H - (GW + GH) * tw / 4) / 2 + tw * 0.5);
    // people: site IT at home in the IT room, central teams in Munich
    const it = zones.find((z) => z.id === 'IT');
    anim.people = Array.from({ length: Math.min(12, site.staff) }, (_, i) => { const hx = it.gx + 0.5 + (i % it.cols), hy = it.gy + 0.5 + Math.floor(i / it.cols) % it.rows; return { x: hx, y: hy, hx, hy, tx: null, ty: null, c: '#ffd36b', wait: 0 }; });
    const cz = zones.find((z) => z.id === 'CENTRAL');
    if (cz) { let i = 0; for (const [k, t] of Object.entries(st.teams)) for (let j = 0; j < Math.min(3, Math.ceil(t.staff / 5)); j++, i++) { const hx = cz.gx + 0.4 + (i % cz.cols) * 0.95, hy = cz.gy + 0.4 + Math.floor(i / cz.cols) * 0.9; anim.people.push({ x: hx, y: hy, hx, hy, c: TEAMCOL[k], team: k, wait: 0 }); } }
    anim.zones = zones; anim.L = L;
  }
  const toScr = (gx, gy) => { const L = anim.L; return [L.ox + (gx - gy) * L.tw / 2, L.oy + (gx + gy) * L.tw / 4]; };
  const fromScr = (x, y) => { const L = anim.L, a = (x - L.ox) / (L.tw / 2), b = (y - L.oy) / (L.tw / 4); return [(a + b) / 2, (b - a) / 2]; };
  function zoneAt(mx, my) { const [gx, gy] = fromScr(mx, my); return anim.zones.find((z) => gx >= z.gx && gx <= z.gx + z.cols && gy >= z.gy && gy <= z.gy + z.rows); }

  function zoneTitle(site, z) {
    if (z.kind === 'IT') return 'Site IT (' + site.staff + (site.staff === 1 ? ' person)' : ' people)');
    if (z.kind === 'CENTRAL') return 'Central IT departments';
    if (z.kind === 'NC') return site.code + '-CLIENT-NC (shadow IT)';
    return collectionName(site, z.id);
  }

  function drawSite(now) {
    const site = st.sites.find((s) => s.code === view.site);
    const key = site.code + W + 'x' + H + ':' + st.q + ':' + view.k + JSON.stringify(st.levers.standard) + Object.keys(st.ext).length + site.staff + Math.round(site.shadow);
    if (anim.layoutKey !== key) { buildLayout(site); anim.layoutKey = key; renderScale(); }
    const L = anim.L, tw = L.tw;
    g.fillStyle = '#0f1a2e'; g.fillRect(0, 0, W, H);
    g.fillStyle = COL.text; g.font = 'bold 13px sans-serif'; g.fillText(site.name + ' · ' + site.type + ' · ' + site.city, 14, 22);
    Iso.slab(g, tw, L.ox, L.oy, L.GW, L.GH, '#22304d', tw * 0.4);
    for (const z of anim.zones) {
      const dim = view.sel && z.id !== view.sel && M.SVC[z.id];
      const c = [toScr(z.gx, z.gy), toScr(z.gx + z.cols, z.gy), toScr(z.gx + z.cols, z.gy + z.rows), toScr(z.gx, z.gy + z.rows)];
      g.globalAlpha = dim ? 0.35 : 1;
      g.beginPath(); c.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
      g.fillStyle = ZONE_FLOOR[z.kind] || '#2c3d63'; g.fill(); g.strokeStyle = view.sel === z.id ? '#7ea2ff' : 'rgba(255,255,255,.12)'; g.lineWidth = view.sel === z.id ? 2 : 1; g.stroke();
      if (z.kind === 'SHOP') { g.strokeStyle = '#59607a'; g.lineWidth = Math.max(1, tw * 0.08); for (let r = 0; r < z.rows; r++) { const a = toScr(z.gx + 0.1, z.gy + r + 0.85), b = toScr(z.gx + z.cols - 0.1, z.gy + r + 0.85); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } }
      g.globalAlpha = 1;
    }
    // items and people back to front
    const blinkOn = Math.floor(now / 300) % 2 === 0;
    const list = [];
    for (const z of anim.zones) for (const it of z.items) list.push(it);
    for (const p of anim.people) list.push({ person: p, gx: p.x, gy: p.y });
    list.sort((a, b) => a.gx + a.gy - b.gx - b.gy);
    for (const it of list) {
      const [x, y] = toScr(it.gx, it.gy);
      if (it.person) { const s = Math.max(3, tw * 0.14); g.fillStyle = it.person.c; g.beginPath(); g.arc(x, y - s * 3.2, s * 0.8, 0, 7); g.fill(); g.fillRect(x - s * 0.7, y - s * 2.3, s * 1.4, s * 2.2); continue; }
      g.globalAlpha = view.sel && it.z.id !== view.sel && M.SVC[it.z.id] ? 0.25 : 1;
      if (it.blinkUntil > now) { g.fillStyle = blinkOn ? 'rgba(255,107,94,.55)' : 'rgba(255,107,94,.2)'; Iso.tile(g, tw * 0.95, x, y, g.fillStyle); }
      Iso.draw(g, it.type, it.cat, it.aged, tw * 0.92, x, y);
      if (it.blinkUntil > now && blinkOn) { g.fillStyle = '#ff6b5e'; g.font = 'bold ' + Math.max(10, tw * 0.4) + 'px sans-serif'; g.fillText('!', x - 3, y - tw * (it.type === 'rack' ? 1.5 : 0.95)); }
      g.globalAlpha = 1;
    }
    // zone labels on the front-left edge
    g.font = '11px sans-serif';
    for (const z of anim.zones) {
      const [x, y] = toScr(z.gx + z.cols / 2, z.gy + z.rows), t = zoneTitle(site, z), w = g.measureText(t).width + 10;
      const lx = Math.max(4, Math.min(W - w - 4, x - w * 0.75)), ly = Math.min(H - 8, y + 10);
      g.fillStyle = 'rgba(15,21,37,.85)'; g.fillRect(lx, ly - 12, w, 16); g.fillStyle = view.sel === z.id ? '#9fb9ff' : COL.text; g.fillText(t, lx + 5, ly);
    }
    // incidents: during playback items start blinking and site IT walks over
    const rep = anim.rep, rs = anim.playing && rep ? rep.sites[site.code] : null;
    const items = list.filter((i) => !i.person && i.z.kind !== 'IT' && i.z.kind !== 'CENTRAL');
    const rate = rs ? Math.min(0.5, rs.inc / 2500) : 0.004;
    if (items.length && Math.random() < rate) {
      const weighted = items.filter((t) => t.cat === 'eol' || t.aged || t.cat === 'shadow');
      const pool = weighted.length && Math.random() < 0.6 ? weighted : items;
      const t = pool[Math.floor(Math.random() * pool.length)];
      t.blinkUntil = now + 4000;
      const free = anim.people.find((p) => !p.team && p.tx == null);
      if (free) { free.tx = t.gx + 0.45; free.ty = t.gy + 0.45; free.item = t; }
    }
    for (const p of anim.people) {
      if (p.tx != null) {
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), sp = anim.playing ? 0.09 : 0.04;
        if (d > sp) { p.x += dx / d * sp; p.y += dy / d * sp; }
        else if (p.item) { p.wait = p.wait || now + 900; if (now > p.wait) { p.item.blinkUntil = 0; p.item = null; p.tx = p.hx; p.ty = p.hy; p.wait = 0; } }
        else { p.tx = null; p.ty = null; }
      } else if (p.team && Math.random() < 0.01) { p.tx = p.hx + (Math.random() - 0.5) * 0.4; p.ty = p.hy + (Math.random() - 0.5) * 0.4; }
    }
  }

  function renderScale() {
    const el = $('scalebox');
    if (view.mode === 'world') { el.innerHTML = `1 icon ≈ <b>${fmt(view.kWorld || 1)}</b> devices <span class="muted">· scroll to zoom</span>`; return; }
    el.innerHTML = `<button class="ghost small" id="k-in" title="More detail">+</button> 1 icon = <b>${fmt(view.k)}</b> ${view.k === 1 ? 'device' : 'devices'} <button class="ghost small" id="k-out" title="Less detail">−</button>`;
    $('k-in').onclick = () => stepK(-1); $('k-out').onclick = () => stepK(1);
  }
  function stepK(dir) { const i = Iso.NICE.indexOf(view.k); const j = Math.max(0, Math.min(Iso.NICE.length - 1, (i < 0 ? 3 : i) + dir)); if (Iso.NICE[j] !== view.k) { view.k = Iso.NICE[j]; anim.layoutKey = ''; } }

  let hover = null;
  function frame(now) {
    if (!st) { requestAnimationFrame(frame); return; }
    if (view.mode === 'world') drawWorld(now); else drawSite(now);
    if (anim.playing) {
      const t = (now - anim.t0) / anim.dur;
      const q = anim.rep.q, m = Math.min(2, Math.floor(t * 3));
      $('hud-month').textContent = MONTHS[(q % 4) * 3 + m] + ' ' + (M.START_YEAR + Math.floor(q / 4));
      $('hud-date').textContent = M.qLabel(q);
      g.fillStyle = 'rgba(126,162,255,.9)'; g.fillRect(0, H - 4, W * Math.min(1, t), 4);
      if (t >= 1) endPlayback();
    } else $('hud-month').textContent = '';
    requestAnimationFrame(frame);
  }

  function hitSite(mx, my) {
    let best = null, bd = 1e9;
    for (const s of st.sites) { const [x, y] = proj(s.lon, s.lat), d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = s; } }
    return best && bd < Math.max(14, best._r || 0) ? best : null;
  }
  function onMove(e) {
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, tip = $('tip');
    if (drag) { view.ox += mx - drag.x; view.oy += my - drag.y; drag.x = mx; drag.y = my; drag.moved = true; return; }
    let html = '';
    if (view.mode === 'world') {
      const s = hitSite(mx, my); hover = s ? { site: s.code } : null;
      if (s) { const d = M.devicesAt(s); html = `<b>${esc(s.name)}</b>${s.type} · ${fmt(d)} CIs · site IT ${s.staff}<br>Load ${pct(s.load || 0.8)} · lead time ${Math.round(s.lead)} d<br>Unsupported ${pct(M.siteEol(st, s))} · shadow IT ${fmt(s.shadow)}<br><span class="muted">Click to zoom in</span>`; }
    } else {
      const site = st.sites.find((x) => x.code === view.site);
      const z = anim.L ? zoneAt(mx, my) : null;
      if (z) {
        const f = site.fleet[z.id];
        if (f) { const sv = M.SVC[z.id]; html = `<b>${esc(sv.name)}</b>${esc(collectionName(site, z.id))} · ${fmt(f.n)} CIs · ${z.count} icons · team ${esc(M.TEAMS[sv.team].name)}${sv.siteWork ? ' + site IT' : ''}<br>${f.v.map((c, i) => c >= 0.5 ? esc(sv.sbb[i].v) + ': ' + fmt(c) + (sv.sbb[i].eol <= st.q ? ' (EoL)' : '') : '').filter(Boolean).join('<br>')}${sv.virtual ? '' : '<br>Average hardware age ' + f.age.toFixed(1) + ' y (life ' + sv.life + ')'}`; }
        else if (z.kind === 'NC') html = `<b>Non-compliant devices</b>${fmt(site.shadow)} unmanaged devices found or estimated at this site. Site IT is accountable.`;
        else if (z.kind === 'IT') html = `<b>Site IT</b>${site.staff} people · load ${pct(site.load || 0.8)} · request lead time ${Math.round(site.lead)} days`;
        else if (z.kind === 'CENTRAL') html = `<b>Central IT departments</b>${Object.entries(st.teams).map(([k, t]) => `<span style="color:${TEAMCOL[k]}">■</span> ${esc(M.TEAMS[k].name)}: ${t.staff}`).join('<br>')}`;
      }
    }
    if (html) { tip.innerHTML = html; tip.style.display = 'block'; tip.style.left = Math.min(mx + 14, W - 300) + 'px'; tip.style.top = Math.min(my + 14, H - 120) + 'px'; } else tip.style.display = 'none';
  }
  let drag = null;
  cv.addEventListener('mousemove', onMove);
  cv.addEventListener('mouseleave', () => { $('tip').style.display = 'none'; drag = null; });
  cv.addEventListener('mousedown', (e) => { if (view.mode === 'world') { const r = cv.getBoundingClientRect(); drag = { x: e.clientX - r.left, y: e.clientY - r.top, moved: false }; } });
  cv.addEventListener('mouseup', (e) => {
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const wasDrag = drag && drag.moved; drag = null;
    if (wasDrag) return;
    if (view.mode === 'world') { const s = hitSite(mx, my); if (s) goSite(s.code); }
    else { const z = anim.L ? zoneAt(mx, my) : null; if (z && M.SVC[z.id]) { view.sel = view.sel === z.id ? null : z.id; renderLayers(); } }
  });
  let wheelAcc = 0;
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (view.mode !== 'world') { wheelAcc += e.deltaY; if (Math.abs(wheelAcc) > 120) { stepK(wheelAcc < 0 ? -1 : 1); wheelAcc = 0; } return; }
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left - W / 2 - view.ox, my = e.clientY - r.top - H / 2 - view.oy;
    const z0 = view.zoom; view.zoom = Math.max(1, Math.min(8, view.zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
    const f = view.zoom / z0; view.ox -= mx * (f - 1); view.oy -= my * (f - 1);
    if (view.zoom === 1) { view.ox = 0; view.oy = 0; }
  }, { passive: false });

  function goSite(code) { view.mode = 'site'; view.site = code; view.sel = null; view.k = 0; anim.layoutKey = ''; renderAll(); }
  function goWorld() { view.mode = 'world'; view.site = null; view.sel = null; renderAll(); }

  function renderCrumbs() {
    $('crumbs').innerHTML = view.mode === 'world' ? '<b>World</b> <span class="muted">· scroll, drag, click a site</span>' : `<a id="cr-world">World</a> › <b>${esc(view.site)}</b> <span class="muted">· scroll or + / − to rescale</span>`;
    if ($('cr-world')) $('cr-world').onclick = goWorld;
    $('legend').innerHTML = view.mode === 'world' ? '<span><i style="background:hsl(120,70%,55%)"></i>healthy</span><span><i style="background:hsl(40,70%,55%)"></i>strained</span><span><i style="background:hsl(0,70%,55%)"></i>critical</span><span>icons: desk = office, shop PC = plant, rack = datacenter, workstation = R&amp;D</span><span><i style="background:' + COL.eol + '"></i>incident</span><span><i style="background:' + COL.old + '"></i>request</span><span><i style="background:' + COL.std + '"></i>change</span>'
      : `<span><i style="background:${COL.std}"></i>standard</span><span><i style="background:${COL.old}"></i>older, supported</span><span><i style="background:${COL.eol}"></i>unsupported</span><span><i style="background:${COL.shadow}"></i>shadow IT</span><span><i style="background:${COL.age};border-radius:5px"></i>old hardware</span><span><i style="background:#ffd36b"></i>site IT</span>`;
  }

  function renderAll() { renderHud(); renderCrumbs(); renderLayers(); renderTab(); renderScale(); }

  // ---------- boot ----------
  $('btn-play').onclick = play;
  $('btn-new').onclick = newGame;
  $('btn-help').onclick = () => showHelp(false);
  $('tabbar').querySelectorAll('button').forEach((b) => b.onclick = () => { tab = b.dataset.tab; renderTab(); });
  $('modal').addEventListener('click', (e) => { if (e.target === $('modal') && !queue.cards.length && !$('btn-cont')) closeModal(); });
  window.addEventListener('resize', resize);
  document.addEventListener('keydown', (e) => { if (e.key === ' ' && e.target === document.body && !$('modal').classList.contains('on')) { e.preventDefault(); play(); } if (e.key === 'Escape' && view.mode === 'site') goWorld(); });
  if (window.WORLD_LAND) land = window.WORLD_LAND; else fetch('../static/world-land.json').then((r) => r.json()).then((d) => { land = d; }).catch(() => {});
  resize();
  st = load();
  if (st) { renderAll(); if (st.done) showEnd(); else { queue = M.cardsForQuarter(st); queue.cards = queue.cards.filter((c) => !st.adrs.some((a) => a.q === st.q && a.id === c.ev.id)); renderAll(); if (queue.cards.length) showNextCard(); } }
  else { st = M.newGame(DATA, 20100101); save(); renderAll(); showHelp(true); }
  const hs = location.hash.match(/site=([A-Z]+-[A-Z]+)/); if (hs && st.sites.some((x) => x.code === hs[1])) goSite(hs[1]);
  requestAnimationFrame(frame);
  window.__sim = { get st() { return st; }, M };
})();
