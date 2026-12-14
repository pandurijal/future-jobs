"""Path selection and gap rules, with made-up occupations."""

from pipeline import paths


def test_compare_separates_shared_from_to_build():
    here = {"Listening": 4.0, "Coding": 2.0}
    there = {"Listening": 4.0, "Coding": 4.5, "Trivia": 2.0, "Maths": 3.1}
    assert paths.compare(here, there) == (["Listening"], ["Maths", "Coding"])


def test_only_rising_related_roles_and_shared_occupations_merge():
    codes = {"me": {"A"}, "up": {"B"}, "twin": {"B"}, "down": {"C"}, "same": {"A"}, "far": {"D"}}
    related = {"A": [(2, "Primary-Short", "B"), (1, "Primary-Short", "C")]}
    found = paths.candidates("me", codes, related, rising={"up", "twin", "same", "far"})
    assert found == [{"roles": ["twin", "up"], "from": "A", "to": "B", "tier": "Primary-Short"}]


def test_at_most_three_paths_in_relatedness_order():
    codes = {"me": {"A"}, **{f"r{i}": {f"C{i}"} for i in range(5)}}
    related = {"A": [(5 - i, "Primary-Long", f"C{i}") for i in range(5)]}
    found = paths.candidates("me", codes, related, rising=set(codes))
    assert [p["roles"] for p in found] == [["r4"], ["r3"], ["r2"]]
