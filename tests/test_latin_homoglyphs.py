"""analysis/utils.latin_homoglyphs mirrors lib/latinName.ts (Dec 2026: "Egor Dёmin" with a Cyrillic ё)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "analysis"))
import utils  # noqa: E402


def test_cyrillic_lookalike_in_latin_name_becomes_latin_keeping_the_accent():
    assert utils.latin_homoglyphs("Egor Dёmin") == "Egor Dëmin"


def test_genuine_accents_and_all_cyrillic_names_unchanged():
    for n in ["Luka Dončić", "Kristaps Porziņģis", "Alperen Şengün", "D'Angelo Russell", "Егор Дёмин", None, 3]:
        assert utils.latin_homoglyphs(n) == n
