import { Tip } from "./info";
import { Role, YEARS, signed } from "./lib";

/** How much weight a suggested move can bear. */
export function Strength({ primary, closestOnly }: { primary: boolean; closestOnly: boolean }) {
  const strong = primary && !closestOnly;
  return (
    <p className={strong ? "strength strong" : "strength"}>
      {strong ? "Strong link" : "Exploratory"}
      <Tip text={strong
        ? "O*NET lists the two occupations as closely related, and both roles have a matching O*NET occupation."
        : [!primary && "O*NET rates these as only loosely related.", closestOnly && "One role has no exact O*NET occupation, so a closest match stands in."].filter(Boolean).join(" ")} />
    </p>
  );
}

/** A bird with beating wings. */
export function Wing({ size = 44 }: { size?: number }) {
  return (
    <svg className="wing" width={size} height={size * 0.62} viewBox="0 0 40 25" fill="none" aria-hidden>
      <path className="l" d="M20 17 Q13 3 2 9" />
      <path className="r" d="M20 17 Q27 3 38 9" />
      <circle cx="20" cy="19" r="3" />
    </svg>
  );
}

/** Net growth per report as three bars, each with its page. */
export function Growth({ role }: { role: Role }) {
  return (
    <ul className="growth" aria-label="Expected net growth by report">
      {YEARS.map((y) => {
        const e = role.editions[y];
        const net = e?.net ?? null;
        return (
          <li key={y} className={net === null ? "none" : net < 0 ? "down" : "up"}>
            <div>{net !== null && <i style={{ height: `${Math.max(6, Math.sqrt(Math.min(Math.abs(net), 110) / 110) * 100)}%` }} />}</div>
            <b>{net === null ? "–" : signed(net)}</b>
            <span>{y}</span>
            <small>{!e ? "not listed" : net === null ? "unclear" : `p. ${e.page}, ${e.printed ? "printed" : "est."}`}</small>
          </li>
        );
      })}
    </ul>
  );
}

export function Chips({ items, tone }: { items: string[]; tone: "have" | "gap" | "tool" | "all" }) {
  return (
    <ul className={`chips ${tone}`}>
      {items.map((t, i) => <li key={t} style={{ animationDelay: `${i * 45}ms` }}>{t}</li>)}
    </ul>
  );
}
