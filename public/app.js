// The page: settings, search, the selected list, the printed sheet.
// Loaded after parse.js and templates.js.

/* ================= state ================= */
const LS = 'pf2e-statblocks:v1';
const PAPER = { letter: [8.5, 11], a4: [8.27, 11.69] };
const MARGIN = 0.4;
let state = { ids: [], kind: 'both', order: 'template', cols: 2, paper: 'letter', orient: 'portrait', fs: 8.5, desc: false, lore: false, source: true, ink: false };
try { Object.assign(state, JSON.parse(localStorage.getItem(LS) || '{}')); } catch {}
const cache = new Map();      // id -> creature/hazard json | {error}
const save = () => { try { localStorage.setItem(LS, JSON.stringify(state)); } catch {} };
const $ = s => document.querySelector(s);

function traitClass(t) {
  const l = t.toLowerCase();
  if (RARITY.includes(l)) return 'trait ' + l;
  if (SIZES.includes(l)) return 'trait size';
  if (ALIGN.includes(l)) return 'trait align';
  return 'trait';
}
function cardHTML(p) {
  const order = t => RARITY.includes(t.toLowerCase()) ? 0 : ALIGN.includes(t.toLowerCase()) ? 1 : SIZES.includes(t.toLowerCase()) ? 2 : 3;
  const traits = [...p.traits].sort((a, b) => order(a) - order(b));
  return `<article class="card">
    <header><h2>${esc(p.name)}</h2><span class="clvl">${esc(p.level)}</span></header>
    <div class="traits">${traits.map(t => `<span class="${traitClass(t)}">${esc(t)}</span>`).join('')}</div>
    ${state.desc && p.summary ? `<p class="desc">${esc(p.summary)}</p>` : ''}
    ${state.desc && p.rk ? `<p class="rk">${p.rk}</p>` : ''}
    ${glyphs(state.order === 'aon' || !p.template ? p.aonBody : renderTemplate(TEMPLATES[p.template], p.fields))}
    ${state.lore ? p.lore : ''}
    ${state.source && p.source ? `<footer>${esc(p.source)}</footer>` : ''}
  </article>`;
}

/* ================= data ================= */
// Opened straight from disk (file://)? Talk to the local server on its default port.
const API_BASE = /^https?:$/.test(location.protocol) ? '' : 'http://127.0.0.1:8765';
const NO_SERVER = 'Can’t reach the local server. Start it by double-clicking “Start Stat Blocks.cmd” (or run python statblocks.py), then reload.';
async function api(path) {
  let r;
  try { r = await fetch(API_BASE + path); }
  catch { throw new Error(NO_SERVER); }
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || r.statusText);
  return j;
}
async function load(id) {
  if (cache.has(id) && !cache.get(id).error) return;
  cache.set(id, { loading: true });
  renderList();
  try { const c = await api(`/api/item?id=${encodeURIComponent(id)}`); c.parsed = parseEntry(c); cache.set(id, c); }
  catch (e) { cache.set(id, { error: e.message }); }
  renderAll();
}
function add(id) {
  state.ids.push(id); save(); load(id); renderAll();
}
const idFromUrl = s => {
  const m = s.match(/[?&]ID=(\d+)/i);
  if (!m || !/aonprd|aspx/i.test(s)) return null;
  return `${/Hazards\.aspx/i.test(s) ? 'hazard' : 'creature'}-${m[1]}`;
};
const searchPath = q => `/api/search?q=${encodeURIComponent(q)}&kind=${state.kind}`;

/* ================= rendering ================= */
function applyLayout() {
  const [w, h] = PAPER[state.paper];
  const pw = state.orient === 'portrait' ? w : h;
  document.documentElement.style.setProperty('--sheet-w', `${pw - 2 * MARGIN}in`);
  document.documentElement.style.setProperty('--fs', `${state.fs}pt`);
  $('#pagecss').textContent = `@page { size: ${state.paper === 'a4' ? 'A4' : 'letter'} ${state.orient}; margin: ${MARGIN}in; }`;
  const sheet = $('#sheet');
  sheet.style.setProperty('--cols', state.cols);
  sheet.className = `sheet cols-${state.cols}${state.ink ? ' ink' : ''}${state.split ? ' split' : ''}`;
  document.querySelectorAll('.seg').forEach(seg => seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v == state[seg.dataset.opt]))));
  document.querySelectorAll('input[type=checkbox][data-opt]').forEach(c => c.checked = !!state[c.dataset.opt]);
  $('#fs').value = state.fs; $('#fsv').textContent = `${state.fs} pt`;
}
function renderList() {
  $('#count').textContent = state.ids.length ? `(${state.ids.length})` : '';
  $('#chosen').innerHTML = state.ids.map((id, i) => {
    const c = cache.get(id) || {};
    const cls = c.error ? 'err' : c.loading || !c.name ? 'loading' : '';
    const nm = c.error ? `${id}: ${c.error}` : c.name || 'Loading…';
    return `<li class="${cls}"><span class="lvl-badge">${c.level ?? '…'}</span><span class="nm" title="${esc(nm)}">${esc(nm)}</span>
      <button class="icon-btn" data-act="data" data-i="${i}" title="View parsed data (JSON)" aria-label="View parsed data">{}</button>
      <button class="icon-btn" data-act="up" data-i="${i}" title="Move up" aria-label="Move up">↑</button>
      <button class="icon-btn" data-act="down" data-i="${i}" title="Move down" aria-label="Move down">↓</button>
      <button class="icon-btn" data-act="rm" data-i="${i}" title="Remove" aria-label="Remove">✕</button></li>`;
  }).join('');
}
function renderSheet() {
  const parsed = state.ids.map(id => cache.get(id)).filter(c => c && c.parsed);
  $('#empty').hidden = parsed.length > 0;
  $('#sheet').hidden = parsed.length === 0;
  $('#sheet').innerHTML = parsed.map(c => cardHTML(c.parsed)).join('');
  // a block taller than a page must be allowed to split, or it gets clipped
  const [w, h] = PAPER[state.paper];
  const pageH = ((state.orient === 'portrait' ? h : w) - 2 * MARGIN) * 96;
  document.querySelectorAll('#sheet .card').forEach(el => el.classList.toggle('tall', el.offsetHeight > pageH * 0.95));
}
function renderAll() { applyLayout(); renderList(); renderSheet(); }

/* ================= search UI ================= */
let timer, results = [], hl = -1;
$('#q').addEventListener('input', () => {
  clearTimeout(timer);
  const q = $('#q').value.trim();
  if (!q) { $('#results').innerHTML = ''; return; }
  timer = setTimeout(async () => {
    const id = idFromUrl(q);
    if (id) { results = [{ id, name: `Add ${id} from link`, level: '' }]; return showResults(); }
    try { results = await api(searchPath(q)); $('#msg').textContent = ''; }
    catch (e) { results = []; $('#msg').textContent = e.message; }
    if (q !== $('#q').value.trim()) return;           // a newer query is in flight
    if (results.length || !$('#msg').textContent) showResults(); else $('#results').innerHTML = '';
  }, 220);
});
function showResults() {
  hl = results.length ? 0 : -1;
  $('#results').innerHTML = results.length ? results.map((r, i) => `<li data-i="${i}" class="${i === hl ? 'hl' : ''}"><span class="lvl-badge">${r.level ?? ''}</span>
    <span class="nm">${esc(r.name)}</span><span class="meta">${r.category === 'hazard' && state.kind === 'both' ? '<span class="kind-tag">Hazard</span>' : ''}${esc((r.source || [])[0] || '')}</span></li>`).join('')
    : `<li class="hint">No matches</li>`;
}
function pick(i) {
  const r = results[i]; if (!r) return;
  add(r.id);
  $('#q').value = ''; $('#results').innerHTML = ''; results = []; $('#q').focus();
}
$('#results').addEventListener('mousedown', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pick(+li.dataset.i); } });
$('#q').addEventListener('keydown', e => {
  const lis = [...document.querySelectorAll('#results li[data-i]')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!lis.length) return;
    hl = (hl + (e.key === 'ArrowDown' ? 1 : -1) + lis.length) % lis.length;
    lis.forEach((li, i) => li.classList.toggle('hl', i === hl)); lis[hl].scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') { e.preventDefault(); if (hl >= 0) pick(hl); }
  else if (e.key === 'Escape') { $('#results').innerHTML = ''; }
});

$('#bulkAdd').addEventListener('click', async () => {
  const lines = $('#bulk').value.split('\n').map(s => s.trim()).filter(Boolean);
  const missing = [];
  for (const line of lines) {
    const id = idFromUrl(line);
    if (id) { add(id); continue; }
    try {
      const hits = await api(searchPath(line));
      const exact = hits.find(h => h.name.toLowerCase() === line.toLowerCase());
      if (exact || hits[0]) add((exact || hits[0]).id); else missing.push(line);
    } catch { missing.push(line); }
  }
  $('#bulk').value = missing.join('\n');
  $('#msg').textContent = missing.length ? `Not found: ${missing.join(', ')}` : '';
});

$('#chosen').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const i = +b.dataset.i, ids = state.ids;
  if (b.dataset.act === 'data') return showData(ids[i]);
  if (b.dataset.act === 'rm') ids.splice(i, 1);
  if (b.dataset.act === 'up' && i > 0) [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
  if (b.dataset.act === 'down' && i < ids.length - 1) [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]];
  save(); renderAll();
});
// Opens the structured data for one entry in a new tab, for writing templates.
function showData(id) {
  const c = cache.get(id); if (!c?.parsed) return;
  const p = c.parsed;
  const data = { id, name: p.name, level: c.level, kind: p.kind, complex: p.complex, template: p.template,
    traits: p.traits, source: p.source, summary: p.summary, fields: p.fields };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  window.open(URL.createObjectURL(blob), '_blank');
}
$('#sortLvl').addEventListener('click', () => {
  const lv = id => +(cache.get(id)?.level ?? 99);
  state.ids.sort((a, b) => lv(a) - lv(b) || (cache.get(a)?.name || '').localeCompare(cache.get(b)?.name || '')); save(); renderAll();
});
$('#clear').addEventListener('click', () => { state.ids = []; save(); renderAll(); });

document.querySelectorAll('.seg').forEach(seg => seg.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const v = b.dataset.v; state[seg.dataset.opt] = isNaN(+v) ? v : +v; save(); renderAll();
  if (seg.dataset.opt === 'kind') $('#q').dispatchEvent(new Event('input'));   // re-run the search
}));
document.querySelectorAll('input[type=checkbox][data-opt]').forEach(c => c.addEventListener('change', () => { state[c.dataset.opt] = c.checked; save(); renderAll(); }));
$('#fs').addEventListener('input', e => { state.fs = +e.target.value; save(); renderAll(); });
$('#print').addEventListener('click', () => window.print());

// ?ids=creature-1,hazard-2 preloads a set (used for testing / sharing a link)
const qp = new URLSearchParams(location.search).get('ids');
if (qp) state.ids = qp.split(',').filter(s => /^(creature|hazard)-\d+$/.test(s));
for (const k of ['cols', 'fs']) { const v = new URLSearchParams(location.search).get(k); if (v) state[k] = +v; }
renderAll();
state.ids.forEach(load);
