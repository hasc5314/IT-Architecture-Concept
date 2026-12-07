/* IT Estate Simulator: simulation model. No DOM access here, so it also runs in Node for tests.
   One step = one quarter. All numbers are model assumptions, tuned for plausibility, not measured values. */
(function (root) {
  'use strict';

  const START_YEAR = 2010;
  const LAST_Q = (2026 - START_YEAR) * 4 + 3; // Q4 2026
  const FTE_HOURS = 420; // productive hours per person and quarter
  const qOf = (s) => { const y = +s.slice(0, 4), m = s.length >= 7 ? +s.slice(5, 7) : 1; return (y - START_YEAR) * 4 + Math.floor((m - 1) / 3); };
  const qLabel = (q) => (START_YEAR + Math.floor(q / 4)) + ' Q' + (q % 4 + 1);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  // Technology services with their solution building blocks (SBB versions). rel/eol as quarter index.
  const V = (v, rel, eol) => ({ v, rel: rel ? qOf(rel) : -99, eol: eol ? qOf(eol) : 999 });
  const CLIENT_OS = [V('Windows XP', null, '2014-04'), V('Windows 7', '2009-10', '2020-01'), V('Windows 10', '2015-07', '2025-10'), V('Windows 11', '2021-10', null)];
  const SERVICES = [
    { id: 'MWC', abb: 'ABB-MWC', name: 'Managed office client', team: 'WPS', field: 'laptops', life: 4, price: 1100, run: 45, siteWork: true, users: 1, ops: 0.25,
      bsvc: 'Digital workplace', apps: ['Collaboration suite', 'ERP', 'HR & Payroll'], caps: ['Collaboration & Communication', 'Sales & Order Management', 'Finance', 'Human Resources'],
      sbb: CLIENT_OS, init: [0.7, 0.3, 0, 0], ciClass: 'physical' },
    { id: 'RDW', abb: 'ABB-RDW', name: 'Engineering workstation', team: 'WPS', field: 'ws', life: 4, price: 3200, run: 70, siteWork: true, users: 1, ops: 0.4,
      bsvc: 'Engineering workplace', apps: ['PLM', 'ERP'], caps: ['Product Development'],
      sbb: CLIENT_OS, init: [0.6, 0.4, 0, 0], ciClass: 'physical' },
    { id: 'SHOP', abb: 'ABB-SHOP', name: 'Shop floor client', team: 'OT', field: 'ipc', life: 7, price: 2400, run: 35, siteWork: true, users: 0.3, ops: 0.3,
      bsvc: 'Production floor IT', apps: ['MES', 'Machine data analytics'], caps: ['Manufacturing'],
      sbb: [V('Windows XP Embedded', null, '2016-01'), V('Windows Embedded 7', '2010-07', '2020-10'), V('Windows 10 LTSC 2019', '2018-11', '2029-01'), V('Windows 10 IoT LTSC 2021', '2021-11', '2032-01')],
      init: [0.9, 0.1, 0, 0], ciClass: 'physical' },
    { id: 'MWS', abb: 'ABB-MWS', name: 'Virtual Windows server', team: 'SRV', field: 'vms', life: 99, price: 0, run: 90, virtual: true, users: 0, ops: 1.2,
      bsvc: 'Business application hosting', apps: ['ERP', 'MES', 'PLM', 'File services', 'Directory'], caps: ['Sales & Order Management', 'Manufacturing', 'Product Development', 'Finance'],
      sbb: [V('Windows Server 2003', null, '2015-07'), V('Windows Server 2008 R2', '2009-10', '2020-01'), V('Windows Server 2012 R2', '2013-10', '2023-10'), V('Windows Server 2016', '2016-10', '2027-01'), V('Windows Server 2019', '2018-11', '2029-01'), V('Windows Server 2022', '2021-08', '2031-10')],
      init: [0.45, 0.55, 0, 0, 0, 0], ciClass: 'virtual' },
    { id: 'VIRT', abb: 'ABB-VIRT', name: 'Server virtualization cluster', team: 'SRV', field: 'servers', life: 5, price: 14000, run: 320, users: 0, ops: 4,
      bsvc: 'Business application hosting', apps: ['ERP', 'MES', 'PLM'], caps: ['Sales & Order Management', 'Manufacturing', 'Product Development'],
      sbb: [V('Hypervisor 4.x', null, '2014-05'), V('Hypervisor 5.x', '2011-08', '2018-09'), V('Hypervisor 6.x', '2015-03', '2022-10'), V('Hypervisor 7', '2020-04', '2025-10'), V('Hypervisor 8', '2022-10', '2027-10')],
      init: [1, 0, 0, 0, 0], ciClass: 'physical' },
    { id: 'NET', abb: 'ABB-DSW', name: 'Site and datacenter network', team: 'NET', field: 'net', life: 7, price: 2600, run: 60, users: 0, ops: 0.5,
      bsvc: 'Connectivity', apps: ['All applications'], caps: ['Collaboration & Communication', 'Manufacturing', 'Supply Chain Management'],
      sbb: [V('Network OS gen 1', null, '2017-12'), V('Network OS gen 2', '2013-06', '2023-12'), V('Network OS gen 3', '2019-06', null)],
      init: [0.8, 0.2, 0, 0].slice(0, 3), ciClass: 'physical' },
  ];
  const SVC = Object.fromEntries(SERVICES.map((s) => [s.id, s]));
  const BB_MAP = { 'BB-MWC': 'MWC', 'BB-M365A': 'MWC', 'BB-MD': 'MWC', 'BB-RDW': 'RDW', 'BB-SHOP': 'SHOP', 'BB-MWS': 'MWS', 'BB-DIR': 'MWS', 'BB-MSSQL': 'MWS',
    'BB-MLS': 'MWS', 'BB-ORA': 'MWS', 'BB-ADBKP': 'MWS', 'BB-VIRT': 'VIRT', 'BB-VIR': 'VIRT', 'BB-STO': 'VIRT', 'BB-BKP': 'VIRT', 'BB-DR': 'VIRT', 'BB-OBJ': 'VIRT',
    'BB-DSW': 'NET', 'BB-WAN': 'NET', 'BB-OT': 'NET', 'BB-IFW': 'NET', 'BB-SEG': 'NET', 'BB-RA': 'NET' };

  const TEAMS = {
    SD: { name: 'Service Desk', staff: 20, kind: 'central', what: 'First contact for incidents and requests' },
    WPS: { name: 'Workplace Services', staff: 12, kind: 'central', what: 'Office clients and workstations, standards and packaging' },
    SRV: { name: 'Server & Datacenter', staff: 12, kind: 'central', what: 'Virtual servers, virtualization, storage, backup' },
    NET: { name: 'Network', staff: 8, kind: 'central', what: 'LAN, WAN, firewalls, remote access' },
    OT: { name: 'OT Support', staff: 6, kind: 'central', what: 'Shop floor clients and plant networks' },
    SEC: { name: 'Security', staff: 4, kind: 'central', what: 'Vulnerability management, incident response' },
    AMP: { name: 'Asset & Procurement', staff: 4, kind: 'central', what: 'Buying, contracts, licenses, asset records' },
    ARC: { name: 'Architecture', staff: 3, kind: 'central', what: 'Standards (SBB), roadmaps, change advisory board' },
  };
  const PROCESSES = { inc: 'Incident management', req: 'Request fulfilment', chg: 'Change enablement', prb: 'Problem management', ast: 'Asset & configuration management' };
  const COST = { central: 24000, site: 19000, training: 120000, discovery: [0, 60000, 180000] };
  const CAB = { light: { label: 'Light', hours: 0.1, lead: 3, cfr: 0.06 }, standard: { label: 'Standard', hours: 0.5, lead: 8, cfr: 0.025 }, strict: { label: 'Strict', hours: 1.6, lead: 21, cfr: 0.012 } };
  const PATCH = { slow: { label: 'Quarterly', decay: 0.35, hours: 0.01 }, rings: { label: 'Rings (staged)', decay: 0.6, hours: 0.02 }, fast: { label: 'Immediate, all at once', decay: 0.8, hours: 0.015 } };
  const GOV = { local: { label: 'Site autonomy', shadow: 1.6, detect: 0.7, sat: 4 }, balanced: { label: 'Balanced', shadow: 1, detect: 1, sat: 0 }, central: { label: 'Central enforcement', shadow: 0.5, detect: 1.35, sat: -4 } };

  function rngFrom(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- new game ----------
  function newGame(data, seed) {
    seed = seed || 20100101;
    const scale = 0.8; // the company was about 20 % smaller in 2010
    const sites = data.sites.map((s) => {
      const fleet = {};
      for (const sv of SERVICES) {
        let n = s[sv.field] || 0;
        if (sv.id === 'MWS' && n === 0 && s.servers > 0) n = s.servers * 3; // local VMs in plants and R&D
        n = Math.round(n * scale);
        if (n === 0) continue;
        fleet[sv.id] = { n, v: sv.init.map((f) => n * f), age: sv.virtual ? 0 : sv.life * 0.55 };
      }
      const devices = sum(Object.values(fleet).map((f) => f.n));
      return { code: s.code, name: s.name, type: s.type, region: s.region, city: s.city, lat: s.lat, lon: s.lon, fleet,
        staff: Math.max(1, Math.round(devices / 300)), shadow: Math.round(devices * 0.01), lead: 5, mttr: 1, sat: 70, incidents: 0, health: 1 };
    });
    const st = {
      version: 1, seed, q: 0, sites,
      teams: Object.fromEntries(Object.entries(TEAMS).map(([k, t]) => [k, { staff: t.staff, load: 0.8 }])),
      maturity: { inc: 1.5, req: 1.2, chg: 1.5, prb: 1, ast: 1.2 },
      levers: { cycleClient: 5, cycleServer: 5, cycleNet: 8, cab: 'standard', patch: 'slow', gov: 'local', discovery: 0, siteRatio: 300,
        migrate: {}, train: {}, standard: { MWC: 1, RDW: 1, SHOP: 1, MWS: 1, VIRT: 0, NET: 0 } },
      flags: {}, vendor: { MWC: 1, RDW: 1, SHOP: 1, MWS: 1, VIRT: 1, NET: 1 }, ext: {}, supply: 1, supplyUntil: -1, extendLife: -1,
      exposure: {}, projects: [], complianceDebt: 0, cmdb: 0.55, sat: 70, avail: 99.8, risk: 40, spentYear: 0,
      budgetYear: 0, cash: 0, history: [], adrs: [], log: [], pending: [], seen: {}, score: 0, done: false,
    };
    queueEvents(st, data);
    calibrate(st);
    return st;
  }

  // dry run of the first quarter: size teams to about 85 % load and set the budget to what that costs
  function calibrate(st) {
    const dry = JSON.parse(JSON.stringify(st));
    dry.budgetYear = 1; const r = step(dry);
    for (const [k, t] of Object.entries(r.teams)) st.teams[k].staff = Math.max(2, Math.round((t.run + t.chg) / (FTE_HOURS * 0.85)));
    st.sites.forEach((s) => { const x = r.sites[s.code]; s.staff = Math.max(1, Math.ceil(s.staff * x.load / 0.85)); });
    const dry2 = JSON.parse(JSON.stringify(st)); dry2.budgetYear = 1; const r2 = step(dry2);
    st.budgetYear = Math.round(r2.cost.total * 4 * 1.03 / 1e5) * 1e5;
    st.devicesLastYear = sum(st.sites.map(devicesAt));
  }

  function devicesAt(site) { return sum(Object.values(site.fleet).map((f) => f.n)); }
  function usersAt(site) { let u = 0; for (const [id, f] of Object.entries(site.fleet)) u += f.n * SVC[id].users; return u; }
  function cycleFor(st, sv) { return sv.id === 'MWC' || sv.id === 'RDW' || sv.id === 'SHOP' ? st.levers.cycleClient + (sv.id === 'SHOP' ? 2 : 0) : sv.id === 'NET' ? st.levers.cycleNet : st.levers.cycleServer; }
  function eolCount(st, svId, f, q) {
    const sbb = SVC[svId].sbb; let n = 0;
    f.v.forEach((c, i) => { if (sbb[i].eol <= q && !(st.ext[svId + ':' + i] > q)) n += c; });
    return n;
  }
  function eolRaw(svId, f, q) { const sbb = SVC[svId].sbb; let n = 0; f.v.forEach((c, i) => { if (sbb[i].eol <= q) n += c; }); return n; }

  function estimateCost(st) {
    let c = 0;
    for (const t of Object.values(st.teams)) c += t.staff * COST.central;
    for (const s of st.sites) {
      c += s.staff * COST.site;
      for (const [id, f] of Object.entries(s.fleet)) {
        const sv = SVC[id];
        c += f.n * sv.run * st.vendor[id];
        if (!sv.virtual) c += f.n / (cycleFor(st, sv) * 4) * sv.price;
      }
    }
    return c;
  }

  // ---------- events ----------
  function queueEvents(st, data) { st.events = data.events.filter((e) => e.q <= LAST_Q).map((e) => e.id); st.eventData = Object.fromEntries(data.events.map((e) => [e.id, e])); }
  function eventsForQuarter(st) { return st.events.map((id) => st.eventData[id]).filter((e) => e.q === st.q); }
  function servicesOf(ev) { const set = new Set(); ev.bbs.forEach((b) => { if (BB_MAP[b]) set.add(BB_MAP[b]); }); return [...set]; }
  function sitesMatching(st, ev) {
    const locs = ev.locs.join(',');
    if (!locs || /ALL|all/.test(locs)) return st.sites;
    return st.sites.filter((s) => ev.locs.some((l) => l === s.code || (l === 'DC' && s.type === 'Datacenter') || (l === 'OFFICE' && s.type === 'Office') ||
      (l === 'PLANT' && s.type === 'Plant') || (l === 'RD' && s.type === 'R&D Lab') || (l === 'EU' && s.region === 'EMEA' && !/Dubai|Johannesburg|Zurich/.test(s.city)) ||
      (l === 'DE' && ['Munich', 'Frankfurt', 'Hamburg', 'Berlin', 'Ingolstadt'].includes(s.city)) || (l === 'EMEA' && s.region === 'EMEA') || (l === 'CHI-' && s.code.startsWith('CHI'))));
  }
  // CMDB quality decides how precisely you know the affected population.
  function knownCount(st, real) {
    if (st.cmdb >= 0.85) return { text: String(Math.round(real)), exact: true };
    const spread = (1 - st.cmdb) * 0.9, lo = Math.round(real * (1 - spread)), hi = Math.round(real * (1 + spread));
    return { text: lo + ' to ' + hi, exact: false };
  }
  // devices of a service on SBB versions with eol <= q+lookahead
  function affected(st, svId, lookahead, sites) {
    let n = 0; const at = new Set();
    for (const s of sites || st.sites) { const f = s.fleet[svId]; if (!f) continue; const c = eolRaw(svId, f, st.q + (lookahead || 0)); if (c >= 0.5) { n += c; at.add(s.code); } }
    return { n, sites: at.size };
  }

  const fmtEur = (v) => (Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + ' M€' : Math.round(v / 1e3) + ' k€');

  // A decision card: options have id, label, detail and an effect applied when chosen.
  function cardFor(st, ev) {
    const svs = servicesOf(ev);
    const sites = sitesMatching(st, ev);
    const ctx = [];
    const opt = (id, label, detail, fx) => ({ id, label, detail, fx });
    const special = SPECIAL[ev.id];
    if (special) return Object.assign({ ev, ctx }, special(st, ev, svs, sites, ctx));
    if (ev.cat === 'EOL') {
      if (!svs.length) return null;
      const lines = svs.map((id) => { const a = affected(st, id, 1, sites); return a.n >= 0.5 ? { id, a } : null; }).filter(Boolean);
      if (!lines.length) { ctx.push('Your estate has nothing left on the retiring versions. Good planning pays off here.'); return { ev, ctx, info: true }; }
      let devs = 0;
      lines.forEach(({ id, a }) => { devs += a.n; ctx.push(SVC[id].name + ': ' + knownCount(st, a.n).text + ' CIs at ' + a.sites + ' sites still on the retiring version.'); });
      if (st.cmdb < 0.85) ctx.push('Your CMDB is only about ' + Math.round(st.cmdb * 100) + ' % accurate, so the numbers are a range.');
      const ext = devs * 120, proj = 150000 + devs * 60;
      return { ev, ctx, options: [
        opt('migrate', 'Start a migration programme now', 'Project ' + fmtEur(proj) + ', moves the fleet to the current standard over the next quarters. Uses team and site IT capacity.',
          (s) => { lines.forEach(({ id }) => { s.levers.migrate[id] = true; liftStandard(s, id); }); spend(s, proj, 'Migration programme ' + ev.title); }),
        opt('ext', 'Buy extended support for one year', fmtEur(ext) + ' for security patches on the old version. Buys time, fixes nothing.',
          (s) => { lines.forEach(({ id }) => { SVC[id].sbb.forEach((b, i) => { if (b.eol <= s.q + 1) s.ext[id + ':' + i] = s.q + 4; }); }); spend(s, ext, 'Extended support ' + ev.title); }),
        opt('accept', 'Accept the risk', 'No cost now. Unpatched systems raise risk and attract attacks.', () => {}),
      ] };
    }
    if (ev.cat === 'SEC') {
      const exposed = svs.length ? svs : ['MWC', 'MWS', 'NET'];
      return { ev, ctx: ctx.concat(['Affected: ' + exposed.map((id) => SVC[id].name).join(', ') + '.',
        'Your CMDB knows about ' + Math.round(st.cmdb * 100) + ' % of the estate. Whatever it misses stays unpatched.']), options: [
        opt('emergency', 'Emergency change: patch now', 'Teams drop other work this quarter. With light change control, some patches break things.',
          (s) => { exposed.forEach((id) => { s.exposure[id] = (s.exposure[id] || 0) + 0.15 * (1 - s.cmdb); }); s.surge = (s.surge || 0) + 0.25; s.emergency = (s.emergency || 0) + 1; }),
        opt('isolate', 'Isolate exposed systems, patch in the next cycle', 'Some services are restricted for a few weeks. Users notice.',
          (s) => { exposed.forEach((id) => { s.exposure[id] = (s.exposure[id] || 0) + 0.35; }); s.satHit = (s.satHit || 0) + 4; }),
        opt('wait', 'Wait for the regular patch cycle', 'No extra effort. Exposure lasts as long as your patch cycle.',
          (s) => { exposed.forEach((id) => { s.exposure[id] = (s.exposure[id] || 0) + 0.8; }); }),
      ] };
    }
    if (ev.cat === 'VEN') {
      const id = svs[0] || 'MWS';
      return { ev, ctx: ctx.concat([SVC[id].name + ' run cost today: ' + fmtEur(runCost(st, id) * 4) + ' per year.']), options: [
        opt('pay', 'Accept the new terms', 'Run cost for ' + SVC[id].name + ' rises by 15 %.', (s) => { s.vendor[id] *= 1.15; }),
        opt('negotiate', 'Negotiate a three-year deal', 'Rise limited to 7 %, but you are locked in.', (s) => { s.vendor[id] *= 1.07; s.flags['lock_' + id] = s.q + 12; }),
        opt('exit', 'Start an exit project to an alternative', 'Project ' + fmtEur(600000) + ' over four quarters, then 5 % cheaper than today.', (s) => { startProject(s, 'Exit: ' + ev.title, 600000, 4, 'ARC', 'vendor:' + id + ':0.95'); }),
      ] };
    }
    if (ev.cat === 'REG') {
      const cost = Math.round((180000 + 400000 * (1 - st.cmdb)) / 1e4) * 1e4;
      return { ev, ctx: ctx.concat(['Evidence needs a reliable inventory. With your CMDB at ' + Math.round(st.cmdb * 100) + ' %, a full programme costs ' + fmtEur(cost) + '.']), options: [
        opt('full', 'Compliance programme with evidence from the CMDB', fmtEur(cost) + ', Security and Architecture busy for two quarters.', (s) => { startProject(s, 'Compliance: ' + ev.title, cost, 2, 'SEC'); }),
        opt('min', 'Minimum: policies and documents only', fmtEur(60000) + '. Holds until the first audit.', (s) => { spend(s, 60000, 'Compliance minimum ' + ev.title); s.complianceDebt += 1; }),
        opt('later', 'Postpone', 'No cost now. Audit findings and fines become likely later.', (s) => { s.complianceDebt += 2; }),
      ] };
    }
    if (ev.cat === 'SUP') {
      return { ev, ctx: ctx.concat(['Hardware will be scarce and expensive for a while.']), options: [
        opt('stock', 'Buy ahead and build stock', 'Capex now (' + fmtEur(refreshCapex(st) * 2) + '), refresh continues as planned.', (s) => { spend(s, refreshCapex(s) * 2, 'Stock build ' + ev.title); s.stock = s.q + 4; }),
        opt('extend', 'Extend device lifetime by one year', 'No purchases for four quarters. Ageing fleet means more incidents.', (s) => { s.extendLife = s.q + 4; }),
        opt('wait', 'Wait and buy when needed', 'Only about half of planned refreshes arrive, at 20 % higher prices.', (s) => { s.supply = 0.5; s.supplyUntil = s.q + 4; s.priceUp = s.q + 4; }),
      ] };
    }
    if (ev.cat === 'REL') {
      const id = svs[0];
      if (!id) return null;
      const sbb = SVC[id].sbb, newest = newestReleased(st, id);
      if (newest <= st.levers.standard[id]) return null;
      return { ev, ctx: ctx.concat([SVC[id].name + ': current standard is ' + sbb[st.levers.standard[id]].v + ', new is ' + sbb[newest].v + '.']), options: [
        opt('adopt', 'Make it the new standard now', 'Refreshes land on ' + sbb[newest].v + ' from now on. Early versions bring extra incidents for a while.', (s) => { s.levers.standard[id] = newest; s.flags['early_' + id] = s.q + 3; }),
        opt('pilot', 'Pilot first, standard in a year', 'Architecture runs a pilot. The standard switches automatically in four quarters.', (s) => { s.scheduled = (s.scheduled || []).concat([{ q: s.q + 4, id, v: newest }]); }),
        opt('skip', 'Stay on the current standard', 'No effort now. The gap to the vendor grows.', () => {}),
      ] };
    }
    if (ev.adr) {
      return { ev, ctx: ctx.concat([ev.effect]), options: [
        opt('invest', 'Invest in resilience', fmtEur(400000) + ' project: second site, remote access and tested recovery.', (s) => { startProject(s, 'Resilience: ' + ev.title, 400000, 2, 'SRV', 'flag:resilient,remoteReady'); }),
        opt('note', 'Take note, no action', 'No cost. You rely on luck.', () => {}),
      ] };
    }
    return null;
  }

  const SPECIAL = {
    'EV-002': (st) => ({ ctx: ['Malware that targets production controllers through Windows engineering PCs and USB sticks.'], options: [
      { id: 'segment', label: 'Separate OT and office networks in every plant', detail: fmtEur(900000) + ', Network and OT busy for three quarters.', fx: (s) => startProject(s, 'OT network segmentation', 900000, 3, 'NET', 'flag:otSegmented') },
      { id: 'usb', label: 'Block USB on shop floor clients only', detail: fmtEur(80000) + '. Cheap, but networks stay flat.', fx: (s) => { spend(s, 80000, 'USB control'); s.flags.usb = true; } },
      { id: 'none', label: 'This is a problem for power plants, not for us', detail: 'No cost.', fx: () => {} }] }),
    'EV-030': (st) => ({ ctx: ['A wiper spread through directory credentials and wiped whole companies, including their backups.'], options: [
      { id: 'immutable', label: 'Immutable backup and directory recovery plan', detail: fmtEur(700000) + ' project over two quarters.', fx: (s) => startProject(s, 'Immutable backup', 700000, 2, 'SRV', 'flag:immutableBackup') },
      { id: 'tier', label: 'Tier model for admin accounts only', detail: fmtEur(150000) + '. Slows attackers, does not help with recovery.', fx: (s) => { spend(s, 150000, 'Admin tier model'); s.flags.tierModel = true; } },
      { id: 'none', label: 'Our backups are fine', detail: 'No cost. Untested.', fx: () => {} }] }),
    'EV-042': (st) => {
      const office = sum(st.sites.map((s) => (s.fleet.MWC ? s.fleet.MWC.n : 0)));
      const ready = st.flags.remoteReady;
      return { ctx: ['Offices close. ' + Math.round(office) + ' office users have to work from home next week.', ready ? 'You invested in remote access earlier. It scales.' : 'Remote access was sized for 10 % of staff.'], options: [
        { id: 'all', label: 'Remote access and cloud collaboration for everyone, now', detail: fmtEur(ready ? 400000 : 1800000) + '. Workplace, Network and site IT run hot for a quarter.', fx: (s) => { spend(s, ready ? 400000 : 1800000, 'Remote work for all'); s.surge = (s.surge || 0) + 0.3; s.flags.remoteReady = true; } },
        { id: 'key', label: 'Remote access for key staff only', detail: fmtEur(300000) + '. The rest finds their own way, with private tools.', fx: (s) => { spend(s, 300000, 'Remote work key staff'); s.shadowBoost = (s.shadowBoost || 0) + 0.04; s.satHit = (s.satHit || 0) + 10; } },
        { id: 'wait', label: 'Wait, this will be over in a few weeks', detail: 'No cost now.', fx: (s) => { s.shadowBoost = (s.shadowBoost || 0) + 0.08; s.satHit = (s.satHit || 0) + 18; } }] };
    },
    'EV-075': (st) => ({ ctx: ['Recession. Finance cuts the IT budget by 8 % starting now.'], options: [
      { id: 'staff', label: 'Cut central staff by 10 %', detail: 'Saves money fast. Teams get busier.', fx: (s) => { s.budgetYear *= 0.92; for (const t of Object.values(s.teams)) t.staff = Math.max(1, Math.round(t.staff * 0.9)); } },
      { id: 'refresh', label: 'Stretch refresh cycles by one year', detail: 'Saves capex. Fleet ages.', fx: (s) => { s.budgetYear *= 0.92; s.levers.cycleClient += 1; s.levers.cycleServer += 1; } },
      { id: 'over', label: 'Keep everything and overspend', detail: 'Finance will remember.', fx: (s) => { s.budgetYear *= 0.92; s.flags.cfoAngry = true; } }] }),
    'EV-090': (st) => ({ ctx: ['The virtualization vendor was bought. New bundles only, per core. Your run cost for virtualization would more than double.'], options: [
      { id: 'pay', label: 'Pay', detail: 'Virtualization run cost x2.5.', fx: (s) => { s.vendor.VIRT *= 2.5; } },
      { id: 'deal', label: 'Three-year deal', detail: 'x1.8 and locked in until 2026.', fx: (s) => { s.vendor.VIRT *= 1.8; s.flags.lock_VIRT = s.q + 12; } },
      { id: 'exit', label: 'Exit to another platform', detail: fmtEur(2500000) + ', Server & Datacenter busy for eight quarters, then x1.1.', fx: (s) => { s.vendor.VIRT *= 1.6; startProject(s, 'Virtualization platform exit', 2500000, 8, 'SRV', 'vendorSet:VIRT:1.1'); } }] }),
    'EV-098': (st) => {
      const mode = st.levers.patch;
      const share = mode === 'fast' ? 0.9 : mode === 'rings' ? 0.15 : 0.6;
      return { ctx: ['A faulty security agent update crashed Windows machines worldwide.', 'Your rollout mode: ' + PATCH[mode].label + '. About ' + Math.round(share * 100) + ' % of your Windows clients went down.'],
        onShow: (s) => { if (s.seen['EV-098']) return; s.seen['EV-098'] = true; s.outage = (s.outage || []).concat([{ share, hours: 14, svcs: ['MWC', 'RDW', 'SHOP'], why: 'Faulty security agent update' }]); },
        options: [
          { id: 'rings', label: 'Staged rings for all updates, including security tools', detail: 'Switch rollout mode to rings.', fx: (s) => { s.levers.patch = 'rings'; } },
          { id: 'keep', label: 'Keep the current mode', detail: 'It was the vendor, not us.', fx: () => {} }] };
    },
  };

  function newestReleased(st, id) { return SVC[id].sbb.reduce((b, x, i) => (x.rel <= st.q ? i : b), 0); }
  function liftStandard(st, id) { const cur = st.levers.standard[id]; if (SVC[id].sbb[cur].eol <= st.q + 6) st.levers.standard[id] = Math.max(cur, newestReleased(st, id)); }

  // Architecture notices new versions the catalogue does not announce
  function syntheticReleases(st) {
    const out = [];
    for (const sv of SERVICES) sv.sbb.forEach((b, i) => {
      if (b.rel !== st.q || i <= st.levers.standard[sv.id]) return;
      const known = st.events.some((id) => { const e = st.eventData[id]; return e.q === st.q && e.cat === 'REL' && servicesOf(e).includes(sv.id); });
      if (!known) out.push({ id: 'ARC-' + sv.id + '-' + i, q: st.q, cat: 'REL', title: b.v + ' is available', desc: 'Architecture reports that ' + b.v + ' is generally available for ' + sv.name + '.', effect: '', adr: 'ADR: Standard for ' + sv.name, bbs: [sv.abb.replace('ABB', 'BB')], locs: ['ALL'], source: '' });
    });
    return out;
  }

  // ---------- money and projects ----------
  function spend(st, eur, why) { st.cash += eur; st.log.push({ q: st.q, kind: 'cost', text: why + ': ' + fmtEur(eur) }); }
  function startProject(st, name, cost, quarters, team, fx) { st.projects.push({ name, cost, left: quarters, total: quarters, team, fx: fx || '' }); }
  function projectDone(st, p) {
    const [kind, a, b] = p.fx.split(':');
    if (kind === 'flag') a.split(',').forEach((f) => { st.flags[f] = true; });
    if (kind === 'vendor') st.vendor[a] *= +b;
    if (kind === 'vendorSet') st.vendor[a] = +b;
  }
  function runCost(st, id) { let c = 0; for (const s of st.sites) if (s.fleet[id]) c += s.fleet[id].n * SVC[id].run * st.vendor[id]; return c; }
  function refreshCapex(st) { let c = 0; for (const s of st.sites) for (const [id, f] of Object.entries(s.fleet)) { const sv = SVC[id]; if (!sv.virtual) c += f.n / (cycleFor(st, sv) * 4) * sv.price; } return c; }

  function choose(st, card, optionId) {
    const o = card.options.find((x) => x.id === optionId);
    o.fx(st);
    st.adrs.push({ q: st.q, id: card.ev.id, title: card.ev.adr || ('Response to: ' + card.ev.title), context: card.ev.title + '. ' + card.ev.desc + ' ' + card.ctx.join(' '), decision: o.label, consequence: o.detail, alternatives: card.options.filter((x) => x !== o).map((x) => x.label) });
  }

  // ---------- one quarter ----------
  function step(st) {
    const rng = rngFrom(st.seed + st.q * 7919);
    const q = st.q, L = st.levers, M = st.maturity;
    const rep = { q, drivers: [], tickets: { inc: 0, req: 0, chg: 0 }, major: [], sites: {}, teams: {}, cost: {}, events: [] };
    const cab = CAB[L.cab], patch = PATCH[L.patch], gov = GOV[L.gov];
    // scheduled standard switches and training
    (st.scheduled || []).filter((x) => x.q === q).forEach((x) => { L.standard[x.id] = x.v; st.flags['early_' + x.id] = q + 2; });
    let training = 0;
    for (const [p, on] of Object.entries(L.train)) if (on && M[p] < 5) { M[p] = Math.min(5, M[p] + 0.25); training += COST.training; }
    // growth (business cycle from events)
    const year = START_YEAR + Math.floor(q / 4);
    const growth = year === 2020 && q % 4 === 1 ? -0.02 : year >= 2023 && year <= 2024 ? -0.002 : 0.0035;
    const incEff = 1.25 - 0.1 * M.inc, reqEff = 1.3 - 0.12 * M.req, prbF = 1.15 - 0.08 * M.prb;
    const cfr = cab.cfr * (1.2 - 0.1 * M.chg);
    const demand = Object.fromEntries(Object.keys(st.teams).map((k) => [k, { run: 0, chg: 0 }]));
    const siteDemand = {};
    const plan = []; // planned changes per site and service
    const supply = q <= st.supplyUntil ? st.supply : 1;
    const lifeExt = q <= st.extendLife;
    for (const s of st.sites) {
      const sd = siteDemand[s.code] = { run: 0, chg: 0, inc: 0, req: 0 };
      for (const [id, f] of Object.entries(s.fleet)) {
        const sv = SVC[id];
        f.n *= 1 + growth; f.v = f.v.map((c) => c * (1 + growth));
        if (!sv.virtual) f.age += 0.25;
        const eolShare = eolCount(st, id, f, q) / f.n;
        const overAge = sv.virtual ? 0 : Math.min(1, Math.max(0, f.age - sv.life) / sv.life);
        const early = st.flags['early_' + id] >= q ? 1.25 : 1;
        const incidents = f.n * 0.55 * (1 + 1.3 * overAge) * (1 + 0.9 * eolShare) * prbF * early;
        sd.inc += incidents;
        const resolverH = incidents * 1.2 * incEff;
        demand.SD.run += incidents * 0.4 * incEff;
        if (sv.siteWork) { if (id === 'SHOP') { sd.run += resolverH * 0.5; demand.OT.run += resolverH * 0.5; } else sd.run += resolverH; }
        else demand[sv.team].run += resolverH;
        demand[sv.team].run += f.n * (patch.hours + sv.ops);
        // planned changes
        const refresh = sv.virtual || lifeExt ? 0 : f.n / (cycleFor(st, sv) * 4) * supply;
        const std = L.standard[id];
        const nonStd = f.n - f.v[std] - f.v.slice(std + 1).reduce((a, b) => a + b, 0);
        let migrate = L.migrate[id] ? Math.min(Math.max(0, nonStd - refresh), f.n * (sv.virtual ? 0.12 : 0.1)) : 0;
        if (id === 'MWC' || id === 'RDW') if (SVC[id].sbb[std].v === 'Windows 11') migrate *= 0.5; // hardware requirement: only newer devices upgrade in place
        const changes = (refresh + migrate) / 40 + f.n / 250;
        plan.push({ s, id, f, refresh, migrate, changes });
        const chgH = refresh * (sv.siteWork ? 0.6 : 3) + migrate * 0.8;
        if (sv.siteWork) sd.chg += chgH; else demand[sv.team].chg += chgH;
        demand.AMP.chg += refresh * 0.25; demand.AMP.run += f.n * 0.04;
        demand.ARC.chg += changes * cab.hours * 0.5; demand[sv.team].chg += changes * cab.hours * 0.5;
        rep.tickets.inc += incidents; rep.tickets.chg += changes;
      }
      const users = usersAt(s);
      const req = users * 0.8;
      sd.req = req; rep.tickets.req += req;
      demand.SD.run += req * 0.3 * reqEff; sd.run += req * 0.7 * reqEff;
      sd.run += s.shadow * 0.3; // unmanaged devices still generate calls
      sd.cap = s.staff * FTE_HOURS;
    }
    // projects and discovery
    for (const p of st.projects) demand[p.team].chg += 380 * (p.cost / 1e6 + 0.3);
    demand.AMP.run += [0, 120, 300][L.discovery];
    demand.SEC.run += sum(Object.values(st.exposure)) * 400 + (st.emergency || 0) * 300;
    demand.SEC.run += 150 + st.complianceDebt * 20;
    const surge = 1 + (st.surge || 0);
    // load per team
    const done = {};
    for (const [k, t] of Object.entries(st.teams)) {
      const cap = t.staff * FTE_HOURS, d = demand[k];
      const run = d.run * surge, chg = d.chg;
      const free = Math.max(0, cap - run);
      done[k] = chg > 0 ? clamp(free / chg, 0, 1) : 1;
      t.load = (run + chg) / cap;
      t.mttr = Math.max(1, run / cap);
      rep.teams[k] = { load: t.load, done: done[k], cap, run, chg };
    }
    // apply changes per site
    let capex = 0, failed = 0, totalChanges = 0;
    const priceUp = q <= (st.priceUp || -1) ? 1.2 : 1;
    for (const s of st.sites) {
      const sd = siteDemand[s.code];
      const free = Math.max(0, sd.cap - sd.run * surge);
      const siteDone = sd.chg > 0 ? clamp(free / sd.chg, 0, 1) : 1;
      s.load = (sd.run * surge + sd.chg) / sd.cap;
      s.mttr = Math.max(1, sd.run * surge / sd.cap);
      rep.sites[s.code] = { load: s.load, done: siteDone, inc: sd.inc, req: sd.req };
      s.incidents = sd.inc;
    }
    for (const p of plan) {
      const sv = SVC[p.id], f = p.f, std = st.levers.standard[p.id];
      const ok = sv.siteWork ? rep.sites[p.s.code].done * (sv.id === 'SHOP' ? 0.5 + 0.5 * done.OT : 1) : done[sv.team];
      const r = p.refresh * Math.max(0.35, ok) * Math.min(1, done.AMP + 0.3), m = p.migrate * ok; // rollout partners keep a base pace
      if (r > 0) {
        const share = r / f.n;
        f.v = f.v.map((c) => c * (1 - share)); f.v[std] += r; f.age = f.age * (1 - share) + 0.1 * share; capex += r * sv.price * priceUp;
      }
      if (m > 0) { // move from oldest non-standard versions
        let left = m;
        for (let i = 0; i < std && left > 0; i++) { const t = Math.min(f.v[i], left); f.v[i] -= t; f.v[std] += t; left -= t; }
      }
      const ch = p.changes * ok + (m + r) / 200;
      totalChanges += ch;
      failed += ch * cfr * (st.emergency ? 1.5 : 1);
      if (L.migrate[p.id]) { const nonStd = f.v.slice(0, std).reduce((a, b) => a + b, 0); if (nonStd < 0.5) { /* program finished for this site */ } }
    }
    for (const id of Object.keys(L.migrate)) if (L.migrate[id]) { const rest = sum(st.sites.map((s) => (s.fleet[id] ? s.fleet[id].v.slice(0, L.standard[id]).reduce((a, b) => a + b, 0) : 0))); if (rest < 1) { L.migrate[id] = false; rep.drivers.push({ w: 3, text: SVC[id].name + ': migration programme finished, everything is on the standard.' }); } }
    // failed changes become major incidents
    const nFail = Math.round(failed + (rng() < (failed % 1) ? 1 : 0));
    for (let i = 0; i < nFail; i++) { const s = st.sites[Math.floor(rng() * st.sites.length)]; rep.major.push({ site: s.code, hours: 2 + rng() * 6, users: usersAt(s) * (0.2 + rng() * 0.5), why: 'Failed change' }); }
    // security: exposure decays with patch speed and CMDB coverage; EoL systems stay exposed
    let breach = null;
    for (const id of Object.keys(st.exposure)) {
      const ex = st.exposure[id];
      if (ex > 0.05) {
        const eolShare = sum(st.sites.map((s) => (s.fleet[id] ? eolCount(st, id, s.fleet[id], q) : 0))) / Math.max(1, sum(st.sites.map((s) => (s.fleet[id] ? s.fleet[id].n : 0))));
        const p = ex * 0.22 * (1.2 - 0.12 * M.inc) * (1 + 2 * eolShare) * (st.flags.tierModel ? 0.8 : 1) * (1 - 0.3 * done.SEC);
        if (!breach && rng() < p) breach = { id, eolShare };
      }
      st.exposure[id] = ex * (1 - patch.decay * st.cmdb * Math.min(1, done.SEC + 0.3));
      if (st.exposure[id] < 0.03) delete st.exposure[id];
    }
    // ransomware-type events: damage depends on segmentation, EoL share and backups
    const wormEv = ['EV-028', 'EV-030', 'EV-037', 'EV-110'].find((id) => st.eventData[id] && st.eventData[id].q === q);
    if (wormEv || breach) {
      const plants = st.sites.filter((s) => s.type === 'Plant');
      const eolShop = sum(plants.map((s) => (s.fleet.SHOP ? eolCount(st, 'SHOP', s.fleet.SHOP, q) : 0))) / Math.max(1, sum(plants.map((s) => (s.fleet.SHOP ? s.fleet.SHOP.n : 0))));
      let hit = wormEv ? (0.15 + 0.7 * eolShop) * (st.flags.otSegmented ? 0.25 : 1) * (st.flags.usb ? 0.85 : 1) * (1.3 - 0.15 * M.inc) : 0.5;
      if (wormEv === 'EV-030' || breach) hit = Math.max(hit, 0.3);
      const nSites = Math.round(clamp(hit, 0, 1) * (wormEv ? plants.length + 2 : 3));
      const hours = st.flags.immutableBackup ? 18 : 72 + rng() * 72;
      const pool = wormEv && wormEv !== 'EV-030' ? plants : st.sites.filter((s) => s.type !== 'Datacenter');
      for (let i = 0; i < nSites && pool.length; i++) { const s = pool[(i * 7 + q) % pool.length]; rep.major.push({ site: s.code, hours, users: usersAt(s) * 0.9, why: breach ? 'Security breach via ' + SVC[breach.id].name : 'Ransomware (' + st.eventData[wormEv].title + ')' }); }
      if (nSites > 0) { const c = nSites * (st.flags.immutableBackup ? 150000 : 650000); spend(st, c, 'Recovery after attack'); rep.drivers.push({ w: 9, text: (breach ? 'A known vulnerability was exploited (' + SVC[breach.id].name + ', ' + Math.round(breach.eolShare * 100) + ' % unsupported). ' : 'Ransomware hit ' + nSites + ' sites. ') + (st.flags.immutableBackup ? 'Immutable backups kept recovery to under a day.' : 'Without tested immutable backups recovery took days.') + (wormEv && !st.flags.otSegmented ? ' Flat plant networks let it spread.' : '') }); }
      else if (wormEv) rep.drivers.push({ w: 6, text: 'Ransomware wave passed. ' + (st.flags.otSegmented ? 'Segmented plant networks contained it.' : 'Your shop floor was up to date, so it found no way in.') });
    }
    // outages from events (e.g. faulty agent update)
    for (const o of st.outage || []) {
      for (const s of st.sites) { const u = sum(o.svcs.map((id) => (s.fleet[id] ? s.fleet[id].n * SVC[id].users : 0))) * o.share; if (u > 0) rep.major.push({ site: s.code, hours: o.hours, users: u, why: o.why }); }
      rep.drivers.push({ w: 8, text: o.why + ': ' + Math.round(o.share * 100) + ' % of Windows clients down for about ' + o.hours + ' hours, every site at once.' });
    }
    // shadow IT per site
    const totalUsers = sum(st.sites.map(usersAt));
    let shadow = 0;
    for (const s of st.sites) {
      const users = usersAt(s);
      s.lead = (2 + 6 * Math.max(0, s.load - 0.85)) * reqEff + cab.lead * 0.25 + (done.WPS < 0.7 ? 3 : 0);
      const growthS = users * 0.003 * Math.max(0, s.lead - 4) / 6 * gov.shadow * (s.sat < 60 ? 1.5 : 1) + users * (st.shadowBoost || 0);
      const detect = clamp((0.04 + 0.22 * st.cmdb + 0.05 * L.discovery) * gov.detect * clamp(1.4 - s.load, 0.2, 1), 0, 0.6);
      s.shadow = Math.max(0, s.shadow + growthS - s.shadow * detect);
      shadow += s.shadow;
    }
    // CMDB quality
    const devices = sum(st.sites.map(devicesAt));
    const cmdbTarget = clamp(0.35 + 0.07 * M.ast + [0, 0.14, 0.26][L.discovery] - 3 * shadow / devices + (L.gov === 'central' ? 0.04 : 0), 0.2, 0.98);
    st.cmdb += (cmdbTarget - st.cmdb) * 0.3 * Math.min(1, done.AMP + 0.4);
    // availability
    let downUH = 0;
    for (const mj of rep.major) downUH += mj.hours * mj.users;
    const avail = 100 - downUH / (Math.max(1, totalUsers) * 520) * 100 - 0.05 * Math.max(0, avgMttr(st) - 1);
    st.avail = Math.round(clamp(avail, 90, 99.99) * 100) / 100;
    // cost
    let staffCost = 0, run = 0, ext = 0;
    for (const t of Object.values(st.teams)) staffCost += t.staff * COST.central;
    for (const s of st.sites) { staffCost += s.staff * COST.site; for (const [id, f] of Object.entries(s.fleet)) run += f.n * SVC[id].run * st.vendor[id]; }
    for (const [k, until] of Object.entries(st.ext)) if (until > q) { const [id, i] = k.split(':'); ext += sum(st.sites.map((s) => (s.fleet[id] ? s.fleet[id].v[+i] : 0))) * 30; }
    let proj = 0;
    for (const p of st.projects) { proj += p.cost / p.total; p.left -= done[p.team] > 0.5 ? 1 : 0.5; }
    const finished = st.projects.filter((p) => p.left <= 0);
    finished.forEach((p) => { projectDone(st, p); rep.drivers.push({ w: 4, text: 'Project finished: ' + p.name + '.' }); });
    st.projects = st.projects.filter((p) => p.left > 0);
    const disc = COST.discovery[L.discovery];
    const oneOff = st.cash; st.cash = 0;
    const total = staffCost + run + capex + ext + proj + disc + training + oneOff;
    rep.cost = { staff: staffCost, run, capex, ext, proj, disc, training, oneOff, total, budget: st.budgetYear / 4 };
    st.spentYear += total;
    // risk
    let eolW = 0, nW = 0, drift = 0;
    for (const s of st.sites) for (const [id, f] of Object.entries(s.fleet)) {
      const w = SVC[id].virtual || id === 'VIRT' || id === 'NET' ? 3 : 1;
      eolW += eolCount(st, id, f, q) * w; nW += f.n * w;
      drift += f.v.slice(0, st.levers.standard[id]).reduce((a, b) => a + b, 0);
    }
    const eolShare = eolW / nW, exposure = clamp(sum(Object.values(st.exposure)) / 2, 0, 1), shadowShare = shadow / devices;
    st.risk = Math.round(100 * clamp(0.45 * Math.min(1, eolShare * 2.5) + 0.2 * exposure + 0.15 * Math.min(1, shadowShare * 12) + 0.12 * (1 - st.cmdb) + 0.08 * Math.min(1, st.complianceDebt / 6), 0, 1));
    // satisfaction
    const avgLead = sum(st.sites.map((s) => s.lead * usersAt(s))) / Math.max(1, totalUsers);
    const clientEol = (() => { let e = 0, n = 0; for (const s of st.sites) for (const id of ['MWC', 'RDW']) if (s.fleet[id]) { e += eolCount(st, id, s.fleet[id], q); n += s.fleet[id].n; } return n ? e / n : 0; })();
    const clientAge = (() => { let a = 0, n = 0; for (const s of st.sites) if (s.fleet.MWC) { a += s.fleet.MWC.age * s.fleet.MWC.n; n += s.fleet.MWC.n; } return n ? a / n : 0; })();
    const satTarget = 86 - 14 * (avgMttr(st) - 1) - 1.3 * Math.max(0, avgLead - 3) - Math.max(0, 99.8 - st.avail) * 25 - 6 * Math.max(0, clientAge - 4) - 10 * clientEol + gov.sat - (st.satHit || 0);
    st.sat = Math.round(clamp(st.sat + (satTarget - st.sat) * 0.45, 0, 100));
    for (const s of st.sites) { s.sat = clamp(st.sat - 10 * (s.mttr - 1) - Math.max(0, s.lead - 6) + gov.sat, 0, 100); s.health = clamp(1 - 0.5 * (s.mttr - 1) - siteEol(st, s) * 1.5 - 4 * s.shadow / Math.max(1, devicesAt(s)) - (rep.major.some((m) => m.site === s.code) ? 0.3 : 0), 0, 1); }
    // compliance audit
    if (q % 4 === 3 && st.complianceDebt > 0 && rng() < 0.12 * st.complianceDebt) { const fine = 250000 * st.complianceDebt; spend(st, fine, 'Audit finding and fine'); st.complianceDebt = Math.max(0, st.complianceDebt - 2); rep.drivers.push({ w: 7, text: 'An audit found gaps from postponed regulation. Fine and rework: ' + fmtEur(fine) + '.' }); }
    // explain what happened
    explain(st, rep, { done, demand, cab, cfr, nFail, eolShare, shadowShare, avgLead, clientAge, clientEol, drift, devices, total, totalChanges });
    // year end
    if (q % 4 === 3) {
      const over = st.spentYear - st.budgetYear;
      rep.yearEnd = { spent: st.spentYear, budget: st.budgetYear, over };
      const devGrowth = devices / Math.max(1, st.devicesLastYear || devices);
      st.devicesLastYear = devices;
      st.budgetYear = Math.round(st.budgetYear * 1.03 * devGrowth * (over > 0.05 * st.budgetYear || st.flags.cfoAngry ? 0.97 : 1) / 1e5) * 1e5;
      st.flags.cfoAngry = false;
      st.spentYear = 0;
    }
    // KPIs, score
    const kpi = { q, sat: st.sat, avail: st.avail, risk: st.risk, cmdb: Math.round(st.cmdb * 100), shadow: Math.round(shadow), eol: Math.round(eolShare * 1000) / 10, drift: Math.round(drift / devices * 1000) / 10, cost: total, budget: st.budgetYear / 4, inc: Math.round(rep.tickets.inc), req: Math.round(rep.tickets.req), chg: Math.round(rep.tickets.chg), major: rep.major.length, devices: Math.round(devices) };
    kpi.score = Math.round(clamp(0.3 * st.sat + 0.3 * (100 - st.risk) + 0.25 * clamp((st.avail - 99) * 100, 0, 100) + 0.15 * clamp(100 - Math.max(0, total / (st.budgetYear / 4) - 1) * 400, 0, 100), 0, 100));
    rep.kpi = kpi;
    st.history.push(kpi);
    // reset one-quarter effects
    st.surge = 0; st.emergency = 0; st.satHit = 0; st.shadowBoost = 0; st.outage = [];
    st.lastReport = rep;
    st.q += 1;
    if (st.q > LAST_Q) st.done = true;
    return rep;
  }

  function avgMttr(st) { let m = 0, n = 0; for (const s of st.sites) { const u = usersAt(s); m += s.mttr * u; n += u; } for (const t of Object.values(st.teams)) { m += (t.mttr || 1) * 50; n += 50; } return n ? m / n : 1; }
  function siteEol(st, s) { let e = 0, n = 0; for (const [id, f] of Object.entries(s.fleet)) { e += eolCount(st, id, f, st.q); n += f.n; } return n ? e / n : 0; }

  function explain(st, rep, x) {
    const D = (w, text) => rep.drivers.push({ w, text });
    const hot = Object.entries(rep.teams).filter(([, t]) => t.load > 1.05).sort((a, b) => b[1].load - a[1].load);
    if (hot.length) D(5 + hot[0][1].load, hot.map(([k, t]) => TEAMS[k].name + ' at ' + Math.round(t.load * 100) + ' %').join(', ') + '. Overloaded teams finish incidents late and push planned changes into the next quarter' + (hot.some(([, t]) => t.done < 0.6) ? ', so refreshes and migrations stall.' : '.'));
    const hotSites = st.sites.filter((s) => rep.sites[s.code].load > 1.1);
    if (hotSites.length) D(4 + hotSites.length / 5, hotSites.length + ' site IT teams are overloaded (' + hotSites.slice(0, 4).map((s) => s.code).join(', ') + (hotSites.length > 4 ? ', ...' : '') + '). Requests wait longer, people start helping themselves.');
    if (x.nFail >= 2) D(3 + x.nFail, x.nFail + ' changes failed and caused outages. Change control is ' + x.cab.label.toLowerCase() + ', change maturity ' + st.maturity.chg.toFixed(1) + ' of 5.');
    if (x.eolShare > 0.08) D(4 + x.eolShare * 10, Math.round(x.eolShare * 100) + ' % of the estate (weighted) runs on unsupported versions. No patches, more incidents, open door for attacks.');
    if (x.shadowShare > 0.03) D(3 + x.shadowShare * 40, Math.round(x.shadowShare * x.devices) + ' unmanaged devices (shadow IT) at the sites. Average request lead time ' + x.avgLead.toFixed(0) + ' days. Site IT is accountable for them.');
    if (x.clientAge > 4.5) D(3, 'Office laptops are on average ' + x.clientAge.toFixed(1) + ' years old. Users notice.');
    if (st.cmdb < 0.6) D(3, 'CMDB accuracy ' + Math.round(st.cmdb * 100) + ' %. Impact analysis is guesswork, patches miss systems nobody knows about.');
    if (x.total > rep.cost.budget * 1.08) D(4, 'Spending ' + fmtEur(x.total) + ' against a quarterly budget of ' + fmtEur(rep.cost.budget) + '. Finance is watching.');
    if (x.drift / x.devices > 0.35) D(2, Math.round(x.drift / x.devices * 100) + ' % of CIs are not on the standard building block (compliance drift, owned by the service owners).');
    rep.drivers.sort((a, b) => b.w - a.w);
  }

  // which events need a decision this quarter
  function cardsForQuarter(st) {
    const cards = [], news = [];
    for (const ev of eventsForQuarter(st).concat(syntheticReleases(st))) {
      const c = cardFor(st, ev);
      if (c && c.options) cards.push(c); else news.push({ ev, note: c && c.info ? c.ctx[0] : '' });
    }
    return { cards, news };
  }

  // layer view for a site (or the whole estate when site is null)
  function layers(st, site) {
    const sites = site ? [site] : st.sites;
    const svc = SERVICES.map((sv) => {
      let n = 0, eol = 0, nonStd = 0; const byV = sv.sbb.map(() => 0); let collections = 0;
      for (const s of sites) { const f = s.fleet[sv.id]; if (!f) continue; collections++; n += f.n; eol += eolCount(st, sv.id, f, st.q); f.v.forEach((c, i) => { byV[i] += c; }); nonStd += f.v.slice(0, st.levers.standard[sv.id]).reduce((a, b) => a + b, 0); }
      return { sv, n, eol, nonStd, byV, collections, health: n ? clamp(1 - 1.8 * eol / n - 0.4 * nonStd / n, 0, 1) : 1 };
    }).filter((x) => x.n > 0);
    return svc;
  }

  const api = { START_YEAR, LAST_Q, SERVICES, SVC, TEAMS, PROCESSES, CAB, PATCH, GOV, COST, qOf, qLabel, newGame, step, cardsForQuarter, choose, layers, devicesAt, usersAt, eolCount, siteEol, fmtEur, estimateCost, refreshCapex };
  if (typeof module !== 'undefined') module.exports = api; else root.SimModel = api;
})(this);
