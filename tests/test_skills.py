"""Skills extraction. Expected figures stay in data/wef/expected.json (gitignored)."""

import json

import pytest

from pipeline import extract_skills as sk

EXPECTED = sk.ex.WEF_DIR / "expected.json"


def test_reordered_wording_is_the_same_skill():
    assert sk.key("Teaching and mentoring") == sk.key("Mentoring and teaching")
    assert sk.key("Multi-lingualism") == sk.key("Multilingualism")
    assert sk.key("AI and big data") != sk.key("AI literacy")


@pytest.mark.skipif(not EXPECTED.exists(), reason="local expected values not present")
def test_every_skill_is_read():
    expected = json.loads(EXPECTED.read_text())
    rows = sk.extract()
    found = {}
    for r in rows:
        found.setdefault((r["measure"], str(r["edition"])), {})[r["key"]] = r["value"]
    for (measure, edition), values in found.items():
        assert len(values) == expected["skill_counts"][edition], (measure, edition)
        if measure == "core":
            assert set(values) == set(found[("rising", edition)])
    for measure, edition, name, value in expected["skills"]:
        assert found[(measure, edition)][sk.key(name)] == value, name
