# Future Jobs

Explore where your work is heading.

Independent project, not affiliated with or endorsed by the World Economic Forum.

A non-commercial, open-source tool to see how your current work relates to growing and
declining occupations. Status: role explorer and personal task matching.

## Get the data

No data is included in this repository. Put it in `data/`, which is gitignored:

- `data/wef/`: the WEF Future of Jobs Report PDFs for 2023, 2025 and 2027, downloaded from
  the World Economic Forum. Their content and anything extracted from them must not be committed.
- `data/onet/`: the O*NET 31.0 database (CSV files) from <https://www.onetcenter.org/database.html>.
- `data/aei/`: the Anthropic Economic Index from <https://huggingface.co/datasets/Anthropic/EconomicIndex>.

## Run the extraction

```sh
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
./.venv/bin/python pipeline/extract_wef.py
./.venv/bin/pytest
```

Output goes to `data/derived/`. Tests that need the PDFs also need `data/wef/expected.json`,
a local file of hand-checked values; without it they are skipped.

## Run the app

```sh
./.venv/bin/python pipeline/map_roles.py        # mapping CSVs for review
./.venv/bin/python -m pipeline.build_app_data   # trend labels and app data
./.venv/bin/python -m pipeline.build_tasks      # tasks, AI usage and moves (run after build_app_data)
./.venv/bin/python -m pipeline.extract_skills   # WEF skills outlook
cd web
npm install
npm test
npm run dev
```

The mapping step needs your judgment files in `data/mapping/` (not included, because they
name WEF roles). `npm run build` writes a static site to `web/out/`. That folder contains
WEF figures: check the World Economic Forum's terms before deploying it anywhere public.

## Limitations

- Task matching is by keywords, in English. On 30 made-up examples the expected occupation was in the
  top three 30 times with a job title and 19 times without. The examples were written by the same author
  as the matcher, so real-world accuracy is likely lower.
- Only about 17% of O*NET task statements have AI usage data.

- WEF figures are employer expectations, not measured outcomes.
- Per-role values are estimated from chart shapes. Only values the report prints in its text
  are treated as exact.
- Where a chart contradicts itself, the net value is left empty.
- O*NET is based on the US labor market.
- The Anthropic Economic Index reflects Claude usage only. No data means "unknown".

## Attribution

- This project uses the [O*NET 31.0 Database](https://www.onetcenter.org/database.html) by the
  U.S. Department of Labor, Employment and Training Administration (USDOL/ETA), used under the
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) license. No modifications are made to
  the data yet. O*NET® is a trademark of USDOL/ETA.
- [Anthropic Economic Index](https://huggingface.co/datasets/Anthropic/EconomicIndex) by
  Anthropic, data released under CC BY.
