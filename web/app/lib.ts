export const YEARS = ["2023", "2025", "2027"] as const;
export type Year = (typeof YEARS)[number];
export const WINDOWS: Record<Year, string> = { "2023": "2023–2027", "2025": "2025–2030", "2027": "2027–2032" };

export type Label = "consistently rising" | "consistently declining" | "mixed" | "insufficient data";

export type Edition = {
  name: string;
  net: number | null;
  printed: boolean;
  created: number;
  displaced: number;
  page: number;
  chartPage: number;
  figure: string;
  note: string;
};

export type Role = {
  id: string;
  name: string;
  label: Label;
  reason: string;
  editions: Partial<Record<Year, Edition>>;
  onet: { title: string; closestOnly: boolean; about: string }[];
  paths: Path[];
};

/** A related, consistently rising destination, as O*NET describes the typical occupation. */
export type Path = {
  roles: string[];
  from: string;
  to: string;
  primary: boolean;
  closestOnly: boolean;
  shared: string[];
  build: string[];
  software: string[];
  noProfile: boolean;
  /** Specific skills from the matching European occupations; null without an exact or close match. */
  esco: { shared: string[]; build: string[] } | null;
};

export type JobTitle = [title: string, roleIds: string[]];

export const signed = (v: number) => {
  const n = Math.round(v);
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`;
};

/** Lower-case and drop punctuation and spaces, so "helpdesk" finds "Help Desk". */
export const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

export type Hit = { role: Role; via?: string };

export function search(query: string, roles: Role[], titles: JobTitle[]): Hit[] {
  const q = squash(query);
  if (q.length < 2) return [];
  const byId = new Map(roles.map((r) => [r.id, r]));
  const hits: Hit[] = [];
  const seen = new Set<string>();
  const add = (role: Role | undefined, via?: string) => {
    if (role && !seen.has(role.id) && hits.length < 7) {
      seen.add(role.id);
      hits.push({ role, via });
    }
  };
  // roles with more reports first: they say more
  const depth = (r?: Role) => Object.keys(r?.editions ?? {}).length;
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  roles
    .filter((r) => squash(r.name).includes(q) || words.every((w) => r.name.toLowerCase().includes(w)))
    .sort((a, b) => depth(b) - depth(a))
    .forEach((r) => add(r));
  const matches = titles
    .filter(([title]) => squash(title).includes(q))
    // titles that start with the query first, then the shortest
    .sort((a, b) => Number(!squash(a[0]).startsWith(q)) - Number(!squash(b[0]).startsWith(q)) || a[0].length - b[0].length);
  for (const [title, ids] of matches)
    [...ids].sort((a, b) => depth(byId.get(b)) - depth(byId.get(a))).forEach((id) => add(byId.get(id), title));
  return hits;
}
