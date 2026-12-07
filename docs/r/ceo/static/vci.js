// CI collection builder: form rows <-> rule JSON, live preview via /api/vci/preview
(function () {
  const fields = window.VCI_FIELDS, ops = window.VCI_OPS;
  const ta = document.getElementById('rule_json'), conds = document.getElementById('conds');
  const match = document.getElementById('match'), loc = document.getElementById('loc'), bb = document.getElementById('bb');
  const vname = document.getElementById('vname');
  let rule;
  try { rule = JSON.parse(ta.value || '{}'); } catch (e) { rule = { match: 'all', conditions: [] }; }
  rule.conditions = rule.conditions || [];
  match.value = rule.match || 'all';

  function valToText(v) { return Array.isArray(v) ? v.join(', ') : (v === undefined || v === null ? '' : String(v)); }
  function textToVal(t, op, kind) {
    if (op === 'in' || op === 'not_in') return t.split(',').map(s => s.trim()).filter(Boolean);
    if (kind === 'bool') return /^(1|true|yes|ja)$/i.test(t.trim());
    return t;
  }
  function render() {
    conds.innerHTML = '';
    rule.conditions.forEach((c, i) => {
      const row = document.createElement('div'); row.className = 'cond';
      const f = document.createElement('select');
      fields.forEach(x => { const o = new Option(x.label + '  (' + x.key + ')', x.key); f.add(o); }); f.value = c.field;
      const o = document.createElement('select'); ops.forEach(x => o.add(new Option(x, x))); o.value = c.op || 'eq';
      const v = document.createElement('input'); v.value = valToText(c.value);
      const del = document.createElement('button'); del.type = 'button'; del.className = 'ghost small'; del.textContent = '✕';
      const sync = () => {
        const kind = (fields.find(x => x.key === f.value) || {}).kind;
        rule.conditions[i] = { field: f.value, op: o.value, value: textToVal(v.value, o.value, kind) }; update();
      };
      f.onchange = sync; o.onchange = sync; v.oninput = sync;
      del.onclick = () => { rule.conditions.splice(i, 1); render(); update(); };
      row.append(f, o, v, del); conds.append(row);
    });
  }
  let timer;
  function update() {
    rule.match = match.value; ta.value = JSON.stringify(rule, null, 2);
    clearTimeout(timer); timer = setTimeout(preview, 250);
  }
  async function preview() {
    const err = document.getElementById('perror');
    const res = await fetch('/api/vci/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rule_json: ta.value, location_code: loc.value }) });
    const data = await res.json();
    if (!res.ok) { err.hidden = false; err.textContent = data.error || 'Fehler'; return; }
    err.hidden = true;
    document.getElementById('pcount').textContent = data.count;
    document.getElementById('psql').textContent = data.sql;
    const esc = s => (s === null || s === undefined) ? '' : String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    document.getElementById('pbody').innerHTML = data.members.map(m =>
      `<tr><td><a href="/t/asset/asset/row/${esc(m.asset_id)}">${esc(m.asset_id)}</a></td><td><a href="/t/cmdb/ci/row/${esc(m.instance_id)}">${esc(m.ci_name)}</a></td>` +
      `<td>${esc(m.asset_status)}</td><td>${esc(m.os_name)}</td><td>${esc(m.os_eol_date)}</td><td>${esc(m.location_code)}</td></tr>`).join('');
  }
  function suggestName() {
    if (vname.value) return;
    const b = bb.options[bb.selectedIndex], l = loc.options[loc.selectedIndex];
    if (b && b.value && l && l.value) vname.value = 'Virtual ' + b.text.replace(/\s*\(VM\)/, '') + ' ' + (l.dataset.city || l.value);
  }
  document.getElementById('addc').onclick = () => {
    rule.conditions.push({ field: 'asset.location_code', op: 'eq', value: '{location_code}' }); render(); update();
  };
  match.onchange = update; loc.onchange = () => { suggestName(); update(); }; bb.onchange = suggestName;
  ta.addEventListener('change', () => { try { rule = JSON.parse(ta.value); rule.conditions = rule.conditions || []; match.value = rule.match || 'all'; render(); preview(); } catch (e) {} });
  render(); if (!document.querySelector('#pbody tr')) preview();
})();
