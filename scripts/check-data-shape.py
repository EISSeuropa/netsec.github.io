#!/usr/bin/env python3
"""Shape validator for the synced data/ JSON files.

The sync workflows (Indico daily, bios + COST weekly, roadmap-progress
on issue events) open auto-merged PRs that rewrite files under data/.
The pages that consume those files render at runtime in the browser,
so a malformed upstream shape change would ship a blank page with
every other CI check green. This script is the gate: it validates the
structural invariants each consuming renderer relies on, and fails the
PR before a shape break reaches main. See issue #724.

Dependency-free by design (stdlib json only), same as the other
check-* lints, so CI needs nothing beyond setup-python.

Per-file invariants (the "would this blank a page?" set, not a full
schema):

  indico.json            syncedAt stamp, at least one annual conference
                         carrying title/url and a programme with >= 1
                         day and >= 1 renderable slot or row item.
  bios.json              non-empty members list, every member has a
                         non-empty id and name (the directory grid and
                         every name-matched card resolves through these),
                         and the compact copy pages load
                         (data/bios-compact.json) stays under
                         BIOS_GZIP_LIMIT bytes gzipped.
  wg.json                non-empty groups list with number, name and a
                         members list per group.
  mc-members.json        non-empty members list with name + country,
                         and an optional non-empty `slug`.
  events.json            tzid present, non-empty events list, every
                         event has start/end/status/eventType/cardTitle
                         (the home banner and calendar builder read all
                         five), and an event with no indicoEventId and
                         no venue in location is TENTATIVE.
  roadmap-progress.json  non-empty milestones map, every entry carries
                         integer closed/total and a state string.
  year-review.json       non-empty editions list, every edition has a
                         year, a window, the six integer stats the hero
                         strip reads, the fact lists, and a hand block
                         carrying all three locales.

Usage:
  python3 scripts/check-data-shape.py            # validate every registered file
  python3 scripts/check-data-shape.py data/bios.json   # subset

Exit codes: 0 all valid, 1 any violation (or unparseable JSON).
"""
from __future__ import annotations

import gzip
import importlib.util
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("build_bios_compact", REPO / "scripts" / "build-bios-compact.py")
_compact = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_compact)
ALIASES = REPO / "data" / "keyword-aliases.json"

# Directory page budget (#2171). people.html downloads and renders all of
# the member data, so its Lighthouse performance score falls a little with
# every member, and the score varies too much between runs to say which PR
# crossed the 0.78 floor. This byte count gives the same answer on every run
# and fails on the sync PR that crosses it. It measures data/bios-compact.json,
# the copy pages load (scripts/build-bios-compact.py), not data/bios.json.
# Measured on 13 November 2026: 134 members, 74,675 bytes gzipped (then the
# whole of bios.json), people.html median 0.82. On 21 December 2026 the
# compact copy was 48,825 bytes at 160 members, about 305 bytes a member, so
# the limit leaves room for roughly 135 more members. The first render
# builds the cards in batches of 12 since 21 December 2026, so the cost
# that grows with each member is mostly this download. When it fails, read
# the people.html Lighthouse score on the sync PR before raising the number.
BIOS_GZIP_LIMIT = 90_000


def _req(obj: dict, key: str, types, errs: list, ctx: str, non_empty: bool = False) -> bool:
    """Append an error unless obj[key] exists, matches types, and (optionally) is non-empty."""
    if key not in obj:
        errs.append(f"{ctx}: missing key '{key}'")
        return False
    val = obj[key]
    if not isinstance(val, types):
        tname = types.__name__ if isinstance(types, type) else "/".join(t.__name__ for t in types)
        errs.append(f"{ctx}: '{key}' should be {tname}, got {type(val).__name__}")
        return False
    if non_empty and not val:
        errs.append(f"{ctx}: '{key}' is empty")
        return False
    return True


def check_indico(data) -> list:
    errs: list = []
    if not isinstance(data, dict):
        return ["indico: top level must be an object"]
    _req(data, "syncedAt", str, errs, "indico", non_empty=True)
    if not _req(data, "annualConferences", dict, errs, "indico", non_empty=True):
        return errs
    for year, conf in data["annualConferences"].items():
        ctx = f"indico.annualConferences[{year}]"
        if not isinstance(conf, dict):
            errs.append(f"{ctx}: must be an object")
            continue
        _req(conf, "title", str, errs, ctx, non_empty=True)
        _req(conf, "url", str, errs, ctx, non_empty=True)
        if not _req(conf, "programme", dict, errs, ctx):
            continue
        prog = conf["programme"]
        if not _req(prog, "days", list, errs, f"{ctx}.programme"):
            continue
        if not prog["days"]:
            # No timetable yet is normal before a conference (the call is
            # open, the programme not built). Measured against syncedAt, so
            # the check gives the same answer whenever it runs.
            start, synced = str(conf.get("startDateOnly") or ""), str(data.get("syncedAt") or "")[:10]
            if not (start and synced and synced < start):
                errs.append(f"{ctx}.programme: 'days' is empty")
            continue
        renderable = 0
        for i, day in enumerate(prog["days"]):
            dctx = f"{ctx}.programme.days[{i}]"
            if not isinstance(day, dict):
                errs.append(f"{dctx}: must be an object")
                continue
            _req(day, "date", str, errs, dctx, non_empty=True)
            slots = day.get("slots")
            rows = day.get("rows")
            if not isinstance(slots, list) and not isinstance(rows, list):
                errs.append(f"{dctx}: needs a 'slots' or 'rows' list")
                continue
            renderable += len(slots or [])
            for row in rows or []:
                if isinstance(row, dict):
                    renderable += len(row.get("items") or [])
        if renderable == 0:
            errs.append(f"{ctx}: programme contains no renderable slots or row items")
    return errs


def _themed_keywords() -> set:
    """Every keyword placed under a research theme, lower-cased the way
    sync-bios.py's load_keyword_themes keys its lookup."""
    doc = json.loads(ALIASES.read_text(encoding="utf-8"))
    return {
        kw.strip().lower()
        for kws in (doc.get("themes") or {}).values()
        for kw in kws or []
        if isinstance(kw, str) and kw.strip()
    }


def unthemed_keywords(data, themed: set | None = None) -> dict:
    """``{keyword: [member names]}`` for every canonical keyword with no
    research theme. Such a keyword leaves its member out of that interest's
    theme filter. Until #1955 sync-bios.py only flagged it in the run that
    added it, so it went quiet after one day. It was then an error that held
    the bios sync PR, and with it every new member's profile, until someone
    placed it. It is now a warning: the monthly keyword-themes workflow opens
    one issue listing them all (scripts/report-unthemed-keywords.py). Checked
    against the curated taxonomy rather than bios.json's derived
    keyword_theme_map, so placing the keyword clears it at once."""
    if themed is None:
        themed = _themed_keywords()
    found: dict = {}
    if not isinstance(data, dict):
        return found
    for m in data.get("members") or []:
        if not isinstance(m, dict):
            continue
        for kw in m.get("canonical_keywords") or []:
            if isinstance(kw, str) and kw.strip().lower() not in themed:
                found.setdefault(kw, []).append(m.get("name", "?"))
    return dict(sorted(found.items(), key=lambda e: e[0].lower()))


def check_bios(data) -> list:
    errs: list = []
    if not isinstance(data, dict):
        return ["bios: top level must be an object"]
    if not _req(data, "members", list, errs, "bios", non_empty=True):
        return errs
    for i, m in enumerate(data["members"]):
        ctx = f"bios.members[{i}]"
        if not isinstance(m, dict):
            errs.append(f"{ctx}: must be an object")
            continue
        _req(m, "id", str, errs, ctx, non_empty=True)
        _req(m, "name", str, errs, ctx, non_empty=True)
        # Link fields are dropped straight into an <a href> by the directory
        # renderers, so a bare handle ("@x") or scheme-less domain ("x.eu")
        # becomes a broken *relative* link. sync-bios.py normalises these to
        # absolute URLs; this gate stops a non-absolute value reaching the
        # site if that normalisation is ever bypassed. (email is excluded:
        # the renderer builds its mailto: itself from a bare address.)
        for field in ("website", "linkedin", "twitter", "bluesky", "mastodon"):
            val = m.get(field)
            if isinstance(val, str) and val and not val.lower().startswith(("http://", "https://")):
                errs.append(
                    f"{ctx}: '{field}' must be an absolute http(s) URL, got {val!r}"
                )
        # STSM hosting (#760) is a tri-state scalar; the renderer keys the
        # badge + filter off the exact values, so a stray value would
        # render an empty or mislabelled badge.
        sh = m.get("stsm_hosting")
        if sh is not None and sh not in ("yes", "ask"):
            errs.append(
                f"{ctx}: 'stsm_hosting' must be 'yes' or 'ask' (or absent), got {sh!r}"
            )
    # Serialised the way build-bios-compact.py writes the compact copy, so
    # the count matches what the Directory downloads.
    text = _compact.serialise(data)
    size = len(gzip.compress(text.encode("utf-8"), mtime=0))
    if size > BIOS_GZIP_LIMIT:
        errs.append(
            f"bios: {size:,} bytes gzipped, over the {BIOS_GZIP_LIMIT:,} byte "
            "Directory budget. See BIOS_GZIP_LIMIT in scripts/check-data-shape.py."
        )
    return errs


def check_wg(data) -> list:
    errs: list = []
    if not isinstance(data, dict):
        return ["wg: top level must be an object"]
    if not _req(data, "groups", list, errs, "wg", non_empty=True):
        return errs
    for i, g in enumerate(data["groups"]):
        ctx = f"wg.groups[{i}]"
        if not isinstance(g, dict):
            errs.append(f"{ctx}: must be an object")
            continue
        _req(g, "number", int, errs, ctx)
        _req(g, "name", str, errs, ctx, non_empty=True)
        if _req(g, "members", list, errs, ctx):
            for j, m in enumerate(g["members"]):
                _check_person_slug(m, f"{ctx}.members[{j}]", errs)
    return errs


def _check_person_slug(m, ctx: str, errs: list) -> None:
    """An MC or WG member's optional `slug` is the id of their entry in
    data/bios.json: a non-empty string when present."""
    if isinstance(m, dict) and "slug" in m and not (
            isinstance(m["slug"], str) and m["slug"]):
        errs.append(f"{ctx}: slug must be a non-empty string when present")


def check_mc_members(data) -> list:
    errs: list = []
    if not isinstance(data, dict):
        return ["mc-members: top level must be an object"]
    if not _req(data, "members", list, errs, "mc-members", non_empty=True):
        return errs
    for i, m in enumerate(data["members"]):
        ctx = f"mc-members.members[{i}]"
        if not isinstance(m, dict):
            errs.append(f"{ctx}: must be an object")
            continue
        _req(m, "name", str, errs, ctx, non_empty=True)
        _req(m, "country", str, errs, ctx, non_empty=True)
        _check_person_slug(m, ctx, errs)
    return errs


# Location values that name no venue.
VENUE_PLACEHOLDERS = {"to be confirmed", "tbc", "tba", "to be announced"}


def check_events(data) -> list:
    errs: list = []
    if not isinstance(data, dict):
        return ["events: top level must be an object"]
    _req(data, "tzid", str, errs, "events", non_empty=True)
    if not _req(data, "events", list, errs, "events", non_empty=True):
        return errs
    for i, ev in enumerate(data["events"]):
        ctx = f"events.events[{i}]"
        if not isinstance(ev, dict):
            errs.append(f"{ctx}: must be an object")
            continue
        for key in ("start", "end", "status", "eventType"):
            _req(ev, key, str, errs, ctx, non_empty=True)
        # cardTitle is a locale map ({en, fr, de}); the renderers fall
        # back to 'en', so that key is the load-bearing one.
        if _req(ev, "cardTitle", dict, errs, ctx, non_empty=True):
            _req(ev["cardTitle"], "en", str, errs, f"{ctx}.cardTitle", non_empty=True)
        # coHost is the optional Indico NetSec distinction the renderer
        # keys the joint badge off; a stray value would silently render
        # no badge, so pin it to the two known states.
        ch = ev.get("coHost")
        if ch is not None and ch not in ("joint", "standalone"):
            errs.append(
                f"{ctx}: 'coHost' must be 'joint' or 'standalone' (or absent), got {ch!r}"
            )
        # An event with neither an Indico page nor a venue is not settled
        # enough to show as confirmed (#1941). sync-indico.py writes "To be
        # confirmed" when Indico has no venue, which counts as none. "Online"
        # is a venue.
        venue = str(ev.get("location") or "").strip()
        if venue.lower() in VENUE_PLACEHOLDERS:
            venue = ""
        status = str(ev.get("status") or "")
        if not ev.get("indicoEventId") and not venue and status.upper() != "TENTATIVE":
            errs.append(
                f"{ctx}: no 'indicoEventId' and no 'location', so 'status' must be "
                f"TENTATIVE, got {status!r}"
            )
    return errs


def check_roadmap_progress(data) -> list:
    errs: list = []
    if not isinstance(data, dict):
        return ["roadmap-progress: top level must be an object"]
    if not _req(data, "milestones", dict, errs, "roadmap-progress", non_empty=True):
        return errs
    for version, ms in data["milestones"].items():
        ctx = f"roadmap-progress.milestones[{version}]"
        if not isinstance(ms, dict):
            errs.append(f"{ctx}: must be an object")
            continue
        _req(ms, "closed", int, errs, ctx)
        _req(ms, "total", int, errs, ctx)
        _req(ms, "state", str, errs, ctx, non_empty=True)
    return errs


def check_field_guide(data) -> list:
    errs: list = []
    if not isinstance(data, dict):
        return ["field-guide: top level must be an object"]
    if not _req(data, "concepts", list, errs, "field-guide", non_empty=True):
        return errs
    for i, c in enumerate(data["concepts"]):
        ctx = f"field-guide.concepts[{i}]"
        if not isinstance(c, dict):
            errs.append(f"{ctx}: must be an object")
            continue
        _req(c, "term", str, errs, ctx, non_empty=True)
        if _req(c, "definition", dict, errs, ctx):
            _req(c["definition"], "en", str, errs, f"{ctx}.definition", non_empty=True)
    return errs


def check_orcid_works(data) -> list:
    """data/orcid-works.json: a top-level object with a `works` map keyed
    by member slug, each value a list of {title, year, journal, doi}
    records. Generated by sync-orcid.py (#761); the renderer lazy-loads it
    on card expansion, so a malformed record would surface as a broken
    publications list, not a build failure. An empty `works` map is valid
    (no member carries an ORCID iD yet)."""
    errs: list = []
    if not isinstance(data, dict):
        return ["orcid-works: top level must be an object"]
    if not _req(data, "works", dict, errs, "orcid-works"):
        return errs
    for slug, works in data["works"].items():
        ctx = f"orcid-works.works[{slug!r}]"
        if not isinstance(works, list):
            errs.append(f"{ctx}: must be a list")
            continue
        for i, w in enumerate(works):
            wctx = f"{ctx}[{i}]"
            if not isinstance(w, dict):
                errs.append(f"{wctx}: must be an object")
                continue
            _req(w, "title", str, errs, wctx, non_empty=True)
            _req(w, "year", str, errs, wctx)
    return errs


def check_spotlight(data) -> list:
    """data/spotlight.json: the weekly member-spotlight rotation state
    (#341). `current` (and each `history[].id`) must point at a member id
    that still exists in data/bios.json — otherwise the home-page and
    directory spotlights silently render nothing, which is exactly what
    happens when a member is removed or re-slugged without updating this
    file. Cross-references bios.json so that gap is caught in CI, not on
    the live site."""
    errs: list = []
    if not isinstance(data, dict):
        return ["spotlight: top level must be an object"]
    if "active" in data and not isinstance(data["active"], bool):
        errs.append("spotlight: 'active' must be a boolean")
    try:
        bios = json.loads((REPO / "data/bios.json").read_text(encoding="utf-8"))
        ids = {m.get("id") for m in bios.get("members", [])}
    except Exception as exc:  # bios.json checked separately; don't double-fail
        errs.append(f"spotlight: could not read bios.json to validate ids ({exc})")
        return errs
    cur = data.get("current")
    if cur and cur not in ids:
        errs.append(f"spotlight: 'current' = {cur!r} is not a member id in bios.json")
    for i, h in enumerate(data.get("history") or []):
        hid = h.get("id") if isinstance(h, dict) else None
        if hid and hid not in ids:
            errs.append(f"spotlight.history[{i}]: id {hid!r} is not a member id in bios.json")
    return errs


def check_network_map(data) -> list:
    """data/network-map.json: the NetSec Network Map graph (#764), derived from wg.json by
    scripts/build-network-map.py. Confirms the node/edge shape and referential
    integrity (every edge endpoint is a real node id) so a stale or malformed
    network-map.json is caught in CI, not by a blank render. Also checks the
    fields the edition filter depends on, since `--check` only proves the file
    matches what the current script emits and would wave through a script bug
    that produced a consistent but wrong file (#1600). Staleness against wg.json
    is guarded separately by `build-network-map.py --check`."""
    errs: list = []
    if not isinstance(data, dict):
        return ["network-map: top level must be an object"]
    if not _req(data, "nodes", list, errs, "network-map", non_empty=True):
        return errs
    _req(data, "edges", list, errs, "network-map")
    ids = set()
    for i, n in enumerate(data["nodes"]):
        ctx = f"network-map.nodes[{i}]"
        if not isinstance(n, dict):
            errs.append(f"{ctx}: must be an object")
            continue
        _req(n, "id", str, errs, ctx, non_empty=True)
        _req(n, "type", str, errs, ctx, non_empty=True)
        if isinstance(n.get("id"), str):
            ids.add(n["id"])
    panel_years = set()
    for i, e in enumerate(data.get("edges") or []):
        ctx = f"network-map.edges[{i}]"
        if not isinstance(e, dict):
            errs.append(f"{ctx}: must be an object")
            continue
        for end in ("source", "target"):
            if e.get(end) not in ids:
                errs.append(f"{ctx}: {end} {e.get(end)!r} is not a node id")
        # A panel edge names the conference edition it came from (#1584). The
        # renderer builds its edition chips from stats.panel_editions and then
        # filters the arcs on this field with strict equality, so a missing or
        # non-string year is a filter that silently matches nothing.
        if e.get("type") == "panel":
            if _req(e, "year", str, errs, ctx, non_empty=True):
                panel_years.add(e["year"])

    stats = data.get("stats")
    if stats is not None and not isinstance(stats, dict):
        errs.append("network-map.stats: must be an object")
    elif isinstance(stats, dict):
        # The two halves of the edition filter have to agree, or the chips
        # offer an edition with no arcs behind it (or hide one that has them).
        editions = stats.get("panel_editions")
        if editions is not None:
            if not isinstance(editions, list) or not all(
                isinstance(y, str) and y for y in editions
            ):
                errs.append(
                    "network-map.stats.panel_editions: must be a list of non-empty strings"
                )
            elif list(editions) != sorted(editions):
                errs.append("network-map.stats.panel_editions: must be sorted")
            elif set(editions) != panel_years:
                errs.append(
                    "network-map.stats.panel_editions "
                    f"{sorted(editions)} does not match the years on the panel "
                    f"edges {sorted(panel_years)}"
                )
        unmatched = stats.get("authors_unmatched")
        if unmatched is not None and (
            not isinstance(unmatched, list)
            or not all(isinstance(a, str) and a for a in unmatched)
            or list(unmatched) != sorted(unmatched)
        ):
            errs.append(
                "network-map.stats.authors_unmatched: must be a sorted list of "
                "non-empty strings"
            )
    return errs


def check_year_review(data) -> list:
    errs: list = []
    if not isinstance(data, dict):
        return ["year-review: top level must be an object"]
    if not _req(data, "editions", list, errs, "year-review", non_empty=True):
        return errs
    for i, ed in enumerate(data["editions"]):
        ctx = f"year-review.editions[{i}]"
        if not isinstance(ed, dict):
            errs.append(f"{ctx}: must be an object")
            continue
        _req(ed, "year", int, errs, ctx)
        if _req(ed, "window", dict, errs, ctx):
            for bound in ("from", "to"):
                _req(ed["window"], bound, str, errs, f"{ctx}.window", non_empty=True)
        # The hero strip reads every stat by name, so a missing key
        # renders a tile reading "undefined" rather than no tile.
        if _req(ed, "stats", dict, errs, ctx):
            for key in ("members", "countries", "events", "outputs", "news", "releases"):
                _req(ed["stats"], key, int, errs, f"{ctx}.stats")
        _req(ed, "quarters", list, errs, ctx, non_empty=True)
        for name in ("news", "events", "outputs", "releases", "memberSeries", "themes"):
            _req(ed, name, list, errs, ctx)
        # The hand block is the maintainer's prose. An absent locale key
        # is a silently untranslated paragraph, so require all three.
        if _req(ed, "hand", dict, errs, ctx):
            for field in ("lede", "outlook"):
                if _req(ed["hand"], field, dict, errs, f"{ctx}.hand"):
                    for loc in ("en", "fr", "de"):
                        _req(ed["hand"][field], loc, str, errs, f"{ctx}.hand.{field}")
    return errs


CHECKS = {
    "data/indico.json": check_indico,
    "data/bios.json": check_bios,
    "data/wg.json": check_wg,
    "data/network-map.json": check_network_map,
    "data/mc-members.json": check_mc_members,
    "data/events.json": check_events,
    "data/roadmap-progress.json": check_roadmap_progress,
    "data/field-guide.json": check_field_guide,
    "data/orcid-works.json": check_orcid_works,
    "data/spotlight.json": check_spotlight,
    "data/year-review.json": check_year_review,
}


def main(argv: list) -> int:
    targets = argv or sorted(CHECKS)
    failed = False
    for target in targets:
        rel = str(Path(target))
        if rel not in CHECKS:
            print(f"⚠ {rel}: no shape check registered, skipping")
            continue
        path = REPO / rel
        if not path.exists():
            print(f"✗ {rel}: file not found")
            failed = True
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            print(f"✗ {rel}: invalid JSON ({exc})")
            failed = True
            continue
        errs = CHECKS[rel](data)
        if errs:
            failed = True
            print(f"✗ {rel}: {len(errs)} violation(s)")
            for e in errs:
                print(f"    {e}")
        else:
            print(f"✓ {rel}")
        if rel == "data/bios.json":
            for kw, names in unthemed_keywords(data).items():
                print(f"⚠ bios: keyword {kw!r} ({', '.join(names)}) has no research "
                      "theme yet. Not a failure: the monthly keyword-themes issue lists it.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
