"use client";

import { ArrowLeft, ArrowRight, Bot, Check, CircleHelp, Lock, Pencil, Plus, Scale, Users, X } from "lucide-react";
import Link from "next/link";
import { FormEvent, KeyboardEvent, useEffect, useMemo, useState } from "react";
import { Role, YEARS, signed } from "../lib";
import { More, Tip } from "../info";
import type { Skill } from "../skills/skills";
import { Chips, Growth, Strength, Wing } from "../ui";
import { Index, Occupation, buildIndex, closestTask, nearest, splitTasks, usage } from "./match";

type Data = { index: Index; roles: Map<string, Role> };
type Step = "tell" | "pick" | "result";

/** Nothing typed here is saved or sent: it lives in this component's memory only. */
export default function Me() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState<Step>("tell");
  const [title, setTitle] = useState("");
  const [lines, setLines] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [code, setCode] = useState<string | null>(null);

  useEffect(() => {
    Promise.all(["occupations", "roles"].map((n) => fetch(`/data/${n}.json`).then((r) => (r.ok ? r.json() : Promise.reject()))))
      .then(([occupations, roles]: [Occupation[], Role[]]) =>
        setData({ index: buildIndex(occupations), roles: new Map(roles.map((r) => [r.id, r])) }))
      .catch(() => setFailed(true));
  }, []);

  const matches = useMemo(
    () => (data && step !== "tell" ? nearest(data.index, title, lines) : []),
    [data, step, title, lines],
  );
  const occupation = data?.index.occupations.find((o) => o.code === code);

  const addDraft = () => {
    const added = splitTasks(draft).filter((t) => !lines.includes(t));
    setDraft("");
    const next = [...lines, ...added].slice(0, 25);
    setLines(next);
    return next;
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Enter" && draft.trim()) { e.preventDefault(); addDraft(); }
    else if (e.key === "Backspace" && !draft) setLines(lines.slice(0, -1));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = addDraft();
    if (next.length || title.trim()) setStep("pick");
  };
  const choose = (c: string) => { setCode(c); setStep("result"); scrollTo({ top: 0 }); };

  return (
    <div className="me">
      <ol className="steps" aria-label="Progress">
        {(["tell", "pick", "result"] as Step[]).map((s, i) => {
          const at = ["tell", "pick", "result"].indexOf(step);
          return (
            <li key={s} aria-current={s === step ? "step" : undefined} className={i < at ? "done" : ""}>
              <button disabled={i >= at} onClick={() => setStep(s)}>
                {i < at && <Check size={16} aria-hidden />}
                {["Your work", "Your job", "Your flight"][i]}
              </button>
            </li>
          );
        })}
      </ol>

      {step === "tell" && (
        <form className="screen tell" onSubmit={submit} autoComplete="off">
          <h1>What do you do all day?</h1>
          <input aria-label="Your job title" className="big" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Your job title" />
          <div className="chipbox">
            {lines.map((l) => (
              <button type="button" key={l} className="chip" onClick={() => setLines(lines.filter((x) => x !== l))} aria-label={`Remove ${l}`}>
                {l} <X size={15} aria-hidden />
              </button>
            ))}
            <input
              aria-label="Add a task"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={keys}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData("text");
                if (!pasted.includes("\n")) return;
                e.preventDefault();
                setLines([...lines, ...splitTasks(pasted).filter((t) => !lines.includes(t))].slice(0, 25));
              }}
              placeholder={lines.length ? "Add another task" : "Type a task, press Enter"}
            />
            {draft.trim() && <button type="button" className="add" onClick={addDraft} aria-label="Add task"><Plus size={18} aria-hidden /></button>}
          </div>
          <button className="primary" disabled={!data}>
            {data ? "Next" : "Loading…"} <ArrowRight size={20} aria-hidden />
          </button>
          <p className="private">
            <Lock size={15} aria-hidden /> Private
            <Tip text="What you type is matched in your browser. It is not sent or saved. English works best." />
          </p>
          {failed && <p role="alert">Occupation data is missing. Run <code>python -m pipeline.build_tasks</code>, then reload.</p>}
        </form>
      )}

      {data && step === "pick" && (
        <div className="screen pick">
          <h1>Which one is you?</h1>
          <div className="tiles">
            {matches.map(({ occupation: o }, i) => (
              <button key={o.code} onClick={() => choose(o.code)} style={{ animationDelay: `${i * 90}ms` }} title={o.about}>
                <Wing />
                <strong>{o.title}</strong>
              </button>
            ))}
          </div>
          {!matches.length && <p>No good match yet. Go back and add a job title.</p>}
          <label className="other">
            Not these?
            <select value="" onChange={(e) => e.target.value && choose(e.target.value)}>
              <option value="">Pick from all occupations</option>
              {[...data.index.occupations].sort((a, b) => a.title.localeCompare(b.title)).map((o) => (
                <option key={o.code} value={o.code}>{o.title}</option>
              ))}
            </select>
          </label>
          <button className="back" onClick={() => setStep("tell")}><ArrowLeft size={18} aria-hidden /> Edit my tasks</button>
        </div>
      )}

      {data && step === "result" && occupation && (
        <Result key={occupation.code} data={data} occupation={occupation} lines={lines} />
      )}
    </div>
  );
}

const tone = (p: { primary: boolean; closestOnly: boolean }) => (p.primary && !p.closestOnly ? "strong" : "explore");

const latest = (role?: Role) => [...YEARS].reverse().map((y) => role?.editions[y]?.net).find((v) => v != null) ?? null;

function Result({ data, occupation, lines }: { data: Data; occupation: Occupation; lines: string[] }) {
  const [tab, setTab] = useState<"fly" | "tasks">("fly");
  return (
    <div className="screen result">
      <div className="bar">
        <h1>{occupation.title}</h1>
        <div role="tablist">
          <button role="tab" aria-selected={tab === "fly"} onClick={() => setTab("fly")}>Where I can fly</button>
          <button role="tab" aria-selected={tab === "tasks"} onClick={() => setTab("tasks")}>AI and my tasks</button>
        </div>
      </div>
      {tab === "fly" ? <Fly data={data} occupation={occupation} /> : <Tasks index={data.index} occupation={occupation} lines={lines} />}
    </div>
  );
}

/** Your bird on the left, three destinations on the right, all at their expected growth. */
function Fly({ data, occupation }: { data: Data; occupation: Occupation }) {
  const [at, setAt] = useState(0);
  const mine = data.roles.get(occupation.roles[0]);
  const own = latest(mine);
  const goals = occupation.paths.map((p) => ({ path: p, role: data.roles.get(p.roles[0])! }));
  const values = [own ?? 0, 0, ...goals.map((g) => latest(g.role) ?? 0)];
  const high = Math.max(...values) + 8, low = Math.min(...values) - 8;
  const top = (v: number) => 6 + ((high - v) / (high - low)) * 74;
  const start = { x: 12, y: top(own ?? 0) };
  const spot = (i: number) => ({ x: [40, 63, 85][i], y: top(latest(goals[i].role) ?? 0) });
  const chosen = goals[at];
  // skills employers expect to grow across all jobs: a separate source from the role-specific gaps
  const [everyone, setEveryone] = useState<string[]>([]);
  useEffect(() => {
    fetch("/data/skills.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((skills: Skill[]) =>
        setEveryone(skills.filter((s) => s.rising["2027"]).sort((a, b) => b.rising["2027"]!.value - a.rising["2027"]!.value)
          .slice(0, 4).map((s) => s.rising["2027"]!.name)))
      .catch(() => {});
  }, []);

  if (!goals.length) return <p className="empty">O*NET lists no consistently rising role near this occupation.</p>;
  return (
    <div className="fly">
      <div className="stage">
        <div className="zero" style={{ top: `${top(0)}%` }}><span>0% growth</span></div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {goals.map((g, i) => {
            const to = spot(i);
            return (
              <path key={g.role.id} className={`${tone(g.path)}${i === at ? " on" : ""}`} style={{ animationDelay: `${i * 180}ms` }}
                d={`M${start.x} ${start.y} Q${(start.x + to.x) / 2} ${Math.min(start.y, to.y) - 16} ${to.x} ${to.y}`} />
            );
          })}
        </svg>
        <div className="perch you" style={{ left: `${start.x}%`, top: `${start.y}%` }}>
          <Wing size={58} />
          <b>{own === null ? "no figure" : signed(own)}</b>
          <span>You</span>
        </div>
        <ul className="key" aria-label="Line styles">
          <li className="strong">Strong link</li>
          <li className="explore">Exploratory</li>
        </ul>
        {goals.map((g, i) => (
          <button key={g.role.id} className={`perch ${tone(g.path)}`} aria-pressed={i === at} onClick={() => setAt(i)}
            style={{ left: `${spot(i).x}%`, top: `${spot(i).y}%`, animationDelay: `${300 + i * 180}ms` }}>
            <Wing />
            <b>{signed(latest(g.role) ?? 0)}</b>
            <span>{g.role.name}</span>
          </button>
        ))}
      </div>

      <div className="card" key={chosen.role.id}>
        <h2>
          {chosen.role.name}
          <More title="Why this one?">
            <p>
              Rising in every report that lists it. O*NET rates {chosen.path.to} as {chosen.path.primary ? "closely" : "loosely"} related
              to your occupation{chosen.path.closestOnly && "; one side is only a closest match"}.
            </p>
            <p>Skills come from ESCO (Europe) and O*NET (US), tools and tasks from O*NET. They describe typical jobs, not you.</p>
          </More>
        </h2>
        <Strength primary={chosen.path.primary} closestOnly={chosen.path.closestOnly} />
        <Growth role={chosen.role} />
        {chosen.path.esco && (
          <>
            <h3>Skills to build <Tip text="From ESCO, the European occupation classification: skills it lists as essential there but not for your occupation." /></h3>
            <Chips tone="gap" items={chosen.path.esco.build} />
            {chosen.path.esco.shared.length > 0 && (<><h3>You likely have</h3><Chips tone="have" items={chosen.path.esco.shared} /></>)}
          </>
        )}
        {chosen.path.noProfile ? (
          !chosen.path.esco && <p>No skill ratings for this move.</p>
        ) : (
          <>
            <h3>{chosen.path.esco ? "Broad areas to grow" : "To build"} <Tip text="From O*NET (US): areas rated clearly more important there." /></h3>
            <Chips tone={chosen.path.esco ? "tool" : "gap"} items={chosen.path.build} />
            {!chosen.path.esco && (<><h3>You likely have</h3><Chips tone="have" items={chosen.path.shared} /></>)}
          </>
        )}
        {chosen.path.software.length > 0 && (<><h3>Tools</h3><Chips tone="tool" items={chosen.path.software.slice(0, 4)} /></>)}
        {everyone.length > 0 && (
          <div className="universal">
            <h3>Rising for every job (WEF 2027)</h3>
            <Chips tone="all" items={everyone} />
            <Link href="/skills/">All skills</Link>
          </div>
        )}
        <details>
          <summary>A day in this job</summary>
          <ul>{data.index.occupations.find((o) => o.code === chosen.path.toCode)?.tasks.slice(0, 4).map(([t]) => <li key={t}>{t}</li>)}</ul>
        </details>
        <Link className="go" href={`/#role=${chosen.role.id}`}>See it in the flock <ArrowRight size={16} aria-hidden /></Link>
      </div>
      <p className="note">
        Employer expectations
        <Tip text="Each bird's height is its net growth in the latest report that lists it. Expected, not measured." />
      </p>
    </div>
  );
}

const KINDS = {
  automation: { Icon: Bot, text: "Mostly automation" },
  augmentation: { Icon: Users, text: "Mostly augmentation" },
  even: { Icon: Scale, text: "About even" },
  unknown: { Icon: CircleHelp, text: "Unknown" },
};

function Tasks({ index, occupation, lines }: { index: Index; occupation: Occupation; lines: string[] }) {
  const [fixes, setFixes] = useState<Record<number, number>>({});
  const [editing, setEditing] = useState<number | null>(null);
  if (!lines.length) return <p className="empty">Go back to “Your work” and add some tasks.</p>;
  // -1 means no statement fits
  const matched = lines.map((line, i) => fixes[i] ?? closestTask(index, occupation.code, line)?.task ?? -1);
  const results = matched.map((t) => usage(occupation.tasks[t]));
  const count = (k: keyof typeof KINDS) => results.filter((r) => r.kind === k).length;

  return (
    <div className="mine">
      <ul className="tally">
        {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k) => {
          const { Icon, text } = KINDS[k];
          return (
            <li key={k} className={k}>
              <Icon size={26} aria-hidden />
              <b>{count(k)}</b>
              <span>{text}</span>
            </li>
          );
        })}
      </ul>
      {count("automation") + count("augmentation") + count("even") > 0 && (
        <p className="practise">
          AI already used on {count("automation") + count("augmentation") + count("even")} of your tasks. <Link href="/skills/">Practise AI literacy</Link>
        </p>
      )}
      <p className="note">
        Claude usage only. Unknown ≠ safe.
        <Tip text="Automation: the task is handed to the AI. Augmentation: person and AI do it together. Unknown: there is no data." />
      </p>
      <ul className="rows">
        {lines.map((line, i) => {
          const [, automation, augmentation] = occupation.tasks[matched[i]] ?? [];
          const { Icon, text } = KINDS[results[i].kind];
          return (
            <li key={line} style={{ animationDelay: `${i * 60}ms` }}>
              <div className="head">
                <strong>{line}</strong>
                <span className={`kind ${results[i].kind}`}><Icon size={17} aria-hidden /> {text}</span>
              </div>
              {automation === undefined ? (
                <div className="split none" />
              ) : (
                <div className="split" role="img" aria-label={`${Math.round(automation)}% automation, ${Math.round(augmentation!)}% augmentation`}>
                  <i style={{ width: `${automation}%` }}>{automation >= 18 && `${Math.round(automation)}%`}</i>
                  <em style={{ width: `${augmentation}%` }}>{augmentation! >= 18 && `${Math.round(augmentation!)}%`}</em>
                </div>
              )}
              {editing === i ? (
                <select autoFocus aria-label={`O*NET task for ${line}`} value={matched[i]} onBlur={() => setEditing(null)}
                  onChange={(e) => { setFixes({ ...fixes, [i]: Number(e.target.value) }); setEditing(null); }}>
                  <option value={-1}>None of these</option>
                  {occupation.tasks.map(([t], n) => <option key={n} value={n}>{t}</option>)}
                </select>
              ) : (
                <button className="match" onClick={() => setEditing(i)}>
                  <span>{matched[i] < 0 ? "No close task. Pick one" : occupation.tasks[matched[i]][0]}</span>
                  <Pencil size={14} aria-hidden />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
