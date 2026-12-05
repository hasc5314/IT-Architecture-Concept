/* Static edition: Stichtag switch, URL mapping and pre-computed GET filters. window.SITE is set by the export. */
(function () {
  const S = window.SITE;
  if (!S) return;
  const safe = (v) => String(v).replace(/[^A-Za-z0-9._-]/g, '_');
  const datePath = (d) => S.root + '/d/' + (d || S.date) + '/';

  // map an application URL (as the server knew it) to the static file
  S.url = function (path, params) {
    params = params || {};
    const qs = new URLSearchParams(params).toString();
    let m = path.match(/^\/t\/(\w+)\/(\w+)$/);
    if (m) return datePath() + 't/' + m[1] + '/' + m[2] + '.html' + (qs ? '?' + qs : '');
    m = path.match(/^\/t\/(\w+)\/(\w+)\/row\/(.+)$/);
    if (m) {
      const key = m[1] + '.' + m[2];
      if (S.small.indexOf(key) >= 0) return datePath() + 't/' + m[1] + '/' + m[2] + '/row/' + safe(decodeURIComponent(m[3])) + '.html';
      return datePath() + 't/' + m[1] + '/' + m[2] + '/row.html?id=' + encodeURIComponent(decodeURIComponent(m[3]));
    }
    if (path === '/discovery/devices') return datePath() + 'discovery/devices.html' + (qs ? '?' + qs : '');
    if (qs) {
      const key = path + '?' + canonical(new URLSearchParams(params));
      return S.routes && S.routes[key] ? datePath() + S.routes[key] : null;
    }
    const segs = path.replace(/^\//, '').split('/').map(safe);
    return datePath() + (segs.join('/') || 'index') + '.html';
  };

  function canonical(sp) {
    const pairs = [];
    sp.forEach((v, k) => { if (v !== '') pairs.push([k, v]); });
    pairs.sort((a, b) => (a[0] + '=' + a[1]).localeCompare(b[0] + '=' + b[1]));
    return pairs.map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
  }

  async function routes() {
    if (!S.routes) {
      try { S.routes = await (await fetch(datePath() + 'routes.json')).json(); } catch (e) { S.routes = {}; }
    }
    return S.routes;
  }

  // Stichtag: same page under another pre-computed date
  const sel = document.getElementById('static-date');
  if (sel) sel.addEventListener('change', () => {
    location.href = datePath(sel.value) + S.file + location.search + location.hash;
  });

  // GET filter forms on pre-rendered pages: look the combination up in routes.json
  if (!S.shell) {
    document.querySelectorAll('form').forEach((f) => {
      if ((f.getAttribute('method') || 'get').toLowerCase() !== 'get') return;
      const go = async () => {
        const sp = new URLSearchParams(new FormData(f));
        sp.delete('page');
        const qs = canonical(sp);
        const key = S.route + (qs ? '?' + qs : '');
        const r = await routes();
        if (!qs) { location.href = datePath() + S.routeFile; return; }
        if (r[key]) { location.href = datePath() + r[key]; return; }
        alert('Diese Filterkombination ist in der statischen Version nicht vorberechnet. Bitte jeweils einen Filter wählen.');
      };
      f.submit = go;
      f.addEventListener('submit', (e) => { e.preventDefault(); go(); });
    });
  }
})();

/* Helpers for the client-side lists (tables and discovery devices). */
window.StaticList = {
  esc(v) {
    return v === null || v === undefined ? '' : String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  },
  params() { return new URLSearchParams(location.search); },
  with(sp, k, v) {
    const n = new URLSearchParams(sp);
    if (v === null || v === '') n.delete(k); else n.set(k, v);
    if (k !== 'page') n.delete('page');
    const s = n.toString();
    return location.pathname + (s ? '?' + s : '');
  },
  pager(total, page, size, sp) {
    const pages = Math.max(1, Math.ceil(total / size));
    if (pages <= 1) return '';
    const a = (p, t) => '<a href="' + this.with(sp, 'page', String(p)) + '">' + t + '</a>';
    return '<nav class="pager">' + (page > 1 ? a(1, '« erste') + a(page - 1, '‹ zurück') : '') +
      '<span>Seite ' + page + ' von ' + pages + ' · ' + total.toLocaleString('de-DE') + ' Einträge</span>' +
      (page < pages ? a(page + 1, 'weiter ›') + a(pages, 'letzte »') : '') + '</nav>';
  },
  async load(file) {
    const r = await fetch(window.SITE.root + '/data/' + file);
    return r.json();
  },
};
