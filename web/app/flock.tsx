"use client";

import { useEffect, useRef } from "react";
import { Label, Role, YEARS, Year, signed } from "./lib";

const RISE = "#ffc247";
const EXPLORE = "#8fd3ff"; // loosely related or closest-match moves, also dashed
const FALL = "#ff8d7f";
const INK = "#f2f6f5";
const FAINT = "#9fc4c8";
const GROUND = "#0f3b46";
const TICKS = [-30, -10, 0, 10, 30, 100];
const REACH = 120; // largest value the chart has room for

type Bird = {
  role: Role;
  lane: number; // 0..1, stable horizontal slot: carries no meaning
  phase: number;
  value: number;
  from: number;
  to: number;
  alpha: number;
  alphaTo: number;
  start: number;
  x: number;
  y: number;
};

type Props = {
  roles: Role[];
  year: Year;
  selected: string | null;
  filter: Label | null;
  onSelect: (id: string | null) => void;
};

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};
const ease = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -9 * t));

export default function Flock(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef(props);
  const wake = useRef<() => void>(() => {});
  state.current = props;

  useEffect(() => wake.current(), [props.year, props.selected, props.filter]);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const birds: Bird[] = [...props.roles]
      .sort((a, b) => hash(a.id) - hash(b.id))
      // evenly spread lanes so the flock does not clump
      .map((role, i, all) => ({
        role, lane: (i + 0.5) / all.length, phase: hash(role.id + "p") * 6.28,
        value: 0, from: 0, to: 0, alpha: 0, alphaTo: 0, start: 0, x: -99, y: -99,
      }));
    let dead = false;
    let width = 0, height = 0, frame = 0, visible = true, lastKey = "", hover: Bird | null = null, lastDraw = 0;
    let lastSelected: string | null = null, chosenAt = 0;
    let taken: [number, number, number][] = []; // label boxes: centre, baseline, half width

    const zeroY = () => height * 0.56;
    const yFor = (v: number) => {
      const room = v >= 0 ? zeroY() - 22 : height - zeroY() - 22;
      // square-root scale: small changes stay readable next to very large ones
      return zeroY() - Math.sign(v) * Math.sqrt(Math.min(Math.abs(v), REACH) / (v >= 0 ? REACH : 40)) * room;
    };
    const left = () => 14;
    const right = () => width - 46;

    function retarget(now: number) {
      const { year, filter, selected } = state.current;
      const key = `${year}|${filter}|${selected}`;
      if (key === lastKey) return;
      const flying = lastKey.split("|")[0] !== year;
      lastKey = key;
      const goals = new Set(birds.find((b) => b.role.id === selected)?.role.paths.map((p) => p.roles[0]));
      if (selected !== lastSelected) { lastSelected = selected; chosenAt = now; }
      for (const b of birds) {
        // a destination missing from this report still has a place: its latest value
        const latest = [...YEARS].reverse().map((y) => b.role.editions[y]?.net).find((v) => v != null) ?? null;
        const net = b.role.editions[year]?.net ?? (goals.has(b.role.id) ? latest : null);
        if (flying || goals.has(b.role.id)) {
          b.from = b.value;
          if (net !== null) b.to = net;
          // a bird that was not on screen appears where it belongs
          if (b.alpha < 0.05 && net !== null) b.from = net * 0.6;
          b.start = still ? 0 : now + b.phase * 70;
          if (!flying && b.from === b.to) b.start = 0;
        }
        const chosen = b.role.id === selected;
        let alpha = net === null ? 0 : 1;
        if (filter && b.role.label !== filter) alpha *= 0.09;
        if (selected && !chosen) alpha *= 0.16;
        if (goals.has(b.role.id)) alpha = 1;
        if (chosen) alpha = 1;
        b.alphaTo = alpha;
      }
    }

    function glyph(x: number, y: number, size: number, flap: number, colour: string, printed: boolean) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(2, size / 3.6);
      ctx.lineCap = "round";
      const lift = size * (0.25 + 0.55 * flap);
      ctx.beginPath();
      ctx.moveTo(x - size, y - lift * 0.45);
      ctx.quadraticCurveTo(x - size * 0.45, y - lift, x, y);
      ctx.quadraticCurveTo(x + size * 0.45, y - lift, x + size, y - lift * 0.45);
      ctx.stroke();
      // solid body: the report prints this number. hollow: estimated from its chart.
      ctx.beginPath();
      ctx.arc(x, y + 1, size * 0.22, 0, 7);
      ctx.fillStyle = printed ? colour : GROUND;
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    function draw(now: number) {
      retarget(now);
      const { year, selected } = state.current;
      ctx.clearRect(0, 0, width, height);
      taken = [];
      ctx.font = '500 13px "Alegreya Sans", sans-serif';
      ctx.textAlign = "right";
      for (const t of TICKS) {
        const y = yFor(t);
        ctx.strokeStyle = t === 0 ? "rgba(242,246,245,.55)" : "rgba(159,196,200,.2)";
        ctx.setLineDash(t === 0 ? [2, 7] : [1, 9]);
        ctx.lineWidth = t === 0 ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width - 40, y);
        ctx.stroke();
        ctx.fillStyle = FAINT;
        ctx.fillText(t === 0 ? "0%" : signed(t), width - 6, y + 4);
      }
      ctx.setLineDash([]);

      let moving = false;
      let chosen: Bird | null = null;
      const size = width < 520 ? 7.5 : 12;
      for (const b of birds) {
        const t = b.start === 0 ? 1 : Math.max(0, Math.min(1, (now - b.start) / 1700));
        const e = ease(t);
        b.value = b.from + (b.to - b.from) * e;
        b.alpha = still ? b.alphaTo : b.alpha + (b.alphaTo - b.alpha) * 0.14;
        if (t < 1 || Math.abs(b.alpha - b.alphaTo) > 0.01) moving = true;
        const swerve = t < 1 ? Math.sin(Math.PI * e) * Math.sin(b.phase) * 26 : 0;
        b.x = left() + b.lane * (right() - left()) + swerve;
        b.y = yFor(b.value);
        if (b.alpha < 0.02) continue;
        // the chosen bird is drawn once, with its other seasons, by drawSelected
        if (b.role.id === selected) { chosen = b; continue; }
        const colour = b.value >= 0 ? RISE : FALL;
        ctx.globalAlpha = b.alpha;
        if (t < 1 && t > 0 && Math.abs(b.to - b.from) > 1) {
          const tail = yFor(b.from + (b.to - b.from) * ease(Math.max(0, t - 0.14)));
          ctx.strokeStyle = colour;
          ctx.globalAlpha = b.alpha * 0.4 * (1 - t);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(b.x - swerve * 0.3, tail);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.globalAlpha = b.alpha;
        }
        const speed = t < 1 ? 0.018 : 0.0042;
        const flap = still ? 0.6 : (Math.sin(now * speed + b.phase) + 1) / 2;
        glyph(b.x, b.y, size, flap, colour, b.role.editions[year]?.printed ?? false);
        ctx.globalAlpha = 1;
      }

      if (chosen) {
        drawSelected(chosen, now);
        drawPaths(chosen, now);
        if (now - chosenAt < 1200) moving = true;
      }
      if (hover && hover !== chosen) label(hover.x, hover.y - 16, hover.role.name, INK);
      return moving;
    }

    function label(x: number, y: number, text: string, colour: string) {
      ctx.font = '700 14px "Alegreya Sans", sans-serif';
      const half = ctx.measureText(text).width / 2;
      const cx = Math.max(half + 6, Math.min(width - half - 6, x));
      // step upwards past labels already drawn
      for (let i = 0; i < 8 && taken.some(([tx, ty, th]) => Math.abs(cx - tx) < half + th && Math.abs(y - ty) < 16); i++) y -= 16;
      taken.push([cx, y, half]);
      ctx.textAlign = "center";
      ctx.lineWidth = 5;
      ctx.strokeStyle = GROUND;
      ctx.strokeText(text, cx, y);
      ctx.fillStyle = colour;
      ctx.fillText(text, cx, y);
    }

    /** Flight lines from the chosen bird to where it could go. */
    function drawPaths(from: Bird, now: number) {
      const progress = still ? 1 : ease(Math.min(1, (now - chosenAt) / 1100));
      const { year } = state.current;
      const gap = width < 520 ? 52 : 86;
      const x0 = Math.max(left() + gap + 20, Math.min(right() - gap - 20, from.x)) + (YEARS.indexOf(year) - 1) * gap;
      const y0 = yFor(from.role.editions[year]?.net ?? from.value);
      for (const path of from.role.paths) {
        const to = birds.find((b) => b.role.id === path.roles[0]);
        if (!to) continue;
        // bow each line upwards so it reads as a flight, not a measurement
        const mx = (x0 + to.x) / 2, my = Math.min(y0, to.y) - 60;
        const at = (t: number) => [
          (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * to.x,
          (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * to.y,
        ];
        const strong = path.primary && !path.closestOnly;
        const colour = strong ? RISE : EXPLORE;
        ctx.strokeStyle = colour;
        ctx.lineWidth = strong ? 2.5 : 2;
        ctx.setLineDash(strong ? [] : [7, 6]);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        for (let i = 1; i <= 24; i++) {
          const [x, y] = at((i / 24) * progress);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        // a scout keeps flying the route
        if (!still) {
          const [x, y] = at(((now - chosenAt) / 2600) % 1);
          glyph(x, y, 6, (Math.sin(now * 0.02) + 1) / 2, INK, false);
        }
        if (progress > 0.9) {
          const missing = to.role.editions[year]?.net == null ? " (another report)" : "";
          label(to.x, to.y - 18, to.role.name + missing, colour);
        }
      }
    }

    /** The chosen role's values from every report, side by side. */
    function drawSelected(b: Bird, now: number) {
      const { year } = state.current;
      const gap = width < 520 ? 52 : 86;
      const centre = Math.max(left() + gap + 20, Math.min(right() - gap - 20, b.x));
      const at = YEARS.indexOf(year);
      const points = YEARS.map((y, i) => ({ y, net: b.role.editions[y]?.net ?? null, x: centre + (i - 1) * gap }));
      const present = points.filter((p) => p.net !== null);
      ctx.strokeStyle = "rgba(242,246,245,.6)";
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      present.forEach((p, i) => (i ? ctx.lineTo(p.x, yFor(p.net!)) : ctx.moveTo(p.x, yFor(p.net!))));
      ctx.stroke();
      ctx.setLineDash([]);
      for (const p of present) {
        const py = yFor(p.net!);
        const current = p.y === year;
        ctx.globalAlpha = current ? 1 : 0.65;
        glyph(p.x, py, current ? 15 : 10, still ? 0.6 : (Math.sin(now * 0.006 + YEARS.indexOf(p.y)) + 1) / 2,
          p.net! >= 0 ? RISE : FALL, b.role.editions[p.y]!.printed);
        ctx.globalAlpha = 1;
        if (current) {
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(p.x, py - 3, 25, 0, 7);
          ctx.stroke();
        }
        label(p.x, py + (current ? 42 : 28), `${p.y}: ${signed(p.net!)}`, current ? INK : FAINT);
      }
      if (points[at].net === null) label(centre, zeroY() - 12, `Not in the ${year} report`, INK);
      label(centre, Math.max(16, Math.min(...present.map((p) => yFor(p.net!)), zeroY()) - 38), b.role.name, INK);
    }

    function loop(now: number) {
      frame = 0;
      // never draw before the canvas has a size, or after this effect was torn down
      if (dead || !width || !visible || document.hidden) return;
      const settled = !state.current.selected && lastKey !== "" && birds.every((b) => b.start === 0 || now - b.start > 1700);
      // idle wing beats at a low frame rate keep phones cool
      if (!settled || now - lastDraw > 50) {
        lastDraw = now;
        const moving = draw(now);
        if (still && !moving) return;
      }
      frame = requestAnimationFrame(loop);
    }
    const start = () => { if (!dead && !frame) frame = requestAnimationFrame(loop); };
    wake.current = () => { lastDraw = 0; start(); };

    const resize = new ResizeObserver(() => {
      const box = el.getBoundingClientRect();
      const scale = Math.min(devicePixelRatio || 1, 2);
      width = box.width; height = box.height;
      el.width = width * scale; el.height = height * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      wake.current();
    });
    resize.observe(el);
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; start(); });
    seen.observe(el);
    document.addEventListener("visibilitychange", start);

    function nearest(event: PointerEvent | MouseEvent) {
      const box = el.getBoundingClientRect();
      const px = event.clientX - box.left, py = event.clientY - box.top;
      let best: Bird | null = null, distance = 22;
      for (const b of birds) {
        const d = Math.hypot(b.x - px, b.y - py);
        if (b.alphaTo > 0.05 && d < distance) { best = b; distance = d; }
      }
      return best;
    }
    const move = (e: PointerEvent) => {
      hover = e.pointerType === "mouse" ? nearest(e) : null;
      el.style.cursor = hover ? "pointer" : "default";
      wake.current();
    };
    const out = () => { hover = null; wake.current(); };
    const click = (e: MouseEvent) => state.current.onSelect(nearest(e)?.role.id ?? null);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", out);
    el.addEventListener("click", click);
    document.fonts.ready.then(() => wake.current());

    return () => {
      dead = true;
      wake.current = () => {};
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", start);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", out);
      el.removeEventListener("click", click);
    };
  }, [props.roles]);

  return (
    
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Flock of job roles placed by expected net growth in the ${props.year} report. The same values are in the List popup.`}
      />

  );
}
