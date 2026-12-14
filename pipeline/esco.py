"""ESCO skills and job titles for O*NET occupations, via the official ESCO-O*NET crosswalk.

Only "exact" and "close" matches are used: broader and narrower matches would attach skills from a
noticeably different job.
"""

import csv
from collections import Counter
from functools import lru_cache

from pipeline import map_roles as mr

DIR = mr.ROOT / "data" / "esco"
CROSSWALK = DIR / "onet_esco_crosswalk.csv"
CLASSIFICATION = DIR / "v121"
TRUSTED = ("exactMatch", "closeMatch", "exactISCO")


def matches(rows):
    """{O*NET code: [ESCO occupation uri]} from crosswalk rows, preferring exact over close."""
    found = {}
    for r in rows:
        uri = r["ESCO or ISCO URI"]
        if r["Type of Match"] in TRUSTED and "/esco/occupation/" in uri:
            found.setdefault(r["O*NET Id"], {}).setdefault(r["Type of Match"] == "exactMatch", []).append(uri)
    return {code: groups.get(True) or groups[False] for code, groups in found.items()}


def gap(source, target, use, shared_count=5, build_count=8):
    """(shared, to_build) skill labels.

    source and target are lists of (essential, optional) skill sets, one per matched occupation.
    A skill the starting job even optionally asks for is not counted as something to build.
    """
    have = set().union(*(essential | optional for essential, optional in source))
    wanted = Counter(skill for essential, _ in target for skill in essential)
    # most common across the destination's matches first, then the most widely used skills
    order = sorted(wanted, key=lambda s: (-wanted[s], -use.get(s, 0), s))
    return [s for s in order if s in have][:shared_count], [s for s in order if s not in have][:build_count]


@lru_cache(maxsize=1)
def load():
    with open(CROSSWALK, newline="", encoding="utf-8-sig") as handle:
        lines = handle.read().splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith("O*NET Id"))
    # descriptions span lines, so hand the csv module the remaining text in one piece
    rows = list(csv.DictReader("\n".join(lines[start:]).splitlines(keepends=False)))
    occupations = {r["conceptUri"]: r for r in mr.read(CLASSIFICATION / "occupations_en.csv")}
    codes = {c: [u for u in uris if u in occupations] for c, uris in matches(rows).items()}
    skills, use = {}, Counter()
    for r in mr.read(CLASSIFICATION / "occupationSkillRelations_en.csv"):
        essential = r["relationType"] == "essential"
        skills.setdefault(r["occupationUri"], (set(), set()))[0 if essential else 1].add(r["skillLabel"])
        if essential:
            use[r["skillLabel"]] += 1
    return {c: u for c, u in codes.items() if u}, occupations, skills, use


def moves(here, there):
    """The ESCO view of a move between two O*NET codes, or None if either side has no match."""
    codes, _, skills, use = load()
    if here not in codes or there not in codes:
        return None
    sides = [[skills.get(u, (set(), set())) for u in codes[c]] for c in (here, there)]
    shared, build = gap(*sides, use)
    return {"shared": shared, "build": build} if build or shared else None


def titles(code):
    """European job titles for an O*NET code."""
    codes, occupations, _, _ = load()
    names = []
    for uri in codes.get(code, []):
        row = occupations[uri]
        names += [row["preferredLabel"], *row["altLabels"].split("\n")]
    return [n.strip() for n in names if n.strip()]
