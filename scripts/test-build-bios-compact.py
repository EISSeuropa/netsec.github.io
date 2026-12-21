#!/usr/bin/env python3
"""Tests for build-bios-compact.py, the member data pages load.

Loaded via importlib from its hyphenated path. Checks the excerpt rule,
that nothing but the bio text and the sync-only fields differ from
data/bios.json, and that the committed data/bios-compact.json matches a
fresh build (the drift gate).
"""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location(
    "build_bios_compact", ROOT / "scripts" / "build-bios-compact.py")
bbc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(bbc)


def test_short_bio_is_kept_whole():
    assert bbc.excerpt("A short bio.", 400) is None
    assert bbc.excerpt("x" * 400, 400) is None


def test_long_bio_is_cut_at_a_word_boundary_with_an_ellipsis():
    text = "word " * 200
    out = bbc.excerpt(text, 400)
    assert out.endswith("word…")
    assert len(out) <= 401


def test_trailing_punctuation_is_dropped_before_the_ellipsis():
    text = ("a" * 395) + ", and more text after the comma"
    assert bbc.excerpt(text, 400) == ("a" * 395) + "…"


def test_unbroken_text_is_cut_hard():
    out = bbc.excerpt("y" * 1000, 400)
    assert out == "y" * 400 + "…"


def test_compact_drops_sync_only_fields_and_flags_cut_bios():
    data = {"version": 1, "members": [
        {"id": "a", "name": "A", "bio": "b " * 400, "photo_source_sha256": "f" * 64},
        {"id": "b", "name": "B", "bio": "Short."},
        {"id": "c", "name": "C"},
    ]}
    out = bbc.compact(data)
    a, b, c = out["members"]
    assert "photo_source_sha256" not in a
    assert a["bio_truncated"] is True and a["bio"].endswith("…")
    assert b == {"id": "b", "name": "B", "bio": "Short."}
    assert c == {"id": "c", "name": "C"}
    assert out["version"] == 1
    # The input is left as it was.
    assert "photo_source_sha256" in data["members"][0]


def test_only_bio_and_sync_only_fields_differ_from_bios_json():
    full = json.loads(bbc.BIOS.read_text(encoding="utf-8"))
    out = json.loads(bbc.build())
    assert {k: v for k, v in out.items() if k != "members"} == \
        {k: v for k, v in full.items() if k != "members"}
    assert len(out["members"]) == len(full["members"])
    for f, c in zip(full["members"], out["members"]):
        assert c["id"] == f["id"]
        for k, v in f.items():
            if k in bbc.SYNC_ONLY_FIELDS:
                assert k not in c
            elif k == "bio" and c.get("bio_truncated"):
                assert v.startswith(c["bio"][:-1])
            else:
                assert c[k] == v


def test_committed_file_is_current():
    assert bbc.OUT.read_text(encoding="utf-8") == bbc.build()
