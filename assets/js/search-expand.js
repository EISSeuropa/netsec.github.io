// Query expansion for site search (#2481, #2482): the pure logic, with no DOM
// and no Pagefind, so Node can test it (scripts/test-search-expand.mjs).
//
// - expand(): a query that contains a term of a synonym group is also
//   searched with each other term of that group in its place
//   ("UAV swarms" -> "drones swarms", "Drohnen swarms", ...).
// - partialTerms(): when no page has every word, the words searched one by
//   one.
// - mergeResults(): the union of several Pagefind result lists, by page.
//
// The vocabulary is https://eiss-europa.com/data/search-synonyms.json, built
// by src/_data/searchVocabulary.js in the EISS repository.
// Identical copies: eiss-europa.com src/assets/js/search-expand.js and
// netsec-cost.eu assets/js/search-expand.js.
// Change both together.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.EissSearchExpand = api;
})(typeof self !== "undefined" ? self : this, function () {
  const MAX_VARIANTS = 4;
  const MAX_PARTIAL = 5;

  // Lower case, accents dropped, dashes unified, so "Non‑prolifération"
  // and "non-proliferation" compare equal. Pagefind folds the same way.
  function normalise(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[‐-―−]/g, "-")
      .replace(/[’`]/g, "'")
      .toLowerCase()
      .trim();
  }

  // Words of a query, with surrounding punctuation dropped.
  function tokens(s) {
    return String(s || "")
      .split(/\s+/)
      .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
      .filter(Boolean);
  }

  // Two capital letters (UN, EU, MC, WG) are a common word in some language
  // when lower case ("un" in French), so they match only as typed.
  function isStrictAcronym(term) {
    return /^\p{Lu}{2}$/u.test(term);
  }

  // One entry per term: its words, normalised, and the group it belongs to.
  // Theme labels join their theme's group, or form one when no group names
  // the theme.
  function buildMatcher(vocab) {
    const groups = [];
    const byTheme = {};
    ((vocab && vocab.groups) || []).forEach((g) => {
      const group = { terms: (g.terms || []).slice(), theme: g.theme || null };
      groups.push(group);
      if (group.theme && !byTheme[group.theme]) byTheme[group.theme] = group;
    });
    Object.entries((vocab && vocab.themes) || {}).forEach(([key, th]) => {
      const labels = Object.values((th && th.label) || {});
      let group = byTheme[key];
      if (!group) {
        group = { terms: [], theme: key };
        groups.push(group);
        byTheme[key] = group;
      }
      labels.forEach((l) => {
        if (!group.terms.some((t) => normalise(t) === normalise(l))) group.terms.push(l);
      });
    });
    const entries = [];
    groups.forEach((group) => {
      group.terms.forEach((raw) => {
        const words = tokens(raw);
        if (!words.length) return;
        entries.push({ raw, words, norm: words.map(normalise), strict: isStrictAcronym(raw), group });
      });
    });
    // Longest terms first, so "artificial intelligence" wins over
    // "intelligence" at the same place.
    entries.sort((a, b) => b.words.length - a.words.length || b.raw.length - a.raw.length);
    return { entries, groups };
  }

  function matchAt(entry, words, normWords, i) {
    if (i + entry.words.length > words.length) return false;
    for (let k = 0; k < entry.words.length; k++) {
      if (normWords[i + k] !== entry.norm[k]) return false;
      if (entry.strict && words[i + k] !== entry.raw) return false;
    }
    return true;
  }

  // The terms the query contains, left to right, never overlapping.
  function findMatches(query, matcher) {
    const words = tokens(query);
    const normWords = words.map(normalise);
    const found = [];
    let i = 0;
    while (i < words.length) {
      const hit = matcher.entries.find((e) => matchAt(e, words, normWords, i));
      if (hit) {
        found.push({ start: i, end: i + hit.words.length, entry: hit });
        i += hit.words.length;
      } else {
        i += 1;
      }
    }
    return { words, found };
  }

  // The other searches to run for a query, and the themes it names.
  function expand(query, matcher, max) {
    const limit = max || MAX_VARIANTS;
    const { words, found } = findMatches(query, matcher);
    const seen = new Set([normalise(words.join(" "))]);
    const variants = [];
    const themes = [];
    found.forEach((m) => {
      const group = m.entry.group;
      if (group.theme && !themes.includes(group.theme)) themes.push(group.theme);
      group.terms.forEach((term) => {
        if (variants.length >= limit) return;
        const next = words.slice(0, m.start).concat(tokens(term), words.slice(m.end)).join(" ");
        const key = normalise(next);
        if (seen.has(key)) return;
        seen.add(key);
        variants.push(next);
      });
    });
    return { variants, themes };
  }

  // Words worth searching on their own: three letters or more, or an
  // acronym of two capitals, each once.
  function partialTerms(query) {
    const out = [];
    const seen = new Set();
    tokens(query).forEach((w) => {
      if (w.length < 3 && !isStrictAcronym(w)) return;
      const key = normalise(w);
      if (seen.has(key)) return;
      seen.add(key);
      out.push(w);
    });
    return out.length > 1 ? out.slice(0, MAX_PARTIAL) : [];
  }

  // Union of result lists by page id. Each page keeps its best score and
  // the number of lists it came back in. byCount ranks pages found by more
  // of the searches first (the partial fallback). Otherwise score decides.
  function mergeResults(lists, byCount) {
    const byId = new Map();
    lists.forEach((list) => {
      (list || []).forEach((r) => {
        const had = byId.get(r.id);
        if (!had) byId.set(r.id, { result: r, score: r.score || 0, count: 1 });
        else {
          had.count += 1;
          if ((r.score || 0) > had.score) {
            had.score = r.score || 0;
            had.result = r;
          }
        }
      });
    });
    return Array.from(byId.values())
      .sort((a, b) => (byCount ? b.count - a.count : 0) || b.score - a.score)
      .map((x) => x.result);
  }

  return { normalise, tokens, buildMatcher, findMatches, expand, partialTerms, mergeResults, MAX_VARIANTS };
});
