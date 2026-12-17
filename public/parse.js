// AoN markdown -> blocks -> named fields. No page access: plain functions on AoN data.
// Used by app.js; see SCHEMA.md for the data this produces.

/* ================= AoN markdown -> HTML ================= */
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stripLinks = s => s.replace(/\[((?:[^\[\]]|\[[^\]]*\])*)\]\([^)]*\)/g, '$1');

function diamonds(n) {
  const w = 10 + 6.5 * (n - 1);
  let d = '';
  for (let i = 0; i < n; i++) { const x = i * 6.5; d += `<path d="M${x + 5} .6L${x + 9.4} 5L${x + 5} 9.4L${x + .6} 5Z" stroke="#fff" stroke-width="${i ? 1.1 : 0}"/>`; }
  return `<svg class="act" viewBox="0 0 ${w} 10" aria-hidden="true">${d}</svg>`;
}
const GLYPH = {
  'single action': () => diamonds(1), 'two actions': () => diamonds(2), 'three actions': () => diamonds(3),
  'free action': () => `<svg class="act" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1L9 5L5 9L1 5Z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5 3.4L6.6 5L5 6.6L3.4 5Z"/></svg>`,
  'reaction': () => `<svg class="act" viewBox="0 0 11 10" aria-hidden="true"><path d="M2.2 7.2A3.8 3.8 0 1 1 8.6 6.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M6.4 5.2L10.4 4.6L9.4 8.8Z"/></svg>`,
};
function actions(str) {
  if (!str.trim()) return '';
  return str.split(/\s+(to|or)\s+/i).map(p => /^(to|or)$/i.test(p) ? `<span class="act-sep">${p.toLowerCase()}</span>`
    : (GLYPH[p.trim().toLowerCase()] || (() => esc(p)))()).join('');
}

const ALLOWED = /^(ul|ol|li|table|tbody|thead|tr|td|th|sup|sub)$/i;
function inline(s) {
  s = stripLinks(s);
  const slots = [];
  s = s.replace(/<actions string="([^"]*)"\s*\/?>|<br\s*\/?>|<(\/?)([a-z][a-z0-9-]*)\b[^>]*>/gi, (m, act, close, tag) => {
    let html = '';
    if (act !== undefined) html = `<span class="acts" data-act="${esc(act)}"></span>`;   // drawn by glyphs()
    else if (/^<br/i.test(m)) html = '<br>';
    else if (ALLOWED.test(tag)) html = `<${close}${tag.toLowerCase()}>`;
    slots.push(html);
    return `\u0000${slots.length - 1}\u0000`;
  });
  s = esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(?<![\w*])_(?!\s)(.+?)(?<!\s)_(?!\w)/g, '<i>$1</i>')
    .replace(/[ \t]{2,}/g, ' ');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => slots[+i]).trim();
}
const plain = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const glyphs = html => html.replace(/<span class="acts" data-act="([^"]*)"><\/span>/g, (_, a) => actions(a.replace(/&quot;/g, '"').replace(/&amp;/g, '&')));

// Turn the stat-block body (lines of AoN markdown) into a list of blocks, in AoN's order:
//   {type:'p', html} paragraph · {type:'row', parts:[html]} several stats on one line
//   {type:'raw', html} list/table · {type:'h4', html} sub-heading · {type:'hr'} section break
function parseBlocks(body) {
  body = body.replace(/(<\/?(?:row|column|ul|ol|table)\b[^>]*>)/g, '\n$1\n');
  const lines = body.split('\n');
  const out = [];            // blocks; paragraphs also carry a dedupe key
  let para = [], row = null, rowCur = [], raw = null, depth = 0;

  const flushPara = () => {
    if (!para.length) return;
    // markdown list items ("- **7th** ...") are rendered inline, book style
    const lead = [], items = [];
    for (const l of para) {
      if (/^\s*-\s+/.test(l)) items.push([l.replace(/^\s*-\s+/, '')]);
      else if (items.length) items[items.length - 1].push(l);
      else lead.push(l);
    }
    let html = inline(lead.join(' '));
    if (items.length) html += (html ? ' ' : '') + items.map(it => inline(it.join(' '))).join('; ');
    para = [];
    const txt = plain(html);
    if (!txt || /^<b>[^<]*<\/b>$/.test(html)) return;   // empty label like "Languages"
    // AoN sometimes repeats an ability verbatim; keep the later copy
    const m = html.match(/^<b>([^<]+)<\/b>/);
    const key = m && !/^(melee|ranged)$/i.test(m[1]) ? txt.toLowerCase().replace(/[^a-z0-9 ]/g, '').slice(0, 70) : null;
    const prev = out[out.length - 1];
    if (key && prev && prev.key === key) out.pop();
    out.push({ type: 'p', html, key });
  };
  const flushRow = () => {
    if (rowCur.length) row.push(rowCur), rowCur = [];
  };

  for (let line of lines) {
    const t = line.trim();
    if (raw !== null) {                       // inside <ul>/<ol>/<table>
      raw.push(line);
      if (/^<(ul|ol|table)\b/i.test(t)) depth++;
      if (/^<\/(ul|ol|table)>/i.test(t) && --depth === 0) { out.push({ type: 'raw', html: inline(raw.join(' ')) }); raw = null; }
      continue;
    }
    if (/^<(ul|ol|table)\b/i.test(t)) { flushPara(); raw = [line]; depth = 1; continue; }
    if (/^<row\b/i.test(t)) { flushPara(); row = []; rowCur = []; continue; }
    if (/^<\/row>/i.test(t)) {
      flushRow();
      const parts = row.map(p => inline(p.join(' '))).filter(Boolean);
      if (parts.length) out.push({ type: 'row', parts });
      row = null; continue;
    }
    if (row !== null) { if (t) rowCur.push(t); else flushRow(); continue; }
    if (/^<\/?column\b/i.test(t)) { flushPara(); continue; }
    if (/^---+$/.test(t)) { flushPara(); if (out.length && out[out.length - 1].type !== 'hr') out.push({ type: 'hr' }); continue; }
    const h3 = t.match(/^<title level="3"[^>]*>(.*?)<\/title>(.*)$/i);
    if (h3) { flushPara(); out.push({ type: 'h4', html: inline(h3[1]) }); if (h3[2].trim()) para.push(h3[2]); continue; }
    if (!t) { flushPara(); continue; }
    para.push(t);
  }
  flushPara();
  while (out.length && out[out.length - 1].type === 'hr') out.pop();
  return out;
}

// "AC 16, Fort +5, Ref +7, Will +3; +1 status to all saves" — semicolon before unlabeled notes
const joinRow = parts => parts.map((p, i) => (i === 0 ? '' : /^<b>/.test(p) ? ', ' : '; ') + p).join('');
function blocksHTML(blocks) {
  return blocks.map(b => b.type === 'hr' ? '<hr>' : b.type === 'h4' ? `<h4>${b.html}</h4>`
    : b.type === 'raw' ? `<div class="raw">${b.html}</div>` : b.type === 'row' ? `<p class="row">${joinRow(b.parts)}</p>`
    : `<p>${b.html}</p>`).join('');
}

/* ================= blocks -> named fields ================= */
// Every printed line becomes an entry: { label, html, actions?, extra? }
//   label   bold lead-in, e.g. "Perception", "Pitfall" (missing for plain text)
//   html    the text after the label
//   actions AoN action string when the entry starts with an action icon, e.g. "Reaction"
//   extra   follow-on lines that belong to it: [{html}] or [{raw}] (Trigger/Effect, degrees of success, lists)
// Fields hold one entry (stats) or a list of entries (strikes, spells, abilities). See SCHEMA.md.
const STAT_FIELD = {
  perception: 'perception', languages: 'languages', skills: 'skills', items: 'items',
  str: 'str', dex: 'dex', con: 'con', int: 'int', wis: 'wis', cha: 'cha',
  ac: 'ac', fort: 'fort', ref: 'ref', will: 'will', hp: 'hp', hardness: 'hardness',
  immunities: 'immunities', weaknesses: 'weaknesses', resistances: 'resistances',
  speed: 'speed', stealth: 'stealth', disable: 'disable', routine: 'routine', reset: 'reset', complexity: 'complexity',
};
const PART_DURABILITY = /\s(hardness|hp)$/i;                 // "Trapdoor Hardness", "Panel HP"
const isStat = l => !!STAT_FIELD[l.toLowerCase()] || PART_DURABILITY.test(l);
// labels that continue the entry above them rather than starting a new one
const CONTINUES = /^(critical success|success|failure|critical failure|trigger|effect|requirements?|frequency|special|stage \d+|saving throw|onset|maximum duration|activate)$/i;

function labeled(html) {
  const m = html.match(/^<b>([^<]+)<\/b>\s*([\s\S]*)$/);
  return m ? { label: m[1].trim(), html: m[2].trim() } : null;
}
// "<b>AC</b> 10, <b>Fort</b> +1" -> [{label:'AC', html:'10'}, {label:'Fort', html:'+1'}]; null if it isn't a stat line
function splitStats(html) {
  const cuts = [];
  for (const m of html.matchAll(/<b>([^<]+)<\/b>/g)) if (isStat(m[1].trim())) cuts.push(m.index);
  if (cuts[0] !== 0) return null;
  cuts.push(html.length);
  return cuts.slice(0, -1).map((c, i) => labeled(html.slice(c, cuts[i + 1]).replace(/[\s;,]+$/, '')));
}

function structure(kind, blocks) {
  const f = {};
  const list = k => (f[k] ||= []);
  const addExtra = (e, x) => (e.extra ||= []).push(x);
  let section = 0, prev = null, seenRoutine = false;
  const abilityField = () => kind === 'hazard'
    ? (seenRoutine ? 'routineAbilities' : 'abilities')
    : ['topAbilities', 'defenseAbilities', 'offenseAbilities'][Math.min(section, 2)];

  const putStat = e => {
    const key = STAT_FIELD[e.label.toLowerCase()];
    if (kind === 'hazard' && (key === 'hardness' || key === 'hp' || PART_DURABILITY.test(e.label))) list('durability').push(e);
    else if (key && !f[key]) f[key] = e;
    else list('other').push(e);                                // a second "Speed" etc.: keep it, don't overwrite
    if (key === 'routine') seenRoutine = true;
    prev = e;
  };
  const putAbility = e => {
    const act = e.html.match(/^<span class="acts" data-act="([^"]*)"><\/span>\s*/);
    if (act) e.actions = act[1];
    if (/^(melee|ranged)$/i.test(e.label)) { e.type = e.label.toLowerCase(); list('strikes').push(e); }
    else if (/\b(spells|rituals)\b/i.test(e.label)) list('spells').push(e);
    else list(abilityField()).push(e);
    prev = e;
  };

  for (const b of blocks) {
    if (b.type === 'hr') { section++; prev = null; continue; }
    if (b.type === 'h4') { list('other').push({ heading: b.html }); prev = null; continue; }
    if (b.type === 'raw') { if (prev) addExtra(prev, { raw: b.html }); else list('other').push({ raw: b.html }); continue; }
    for (const html of b.type === 'row' ? b.parts : [b.html]) {
      const stats = splitStats(html);
      if (stats) { stats.forEach(putStat); continue; }
      const lab = labeled(html);
      if (!lab) {                                                // plain text
        if (kind === 'hazard' && section === 0) {
          if (f.description) f.description.html += ' ' + html; else f.description = { label: 'Description', html };
        } else if (b.type === 'row' && prev) prev.html += '; ' + html;   // "Will +3; +1 status to all saves"
        else if (prev) addExtra(prev, { html });
        else list('other').push({ html });
        continue;
      }
      if (CONTINUES.test(lab.label) && prev) { addExtra(prev, { html }); continue; }
      putAbility(lab);
    }
  }
  return f;
}

const RARITY = ['uncommon', 'rare', 'unique'];
const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];
const ALIGN = ['lg', 'ng', 'cg', 'ln', 'n', 'cn', 'le', 'ne', 'ce'];

const kindOf = id => id.startsWith('hazard-') ? 'hazard' : 'creature';
const KIND_LABEL = { creature: 'Creature', hazard: 'Hazard' };

// Creatures: the stat block starts at <title level="2" right="Creature 3">.
// Hazards: the whole page is the stat block, under <title level="1" right="Hazard 3">.
function parseEntry(c) {
  const md = (c.markdown || '').replace(/\r/g, '');
  const kind = c.category === 'hazard' || kindOf(c.id || '') === 'hazard' ? 'hazard' : 'creature';
  const label = KIND_LABEL[kind];
  let start = md.search(new RegExp(`<title level="[12]" right="${label}`));
  if (start < 0) start = md.search(/<title level="[12]" right="[^"]*-?\d+"/);    // any "<Kind> <level>" heading
  if (start < 0) return fallbackEntry(c, md, label);
  const pre = md.slice(0, start);
  let rest = md.slice(start);
  const titleM = rest.match(/^<title level="[12]" right="([^"]*)"[^>]*>(.*?)<\/title>/);
  rest = rest.slice(titleM[0].length);
  // stat block ends at first aside / sub-document / next level-1 or level-2 title
  const endIdx = rest.search(/<aside>|<document\b|<title level="[12]"/);
  let block = endIdx < 0 ? rest : rest.slice(0, endIdx);
  const after = endIdx < 0 ? '' : rest.slice(endIdx);

  const traits = [];
  block = block.replace(/<traits>([\s\S]*?)<\/traits>/, (_, inner) => {
    for (const m of inner.matchAll(/<trait label="([^"]*)"/g)) traits.push(m[1]);
    return '';
  });
  let source = '';
  block = block.replace(/^\*\*Source\*\*(.*)$/m, (_, s) => { source = plain(inline(s)); return ''; });
  const blocks = parseBlocks(block);
  const fields = structure(kind, blocks);
  const complex = kind === 'hazard' && (traits.some(t => /^complex$/i.test(t)) || /complex/i.test(fields.complexity?.html || '') || !!fields.routine);

  const lore = [...after.matchAll(/<aside>([\s\S]*?)<\/aside>/g)].map(m => {
    const tt = m[1].match(/<title[^>]*>(.*?)<\/title>/);
    const text = m[1].replace(/<title[^>]*>.*?<\/title>/, '').trim().split(/\n\s*\n/).map(p => `<p>${inline(p.replace(/\n/g, ' '))}</p>`).join('');
    return `<div class="lore">${tt ? `<h5>${inline(tt[1])}</h5>` : ''}${text}</div>`;
  });

  const rkM = pre.match(/\*\*\[?Recall Knowledge[\s\S]*?(?=<\/column>)/);
  const rk = rkM ? rkM[0].trim().split(/\n\s*\n/).map(p => inline(p.replace(/\n/g, ' '))).join(' · ') : '';

  return {
    name: plain(inline(titleM[2])), level: titleM[1], traits, source,
    // a hazard's description is already the first paragraph of its block (and AoN's summary is truncated)
    summary: kind === 'hazard' ? '' : c.summary || '', rk, lore: lore.join(''),
    kind, complex, template: kind === 'creature' ? 'creature' : complex ? 'complexHazard' : 'hazard', fields,
    aonBody: kind === 'hazard' ? joinHazardDefenses(blocksHTML(blocks)) : blocksHTML(blocks),
  };
}

// Book style: "Trapdoor Hardness 3, Trapdoor HP 12 (BT 6); Immunities ..." on one line, not three.
function joinHazardDefenses(html) {
  const NOT_END = '(?:(?!</p>)[\\s\\S])*';
  return html
    .replace(new RegExp(`(<b>[^<]*Hardness</b>${NOT_END})</p><p>(?=<b>[^<]*\\bHP</b>)`, 'g'), '$1, ')
    .replace(new RegExp(`(<b>[^<]*\\bHP</b>${NOT_END})</p><p>(?=<b>(?:Immunities|Weaknesses|Resistances)</b>)`, 'g'), '$1; ')
    .replace(new RegExp(`(<b>(?:Immunities|Weaknesses)</b>${NOT_END})</p><p>(?=<b>(?:Weaknesses|Resistances)</b>)`, 'g'), '$1; ');
}

// Unrecognized layout: print AoN's text as-is rather than an empty card.
function fallbackEntry(c, md, label) {
  const traits = [];
  md = md.replace(/<traits>([\s\S]*?)<\/traits>/, (_, inner) => {
    for (const m of inner.matchAll(/<trait label="([^"]*)"/g)) traits.push(m[1]);
    return '';
  }).replace(/<title level="1"[^>]*>.*?<\/title>/, '');
  let source = '';
  md = md.replace(/^\*\*Source\*\*(.*)$/m, (_, s) => { source = plain(inline(s)); return ''; });
  const blocks = parseBlocks(md.replace(/<\/?(?:aside|document)\b[^>]*>/g, ''));
  const kind = label === 'Hazard' ? 'hazard' : 'creature';
  const body = blocksHTML(blocks) || '<p><i>Stat block not found in AoN data.</i></p>';
  return { name: c.name, level: `${label} ${c.level ?? ''}`, traits, source, summary: '', rk: '', lore: '',
    kind, complex: false, template: null, fields: structure(kind, blocks), aonBody: body };
}
