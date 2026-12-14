"""Extract the WEF skills outlook. Every value here is printed in a figure, so none is estimated.

rising: net increase, the share of employers expecting more use of a skill minus those expecting less.
core:   share of employers calling a skill core today.
No skill name or figure is written into this file. Output is gitignored.
"""

import json
import re
import unicodedata

import pdfplumber

from pipeline import extract_wef as ex
from pipeline.build_app_data import OUT

NAME = r"(?P<name>[A-Z][A-Za-z ,()\-]+?)"
# (measure, edition, PDF page = printed page, figure, pattern)
SOURCES = (
    ("rising", 2023, 39, "Figure 4.3", rf"{NAME} (?P<value>-?\d+\.\d)%"),
    ("rising", 2025, 37, "Figure 3.4", rf"{NAME} (?P<value>-?\d+)"),
    ("rising", 2027, 43, "Figure 3.6", rf"{NAME} (?P<down>\d+)% (?P<stable>\d+)% (?P<up>\d+)% (?P<value>-?\d+)%"),
    ("core", 2025, 35, "Figure 3.3", rf"\d+\. {NAME} (?P<value>\d+)%"),
    ("core", 2027, 37, "Figure 3.3", rf"{NAME} (?P<value>\d+)%"),
)


def key(name):
    """The same skill worded in another order or hyphenated differently gets the same key."""
    words = re.sub(r"[^a-z ]+", " ", name.lower().replace("-", "")).split()
    return "-".join(sorted(w for w in words if w != "and"))


def extract():
    rows = []
    for measure, edition, page, figure, pattern in SOURCES:
        filename = next(e.filename for e in ex.EDITIONS if e.year == edition)
        with pdfplumber.open(ex.WEF_DIR / filename) as pdf:
            lines = pdf.pages[page - 1].extract_text_lines(x_tolerance=1.5)
        for line in lines:
            text = unicodedata.normalize("NFKC", line["text"]).replace("–", "-").replace("−", "-")
            # figure labels sit in the left column; running text starts further right
            match = re.fullmatch(pattern, text.strip()) if line["x0"] < 140 else None
            if not match:
                continue
            parts = match.groupdict()
            if "up" in parts and abs(int(parts["up"]) - int(parts["down"]) - int(parts["value"])) > 1:
                raise ValueError(f"{edition} {parts['name']}: net does not match its parts")
            rows.append({"measure": measure, "edition": edition, "skill": parts["name"].strip(),
                         "key": key(parts["name"]), "value": float(parts["value"]),
                         "page": page, "figure": figure, "method": "printed"})
    return rows


def combine(rows):
    """One entry per skill; the newest edition's wording is the name."""
    skills = {}
    for r in sorted(rows, key=lambda r: r["edition"]):
        skill = skills.setdefault(r["key"], {"id": r["key"], "rising": {}, "core": {}})
        skill["name"] = r["skill"]
        skill[r["measure"]][str(r["edition"])] = {"value": r["value"], "page": r["page"], "name": r["skill"]}
    return sorted(skills.values(), key=lambda s: s["name"])


def main():
    rows = extract()
    ex.OUT_DIR.mkdir(parents=True, exist_ok=True)
    ex.write_csv(ex.OUT_DIR / "wef_skills.csv", rows)
    OUT.mkdir(parents=True, exist_ok=True)
    skills = combine(rows)
    (OUT / "skills.json").write_text(json.dumps(skills, separators=(",", ":")))
    for measure, edition, *_ in SOURCES:
        print(measure, edition, sum(r["measure"] == measure and r["edition"] == edition for r in rows), "skills")
    print(len(skills), "distinct skills;", sum(len(s["rising"]) == 3 for s in skills), "with a value in all three reports")


if __name__ == "__main__":
    main()
