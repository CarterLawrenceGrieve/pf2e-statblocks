# PF2e Stat Blocks

Search [Archives of Nethys](https://2e.aonprd.com/Creatures.aspx) for Pathfinder 2e creatures and hazards and print their stat blocks, several to a page.

## Run

Needs Python 3.9+ (standard library only) and an internet connection.

```
python statblocks.py
```

On Windows you can double-click `Start Stat Blocks.cmd`. The app opens at http://127.0.0.1:8765. Keep the window running while you use it.

The local server is required: AoN's search backend rejects requests from other websites, so `statblocks.py` fetches the data and hands it to the page.

## Use

- Choose whether to search Creatures, Hazards or Both, then search by name and click a result, or paste a list of names / AoN links under "Add a list at once".
- Reorder or remove entries, or sort by level.
- Choose 1–3 columns, Letter or A4, portrait or landscape, and text size.
- Stat order: **Template** arranges each block by a template (one for creatures, simple hazards and complex hazards; see [SCHEMA.md](SCHEMA.md) to change them), **AoN** keeps Archives of Nethys's order. The `{}` button on a selected entry shows its sorted data.
- Optional: description and Recall Knowledge DCs, lore sidebars, source line, ink saver, and letting long blocks split across columns.
- Click **Print**. Turn off the browser's "Headers and footers" for a clean page.

Selection and settings are remembered in the browser.

## Files

| File | What it is |
|---|---|
| `public/index.html` | The page structure: panels, buttons, the sheet |
| `public/styles.css` | All styling, on screen and in print |
| `public/parse.js` | Turns AoN's data into named fields (see [SCHEMA.md](SCHEMA.md)) |
| `public/templates.js` | The templates that decide how each kind of stat block prints |
| `public/app.js` | Search, the selected list, settings, drawing the cards, printing |
| `statblocks.py` | Local server: serves `public/` and fetches data from AoN |
| `worker.js`, `wrangler.toml` | The same server for the website on Cloudflare, which serves `public/` itself and runs `worker.js` for the `/api` routes |

Changes to the page only touch `public/`. A change to what can be searched or how results are ranked goes in both `statblocks.py` and `worker.js`.

Creature data © Paizo Inc., served by Archives of Nethys. This is an unofficial tool.
