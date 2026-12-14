"use client";

import { ArrowRight, Bird, CircleHelp, Link2, List, Pause, Play, Route, Search, Shuffle, TrendingDown, TrendingUp, X } from "lucide-react";
import Link from "next/link";
import { KeyboardEvent, useCallback, useEffect, useMemo, useState } from "react";
import Flock from "./flock";
import { More, Tip } from "./info";
import { Chips, Growth, Strength } from "./ui";
import { JobTitle, Label, Role, WINDOWS, YEARS, Year, search, signed } from "./lib";

const LABELS: { key: Label; text: string; Icon: typeof Bird }[] = [
  { key: "consistently rising", text: "Rising", Icon: TrendingUp },
  { key: "consistently declining", text: "Declining", Icon: TrendingDown },
  { key: "mixed", text: "Mixed", Icon: Shuffle },
  { key: "insufficient data", text: "Too little data", Icon: CircleHelp },
];

export default function Atlas() {
  const [roles, setRoles] = useState<Role[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [titles, setTitles] = useState<JobTitle[] | null>(null);
  const [year, setYear] = useState<Year>("2027"); // the latest report
  const [playing, setPlaying] = useState(false);
  const [filter, setFilter] = useState<Label | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    fetch("/data/roles.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data: Role[]) => {
        setRoles(data);
        const fromLink = new URLSearchParams(location.hash.slice(1)).get("role");
        const linked = data.find((r) => r.id === fromLink);
        if (linked) setSelected(linked.id);
        // one migration on arrival, unless the visitor prefers stillness
        if (linked) setYear([...YEARS].reverse().find((y) => linked.editions[y]?.net != null) ?? "2027");
      })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (year === "2027") return setPlaying(false);
    const timer = setTimeout(() => setYear(YEARS[YEARS.indexOf(year) + 1]), 2600);
    return () => clearTimeout(timer);
  }, [playing, year]);

  const select = useCallback((id: string | null) => {
    setSelected(id);
    setPlaying(false);
    // show a year that actually has a value for the chosen role
    const editions = roles?.find((r) => r.id === id)?.editions;
    if (editions) setYear((now) => (editions[now]?.net != null ? now : [...YEARS].reverse().find((y) => editions[y]?.net != null) ?? now));
    history.replaceState(null, "", id ? `#role=${id}` : location.pathname);
  }, [roles]);

  useEffect(() => {
    const escape = (e: globalThis.KeyboardEvent) => e.key === "Escape" && select(null);
    addEventListener("keydown", escape);
    return () => removeEventListener("keydown", escape);
  }, [select]);

  const loadTitles = () => {
    if (!titles) fetch("/data/titles.json").then((r) => r.json()).then(setTitles).catch(() => setTitles([]));
  };

  const role = roles?.find((r) => r.id === selected) ?? null;
  const missing = roles?.filter((r) => r.editions[year]?.net == null).length ?? 0;

  return (
    <>
      <section className={role ? "atlas open" : "atlas"}>
        <div className="intro">
          <h1>
            Explore where your work is heading.
            <Tip text="Each bird is a job role. The higher it flies, the more growth employers expect." />
          </h1>
          <Finder roles={roles ?? []} titles={titles ?? []} loading={!titles} onFocus={loadTitles} onPick={select} />
          <Link className="cta" href="/me/">Make it about me <ArrowRight size={18} aria-hidden /></Link>
          <ul className="filters" aria-label="Show only">
            {LABELS.map(({ key, text, Icon }) => (
              <li key={key}>
                <button aria-pressed={filter === key} onClick={() => setFilter(filter === key ? null : key)}>
                  <Icon size={18} aria-hidden />
                  {text}
                  <span>{roles?.filter((r) => r.label === key).length ?? ""}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="sky">
          {failed ? (
            <p className="notice">
              The role data is missing. Run <code>python -m pipeline.build_app_data</code> in the project folder, then reload.
            </p>
          ) : roles ? (
            <Flock roles={roles} year={year} selected={selected} filter={filter} onSelect={select} />
          ) : (
            <p className="notice" role="status">Gathering the flock…</p>
          )}
        </div>

        <div className="season">
          <button
            className="play"
            aria-label={playing ? "Pause the migration" : "Replay the migration"}
            onClick={() => {
              if (playing) return setPlaying(false);
              select(null);
              setYear("2023");
              setPlaying(true);
            }}
          >
            {playing ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
          </button>
          <div role="group" aria-label="Report year">
            {YEARS.map((y) => (
              <button key={y} aria-pressed={year === y} onClick={() => { setPlaying(false); setYear(y); }}>
                <strong>{y} report</strong>
                <span>covers {WINDOWS[y]}</span>
              </button>
            ))}
          </div>
          <p>
            {roles && `${roles.length - missing} roles`}
            <Tip text="Roles listed in this report. Flight between reports is animation, not data. Left and right carry no meaning." />
            {roles && <AllRoles roles={roles} onPick={(id) => { select(id); scrollTo({ top: 0 }); }} />}
          </p>
        </div>

        {role && <Details key={role.id} role={role} roles={roles!} onPick={select} onClose={() => select(null)} />}
      </section>

    </>
  );
}

function Finder({ roles, titles, loading, onFocus, onPick }: {
  roles: Role[];
  titles: JobTitle[];
  loading: boolean;
  onFocus: () => void;
  onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const hits = useMemo(() => search(query, roles, titles), [query, roles, titles]);
  const show = open && query.trim().length >= 2;

  const pick = (i: number) => {
    const hit = hits[i];
    if (!hit) return;
    setQuery(hit.role.name);
    setOpen(false);
    onPick(hit.role.id);
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, hits.length - 1));
    else if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
    else if (e.key === "Enter") pick(active);
    else if (e.key === "Escape") setOpen(false);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className="finder">
      <label htmlFor="job">Find your job in the flock</label>
      <div className="field">
        <Search size={20} aria-hidden />
        <input
          id="job"
          role="combobox"
          aria-expanded={show}
          aria-controls="hits"
          aria-activedescendant={show && hits[active] ? `hit-${active}` : undefined}
          autoComplete="off"
          placeholder="Job title, e.g. help desk"
          value={query}
          onFocus={() => { onFocus(); setOpen(true); }}
          onBlur={() => setOpen(false)}
          onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }}
          onKeyDown={keys}
        />
      </div>
      {show && (
        <ul id="hits" role="listbox">
          {hits.map((h, i) => (
            <li key={h.role.id} id={`hit-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(i); }} onMouseEnter={() => setActive(i)}>
              <strong>{h.role.name}</strong>
              {h.via && <span>matched “{h.via}”</span>}
            </li>
          ))}
          {!hits.length && (
            <li className="none">{loading ? "Loading job titles…" : "No match. Try a shorter or more general title."}</li>
          )}
        </ul>
      )}
    </div>
  );
}

function Paths({ role, roles, onPick }: { role: Role; roles: Role[]; onPick: (id: string) => void }) {
  const byId = new Map(roles.map((r) => [r.id, r]));
  return (
    <div className="paths">
      <h3><Route size={20} aria-hidden /> Where could I go?</h3>
      {!role.paths.length && <p className="quiet">No consistently rising role is related to this one.</p>}
      {role.paths.map((p, i) => {
        const first = byId.get(p.roles[0])!;
        const net = [...YEARS].reverse().map((y) => first.editions[y]?.net).find((v) => v != null) ?? 0;
        return (
          <details key={first.id} open={i === 0}>
            <summary>
              <strong>{first.name}</strong>
              <span>{signed(net)}</span>
            </summary>
            <Strength primary={p.primary} closestOnly={p.closestOnly} />
            {p.esco ? (
              <><h4>Skills to build (ESCO)</h4><Chips tone="gap" items={p.esco.build.slice(0, 5)} /></>
            ) : p.noProfile ? (
              <p className="quiet">No skill ratings.</p>
            ) : (
              <><h4>To build</h4><Chips tone="gap" items={p.build} /></>
            )}
            {p.software.length > 0 && <><h4>Tools</h4><Chips tone="tool" items={p.software.slice(0, 4)} /></>}
            <button className="go" onClick={() => onPick(first.id)}>See this role <ArrowRight size={16} aria-hidden /></button>
          </details>
        );
      })}
    </div>
  );
}

function Details({ role, roles, onPick, onClose }: {
  role: Role;
  roles: Role[];
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const { Icon } = LABELS.find((l) => l.key === role.label)!;
  return (
    <aside aria-label={`Details for ${role.name}`}>
      <button className="close" onClick={onClose} aria-label="Close details"><X size={20} aria-hidden /></button>
      <h2>{role.name}</h2>
      <p className="verdict"><Icon size={22} aria-hidden /> {role.label[0].toUpperCase() + role.label.slice(1)}</p>
      <Growth role={role} />
      <Paths role={role} roles={roles} onPick={onPick} />
      <p className="universal"><Link href="/skills/">Skills rising for every job</Link></p>
      <More title={role.name} text="About these numbers">
        <p>{role.reason}</p>
        {role.onet.map((o) => (
          <p key={o.title}><b>{o.title}{o.closestOnly && " (closest match only)"}.</b> {o.about}</p>
        ))}
        {YEARS.some((y) => role.editions[y] && role.editions[y]!.name !== role.name) && (
          <p>Also listed as {[...new Set(YEARS.flatMap((y) => role.editions[y]?.name ?? []).filter((n) => n !== role.name))].join("; ")}.</p>
        )}
        <p>
          Employer expectations, not measured outcomes. Reports use different samples and overlapping years, so the label
          shows consistency, not accuracy. “Est.” values are read from chart shapes. Gaps describe typical US jobs (O*NET).
        </p>
      </More>
      <button className="share" onClick={() => navigator.clipboard.writeText(location.href).then(() => setCopied(true))}>
        <Link2 size={18} aria-hidden /> {copied ? "Link copied" : "Copy link"}
      </button>
    </aside>
  );
}

type Order = "name" | "up" | "down";

/** The flock as a list, for screen readers and for comparing many roles at once. */
function AllRoles({ roles, onPick }: { roles: Role[]; onPick: (id: string) => void }) {
  const [order, setOrder] = useState<Order>("name");
  const latest = (r: Role) => [...YEARS].reverse().map((y) => r.editions[y]?.net).find((v) => v != null) ?? 0;
  const sorted = [...roles].sort((a, b) =>
    order === "name" ? a.name.localeCompare(b.name) : order === "up" ? latest(b) - latest(a) : latest(a) - latest(b));
  return (
    <More title="All roles" text="List" icon={<List size={18} aria-hidden />}>
      <div className="seg" role="group" aria-label="Sort by">
        {([["name", "A to Z"], ["up", "Most growth"], ["down", "Most decline"]] as [Order, string][]).map(([key, text]) => (
          <button key={key} aria-pressed={order === key} onClick={() => setOrder(key)}>{text}</button>
        ))}
      </div>
      <p className="columns">Net growth: {YEARS.join(" / ")}</p>
      <ul className="all">
        {sorted.map((r) => (
          <li key={r.id}>
            <button onClick={(e) => { e.currentTarget.closest("dialog")?.close(); onPick(r.id); }}>{r.name}</button>
            <span>{YEARS.map((y) => (r.editions[y]?.net == null ? "–" : signed(r.editions[y]!.net!))).join(" / ")}</span>
          </li>
        ))}
      </ul>
    </More>
  );
}
