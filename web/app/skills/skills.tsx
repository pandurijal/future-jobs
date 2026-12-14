"use client";

import { Flame, Rocket, Shield, Wrench } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { More, Tip } from "../info";
import { YEARS, Year } from "../lib";

export type Value = { value: number; page: number; name: string };
export type Skill = { id: string; name: string; rising: Partial<Record<Year, Value>>; core: Partial<Record<Year, Value>> };

// Core shares are printed only from 2025 on, so the map has no 2023 view.
const MAP_YEARS = ["2025", "2027"] as const;
type MapYear = (typeof MAP_YEARS)[number];

const ZONES = {
  now: { Icon: Flame, title: "Learn now", hint: "Core already, and still growing fast" },
  ahead: { Icon: Rocket, title: "Get ahead", hint: "Not core yet, but growing fast" },
  keep: { Icon: Shield, title: "Keep sharp", hint: "Core today, growing more slowly" },
  niche: { Icon: Wrench, title: "Situational", hint: "Matters for some jobs more than others" },
};
type Zone = keyof typeof ZONES;

type Point = { skill: Skill; name: string; core: number; rising: number; zone: Zone };

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2;
};

function points(skills: Skill[], year: MapYear) {
  const raw = skills.filter((s) => s.core[year] && s.rising[year]);
  const midX = median(raw.map((s) => s.core[year]!.value));
  const midY = median(raw.map((s) => s.rising[year]!.value));
  const list: Point[] = raw.map((skill) => {
    const core = skill.core[year]!.value, rising = skill.rising[year]!.value;
    const zone: Zone = rising > midY ? (core > midX ? "now" : "ahead") : core > midX ? "keep" : "niche";
    return { skill, name: skill.rising[year]!.name, core, rising, zone };
  });
  return { list: list.sort((a, b) => b.rising + b.core - (a.rising + a.core)), midX, midY };
}

export default function Skills() {
  const [skills, setSkills] = useState<Skill[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [year, setYear] = useState<MapYear>("2027");
  const [zone, setZone] = useState<Zone>("now");
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    fetch("/data/skills.json").then((r) => (r.ok ? r.json() : Promise.reject())).then(setSkills).catch(() => setFailed(true));
  }, []);

  const { list, midX, midY } = skills ? points(skills, year) : { list: [] as Point[], midX: 0, midY: 0 };
  const chosen = list.find((p) => p.skill.id === picked);
  const choose = (p: Point) => { setPicked(p.skill.id); setZone(p.zone); };

  return (
    <div className="skillpage">
      <div className="skillbar">
        <h1>
          What should you learn first?
          <More title="How to read this map">
            <p><b>Right</b> means more employers call the skill core today. <b>Up</b> means its use is growing faster.</p>
            <p>
              Both figures are printed in the {year} report. Putting them on one map, and the four areas, are our own
              arrangement, not the World Economic Forum’s. The dashed lines are the middle value of each, so “fast” and
              “core” mean above half of all skills.
            </p>
            <p>These are averages across all employers, not a forecast for one job.</p>
          </More>
        </h1>
        <div className="seg" role="group" aria-label="Report year">
          {MAP_YEARS.map((y) => <button key={y} aria-pressed={year === y} onClick={() => setYear(y)}>{y}</button>)}
        </div>
      </div>
      {failed && <p role="alert">Skill data is missing. Run <code>python -m pipeline.extract_skills</code>, then reload.</p>}

      <div className="skillgrid">
        <Chart list={list} midX={midX} midY={midY} zone={zone} picked={picked} onPick={choose} />

        <div className="skillside">
          <div className="zones" role="group" aria-label="Area of the map">
            {(Object.keys(ZONES) as Zone[]).map((z) => {
              const { Icon, title } = ZONES[z];
              return (
                <button key={z} aria-pressed={zone === z} onClick={() => { setZone(z); setPicked(null); }}>
                  <Icon size={22} aria-hidden />
                  <b>{title}</b>
                  <span>{list.filter((p) => p.zone === z).length}</span>
                </button>
              );
            })}
          </div>

          {chosen ? <Detail point={chosen} year={year} onClose={() => setPicked(null)} /> : (
            <>
              <p className="hint">{ZONES[zone].hint}</p>
              <ol className="ranked">
                {list.filter((p) => p.zone === zone).sort((a, b) => b.rising - a.rising).map((p, i) => (
                  <li key={p.skill.id} style={{ animationDelay: `${i * 35}ms` }}>
                    <button onClick={() => choose(p)}>
                      <span>{p.name}</span>
                      <b>+{Math.round(p.rising)}</b>
                    </button>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function Chart({ list, midX, midY, zone, picked, onPick }: {
  list: Point[]; midX: number; midY: number; zone: Zone; picked: string | null; onPick: (p: Point) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  const pad = { left: 40, right: 12, top: 26, bottom: 40 };
  const maxX = Math.ceil((Math.max(10, ...list.map((p) => p.core)) + 4) / 10) * 10;
  const minY = Math.floor(Math.min(0, ...list.map((p) => p.rising)) / 20) * 20;
  const maxY = Math.ceil((Math.max(20, ...list.map((p) => p.rising)) + 4) / 20) * 20;
  const x = (v: number) => pad.left + (v / maxX) * (w - pad.left - pad.right);
  const y = (v: number) => pad.top + ((maxY - v) / (maxY - minY)) * (h - pad.top - pad.bottom);

  // Label as many birds as fit without covering each other; the focused area goes first.
  const taken: Box[] = list.map((p) => ({ x: x(p.core) - 9, y: y(p.rising) - 7, w: 18, h: 14 }));
  const labels: { p: Point; x: number; y: number; anchor: "start" | "end" | "middle" }[] = [];
  const priority = (p: Point) => (p.skill.id === picked || p.skill.id === hover ? 0 : p.zone === zone ? 1 : 2);
  for (const p of [...list].sort((a, b) => priority(a) - priority(b))) {
    const px = x(p.core), py = y(p.rising), tw = p.name.length * 6.6 + 4;
    const spots = [
      { x: px + 13, y: py + 4, anchor: "start" as const, left: px + 13 },
      { x: px - 13, y: py + 4, anchor: "end" as const, left: px - 13 - tw },
      { x: px, y: py - 11, anchor: "middle" as const, left: px - tw / 2 },
      { x: px, y: py + 21, anchor: "middle" as const, left: px - tw / 2 },
    ];
    const free = spots.find((s) => {
      const b = { x: s.left, y: s.y - 11, w: tw, h: 14 };
      return b.x > 2 && b.x + b.w < w - 2 && !taken.some((t) => overlaps(b, t));
    });
    const spot = free ?? (priority(p) === 0 ? spots[px > w / 2 ? 1 : 0] : null);
    if (!spot) continue;
    taken.push({ x: spot.left, y: spot.y - 11, w: tw, h: 14 });
    labels.push({ p, x: spot.x, y: spot.y, anchor: spot.anchor });
  }

  const ticks = (from: number, to: number, step: number) => Array.from({ length: (to - from) / step + 1 }, (_, i) => from + i * step);
  const area = {
    now: [x(midX), y(maxY), x(maxX) - x(midX), y(midY) - y(maxY)],
    ahead: [x(0), y(maxY), x(midX) - x(0), y(midY) - y(maxY)],
    keep: [x(midX), y(midY), x(maxX) - x(midX), y(minY) - y(midY)],
    niche: [x(0), y(midY), x(midX) - x(0), y(minY) - y(midY)],
  }[zone];

  return (
    <div className="skillchart" ref={box}>
      {w > 0 && list.length > 0 && (
        <svg width={w} height={h} role="group" aria-label="Skills by how core they are today and how fast they are growing">
          <rect className="focus" x={area[0]} y={area[1]} width={area[2]} height={area[3]} rx="14" />
          {ticks(minY, maxY, 20).map((t) => (
            <g key={t}><line className="grid" x1={x(0)} x2={x(maxX)} y1={y(t)} y2={y(t)} /><text className="tick" x={pad.left - 8} y={y(t) + 4} textAnchor="end">{t}</text></g>
          ))}
          {ticks(0, maxX, 10).map((t) => <text key={t} className="tick" x={x(t)} y={h - pad.bottom + 18} textAnchor="middle">{t}%</text>)}
          <line className="mid" x1={x(midX)} x2={x(midX)} y1={y(maxY)} y2={y(minY)} />
          <line className="mid" x1={x(0)} x2={x(maxX)} y1={y(midY)} y2={y(midY)} />
          <text className="axis" x={x(maxX)} y={h - 6} textAnchor="end">Core for employers today →</text>
          <text className="axis" x={x(0) - 30} y={14}>↑ Growing (net %)</text>

          {labels.map(({ p, x: lx, y: ly, anchor }) => (
            <text key={p.skill.id} className={p.zone === zone || p.skill.id === picked ? "label on" : "label"} x={lx} y={ly} textAnchor={anchor}>{p.name}</text>
          ))}
          {list.map((p, i) => (
            <g key={p.skill.id} className={`dot ${p.zone === zone ? "on" : ""} ${p.skill.id === picked ? "picked" : ""}`}
              style={{ transform: `translate(${x(p.core)}px, ${y(p.rising)}px)` }}
              tabIndex={0} role="button" aria-label={`${p.name}: core for ${p.core}%, net increase ${p.rising}`}
              onClick={() => onPick(p)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(p))}
              onPointerEnter={() => setHover(p.skill.id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(p.skill.id)}>
              <circle r="14" className="hit" />
              <path className="bird" style={{ animationDelay: `${(i % 7) * -0.17}s` }} d="M-9 -2 Q-4 -8 0 1 Q4 -8 9 -2" />
              <circle r="2.6" cy="2" />
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

function Detail({ point, year, onClose }: { point: Point; year: MapYear; onClose: () => void }) {
  const { skill } = point;
  const { Icon, title } = ZONES[point.zone];
  return (
    <div className="detail" key={skill.id}>
      <h2>{point.name}</h2>
      <p className="zone"><Icon size={18} aria-hidden /> {title}</p>
      <div className="pair">
        <p><b>{Math.round(point.core)}%</b> call it core<small>p. {skill.core[year]!.page}</small></p>
        <p><b>+{Math.round(point.rising)}</b> net increase<small>p. {skill.rising[year]!.page}</small></p>
      </div>
      <h3>
        Net increase by report
        <Tip text="Employers expecting more use, minus those expecting less. A dash: that report did not list this exact skill." />
      </h3>
      <ul className="history">
        {YEARS.map((y) => {
          const v = skill.rising[y];
          return (
            <li key={y}>
              <span>{y}</span>
              <div>{v && <i style={{ width: `${Math.max(2, v.value)}%` }} />}</div>
              <b>{v ? Math.round(v.value) : "–"}</b>
              <small>{v ? `p. ${v.page}` : ""}</small>
            </li>
          );
        })}
      </ul>
      <button className="back" onClick={onClose}>Back to the list</button>
    </div>
  );
}
