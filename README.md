# Future Jobs

Explore where your work is heading.

Independent project, not affiliated with or endorsed by the World Economic Forum.

Future Jobs is a non-commercial, open-source web app. Type in your job and it shows how employers
expect related roles to change, which growing roles sit near yours, what they ask for, and how AI is
being used on tasks like yours. Everything you type stays in your browser.

It has four screens:

- **The flock** (`/`): every role as a bird, placed by expected growth, across three reports.
- **Make it about me** (`/me`): your job and tasks, matched to occupations and possible moves.
- **Skills** (`/skills`): which skills are core today and which are growing.
- **About the data** (`/about`): sources and limits.

## Before you rely on it

- Growth figures are what surveyed employers expect. Nobody has measured the outcome yet.
- Occupations, tasks and skills describe the US labour market.
- AI usage data comes from Claude only.
- A suggested move is a lead to check. It says nothing about your own ability or chances.
- Matching roles between sources involved human judgment. There is no official crosswalk.

## Data

The app's processed data is in `web/public/data/`, so the site builds from a fresh clone. To rebuild it
you download the sources yourself into `data/`, which git ignores. The source files, including the WEF
PDFs, are not in the repository.

| Source | Folder | Files used | Licence |
|---|---|---|---|
| World Economic Forum, Future of Jobs Report 2023, 2025, 2027 | `data/wef/` | The three PDFs | All rights reserved by WEF. Never commit the PDFs. |
| O*NET 31.0 Database, USDOL/ETA | `data/onet/db_31_0_csv/` | `occupation_data`, `task_statements`, `task_ratings`, `related_occupations`, `knowledge`, `essential_skills`, `transferable_skills`, `software_skills`, `job_titles` | CC BY 4.0 |
| ESCO classification v1.2.1, European Commission | `data/esco/v121/` | `occupations_en`, `occupationSkillRelations_en` | Reuse with attribution |
| Official ESCO-O*NET crosswalk | `data/esco/onet_esco_crosswalk.csv` | The one file | Same |
| Anthropic Economic Index, release of 26 June 2026 | `data/aei/release_2026_06_26/data/` | `aei_claude_ai_2026-06-26.csv` | CC BY (data) |

Get O*NET from <https://www.onetcenter.org/database.html> and the Economic Index from
<https://huggingface.co/datasets/Anthropic/EconomicIndex>. Get ESCO (CSV, English) from
<https://esco.ec.europa.eu/en/use-esco/download> and the crosswalk from
<https://esco.ec.europa.eu/en/use-esco/other-crosswalks>.

Where each WEF figure comes from (PDF page equals printed page):

| What | 2023 | 2025 | 2027 |
|---|---|---|---|
| Jobs created, displaced and net, in millions (text) | p. 6 | p. 18 | p. 27 |
| Growth, creation and displacement by role (chart) | p. 30, Fig. 3.3 | p. 21, Fig. 2.3 | p. 24, Fig. 2.2 |
| Skills rising, net increase (printed labels) | p. 39, Fig. 4.3 | p. 37, Fig. 3.4 | p. 43, Fig. 3.6 |
| Skills core today, share of employers (printed labels) | not printed | p. 35, Fig. 3.3 | p. 37, Fig. 3.3 |

### Files you write yourself

The pipeline also needs files that name WEF roles, so they are kept out of git:

- `data/mapping/edition_links.tsv`: `alias`, `canonical`, `link` (`same` or `related`), `confidence`, `reason`.
- `data/mapping/onet_codes.tsv`: `role`, `codes` (comma separated O*NET-SOC codes), `confidence`, `reason`.
- `data/wef/expected.json` (optional): hand-checked values the tests compare against.

Back these up. Without them a fresh clone cannot reproduce the mapping.

## How every number is calculated

### 1. Role figures read from charts (`pipeline/extract_wef.py`)

The per-role charts print no numbers. The bars and markers are vector shapes, so their positions can
be measured against each chart's own gridlines.

```
points_per_percent = gridline spacing x gridlines per axis label / axis label step
net          = (marker centre x - zero gridline x) / points_per_percent
creation     = width of the bar to the right of zero / points_per_percent
displacement = width of the bar to the left of zero / points_per_percent
residual     = creation - displacement - net
```

- If the marker and the bars disagree by more than 1 point, the chart contradicts itself and net is
  left empty.
- If the report's text prints the value for that role, within 2 points of the measurement, the printed
  number is used and labelled "printed".
- Everything else is labelled "estimated". Against the values printed in the 2027 text, the
  measurement was within 0.6 points.

The three totals in millions are read from the text. The extraction of skill figures
(`pipeline/extract_skills.py`) uses printed labels only, and for 2027 checks that
`increasing - decreasing = net` within 1 point.

### 2. Joining roles across reports (`pipeline/map_roles.py`)

Names that differ only in capitals, punctuation or plurals are joined automatically. Other pairs come
from `edition_links.tsv`. Only links marked `same` join a trend. `related` links (splits and merges) do
not. Any link or O*NET match with low confidence waits for `approve` in the `your_decision` column of
the review CSV.

### 3. Consistency label (`pipeline/build_app_data.py`)

Taken over the net values a role has, at most three:

| Condition, checked in this order | Label |
|---|---|
| Fewer than 2 values | insufficient data |
| Lowest below -1 and highest above +1 | mixed |
| Highest minus lowest above 20 | mixed |
| All above +1 | consistently rising |
| All below -1 | consistently declining |
| Anything else | mixed |

The 1-point band absorbs chart measurement error. The 20-point limit is a choice: most roles listed in
all three reports move less than that. The reports use different samples and overlapping periods, so
the label describes agreement between them. It does not measure accuracy.

### 4. Possible moves (`pipeline/paths.py`)

1. Start from the O*NET occupation or occupations of the role.
2. Look up O*NET's related occupations for each (up to 20, ranked).
3. Keep those belonging to a role labelled consistently rising that does not already include the
   starting occupation.
4. Take the three best ranked. Roles on the same O*NET occupation are merged.

Each move is then labelled:

- **Strong link**: O*NET puts the occupation in a "Primary" relatedness tier and both sides have a
  confident O*NET match.
- **Exploratory**: anything else.

### 5. Skill gaps and tools

Uses the O*NET importance rating (scale `IM`, 1 to 5) for knowledge, essential skills and transferable
skills. Ratings O*NET marks as "recommend suppress" are dropped.

- **To build**: importance at least 3.0 in the destination and at least 0.5 higher than in the starting
  occupation. Largest differences first, five at most.
- **Likely have**: importance at least 3.5 in the destination, and the starting occupation within 0.25
  of it. Five at most.
- **Tools**: software O*NET marks "hot" or "in demand" for the destination and not for the start.
  In-demand first, six at most (four on screen).
- **A day in this job**: the destination's tasks with the highest importance rating.

### 5b. Specific skills from ESCO (`pipeline/esco.py`)

Each O*NET occupation is joined to ESCO occupations through the official crosswalk, using exact matches,
or close matches when there is no exact one. Broad and narrow matches are ignored.

- **Skills to build**: skills ESCO marks essential in the destination that the starting occupation does
  not list at all, essential or optional. Those shared by more of the matched occupations come first, then
  the most widely used. Eight at most.
- **Likely have**: essential destination skills the starting occupation does list. Five at most.

When a move has no usable match on either side, only the O*NET areas are shown. About three in four moves
have an ESCO view. ESCO job titles are also added to search and matching.

### 6. AI usage per task (`pipeline/build_tasks.py`)

Global rows of the Economic Index at O*NET task level, using the automation and augmentation buckets.
The newest month that has the task wins (May, otherwise April 2026). Tasks are joined by text, ignoring
capitals and the final full stop.

| Value | Shown as |
|---|---|
| Automation 55% or more | mostly automation |
| Augmentation 55% or more | mostly augmentation |
| Neither | about even |
| No row | unknown |

About 17% of O*NET task statements have data. "Unknown" says nothing about safety.

### 7. Matching what you type (`web/app/me/match.ts`)

Keyword ranking in the style of BM25, with a short synonym list and light word-ending removal.

```
idf(word)      = ln(1 + (N - n + 0.5) / (n + 0.5))       N = task statements, n = those with the word
hit(word)      = min(1, f * 2.2 / (f + 1.2 * (0.25 + 0.75 * length / average_length)))
line_score     = sum of idf * hit over the line's words / sum of idf over the line's words
title_score    = best word overlap (Jaccard) with the official title, or 0.95 x with an alternate title
occupation     = average over lines of (best line_score)^2 + 0.8 * title_score^2
```

The three occupations scoring above 0.08 are offered and you pick one. A typed line is attached to a
task statement only if they share at least two words and `line_score` is 0.4 or more.

On 30 made-up examples the expected occupation was in the top three 30 times with a job title (first 27
times) and 19 times without. I wrote the examples and the matcher, so expect worse in real use. English only.

On a suggested move, a destination task is marked "sounds close" to one of your lines when at least 60%
of the words in that line appear in the task.

### 8. Skills map

One point per skill: share of employers calling it core (across) and net increase (up). The dividing
lines are the median of each. The four areas are this project's arrangement, not the WEF's.

### 9. Drawing the flock

Height in the flock uses a square-root scale, so small changes stay readable beside very large ones.
Left and right position carries no meaning, and the flight between reports is animation.

## A worked example: accountants

People ask why an accountant or auditor is shown a digital transformation role. The chain is:

1. O*NET lists Management Analysts among the occupations related to Accountants and Auditors. It ranks
   12th of 20, in the weaker "Supplemental" tier.
2. The WEF role about digital transformation has no O*NET occupation of its own. It was matched by
   judgment to Management Analysts and Computer Systems Analysts, with low confidence.
3. That role is rising in all three reports, so it qualifies.

Each step is traceable, and two of them are weak, so the app labels the move **Exploratory**. Read it as
"O*NET sees some overlap between accounting and management analysis, and analysts are standing in for
this role". It does not show that auditors are being hired as transformation specialists. The skill gaps
shown for it describe Management Analysts.

The move to financial advisory work is a **Strong link**: O*NET rates it closely related and the roles
match directly.

## Run it

Built with Python 3.15 and Node 24. Older versions are untested.

```sh
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
./.venv/bin/python pipeline/extract_wef.py
./.venv/bin/python pipeline/map_roles.py
./.venv/bin/python -m pipeline.build_app_data
./.venv/bin/python -m pipeline.build_tasks
./.venv/bin/python -m pipeline.extract_skills
./.venv/bin/pytest

cd web
npm install
npm test
npm run dev
```

To only run the site, `cd web`, `npm install` and `npm run dev` are enough.

### Deploy

`npx wrangler deploy` in the repository root builds the site and uploads it to Cloudflare. A Cloudflare
project connected to this repository runs the same command on every push.

## Attribution

This project includes information from the [O*NET 31.0 Database](https://www.onetcenter.org/database.html)
by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA), used under the
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) license. Modifications: the data is filtered,
joined to WEF roles and job titles, and used to compute related moves and skill differences. USDOL/ETA
has not approved, endorsed or tested these modifications. O*NET® is a trademark of USDOL/ETA.

This service uses the [ESCO classification](https://esco.ec.europa.eu/) of the European Commission.

AI usage data: [Anthropic Economic Index](https://huggingface.co/datasets/Anthropic/EconomicIndex) by
Anthropic, CC BY.

Role and skill figures: World Economic Forum, Future of Jobs Reports 2023, 2025 and 2027. This project
materially transforms that data: values are measured from charts where not printed, roles are matched
across reports and to O*NET, and the labels, suggested moves and skills map areas are the project's own
analysis. The World Economic Forum has not reviewed or endorsed it.

## Licence

The code is under the [MIT License](LICENSE). The licence does not cover the data: the files in
`web/public/data/` carry figures and text from the sources above, under their own terms.

Built by [Pandu Rijal](https://pandurijal.com).
