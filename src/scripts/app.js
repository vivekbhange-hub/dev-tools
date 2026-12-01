// Browser glue for every tool. Each tool's logic lives in src/lib (pure, tested); this wires it to the page.
// Nothing here sends data anywhere.
import { formatJson } from '../lib/json.js';
import { jsonToCsv, csvToJson, parseCsv, detectDelimiter } from '../lib/csv.js';
import { encodeBase64, decodeBase64, bytesToBase64, base64ToBytes, sniffType, encodeUrl, decodeUrl, parseUrl } from '../lib/encoding.js';
import { decodeJwt, verifyJwt, claimTimes } from '../lib/jwt.js';
import { parseCron, describeCron, nextRuns } from '../lib/cron.js';
import { diffLines, diffStats, toUnified } from '../lib/diff.js';
import { uuidV4, uuidV7, inspectUuid, allHashes, parseTime, timeFormats, relative, CASES, lorem } from '../lib/misc.js';


function helpers(root) {
  const announcer = root.querySelector('[data-announce]');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  return {
    esc,
    announce: (m) => { announcer.textContent = ''; setTimeout(() => { announcer.textContent = m; }, 80); },
    msg: (el, text, kind = '') => { if (!el) return; el.textContent = text || ''; el.dataset.kind = kind; },
    seg: (name) => root.querySelector(`[data-seg="${name}"] [aria-pressed="true"]`)?.dataset.value,
    kv: (el, pairs) => { el.innerHTML = pairs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join(''); },
    debounce: (fn, ms = 120) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; },
    save: (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); },
  };
}

function wireCommon({ root, announce, save }) {
  root.addEventListener('click', async (e) => {
    const copy = e.target.closest('[data-copy]');
    if (copy) {
      const el = root.querySelector(copy.dataset.copy);
      const text = 'value' in el ? el.value : el.textContent;
      try { await navigator.clipboard.writeText(text); flash(copy, 'Copied'); announce('Copied to the clipboard.'); } catch { el.select?.(); }
    }
    const dl = e.target.closest('[data-download]');
    if (dl) {
      const el = root.querySelector(dl.dataset.download);
      save(new Blob([el.value], { type: dl.dataset.type }), dl.dataset.name);
    }
  });
  // Segmented buttons behave like radio buttons.
  root.querySelectorAll('[data-seg]').forEach((g) => g.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-value]');
    if (!b) return;
    g.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    root.dispatchEvent(new CustomEvent('seg', { detail: { name: g.dataset.seg, value: b.dataset.value } }));
  }));
}
const flash = (btn, text) => { const old = btn.textContent; btn.textContent = text; setTimeout(() => { btn.textContent = old; }, 1400); };
const showOnly = (root, value) => root.querySelectorAll('[data-only]').forEach((el) => { el.hidden = el.dataset.only !== value; });

const UI = {
  json({ $, root, msg, seg, debounce }) {
    const input = $('#in'), out = $('#out'), m = $('[data-msg]');
    const run = () => {
      if (!input.value.trim()) { out.value = ''; msg(m, ''); return; }
      const r = formatJson(input.value, { mode: seg('mode'), indent: $('#indent').value, sortKeys: $('#sort').checked });
      if (r.ok) { out.value = r.output; msg(m, `Valid JSON: ${r.stats.type}, ${r.stats.keys} keys, ${r.stats.depth} levels deep.`, 'ok'); }
      else { out.value = ''; msg(m, r.error.line ? `Line ${r.error.line}, column ${r.error.col}: ${r.error.message}` : r.error.message, 'error'); }
    };
    input.value = '{"name":"Dev Tools","private":true,"tools":["json","jwt","regex"],"author":{"name":"Vivek Bhange"}}';
    input.addEventListener('input', debounce(run));
    $('#indent').addEventListener('change', run);
    $('#sort').addEventListener('change', run);
    root.addEventListener('seg', run);
    run();
  },

  convert({ $, root, msg, seg, debounce, esc }) {
    const input = $('#in'), out = $('#out'), m = $('[data-msg]'), preview = $('[data-preview]');
    const dl = root.querySelector('[data-download]');
    const samples = {
      'json-csv': '[\n  {"id": 1, "name": "Asha", "city": "Pune", "tags": ["admin", "dev"]},\n  {"id": 2, "name": "Ravi", "city": "Mumbai", "address": {"zip": "400001"}}\n]',
      'csv-json': 'id,name,city,active\n1,Asha,Pune,true\n2,"Ravi, K",Mumbai,false',
    };
    let dir = seg('dir');
    const setDir = (d, keepInput) => {
      const prevOut = out.value;
      dir = d;
      showOnly(root, d);
      $('[data-in-label]').textContent = d === 'json-csv' ? 'JSON' : 'CSV';
      $('[data-out-label]').textContent = d === 'json-csv' ? 'CSV' : 'JSON';
      dl.dataset.name = d === 'json-csv' ? 'data.csv' : 'data.json';
      dl.dataset.type = d === 'json-csv' ? 'text/csv' : 'application/json';
      if (!keepInput) input.value = prevOut || samples[d];
      run();
    };
    const run = () => {
      preview.hidden = true;
      if (!input.value.trim()) { out.value = ''; msg(m, ''); return; }
      const d = $('#delim').value;
      try {
        if (dir === 'json-csv') {
          out.value = jsonToCsv(input.value, { delimiter: d === 'auto' ? ',' : d, flat: $('#flat').checked });
          renderTable(parseCsv(out.value, d === 'auto' ? ',' : d));
        } else {
          out.value = csvToJson(input.value, { header: $('#header').checked, types: $('#types').checked, delimiter: d === 'auto' ? undefined : d });
          renderTable(parseCsv(input.value, d === 'auto' ? detectDelimiter(input.value) : d));
        }
        msg(m, '');
      } catch (e) {
        out.value = '';
        msg(m, e instanceof SyntaxError ? 'The input is not valid JSON. Check it with the JSON formatter.' : e.message, 'error');
      }
    };
    const renderTable = (rows) => {
      const shown = rows.slice(0, 51);
      if (!shown.length) return;
      preview.innerHTML = `<table><thead><tr>${shown[0].map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${shown.slice(1).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      preview.hidden = false;
    };
    $('#file-in').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) { input.value = await f.text(); run(); } e.target.value = ''; });
    input.addEventListener('input', debounce(run));
    root.querySelectorAll('#delim, #header, #types, #flat').forEach((el) => el.addEventListener('change', run));
    root.addEventListener('seg', (e) => setDir(e.detail.value));
    input.value = samples[dir];
    setDir(dir, true);
  },

  jwt({ $, msg, kv, debounce }) {
    const input = $('#in'), m = $('[data-msg]'), vm = $('[data-verify]');
    const run = () => {
      msg(vm, '');
      $('#hdr').textContent = ''; $('#pay').textContent = ''; $('#claims').innerHTML = '';
      if (!input.value.trim()) { msg(m, ''); return; }
      try {
        const d = decodeJwt(input.value);
        $('#hdr').textContent = JSON.stringify(d.header, null, 2);
        $('#pay').textContent = JSON.stringify(d.payload, null, 2);
        const { times, status } = claimTimes(d.payload);
        const label = { iat: 'Issued at (iat)', nbf: 'Not before (nbf)', exp: 'Expires (exp)' };
        kv($('#claims'), [['Algorithm', d.header.alg ?? 'none'], ...Object.entries(times).map(([k, v]) => [label[k], `${v} (${new Date(v).toLocaleString()})`]), ['Status', status]]);
        msg(m, 'Decoded. The signature has not been checked: add the key below to verify it.', '');
      } catch (e) { msg(m, e.message, 'error'); }
    };
    $('#verify').addEventListener('click', async () => {
      if (!$('#key').value.trim()) { msg(vm, 'Paste the secret or public key first.', 'error'); return; }
      try {
        const ok = await verifyJwt(input.value, $('#key').value.trim(), { secretIsBase64: $('#b64secret').checked });
        msg(vm, ok ? 'Signature verified: this token was signed with that key.' : 'Signature does NOT match this key.', ok ? 'ok' : 'error');
      } catch (e) { msg(vm, e.message, 'error'); }
    });
    input.value = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
    input.addEventListener('input', debounce(run));
    run();
  },

  base64({ $, root, msg, seg, debounce, save, announce }) {
    const input = $('#in'), out = $('#out'), m = $('[data-msg]');
    let fileName = null;
    const run = () => {
      fileName = null;
      if (!input.value) { out.value = ''; msg(m, ''); return; }
      try {
        out.value = seg('mode') === 'encode' ? encodeBase64(input.value, { urlSafe: $('#urlsafe').checked }) : decodeBase64(input.value);
        msg(m, '');
      } catch (e) { out.value = ''; msg(m, e.message, e.binary ? '' : 'error'); }
    };
    root.addEventListener('seg', () => { if (out.value) input.value = out.value; run(); });
    $('#urlsafe').addEventListener('change', run);
    input.addEventListener('input', debounce(run));
    $('#file-in').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      if (f.size > 50 * 1024 * 1024) { msg(m, 'That file is over 50 MB. Base64 makes it a third bigger again, which is too much for a text box.', 'error'); return; }
      root.querySelector('[data-seg] [data-value="encode"]').click();
      input.value = '';
      out.value = bytesToBase64(new Uint8Array(await f.arrayBuffer()), { urlSafe: $('#urlsafe').checked });
      msg(m, `Encoded ${f.name} (${f.size.toLocaleString()} bytes).`, 'ok');
      fileName = f.name;
    });
    $('#to-file').addEventListener('click', () => {
      const src = seg('mode') === 'decode' ? input.value : out.value;
      try {
        const bytes = base64ToBytes(src);
        const [type, ext] = sniffType(bytes);
        save(new Blob([bytes], { type }), `decoded.${ext}`);
        announce('Decoded file saved.');
      } catch (e) { msg(m, e.message, 'error'); }
    });
    input.value = 'Hello, wörld ✓';
    run();
  },

  url({ $, root, msg, seg, kv, debounce }) {
    const input = $('#in'), out = $('#out'), m = $('[data-msg]');
    const run = () => {
      showOnly(root, seg('mode'));
      const parts = parseUrl(seg('mode') === 'decode' ? safeDecode(input.value) : input.value);
      kv($('#parts'), parts ? [['Protocol', parts.protocol], ['Host', parts.host], ['Path', parts.pathname], ...parts.params.map(([k, v]) => [`?${k}`, v]), ...(parts.hash ? [['Hash', parts.hash]] : [])] : []);
      if (!input.value) { out.value = ''; msg(m, ''); return; }
      try {
        out.value = seg('mode') === 'encode' ? encodeUrl(input.value, $('#umode').value) : decodeUrl(input.value, { plusAsSpace: $('#plus').checked });
        msg(m, '');
      } catch (e) { out.value = ''; msg(m, e.message, 'error'); }
    };
    const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
    root.addEventListener('seg', () => { if (out.value) input.value = out.value; run(); });
    root.querySelectorAll('#umode, #plus').forEach((el) => el.addEventListener('change', run));
    input.addEventListener('input', debounce(run));
    input.value = 'https://example.com/search?q=café & crème&page=2';
    run();
  },

  hash({ $, msg, kv, debounce }) {
    const input = $('#in'), m = $('[data-msg]');
    let last = {};
    const show = () => {
      const up = $('#upper').checked;
      kv($('#hashes'), Object.entries(last).map(([k, v]) => [k, up ? v.toUpperCase() : v]));
      compare();
    };
    const compare = () => {
      const want = $('#cmp').value.trim().toLowerCase();
      if (!want) { msg($('[data-cmp]'), ''); return; }
      const hit = Object.entries(last).find(([, v]) => v === want);
      msg($('[data-cmp]'), hit ? `Match: this is the ${hit[0]} hash.` : 'No match with any of the hashes above.', hit ? 'ok' : 'error');
    };
    const hashBytes = async (bytes, label) => { last = await allHashes(bytes); show(); msg(m, label || ''); };
    input.addEventListener('input', debounce(() => hashBytes(new TextEncoder().encode(input.value), 'Hashes of the text above (UTF-8).')));
    $('#upper').addEventListener('change', show);
    $('#cmp').addEventListener('input', compare);
    $('#file-in').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      msg(m, `Reading ${f.name}…`);
      try { await hashBytes(new Uint8Array(await f.arrayBuffer()), `Hashes of ${f.name} (${f.size.toLocaleString()} bytes).`); }
      catch { msg(m, 'That file is too big to read into memory in this browser.', 'error'); }
    });
    input.value = 'hello';
    hashBytes(new TextEncoder().encode('hello'), 'Hashes of the text above (UTF-8).');
  },

  regex({ $, root, msg, esc, debounce }) {
    const pat = $('#pat'), input = $('#in'), rep = $('#rep'), m = $('[data-msg]');
    let worker = null, timer = null, seq = 0;
    const start = () => {
      worker = new Worker(new URL('../workers/regex.js', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => { if (e.data.id === seq) { clearTimeout(timer); show(e.data); } };
    };
    const flags = () => [...root.querySelectorAll('[data-flag]')].filter((c) => c.checked).map((c) => c.dataset.flag).join('');
    const run = () => {
      if (!worker) start();
      clearTimeout(timer);
      const id = ++seq;
      worker.postMessage({ id, pattern: pat.value, flags: flags(), text: input.value, replace: rep.value === '' ? null : rep.value });
      timer = setTimeout(() => {
        worker.terminate(); worker = null;
        msg(m, 'Stopped: this pattern took more than 2 seconds on this text. It is probably backtracking catastrophically; look for nested quantifiers like (a+)+.', 'error');
        $('#hl').textContent = input.value; $('#matches').innerHTML = '';
      }, 2000);
    };
    const show = (r) => {
      const text = input.value;
      if (!r.ok) { msg(m, r.error, 'error'); $('#hl').textContent = text; $('#matches').innerHTML = ''; $('#replaced').hidden = true; return; }
      let html = '', at = 0;
      for (const x of r.matches) { if (x.end < at) continue; html += esc(text.slice(at, x.index)) + `<mark class="hl">${esc(text.slice(x.index, x.end)) || '​'}</mark>`; at = x.end; }
      $('#hl').innerHTML = html + esc(text.slice(at));
      msg(m, pat.value ? `${r.matches.length}${r.truncated ? '+' : ''} match${r.matches.length === 1 ? '' : 'es'}.` : 'Type a pattern.', r.matches.length ? 'ok' : '');
      $('#matches').innerHTML = r.matches.slice(0, 200).map((x) => `<li><strong>${esc(x.text)}</strong> at ${x.index}${x.groups.length ? ' · ' + x.groups.map((g) => `$${g.n}=${g.text === null ? '(none)' : esc(g.text)}`).join(' ') : ''}${x.named.length ? ' · ' + x.named.map((g) => `${esc(g.name)}=${g.text === null ? '(none)' : esc(g.text)}`).join(' ') : ''}</li>`).join('');
      $('#replaced').hidden = r.replaced == null;
      $('#replaced').textContent = r.replaced ?? '';
    };
    pat.value = '(?<user>[\\w.]+)@(?<domain>[\\w-]+\\.\\w+)';
    input.value = 'Write to asha@example.com or ravi.k@mail.org for access.';
    const d = debounce(run, 100);
    [pat, input, rep].forEach((el) => el.addEventListener('input', d));
    root.querySelectorAll('[data-flag]').forEach((c) => c.addEventListener('change', run));
    run();
  },

  diff({ $, msg, esc, debounce, announce }) {
    const left = $('#left'), right = $('#right'), m = $('[data-msg]');
    let rows = [];
    const run = () => {
      try {
        rows = diffLines(left.value, right.value, { ignoreWhitespace: $('#ws').checked, ignoreCase: $('#case').checked });
        const s = diffStats(rows);
        msg(m, s.added || s.removed ? `${s.added} line${s.added === 1 ? '' : 's'} added, ${s.removed} removed.` : 'The two texts are the same.', s.added || s.removed ? '' : 'ok');
        $('#diff').innerHTML = rows.map((r) => `<li class="${r.type === 'same' ? '' : r.type}"><span>${r.a ?? ''}</span><span>${r.b ?? ''}</span><span>${r.type === 'add' ? '+' : r.type === 'del' ? '−' : ''}</span><span>${esc(r.text) || ' '}</span></li>`).join('');
      } catch (e) { msg(m, e.message, 'error'); }
    };
    left.value = 'name: dev-tools\nversion: 0.1.0\nprivate: true\nport: 4360';
    right.value = 'name: dev-tools\nversion: 0.2.0\nprivate: true\nport: 4360\nlicense: MIT';
    const d = debounce(run, 200);
    [left, right].forEach((el) => el.addEventListener('input', d));
    $('#ws').addEventListener('change', run); $('#case').addEventListener('change', run);
    $('#copy-unified').addEventListener('click', async (e) => { try { await navigator.clipboard.writeText(toUnified(rows)); flash(e.currentTarget, 'Copied'); announce('Diff copied.'); } catch {} });
    run();
  },

  case({ $, esc }) {
    const input = $('#in');
    const run = () => {
      $('#cases').innerHTML = Object.entries(CASES).map(([name, fn], i) => `<dt>${esc(name)}</dt><dd><span id="case-${i}">${esc(fn(input.value))}</span> <button type="button" class="btn sm" data-copy="#case-${i}" aria-label="Copy ${esc(name)}">Copy</button></dd>`).join('');
    };
    input.addEventListener('input', run);
    run();
  },

  lorem({ $ }) {
    const run = () => { $('#out').value = lorem({ unit: $('#unit').value, count: $('#count').value, startWithLorem: $('#classic').checked }); };
    $('#gen').addEventListener('click', run);
    run();
  },

  cron({ $, root, msg, seg, debounce }) {
    const input = $('#in'), m = $('[data-msg]');
    const run = () => {
      $('#runs').innerHTML = ''; $('#desc').textContent = '';
      try {
        const c = parseCron(input.value);
        $('#desc').textContent = describeCron(c);
        const utc = seg('tz') === 'utc';
        const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'short', timeZone: utc ? 'UTC' : undefined });
        const runs = nextRuns(c, { count: 5, utc });
        $('#runs').innerHTML = runs.length ? runs.map((d) => `<li>${fmt.format(d)}${utc ? ' UTC' : ''}</li>`).join('') : '<li>No runs in the next five years.</li>';
        msg(m, utc ? '' : `Times are in your time zone (${Intl.DateTimeFormat().resolvedOptions().timeZone}). Servers often run cron in UTC.`);
      } catch (e) { msg(m, e.message, 'error'); }
    };
    $('#preset').addEventListener('change', (e) => { if (e.target.value) { input.value = e.target.value; run(); } });
    input.addEventListener('input', debounce(run, 150));
    root.addEventListener('seg', run);
    run();
  },

  time({ $, msg, kv, debounce }) {
    const input = $('#in'), m = $('[data-msg]');
    const tick = () => { $('#now').textContent = Math.floor(Date.now() / 1000); };
    tick(); setInterval(tick, 1000);
    const show = (d) => {
      kv($('#formats'), [...Object.entries(timeFormats(d)), ['Your local time', d.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'long' })], ['Relative', relative(d)]]);
      const off = d.getTimezoneOffset() * 60000;
      $('#pick').value = new Date(d.getTime() - off).toISOString().slice(0, 19);
    };
    const run = () => {
      try { show(parseTime(input.value, $('#unit').value)); msg(m, ''); } catch (e) { $('#formats').innerHTML = ''; msg(m, e.message, 'error'); }
    };
    $('#pick').addEventListener('change', () => { const d = new Date($('#pick').value); if (!isNaN(d)) { input.value = String(Math.floor(d.getTime() / 1000)); run(); } });
    input.addEventListener('input', debounce(run, 150));
    $('#unit').addEventListener('change', run);
    input.value = String(Math.floor(Date.now() / 1000));
    run();
  },

  uuid({ $, msg }) {
    const run = () => {
      const n = Math.max(1, Math.min(1000, Number($('#count').value) || 1));
      const v7 = document.querySelector('[data-seg="version"] [aria-pressed="true"]')?.dataset.value === 'v7';
      const list = Array.from({ length: n }, () => {
        let u = v7 ? uuidV7() : uuidV4();
        if ($('#nohyph').checked) u = u.replace(/-/g, '');
        return $('#upper').checked ? u.toUpperCase() : u;
      });
      $('#out').value = list.join('\n');
    };
    $('#gen').addEventListener('click', run);
    document.querySelector('[data-tool]').addEventListener('seg', run);
    $('#inspect').addEventListener('input', (e) => {
      const v = e.target.value.trim();
      if (!v) { msg($('[data-msg]'), ''); return; }
      const r = inspectUuid(v);
      msg($('[data-msg]'), r ? `Valid UUID, version ${r.version}${r.time ? `, created ${r.time}` : ''}.` : 'This is not a valid UUID.', r ? 'ok' : 'error');
    });
    run();
  },
};

// Start the tool on this page (after everything above is defined).
const root = document.querySelector('[data-tool]');
if (root) {
  const $ = (s) => root.querySelector(s);
  const ctx = { root, $, ...helpers(root) };
  wireCommon(ctx);
  (UI[root.dataset.ui] || (() => {}))(ctx);
}
