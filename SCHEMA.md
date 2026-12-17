# Stat block data and templates

Every creature or hazard goes through three steps:

1. **Parse** (`public/parse.js`). `parseBlocks` turns AoN's markdown into blocks: paragraphs, stat rows, lists and tables, and section breaks (`---`).
2. **Sort** (`public/parse.js`). `structure` puts every line into a named field. The result is plain JSON.
3. **Print** (`public/templates.js`). `renderTemplate` prints the fields in the order of a template from `TEMPLATES`.

The **Stat order** switch under Layout picks between **Template**, which uses these templates, and **AoN**, which prints the blocks exactly as Archives of Nethys lists them. To see the sorted data for any entry, click the `{}` button next to it in the Selected list. It opens the JSON in a new tab.

## The data

```jsonc
{
  "id": "hazard-494",
  "name": "Spinning Blade Pillar",
  "level": 4,
  "kind": "hazard",              // "creature" | "hazard"
  "complex": true,               // hazards only: Complex trait, "Complexity Complex", or has a Routine
  "template": "complexHazard",   // "creature" | "hazard" | "complexHazard"
  "traits": ["Complex", "Mechanical", "Trap"],
  "source": "GM Core pg. 107",
  "summary": "",                 // creatures only; a hazard's description is in fields.description
  "fields": { ... }
}
```

The header, traits, description and Recall Knowledge, lore sidebars and source line are drawn by `cardHTML` around the template, so templates only arrange the body.

### Entries

Every printed line is an **entry**:

| Key | Meaning |
|---|---|
| `label` | The bold lead-in, such as `"Perception"`, `"Pillar HP"` or `"Pitfall"`. Missing for plain text. |
| `html` | The text after the label, as HTML. Action icons appear as `<span class="acts" data-act="Reaction"></span>` and are drawn when printed. |
| `actions` | The AoN action string when the entry starts with an icon: `Single Action`, `Two Actions`, `Three Actions`, `Free Action`, `Reaction`, or combinations like `Single Action to Three Actions`. |
| `type` | Strikes only: `"melee"` or `"ranged"`. |
| `extra` | Lines that belong to this entry and print right after it: `[{ "html": ... }]` or `[{ "raw": ... }]` (a list or table). These are lines starting with Trigger, Effect, Requirements, Frequency, Special, a degree of success, Stage N, Saving Throw, Onset, Maximum Duration or Activate, any plain paragraph that follows an entry, and lists and tables. |
| `heading` / `raw` | Only in `other`: a sub-heading or a free-standing list or table. |

A field holds **one entry** (stats like `ac`) or a **list of entries** (strikes, spells, abilities, `durability`, `other`).

### Creature fields

| Section | Fields |
|---|---|
| Top | `perception`, `languages`, `skills`, `str` `dex` `con` `int` `wis` `cha`, `items`, `topAbilities[]` |
| Defense | `ac`, `fort`, `ref`, `will`, `hp`, `hardness`, `immunities`, `weaknesses`, `resistances`, `defenseAbilities[]` |
| Offense | `speed`, `strikes[]`, `spells[]`, `offenseAbilities[]` |
| Anything else | `other[]` |

Sections come from AoN's `---` breaks: abilities before the first break go to `topAbilities`, between the first and second to `defenseAbilities`, and after that to `offenseAbilities`. An unlabeled note in the saves row, such as `+1 status to all saves vs. magic`, is attached to the save before it.

Labels are matched by name, so `Melee` and `Ranged` go to `strikes`, and any label containing "Spells" or "Rituals" goes to `spells`.

### Hazard fields (simple and complex)

| Fields | Notes |
|---|---|
| `complexity` | "Simple" or "Complex". Templates leave it out because the Complex trait shows it. |
| `description` | The plain paragraph before the first `---`, labeled "Description". |
| `stealth`, `disable` | |
| `ac`, `fort`, `ref`, `will` | |
| `durability[]` | Every Hardness and HP entry, labels kept, such as `Trapdoor Hardness` and `Panel HP`. |
| `immunities`, `weaknesses`, `resistances` | |
| `abilities[]` | Abilities before the Routine, usually the reaction that sets the hazard off. |
| `routine` | Complex hazards. |
| `speed`, `strikes[]`, `routineAbilities[]` | Things listed after the Routine. |
| `reset` | |
| `other[]` | Anything unrecognized, such as a second Speed line. |

## Templates

`TEMPLATES` at the top of `public/templates.js` has one list per template. Each line of a list is one of:

| Line | Prints |
|---|---|
| `'perception'` | That field. A list field prints one entry per line. |
| `['ac', 'fort', 'ref', 'will']` | Several fields on one line, joined with `", "`. List fields are joined with `", "` too. |
| `{ line: ['hp', 'immunities'], sep: '; ' }` | The same, with a different separator. |
| `'---'` | A rule, skipped when nothing printed since the last one. |

Empty fields are skipped. **Fields a template doesn't mention still print at the end of the card**, so leaving one out by mistake never loses rules text. (`NOT_IN_TEMPLATES` lists the fields that are hidden on purpose, currently only `complexity`.)

For example, to put a creature's defenses first:

```js
creature: [
  ['ac', 'fort', 'ref', 'will'],
  { line: ['hp', 'immunities', 'weaknesses', 'resistances'], sep: '; ' },
  'defenseAbilities',
  '---',
  'perception', 'languages', 'skills', ...
]
```
