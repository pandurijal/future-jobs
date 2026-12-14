"""Compute trend labels and write the JSON files the web app loads.

Output in web/public/data/ contains WEF figures: it is gitignored, and WEF's terms
must be checked before any public deployment.
"""

import json
from pathlib import Path

from pipeline import esco
from pipeline import map_roles as mr
from pipeline import paths

OUT = mr.ROOT / "web" / "public" / "data"
JOB_TITLES = mr.ONET.parent / "job_titles.csv"

# Chart estimates are good to about 0.6 points, so anything within 1 of zero has no clear sign.
FLAT = 1.0
# About three in four roles present in all editions move less than this between reports.
SWING = 20.0


def label(values):
    """Consistency of the net values across editions: (label, reason)."""
    if len(values) < 2:
        return "insufficient data", "Fewer than two reports give a value for this role."
    basis = f"Based on {len(values)} of 3 reports."
    low, high = min(values), max(values)
    if low < -FLAT and high > FLAT:
        return "mixed", f"The reports disagree on direction. {basis}"
    if high - low > SWING:
        return "mixed", f"Same direction, but the values differ by more than {SWING:.0f} points. {basis}"
    if low > FLAT:
        return "consistently rising", f"Every report that lists it expects growth. {basis}"
    if high < -FLAT:
        return "consistently declining", f"Every report that lists it expects decline. {basis}"
    return "mixed", f"At least one report expects almost no change. {basis}"


def number(text):
    return float(text) if text else None


def main():
    wef = {(r["role"], r["edition"]): r for r in mr.read(mr.DERIVED / "wef_roles.csv")}
    edition_rows = mr.read(mr.DERIVED / "mapping_editions.csv")
    onet_rows = mr.read(mr.DERIVED / "mapping_onet.csv")
    roles = {}
    for row in sorted(edition_rows, key=lambda r: r["edition"]):
        source = wef[(row["edition_name"], row["edition"])]
        role = roles.setdefault(row["role_id"], {"id": row["role_id"], "editions": {}, "onet": []})
        role["name"] = row["edition_name"]  # the latest edition wins
        printed = number(source["printed_net_pct"])
        role["editions"][row["edition"]] = {
            "name": row["edition_name"],
            "net": printed if printed is not None else number(source["net_pct"]),
            "printed": printed is not None,
            "created": number(source["creation_pct"]),
            "displaced": number(source["displacement_pct"]),
            "page": int(source["printed_page"] or source["page"]),
            "chartPage": int(source["page"]),
            "figure": source["figure"],
            "note": source["note"],
        }
    about = {r["O*NET-SOC Code"]: r["Description"] for r in mr.read(mr.ONET)}
    codes = {}
    for row in onet_rows:
        if row["status"] in ("accepted", "approved"):
            roles[row["role_id"]]["onet"].append(
                {"title": row["onet_title"], "closestOnly": row["confidence"] == "low",
                 "about": about[row["onet_code"]]})
            codes.setdefault(row["onet_code"], []).append(row["role_id"])
    for role in roles.values():
        values = [e["net"] for e in role["editions"].values() if e["net"] is not None]
        role["label"], role["reason"] = label(values)

    role_codes, weak = paths.mapped_codes(onet_rows)
    describe = paths.describer(roles)
    for role_id, role in roles.items():
        role["paths"] = describe(role_codes, role_id, weak)
    examples = {}
    importance = {(r["O*NET-SOC Code"], r["Task ID"]): float(r["Data Value"])
                  for r in mr.read(paths.DB / "task_ratings.csv") if r["Scale ID"] == "IM"}
    for r in mr.read(paths.DB / "task_statements.csv"):
        code = r["O*NET-SOC Code"]
        examples.setdefault(code, []).append((-importance.get((code, r["Task ID"]), 0), r["Task"]))
    for role in roles.values():
        for path in role["paths"]:
            path["tasks"] = [text for _, text in sorted(examples.get(path["toCode"], []))[:5]]

    titles = {}
    for r in mr.read(JOB_TITLES):
        for role_id in codes.get(r["O*NET-SOC Code"], []):
            for title in (r["Job Title"], r["Title"]):
                titles.setdefault(title, set()).add(role_id)
    for code, role_ids in codes.items():
        for title in esco.titles(code):
            titles.setdefault(title, set()).update(role_ids)

    OUT.mkdir(parents=True, exist_ok=True)
    ordered = sorted(roles.values(), key=lambda r: r["name"].lower())
    (OUT / "roles.json").write_text(json.dumps(ordered, separators=(",", ":")))
    (OUT / "titles.json").write_text(json.dumps(
        [[t, sorted(ids)] for t, ids in sorted(titles.items())], separators=(",", ":")))
    counts = {}
    for r in ordered:
        counts[r["label"]] = counts.get(r["label"], 0) + 1
    print(len(ordered), "roles", counts, "|", len(titles), "job titles")
    print("roles with at least one path:", sum(bool(r["paths"]) for r in ordered))


if __name__ == "__main__":
    main()
