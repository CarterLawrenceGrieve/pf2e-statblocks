// Cloudflare Worker version of statblocks.py: serves index.html and the
// /api/search and /api/item routes, proxying Archives of Nethys.
import INDEX_HTML from "./index.html";

const ES_URL = "https://elasticsearch.aonprd.com/aon/_search";
const SEARCH_FIELDS = ["name", "level", "trait", "id", "url", "source", "rarity", "size", "category", "complexity"];
const KINDS = { creature: ["creature"], hazard: ["hazard"], both: ["creature", "hazard"] };

async function es(query) {
  const r = await fetch(ES_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "pf2e-statblock-printer/1.0" },
    body: JSON.stringify(query),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

const categoryFilter = (categories) => ({
  filter: [{ terms: { category: categories } }],
  must_not: [{ term: { exclude_from_search: true } }],
});

async function search(q, kind = "both", size = 25) {
  q = q.trim();
  if (!q) return [];
  const body = {
    size,
    _source: SEARCH_FIELDS,
    query: {
      bool: {
        ...categoryFilter(KINDS[kind] || KINDS.both),
        should: [
          { term: { "name.keyword": { value: q, boost: 20 } } },
          { match_phrase_prefix: { name: { query: q, boost: 5 } } },
          { match: { name: { query: q, operator: "and", fuzziness: "AUTO" } } },
        ],
        minimum_should_match: 1,
      },
    },
  };
  const out = (await es(body)).hits.hits.map((h) => h._source);
  const lq = q.toLowerCase();
  // exact (case-insensitive) name matches first; sort is stable like Python's
  return out.sort((a, b) => ((a.name || "").toLowerCase() === lq ? 0 : 1) - ((b.name || "").toLowerCase() === lq ? 0 : 1));
}

async function item(id) {
  const body = {
    size: 1,
    _source: ["name", "level", "url", "id", "category", "summary", "markdown"],
    query: { bool: { ...categoryFilter([id.split("-")[0]]), must: [{ ids: { values: [id] } }] } },
  };
  const hits = (await es(body)).hits.hits;
  return hits.length ? hits[0]._source : null;
}

const headers = (type) => ({
  "Content-Type": type,
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": "*",
});
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: headers("application/json; charset=utf-8") });

export default {
  async fetch(request) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/" || url.pathname === "/index.html") {
        return new Response(INDEX_HTML, { headers: headers("text/html; charset=utf-8") });
      }
      if (url.pathname === "/api/search") {
        return json(await search(url.searchParams.get("q") || "", url.searchParams.get("kind") || "both"));
      }
      if (url.pathname === "/api/item" || url.pathname === "/api/creature") {
        const id = url.searchParams.get("id") || "";
        if (!/^(creature|hazard)-\d+$/.test(id)) return json({ error: "bad id" }, 400);
        const c = await item(id);
        return c ? json(c) : json({ error: "not found" }, 404);
      }
      return new Response("not found", { status: 404, headers: headers("text/plain; charset=utf-8") });
    } catch (e) {
      return json({ error: `Archives of Nethys unreachable: ${e.message}` }, 502);
    }
  },
};
