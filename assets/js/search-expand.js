// Query expansion for site search (#2481, #2482): the pure logic, with no DOM
// and no Pagefind, so Node can test it (scripts/test-search-expand.mjs).
//
// - expand(): a query that contains a term of a synonym group is also
//   searched with each other term of that group in its place
//   ("UAV swarms" -> "drones swarms", "Drohnen swarms", ...).
// - partialTerms(): when no page has every word, the words searched one by
//   one.
// - mergeResults(): the union of several Pagefind result lists, by page.
// - searchAll(): one site's search, with the variants and the per-word
//   fallback.
// - strayMatch(): whether Pagefind answered a word it lacks with pages for
//   a shorter start of it (#2490).
// - sisterIndex(): the other site's index as a Pagefind instance of its
//   own, which never delays or breaks this site's search.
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

  // Whether a highlighted word starts with the first letters of a searched
  // word: four, or all but one of a shorter word. Stemming stays in
  // ("wars" finds "warfare", "policies" finds "Policy"). Four letters may
  // also sit inside the word, where the source text ran words together
  // ("conflictDeterrenceIntelligence" for "deterrence"). A short stem
  // counts when all but its last letter, and at least three, start the
  // searched word ("pinned" finds "pin", "rising" finds "Rise").
  function sharesStart(word, term) {
    const head = term.slice(0, Math.min(4, Math.max(1, term.length - 1)));
    let n = 0;
    while (n < word.length && n < term.length && word[n] === term[n]) n += 1;
    return word.startsWith(head) || (head.length >= 4 && word.includes(head)) || (n >= 3 && n >= word.length - 1);
  }
  const words = (s) => normalise(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

  // Pagefind answers a word missing from its index with the pages for a
  // shorter start of it: on a site without the name, "Gajdosik" finds
  // "(GA)" and "GACs" (#2490). True when a highlighted word of the excerpt
  // shares too little of its start with every word of the query. An
  // excerpt with no highlight is kept.
  function strayMatch(excerpt, query) {
    const terms = words(query);
    if (!terms.length) return false;
    // Each highlight's words, split at a capital inside a word as Pagefind
    // does ("ActivityOral"), and the same run together ("1,000" is also
    // "1000", which "100" finds).
    const marks = [...String(excerpt || "").matchAll(/<mark>([^<]*)<\/mark>/g)].map((m) => {
      const ws = words(m[1].replace(/&[#a-z0-9]+;/gi, " ").replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2"));
      return ws.length > 1 ? ws.concat(ws.join("")) : ws;
    });
    return marks.some((mark) => mark.length && !mark.some((w) => terms.some((t) => sharesStart(w, t))));
  }

  // A result list, or none when its first page is a stray match. One
  // check is enough: every page of the list matched the same index words.
  async function withoutStray(list, query) {
    const first = list && list[0];
    if (!first || typeof first.data !== "function") return list || [];
    const d = await settleWithin(first.data(), 1500, null);
    return d && strayMatch(d.excerpt, query) ? [] : list;
  }

  // One site's search. `search` maps a term to a list of Pagefind results.
  // The query and its synonym variants are merged by page. When no page
  // has every word, each word is searched alone, pages with more of the
  // words first, and partialWords lists the words that matched. A list
  // whose first page is a stray match (#2490) counts as empty.
  async function searchAll(rawSearch, query, matcher) {
    const search = (q) => Promise.resolve(rawSearch(q)).then((list) => withoutStray(list, q));
    const variants = matcher ? expand(query, matcher).variants : [];
    const lists = await Promise.all([query].concat(variants).map(search));
    const results = mergeResults(lists);
    if (results.length) return { results, partialWords: null };
    const words = partialTerms(query);
    if (!words.length) return { results, partialWords: null };
    const perWord = await Promise.all(words.map(search));
    const partial = mergeResults(perWord, true);
    const matched = words.filter((w, i) => (perWord[i] || []).length);
    return { results: partial, partialWords: partial.length ? matched : null };
  }

  // The promise's value, or `fallback` when it rejects or takes longer
  // than `ms`.
  function settleWithin(promise, ms, fallback) {
    let timer;
    return Promise.race([
      Promise.resolve(promise).catch(() => fallback),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]).finally(() => clearTimeout(timer));
  }

  // The sister site's Pagefind index, searched as an instance of its own
  // (Pagefind's createInstance). Its results never crowd out this site's,
  // and a failure there (unreachable, slow, a missing file, another
  // Pagefind version) only empties the sister group. Every call resolves.
  // `mod` is this site's loaded pagefind.js, `ownBase` and `sisterBase`
  // the two /pagefind/ addresses with a trailing slash. Options: `wait`
  // (ms per step), `after` (a promise to wait for first, such as this
  // site's own init) and `pagefindOptions` (passed to the instance).
  function sisterIndex(mod, ownBase, sisterBase, options) {
    const wait = (options && options.wait) || 1500;
    const fetchFn = (options && options.fetch) || (typeof fetch === "function" ? fetch : null);
    const getJson = (url) =>
      fetchFn(url, { cache: "no-cache" }).then((r) => (r && r.ok ? r.json() : null));
    let ready = null;
    function start() {
      if (!ready) {
        ready = (async () => {
          if (!mod || typeof mod.createInstance !== "function" || !fetchFn) return null;
          if (options && options.after) await options.after;
          const [own, other] = await Promise.all([
            getJson(ownBase + "pagefind-entry.json"),
            getJson(sisterBase + "pagefind-entry.json"),
          ]);
          // Indexes written by different Pagefind versions may not load
          // in this site's pagefind.js.
          if (!own || !other || own.version !== other.version) return null;
          const instance = mod.createInstance({ basePath: sisterBase });
          if (options && options.pagefindOptions) await instance.options(options.pagefindOptions);
          await instance.init();
          return instance;
        })().catch(() => null);
      }
      return ready;
    }
    // After one wait for the load that came to nothing, later searches stop
    // waiting for it, and pick the instance up if it arrives after all.
    let gaveUp = false;
    async function search(term) {
      const instance = await settleWithin(start(), gaveUp ? 0 : wait, null);
      if (!instance) {
        gaveUp = true;
        return [];
      }
      const res = await settleWithin(instance.search(term), wait, null);
      return (res && res.results) || [];
    }
    // The data of the first `max` results that load in time.
    async function load(results, max) {
      const data = await Promise.all(results.slice(0, max).map((r) => settleWithin(r.data(), wait, null)));
      return data.filter(Boolean);
    }
    return { start, search, load };
  }

  // One row per title: a person can have two pages on a site (a profile
  // and a search stub).
  function uniqueTitles(hits) {
    const seen = new Set();
    return hits.filter((d) => {
      const key = String((d.meta && d.meta.title) || d.url).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  return {
    normalise,
    tokens,
    buildMatcher,
    findMatches,
    expand,
    partialTerms,
    mergeResults,
    searchAll,
    strayMatch,
    settleWithin,
    sisterIndex,
    uniqueTitles,
    MAX_VARIANTS,
  };
});
