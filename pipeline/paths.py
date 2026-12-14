"""Where a role could move next: related, consistently rising roles and what they usually ask for.

Relatedness, skills, knowledge and software come from O*NET. They describe the typical
occupation in the US, not the person reading.
"""

from pipeline import esco
from pipeline import map_roles as mr

DB = mr.ONET.parent
SKILL_FILES = ("knowledge.csv", "essential_skills.csv", "transferable_skills.csv")

NEEDED = 3.0   # importance (1-5) from which an element matters in the destination
MORE = 0.5     # how much more important it must be to count as something to build
CORE = 3.5     # importance from which a shared element is worth naming
CLOSE = 0.25   # "already part of your work" tolerance
MAX_PATHS = 3


def compare(here, there):
    """(shared, to_build) element names, given two {element: importance} profiles."""
    to_build = sorted(
        (k for k, v in there.items() if v >= NEEDED and v - here.get(k, 0) >= MORE),
        key=lambda k: (here.get(k, 0) - there[k], k),
    )
    shared = sorted(
        (k for k, v in there.items() if v >= CORE and here.get(k, 0) >= v - CLOSE),
        key=lambda k: (-there[k], k),
    )
    return shared[:5], to_build[:5]


def candidates(source, role_codes, related, rising):
    """Best-related rising roles. `related` is {code: [(index, tier, other_code)]}.

    Roles that sit on the same O*NET occupation are merged, because O*NET cannot tell them apart.
    """
    own = role_codes.get(source, set())
    by_code = {}
    for role_id, codes in role_codes.items():
        if role_id != source and role_id in rising:
            for code in codes - own:
                by_code.setdefault(code, []).append(role_id)
    found = sorted(
        (index, code, other, tier)
        for code in own
        for index, tier, other in related.get(code, [])
        if other in by_code
    )
    paths, used = [], set()
    for _, code, other, tier in found:
        fresh = sorted(r for r in by_code[other] if r not in used)
        if fresh and len(paths) < MAX_PATHS:
            used.update(by_code[other])
            paths.append({"roles": fresh, "from": code, "to": other, "tier": tier})
    return paths


def profiles():
    result = {}
    for name in SKILL_FILES:
        for r in mr.read(DB / name):
            if r["Scale ID"] == "IM" and r.get("Recommend Suppress") != "Y":
                result.setdefault(r["O*NET-SOC Code"], {})[r["Element Name"]] = float(r["Data Value"])
    return result


def software():
    """{code: {name: in_demand}} for software O*NET marks as hot or in demand."""
    result = {}
    for r in mr.read(DB / "software_skills.csv"):
        if "Y" in (r["Hot Technology"], r["In Demand"]):
            result.setdefault(r["O*NET-SOC Code"], {})[r["Workplace Example"]] = r["In Demand"] == "Y"
    return result


def describer(roles):
    """Return describe(role_codes, source, weak): the paths out of one source."""
    titles = {r["O*NET-SOC Code"]: r["Title"] for r in mr.read(mr.ONET)}
    related = {}
    for r in mr.read(DB / "related_occupations.csv"):
        related.setdefault(r["O*NET-SOC Code"], []).append(
            (int(r["Index"]), r["Relatedness Tier"], r["Related O*NET-SOC Code"]))
    rising = {i for i, role in roles.items() if role["label"] == "consistently rising"}
    skills, tools = profiles(), software()

    def describe(role_codes, source, weak):
        # a role that already contains the starting occupation is not a move
        own = role_codes.get(source, set())
        targets = {r for r in rising if not role_codes.get(r, set()) & own}
        out = []
        for path in candidates(source, role_codes, related, targets):
            here, there = path["from"], path["to"]
            shared, to_build = compare(skills.get(here, {}), skills.get(there, {}))
            new = {k: v for k, v in tools.get(there, {}).items() if k not in tools.get(here, {})}
            out.append({
                "roles": path["roles"],
                "from": titles[here],
                "to": titles[there],
                "toCode": there,
                "primary": path["tier"].startswith("Primary"),
                "closestOnly": source in weak or any(r in weak for r in path["roles"]),
                "shared": shared,
                "build": to_build,
                "software": sorted(new, key=lambda k: (not new[k], k))[:6],
                "noProfile": here not in skills or there not in skills,
                "esco": esco.moves(here, there),
            })
        return out

    return describe


def mapped_codes(onet_rows):
    """({role_id: codes}, role ids that rest on a closest match only)."""
    role_codes, weak = {}, set()
    for row in onet_rows:
        if row["status"] in ("accepted", "approved"):
            role_codes.setdefault(row["role_id"], set()).add(row["onet_code"])
            if row["confidence"] == "low":
                weak.add(row["role_id"])
    return role_codes, weak
