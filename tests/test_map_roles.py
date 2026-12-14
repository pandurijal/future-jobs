"""Mapping checks. Logic tests use made-up names; data tests need local files."""

import pytest

from pipeline import map_roles as mr

needs_data = pytest.mark.skipif(
    not (mr.DERIVED / "wef_roles.csv").exists() or not (mr.MAPPING_DIR / "onet_codes.tsv").exists(),
    reason="extracted data or mapping judgments not present",
)

ROLES = [{"role": "Tin Smiths", "edition": "2023"}, {"role": "Tin smith", "edition": "2025"},
         {"role": "Metal folk", "edition": "2027"}]


def link(confidence, kind="same"):
    return [{"alias": "Metal folk", "canonical": "Tin Smiths", "link": kind,
             "confidence": confidence, "reason": "test"}]


def ids(rows):
    return {r["edition"]: r["role_id"] for r in rows}


def test_case_and_plurals_join_automatically():
    assert set(ids(mr.link_editions(ROLES[:2], [], {})).values()) == {"tin-smith"}


def test_low_confidence_link_waits_for_approval():
    pending = mr.link_editions(ROLES, link("low"), {})
    assert ids(pending)["2027"] == "metal-folk"
    approved = mr.link_editions(ROLES, link("low"), {("Metal folk", "2027"): "approve"})
    assert ids(approved)["2027"] == "tin-smith"


def test_rejected_and_related_links_never_join():
    rejected = mr.link_editions(ROLES, link("high"), {("Metal folk", "2027"): "reject"})
    related = mr.link_editions(ROLES, link("high", "related"), {})
    assert ids(rejected)["2027"] == ids(related)["2027"] == "metal-folk"


def test_two_names_in_one_edition_cannot_be_one_role():
    clash = ROLES + [{"role": "Tin Smiths", "edition": "2027"}]
    with pytest.raises(ValueError):
        mr.link_editions(clash, link("high"), {})


def test_unknown_onet_code_is_refused():
    rows = mr.link_editions(ROLES[:1], [], {})
    codes = [{"role": "Tin Smiths", "codes": "99-9999", "confidence": "high", "reason": "test"}]
    with pytest.raises(KeyError):
        mr.map_onet(rows, codes, {}, {})


@needs_data
def test_every_role_has_codes_and_every_judgment_is_used():
    roles, links, edition_rows, onet_rows, missing = mr.build()
    assert missing == []
    assert len(edition_rows) == len(roles)
    assert {r["role_id"] for r in edition_rows} == {r["role_id"] for r in onet_rows}
    names = {mr.normalise(r["role"]) for r in roles}
    assert [l["alias"] for l in links if mr.normalise(l["alias"]) not in names] == []
    assert [l["canonical"] for l in links if mr.normalise(l["canonical"]) not in names] == []
    codes = mr.read(mr.MAPPING_DIR / "onet_codes.tsv", "\t")
    assert [c["role"] for c in codes if mr.normalise(c["role"]) not in names] == []
