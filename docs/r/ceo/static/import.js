/* AS-IS import: profile, field mapping, preview (in the browser, plus the server's insert/update check), import. */
(function () {
  const root = document.getElementById("imp");
  if (!root) return;
  const BOOT = JSON.parse(document.getElementById("imp-boot").textContent);
  const STATIC = root.dataset.static === "1", MAY = root.dataset.may === "1";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let columns = [], data = [], text = "", fileName = "";

  // ---------------------------------------------------------------- CSV
  function detect(t) {
    const head = t.split(/\r?\n/)[0] || "";
    const counts = [",", ";", "\t", "|"].map((d) => [d, head.split(d).length]);
    counts.sort((a, b) => b[1] - a[1]);
    return counts[0][0];
  }
  function parse(t, delim) {
    t = t.replace(/^﻿/, "");
    delim = delim || detect(t);
    const out = [];
    let row = [], cur = "", q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) {
        if (c === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(cur); cur = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && t[i + 1] === "\n") i++;
        row.push(cur); cur = "";
        if (row.length > 1 || row[0] !== "") out.push(row);
        row = [];
      } else cur += c;
    }
    if (cur !== "" || row.length) { row.push(cur); out.push(row); }
    const head = out.shift() || [];
    return { columns: head, rows: out.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] == null ? "" : r[i]]))) };
  }

  // ---------------------------------------------------------------- transforms (same rules as app/importer.py)
  function toMac(v) {
    const h = v.replace(/[^0-9a-f]/gi, "");
    if (h.length !== 12) throw new Error("not a MAC address: " + v);
    return h.match(/../g).join(":").toUpperCase();
  }
  function toDate(v) {
    v = v.trim();
    let m = v.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
    const head = v.split(" ")[0];
    const pad = (n) => String(n).padStart(2, "0");
    if ((m = head.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/))) return (m[3].length === 2 ? "20" + m[3] : m[3]) + "-" + pad(m[2]) + "-" + pad(m[1]);
    if ((m = head.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return m[3] + "-" + pad(m[1]) + "-" + pad(m[2]);
    if ((m = head.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/))) return m[1] + "-" + pad(m[2]) + "-" + pad(m[3]);
    if ((m = head.match(/^(\d{4})(\d{2})(\d{2})$/))) return m[1] + "-" + m[2] + "-" + m[3];
    throw new Error("not a date: " + v);
  }
  function apply(spec, row) {
    let v = spec.column ? String(row[spec.column] == null ? "" : row[spec.column]).trim() : "";
    const t = spec.transform || "";
    if (v) {
      if (t === "upper") v = v.toUpperCase();
      else if (t === "lower") v = v.toLowerCase();
      else if (t === "short_host") v = v.split(".")[0].toLowerCase();
      else if (t === "mac") v = toMac(v);
      else if (t === "date") v = toDate(v);
      else if (t === "map") { const m = spec.map || {}; v = v in m ? m[v] : ("*" in m ? m["*"] : v); }
    }
    if (!v && spec.default) v = spec.default;
    return v || null;
  }
  // kinds of a field (same rules as check_kind in app/importer.py)
  const FLAGS = { yes: 1, y: 1, true: 1, "1": 1, ja: 1, j: 1, x: 1, no: 0, n: 0, false: 0, "0": 0, nein: 0, "-": 0 };
  function toNumber(v) {
    let s = v.replace(/[^0-9,.\-]/g, "");
    if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    else if (s.includes(",")) s = s.replace(",", ".");
    const n = Number(s);
    if (s === "" || Number.isNaN(n)) throw new Error("not a number: " + v);
    return n;
  }
  function checkKind(f, v) {
    if (v == null || !f.kind) return v;
    if (f.kind === "date") return toDate(v);
    if (f.kind === "number") return toNumber(v);
    if (f.kind === "flag") {
      const k = v.trim().toLowerCase();
      if (!(k in FLAGS)) throw new Error("not yes or no: " + v);
      return FLAGS[k];
    }
    if (f.kind === "ids") return Array.from(new Set(v.split(/[;,|\s]+/).filter(Boolean))).join(";") || null;
    const low = v.trim().toLowerCase();
    const hit = f.values.find((k) => String(k).toLowerCase() === low ||
      (f.labels && String(f.labels[k]).toLowerCase() === low));
    if (hit === undefined) throw new Error("'" + v + "' is not one of " + f.values.join(", "));
    return hit;
  }
  function mapRows(target, mapping, rows) {
    const t = BOOT.targets[target], fields = t.fields, locs = new Set(BOOT.locations);
    return rows.map((r, i) => {
      const values = {}, issues = [], bad = new Set();
      fields.forEach((f) => {
        const spec = mapping[f.key];
        if (!spec) return;
        try { values[f.key] = checkKind(f, apply(spec, r)); } catch (e) { values[f.key] = null; bad.add(f.key); issues.push(f.label + ": " + e.message); }
      });
      fields.forEach((f) => { if (f.required && !bad.has(f.key) && (values[f.key] == null || values[f.key] === "")) issues.push(f.label + " is missing"); });
      t.need_any.forEach((n) => { if (!n.fields.some((k) => values[k])) issues.push(n.message); });
      if (values.location_code && !t.creates_location && !locs.has(values.location_code))
        issues.push("location '" + values.location_code + "' is unknown (add it to the value map or import the site first)");
      return { n: i + 1, values, issues, ok: !issues.length };
    });
  }

  // ---------------------------------------------------------------- mapping table
  const mapText = (m) => Object.entries(m || {}).map(([k, v]) => k + " = " + v).join("\n");
  const textMap = (t) => Object.fromEntries(t.split(/\n/).map((l) => l.split("=")).filter((p) => p.length >= 2 && p[0].trim())
    .map((p) => [p[0].trim(), p.slice(1).join("=").trim()]));

  function drawMapping(mapping) {
    const target = $("imp-target").value, tb = $("imp-map").querySelector("tbody");
    const colOpts = (sel) => ['<option value="">(none)</option>'].concat(
      Array.from(new Set(columns.concat(sel ? [sel] : []))).map((c) => `<option ${c === sel ? "selected" : ""}>${esc(c)}</option>`)).join("");
    tb.innerHTML = BOOT.targets[target].fields.map((f) => {
      const s = mapping[f.key] || {};
      const tr = Object.entries(BOOT.transforms).map(([k, v]) => `<option value="${k}" ${k === (s.transform || "") ? "selected" : ""}>${esc(v)}</option>`).join("");
      return `<tr data-f="${f.key}"><td>${esc(f.label)}${f.required ? ' <span class="chip ok">required</span>' : ""}<br><code class="muted">${f.key}</code></td>
        <td><select class="m-col">${colOpts(s.column)}</select></td><td><select class="m-tr">${tr}</select></td>
        <td><textarea class="m-map" rows="${s.map ? Math.min(5, Object.keys(s.map).length) : 1}" cols="22" ${s.transform === "map" ? "" : "disabled"}>${esc(mapText(s.map))}</textarea></td>
        <td><input class="m-def" size="12" value="${esc(s.default || "")}"></td><td class="m-ex small"></td></tr>`;
    }).join("");
    tb.querySelectorAll("select, textarea, input").forEach((el) => el.addEventListener("change", examples));
    tb.querySelectorAll(".m-tr").forEach((el) => el.addEventListener("change", (e) => {
      e.target.closest("tr").querySelector(".m-map").disabled = e.target.value !== "map";
    }));
    examples();
  }
  function readMapping() {
    const m = {};
    $("imp-map").querySelectorAll("tbody tr").forEach((tr) => {
      const s = { column: tr.querySelector(".m-col").value, transform: tr.querySelector(".m-tr").value,
                  default: tr.querySelector(".m-def").value.trim() };
      if (s.transform === "map") s.map = textMap(tr.querySelector(".m-map").value);
      Object.keys(s).forEach((k) => { if (!s[k] || (typeof s[k] === "object" && !Object.keys(s[k]).length)) delete s[k]; });
      if (s.column || s.default) m[tr.dataset.f] = s;
    });
    return m;
  }
  function examples() {
    const m = readMapping(), r = data[0];
    $("imp-map").querySelectorAll("tbody tr").forEach((tr) => {
      const s = m[tr.dataset.f], cell = tr.querySelector(".m-ex");
      if (!s || !r) { cell.textContent = ""; return; }
      try { cell.innerHTML = `<span class="muted">${esc(s.column ? r[s.column] : "")}</span> → <b>${esc(apply(s, r))}</b>`; }
      catch (e) { cell.innerHTML = `<span class="bad">${esc(e.message)}</span>`; }
    });
  }

  // ---------------------------------------------------------------- profile, source, file
  function profile() { return BOOT.profiles.find((p) => p.profile_id === $("imp-profile").value); }
  function sourceId() { return $("imp-source").value === "__new" ? $("imp-newsrc").value.trim() : $("imp-source").value; }
  function showSource() {
    const disc = BOOT.targets[$("imp-target").value].needs_source;
    $("imp-src-l").hidden = !disc;
    $("imp-newsrc-l").hidden = !disc || $("imp-source").value !== "__new";
  }
  function loadProfile() {
    const p = profile();
    if (p) {
      $("imp-target").value = p.target;
      if (p.source_id) {
        const known = Array.from($("imp-source").options).some((o) => o.value === p.source_id);
        $("imp-source").value = known ? p.source_id : "__new";
        if (!known) $("imp-newsrc").value = p.source_id;
      }
      $("imp-delim").value = p.delimiter || "";
      $("imp-name").value = p.name;
      $("imp-desc").textContent = p.description || "";
    } else { $("imp-name").value = ""; $("imp-desc").textContent = ""; }
    showSource();
    drawMapping(p ? p.mapping : {});
  }
  function setText(t, name) {
    text = t; fileName = name;
    const res = parse(t, $("imp-delim").value);
    columns = res.columns; data = res.rows;
    $("imp-fileinfo").innerHTML = `<b>${esc(name)}</b>: ${data.length} rows, columns: ${columns.map((c) => "<code>" + esc(c) + "</code>").join(" ")}`;
    drawMapping(readMapping());
    $("imp-result").innerHTML = "";
  }
  $("imp-profile").addEventListener("change", loadProfile);
  $("imp-target").addEventListener("change", () => { showSource(); drawMapping({}); });
  $("imp-source").addEventListener("change", showSource);
  $("imp-delim").addEventListener("change", () => { if (text) setText(text, fileName); });
  $("imp-file").addEventListener("change", (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => setText(rd.result, f.name);
    rd.readAsText(f);
  });
  $("imp-sample").addEventListener("click", () => {
    const p = profile();
    if (!p || !p.sample) { $("imp-fileinfo").textContent = "Pick a profile with a sample file first."; return; }
    fetch($("samplebase").getAttribute("href") + p.sample).then((r) => r.text()).then((t) => setText(t, p.sample))
      .catch(() => { $("imp-fileinfo").textContent = "Sample could not be loaded."; });
  });
  $("imp-suggest").addEventListener("click", () => {
    const norm = Object.fromEntries(columns.map((c) => [c.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim(), c]));
    const m = readMapping();
    BOOT.targets[$("imp-target").value].fields.forEach((f) => {
      if (m[f.key] && m[f.key].column) return;
      const hit = [f.key.replace(/_/g, " ")].concat(f.synonyms).find((s) => s in norm);
      if (hit) m[f.key] = Object.assign(m[f.key] || {}, { column: norm[hit] });
    });
    drawMapping(m);
  });

  // ---------------------------------------------------------------- preview, save, import
  function payload() {
    return { profile_id: $("imp-profile").value || null, name: $("imp-name").value.trim(), target: $("imp-target").value,
             source_id: BOOT.targets[$("imp-target").value].needs_source ? sourceId() : null, delimiter: $("imp-delim").value || null,
             mapping: readMapping(), text, file_name: fileName, description: $("imp-desc").textContent };
  }
  function table(target, list, action) {
    const fields = BOOT.targets[target].fields.filter((f) => list.some((m) => m.values[f.key]));
    return `<table class="grid small"><thead><tr><th>#</th>${action ? "<th>Action</th>" : ""}${fields.map((f) => `<th>${esc(f.label)}</th>`).join("")}<th>Issues</th></tr></thead><tbody>${
      list.map((m) => `<tr class="${m.ok ? "" : "imp-bad"}"><td>${m.n}</td>${action ? `<td>${m.action ? `<span class="chip ${m.action === "insert" ? "ok" : ""}">${m.action}</span>` : ""}</td>` : ""}${
        fields.map((f) => `<td>${esc(m.values[f.key])}</td>`).join("")}<td class="bad">${m.issues.map(esc).join("<br>")}</td></tr>`).join("")}</tbody></table>`;
  }
  function preview() {
    if (!text) { $("imp-msg").textContent = "Load a file first."; return; }
    const p = payload(), mapped = mapRows(p.target, p.mapping, data);
    const draw = (srv) => {  // the server adds the checks that need the databases (references, existing records)
      const sample = srv ? srv.sample : mapped.slice(0, 25), bad = srv ? srv.issues : mapped.filter((m) => !m.ok).slice(0, 25);
      const nBad = srv ? srv.rejected : mapped.filter((m) => !m.ok).length;
      $("imp-result").innerHTML = `<p><b>${data.length}</b> rows · <b class="ok">${data.length - nBad}</b> valid · <b class="${nBad ? "bad" : ""}">${nBad}</b> rejected${
        srv ? ` · would insert <b>${srv.inserted}</b>, update <b>${srv.updated}</b>` : " · checks against the databases need the running app"}</p>${table(p.target, sample, !!srv)}${
        bad.length ? `<h4>Rejected rows</h4>${table(p.target, bad, false)}` : ""}`;
    };
    draw(null);
    if (STATIC) return;
    fetch("/api/import/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) })
      .then((r) => r.json()).then((srv) => { if (!srv.error) draw(srv); }).catch(() => {});
  }
  $("imp-preview").addEventListener("click", preview);
  $("imp-save").addEventListener("click", () => {
    if (STATIC || !MAY) return;
    fetch("/import/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload()) })
      .then((r) => r.json()).then((res) => {
        $("imp-savemsg").innerHTML = res.error ? `<span class="bad">${esc(res.error)}</span>` : `Saved as <code>${esc(res.profile_id)}</code>. Reload to see it in the list.`;
      });
  });
  $("imp-run").addEventListener("click", () => {
    if (STATIC || !MAY) return;
    if (!text) { $("imp-msg").textContent = "Load a file first."; return; }
    $("imp-msg").textContent = "Importing ...";
    fetch("/import/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload()) })
      .then((r) => r.json()).then((res) => {
        $("imp-msg").innerHTML = res.error ? `<span class="bad">${esc(res.error)}</span>` :
          `Done: ${res.rows} rows, <b>${res.inserted}</b> new, <b>${res.updated}</b> updated, <b class="${res.rejected ? "bad" : ""}">${res.rejected}</b> rejected. <a href="/data-quality">See data quality</a>`;
      });
  });
  loadProfile();
})();
