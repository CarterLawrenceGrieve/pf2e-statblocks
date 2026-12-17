// Templates: the order each kind of stat block prints in. Edit TEMPLATES to change a layout.
// See SCHEMA.md for the field names.

/* ================= templates ================= */
// A template is the order the fields print in. Each line is one of:
//   'fieldName'                    print that field; a list prints one entry per line
//   ['ac', 'fort', 'ref']          several fields on one line, joined with ", "
//   { line: [...], sep: '; ' }     same, with a different separator
//   '---'                          a rule (skipped when nothing printed since the last one)
// Fields a template doesn't mention are printed at the end, so nothing is ever dropped.
const TEMPLATES = {
  creature: [
    'perception', 'languages', 'skills',
    ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    'items', 'topAbilities',
    '---',
    ['ac', 'fort', 'ref', 'will'],
    { line: ['hp', 'hardness', 'immunities', 'weaknesses', 'resistances'], sep: '; ' },
    'defenseAbilities',
    '---',
    'speed', 'strikes', 'spells', 'offenseAbilities',
    'other',
  ],
  hazard: [
    'stealth', 'description',
    '---',
    'disable',
    ['ac', 'fort', 'ref', 'will'],
    { line: ['durability', 'immunities', 'weaknesses', 'resistances'], sep: '; ' },
    'abilities',
    'reset',
    'other',
  ],
  complexHazard: [
    'stealth', 'description',
    '---',
    'disable',
    ['ac', 'fort', 'ref', 'will'],
    { line: ['durability', 'immunities', 'weaknesses', 'resistances'], sep: '; ' },
    'abilities',
    '---',
    'routine', 'speed', 'strikes', 'routineAbilities',
    '---',
    'reset',
    'other',
  ],
};
const NOT_IN_TEMPLATES = ['complexity'];   // shown as the Complex trait instead

/* ================= printing a template ================= */
function renderTemplate(tpl, f) {
  const out = [], used = new Set(NOT_IN_TEMPLATES);
  const asList = v => v == null ? [] : Array.isArray(v) ? v : [v];
  const lead = e => e.label ? `<b>${e.label}</b> ${e.html}` : e.html;
  const extras = e => (e.extra || []).forEach(x => out.push(x.raw ? `<div class="raw">${x.raw}</div>` : `<p>${x.html}</p>`));
  const entry = e => {
    if (e.heading) out.push(`<h4>${e.heading}</h4>`);
    else if (e.raw) out.push(`<div class="raw">${e.raw}</div>`);
    else out.push(`<p>${lead(e)}</p>`);
    extras(e);
  };
  const field = k => { used.add(k); asList(f[k]).forEach(entry); };
  for (const item of tpl) {
    if (item === '---') { if (out.length && out[out.length - 1] !== '<hr>') out.push('<hr>'); continue; }
    if (typeof item === 'string') { field(item); continue; }
    const keys = Array.isArray(item) ? item : item.line, sep = item.sep || ', ';
    keys.forEach(k => used.add(k));
    const entries = keys.map(k => asList(f[k])).filter(l => l.length);
    if (!entries.length) continue;
    out.push(`<p>${entries.map(l => l.map(lead).join(', ')).join(sep)}</p>`);
    entries.flat().forEach(extras);
  }
  Object.keys(f).filter(k => !used.has(k)).forEach(field);
  while (out[out.length - 1] === '<hr>') out.pop();
  return out.join('');
}
