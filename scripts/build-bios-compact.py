#!/usr/bin/env python3
"""Build data/bios-compact.json, the copy of data/bios.json that pages load.

Every page reads member data through window.netsecBios() in site.js. Until
this file existed that meant all of data/bios.json, and the Directory page's
Lighthouse score fell with every member who joined (#2171). The size budget
in scripts/check-data-shape.py (BIOS_GZIP_LIMIT) failed the bios sync once
the file passed 90,000 bytes gzipped at 160 members.

The compact copy differs from data/bios.json in three ways:

  - no indentation (data/bios.json stays indented for readable diffs);
  - no `photo_source_sha256`, which only sync-bios.py reads;
  - `bio` cut to an excerpt of at most EXCERPT_CHARS characters at a word
    boundary, ending in an ellipsis, with `bio_truncated: true` on the
    member. The Directory's "Show more" fetches data/bios.json for the full
    text (people-directory.js). Every other display clamps the bio to three
    to six lines.

EXCERPT_CHARS is set above what any clamp shows. Measured in Chromium on
21 December 2026 with the 74 bios longer than 900 characters, the most
text a clamp showed was 350 characters (the six-line preview panel, 410px
wide). The Directory card's four lines showed at most 313.

Usage:
  python3 scripts/build-bios-compact.py            # write data/bios-compact.json
  python3 scripts/build-bios-compact.py --check    # exit 1 if it would change

The output is a pure function of data/bios.json, so re-runs are idempotent
and `--check` gates drift. sync-bios.yml and sync-cost.yml regenerate it
whenever they write data/bios.json.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIOS = ROOT / "data" / "bios.json"
OUT = ROOT / "data" / "bios-compact.json"

EXCERPT_CHARS = 400
SYNC_ONLY_FIELDS = ("photo_source_sha256",)


def excerpt(text: str, limit: int = EXCERPT_CHARS) -> str | None:
    """The bio cut at the last word boundary within `limit`, or None if it fits."""
    if len(text) <= limit:
        return None
    cut = text[:limit]
    space = cut.rfind(" ")
    # A single unbroken run (a long URL) has no usable boundary: cut hard.
    if space > limit * 0.8:
        cut = cut[:space]
    return cut.rstrip(" ,;:.-") + "…"


def compact(data: dict) -> dict:
    members = []
    for m in data.get("members", []):
        row = {k: v for k, v in m.items() if k not in SYNC_ONLY_FIELDS}
        short = excerpt(row.get("bio") or "")
        if short is not None:
            row["bio"] = short
            row["bio_truncated"] = True
        members.append(row)
    return {**data, "members": members}


def serialise(data: dict) -> str:
    """The compact file's exact text, also used by check-data-shape.py's size budget."""
    return json.dumps(compact(data), ensure_ascii=False, separators=(",", ":")) + "\n"


def build() -> str:
    return serialise(json.loads(BIOS.read_text(encoding="utf-8")))


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Generate data/bios-compact.json from data/bios.json.")
    ap.add_argument("--check", action="store_true", help="exit 1 if data/bios-compact.json would change")
    args = ap.parse_args(argv)

    new = build()
    current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
    n = len(json.loads(new).get("members", []))
    if args.check:
        if new != current:
            print("✗ data/bios-compact.json is stale. Run scripts/build-bios-compact.py", file=sys.stderr)
            return 1
        print(f"✓ data/bios-compact.json current ({n} members).")
        return 0
    OUT.write_text(new, encoding="utf-8")
    print(f"✓ wrote data/bios-compact.json ({n} members).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
