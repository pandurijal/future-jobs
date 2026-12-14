import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { buildIndex, closestTask, nearest, splitTasks, tokens, usage } from "../app/me/match.ts";

const data = new URL("../public/data/occupations.json", import.meta.url);
const cases: [string, string[], string[]][] = JSON.parse(readFileSync(new URL("cases.json", import.meta.url), "utf8"));

test("synonyms and word endings fold together", () => {
  assert.deepEqual(tokens("Fixing laptops"), tokens("repair computer"));
});

test("pasted bullets become separate tasks", () => {
  assert.deepEqual(splitTasks("- Fix laptops\n2) Write guides. Answer phones"), ["Fix laptops", "Write guides.", "Answer phones"]);
});

test("no AI data is unknown", () => {
  assert.equal(usage(["x"]).kind, "unknown");
  assert.equal(usage(["x", 70, 30, "2026-05"]).kind, "automation");
  assert.equal(usage(["x", 52, 48, "2026-05"]).kind, "even");
});

test("the expected occupation is usually among the three nearest", { skip: !existsSync(data) }, () => {
  const index = buildIndex(JSON.parse(readFileSync(data, "utf8")));
  const rank = (title: string, lines: string[], expected: string[]) =>
    nearest(index, title, lines).findIndex((r) => expected.includes(r.occupation.code.slice(0, 7)));
  for (const [name, useTitle] of [["title and tasks", true], ["tasks only", false]] as const) {
    const ranks = cases.map(([title, lines, expected]) => rank(useTitle ? title : "", lines, expected));
    const top3 = ranks.filter((r) => r >= 0).length;
    console.log(`${name}: first ${ranks.filter((r) => r === 0).length}/${cases.length}, top three ${top3}/${cases.length}`);
    cases.forEach(([title], i) => {
      if (ranks[i] < 0) console.log(`  missed: ${title} -> ${nearest(index, useTitle ? title : "", cases[i][1]).map((r) => r.occupation.title).join(" | ")}`);
    });
    if (useTitle) assert.ok(top3 >= 26, `only ${top3} of ${cases.length}`);
  }
});

test("an unrelated line matches no task", { skip: !existsSync(data) }, () => {
  const index = buildIndex(JSON.parse(readFileSync(data, "utf8")));
  assert.equal(closestTask(index, "15-1232.00", "zzz qqq"), null);
  // one shared word ("computer") is not enough to attach AI figures to a line
  assert.equal(closestTask(index, "15-1232.00", "Paint a computer"), null);
  assert.notEqual(closestTask(index, "15-1232.00", "Help colleagues fix computer problems"), null);
});
