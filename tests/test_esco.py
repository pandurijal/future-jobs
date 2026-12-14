"""ESCO matching and gap rules, with made-up data."""

from pipeline import esco


def row(code, uri, kind):
    return {"O*NET Id": code, "ESCO or ISCO URI": uri, "Type of Match": kind}


def test_exact_beats_close_and_loose_matches_are_ignored():
    rows = [row("A", "x/esco/occupation/1", "closeMatch"), row("A", "x/esco/occupation/2", "exactMatch"),
            row("B", "x/esco/occupation/3", "broadMatch"), row("C", "x/isco/C1", "exactISCO")]
    assert esco.matches(rows) == {"A": ["x/esco/occupation/2"]}


def test_optional_skills_count_as_already_held():
    source = [({"listen"}, {"code"})]
    target = [({"listen", "code", "audit", "plan"}, set()), ({"plan"}, set())]
    shared, build = esco.gap(source, target, {"listen": 9, "code": 1})
    assert shared == ["listen", "code"]
    assert build == ["plan", "audit"]
