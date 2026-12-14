/**
 * Matches what a person types to O*NET occupations and task statements.
 * Keyword ranking (BM25) with a small list of everyday synonyms. Runs in the browser.
 */

export type Task = [text: string, automation?: number, augmentation?: number, month?: string];
export type Move = {
  roles: string[]; from: string; to: string; toCode: string; primary: boolean; closestOnly: boolean;
  shared: string[]; build: string[]; software: string[]; noProfile: boolean;
  esco: { shared: string[]; build: string[] } | null;
};
export type Occupation = {
  code: string; title: string; about: string; titles: string[]; tasks: Task[]; roles: string[]; paths: Move[];
};

const STOP = new Set(
  ("a an and are as at be by for from how i in into is it its my of on or our over such than that the their them then " +
    "they this to up we what when who with your other all any can may using use used include including related " +
    "new different various about after before day daily work make take give get keep do").split(" "),
);

// Everyday words on the left are folded into the word on the right, in both queries and O*NET text.
const SYNONYMS: Record<string, string> = {};
for (const group of [
  "fix repair resolve troubleshoot troubleshooting debug",
  "computer laptop pc desktop",
  "install setup configure",
  "manual guide documentation instruction",
  "problem issue error fault bug mistake",
  "user colleague coworker staff employee",
  "customer client",
  "teach train instruct",
  "inspect check review verify examine",
  "medication medicine drug prescription",
  "bill invoice",
  "stock inventory",
  "resume cv application",
  "candidate applicant",
  "meal food dish",
  "phone telephone call",
  "website web webpage page",
  "schedule calendar appointment",
  "complaint grievance",
]) {
  const [head, ...rest] = group.split(" ");
  for (const word of [head, ...rest]) SYNONYMS[word] = head;
}

function stem(w: string) {
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  if (w.length > 3 && w[w.length - 1] === w[w.length - 2] && !"ls".includes(w[w.length - 1])) w = w.slice(0, -1);
  return w.length > 3 && w.endsWith("e") ? w.slice(0, -1) : w;
}

const canonical = new Map(Object.entries(SYNONYMS).map(([k, v]) => [stem(k), stem(v)]));

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\bset(ting)? up\b/g, "setup")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => canonical.get(stem(w)) ?? stem(w));
}

/** One task per line, bullet or sentence. */
export const splitTasks = (text: string) =>
  text
    .split(/\n|[•;]|(?<=[.!?])\s+/)
    .map((t) => t.replace(/^[\s\-*\d.)]+/, "").trim())
    .filter((t) => tokens(t).length > 0)
    .slice(0, 25);

type Doc = { occ: number; task: number; words: Map<string, number>; length: number };

export function buildIndex(occupations: Occupation[]) {
  const docs: Doc[] = [];
  const postings = new Map<string, number[]>();
  occupations.forEach((o, occ) =>
    o.tasks.forEach(([text], task) => {
      const words = new Map<string, number>();
      for (const w of tokens(text)) words.set(w, (words.get(w) ?? 0) + 1);
      for (const w of words.keys()) (postings.get(w) ?? postings.set(w, []).get(w)!).push(docs.length);
      docs.push({ occ, task, words, length: [...words.values()].reduce((a, b) => a + b, 0) });
    }),
  );
  const average = docs.reduce((a, d) => a + d.length, 0) / docs.length;
  const idf = (w: string) => {
    const n = postings.get(w)?.length ?? 0;
    return Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
  };
  const titles = occupations.map((o) => [o.title, ...o.titles].map((t) => new Set(tokens(t))));
  return { occupations, docs, postings, average, idf, titles };
}
export type Index = ReturnType<typeof buildIndex>;

/** Share of the line's informative words found in the document, weighted by rarity (0..1). */
function score(index: Index, words: string[], doc: Doc) {
  let found = 0, total = 0;
  for (const w of new Set(words)) {
    const weight = index.idf(w);
    total += weight;
    const n = doc.words.get(w);
    if (n) found += weight * Math.min(1, (n * 2.2) / (n + 1.2 * (0.25 + (0.75 * doc.length) / index.average)));
  }
  return total ? found / total : 0;
}

function titleScore(index: Index, title: string[], occ: number) {
  if (!title.length) return 0;
  const want = new Set(title);
  let best = 0;
  index.titles[occ].forEach((have, i) => {
    let shared = 0;
    for (const w of want) if (have.has(w)) shared++;
    // the official title counts slightly more than an alternate one
    const s = (shared / (want.size + have.size - shared)) * (i === 0 ? 1 : 0.95);
    if (s > best) best = s;
  });
  return best;
}

export function nearest(index: Index, jobTitle: string, lines: string[], count = 3) {
  const totals = new Array<number>(index.occupations.length).fill(0);
  for (const line of lines) {
    const words = tokens(line);
    const best = new Map<number, number>();
    const candidates = new Set(words.flatMap((w) => index.postings.get(w) ?? []));
    for (const id of candidates) {
      const doc = index.docs[id];
      const s = score(index, words, doc);
      if (s > (best.get(doc.occ) ?? 0)) best.set(doc.occ, s);
    }
    for (const [occ, s] of best) totals[occ] += (s * s) / lines.length;
  }
  const title = tokens(jobTitle);
  return totals
    .map((t, occ) => ({ occupation: index.occupations[occ], score: t + 0.8 * titleScore(index, title, occ) ** 2 }))
    .filter((r) => r.score > 0.08)
    .sort((a, b) => b.score - a.score)
    .slice(0, count);
}

export const MATCHED = 0.3;
const SURE = 0.4;

/**
 * The closest task statement of one occupation, or null. Stricter than occupation ranking, because AI
 * usage is shown for it: two informative words must be shared, so one common word is never enough.
 */
export function closestTask(index: Index, code: string, line: string) {
  const words = tokens(line);
  let best: { task: number; score: number } | null = null;
  for (const doc of index.docs) {
    if (index.occupations[doc.occ].code !== code) continue;
    const s = score(index, words, doc);
    const shared = new Set(words.filter((w) => doc.words.has(w))).size;
    if (shared >= Math.min(2, new Set(words).size) && s >= SURE && s > (best?.score ?? 0)) best = { task: doc.task, score: s };
  }
  return best;
}

export type Usage = { kind: "automation" | "augmentation" | "even" | "unknown"; share?: number; month?: string };

/** How Claude is used on a task. No data is "unknown", which does not mean safe. */
export function usage(task: Task | undefined): Usage {
  if (!task || task[1] === undefined) return { kind: "unknown" };
  const [, automation, augmentation, month] = task as Required<Task>;
  if (automation >= 55) return { kind: "automation", share: Math.round(automation), month };
  if (augmentation >= 55) return { kind: "augmentation", share: Math.round(augmentation), month };
  return { kind: "even", month };
}
