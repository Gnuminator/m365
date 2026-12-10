import { test } from "node:test";
import assert from "node:assert/strict";
import { baseCount, drawPositions, sample } from "../scripts/kb/sample.mjs";

// Records r001, r002, ... all in one service and unverified, unless a test says otherwise.
const batch = (n, over = () => ({})) =>
  Array.from({ length: n }, (_, i) => ({
    id: `r${String(i + 1).padStart(3, "0")}`,
    services: ["entra"],
    trust: { label: "unverified" },
    status: "draft",
    ...over(i + 1),
  }));

test("size rule: the examples in the audit procedure", () => {
  assert.equal(baseCount(8), 8); // 1 to 10: all
  assert.equal(baseCount(10), 10);
  assert.equal(baseCount(11), 10); // 11 to 50: 10 or 25 percent
  assert.equal(baseCount(30), 10);
  assert.equal(baseCount(50), 13);
  assert.equal(baseCount(51), 25); // over 50: 25 or 10 percent
  assert.equal(baseCount(200), 25);
  assert.equal(baseCount(400), 40);
});

test("batch of 8 audits every record", () => {
  const s = sample(batch(8));
  assert.equal(s.items.length, 8);
  assert.match(s.rule, /every record/);
});

test("batch of 30 samples 10, every third starting at the second", () => {
  assert.deepEqual(drawPositions(30, 10), [2, 5, 8, 11, 14, 17, 20, 23, 26, 29]);
  const s = sample(batch(30));
  assert.equal(s.items.length, 10);
  assert.deepEqual(s.items.map((i) => i.id).slice(0, 3), ["r002", "r005", "r008"]);
  assert.match(s.rule, /middle record of each of 10 equal slices/);
});

test("the draw spreads over the whole batch, so the end of the list is sampled", () => {
  // 47 ids and 12 picks used to stop at position 35. Now the last pick sits in the last slice.
  const p = drawPositions(47, 12);
  assert.equal(p.length, 12);
  assert.equal(new Set(p).size, 12);
  assert.ok(p.at(-1) >= 47 - Math.ceil(47 / 12), `last pick ${p.at(-1)} is too far from the end`);
  // The last record itself can be drawn: 20 records, 10 picks, last slice is positions 19 and 20.
  assert.equal(drawPositions(20, 10).at(-1), 20);
  // For many sizes: picks are strictly increasing, inside the list, and reach the last slice.
  for (let n = 11; n <= 400; n++) {
    const base = baseCount(n);
    const q = drawPositions(n, base);
    assert.equal(q.length, base, `n=${n}`);
    assert.ok(q.every((x, i) => x >= 1 && x <= n && (i === 0 || x > q[i - 1])), `n=${n}`);
    assert.ok(q[0] <= Math.ceil(n / base), `n=${n} first pick too late`);
    assert.ok(q.at(-1) > n - Math.ceil(n / base), `n=${n} last pick too early`);
  }
});

test("batch of 200 samples 25", () => {
  const s = sample(batch(200));
  assert.equal(s.items.length, 25);
  assert.equal(s.batchSize, 200);
});

test("the draw is the same on every run and does not depend on input order", () => {
  const a = sample(batch(40));
  const b = sample([...batch(40)].reverse());
  assert.deepEqual(a, b);
});

test("records above unverified, or published, are added on top of the count", () => {
  const s = sample(batch(30, (i) => (i === 1 ? { trust: { label: "checked-against-docs" } } : i === 4 ? { status: "published" } : {})));
  assert.equal(s.items.length, 12); // 10 drawn (r002, r005, ...) plus r001 and r004
  assert.equal(s.items.find((i) => i.id === "r001").reason, "higher label or published");
  assert.equal(s.items.find((i) => i.id === "r004").reason, "higher label or published");
});

test("every service in the batch gets at least one sampled record", () => {
  const records = batch(30, (i) => (i === 1 ? { services: ["entra", "intune"] } : i === 30 ? { services: ["defender"] } : {}));
  const s = sample(records);
  // r030 is not in the draw (every third from 2 ends at r029), so it is added for defender. r001 covers intune.
  assert.ok(s.items.some((i) => i.id === "r030" && /service coverage \(defender\)/.test(i.reason)));
  assert.ok(s.items.some((i) => i.id === "r001" && /service coverage \(intune\)/.test(i.reason)));
  assert.deepEqual(s.services, ["defender", "entra", "intune"]);
  assert.equal(s.items.length, 12);
});

test("a service already covered by the draw adds nothing", () => {
  const s = sample(batch(30));
  assert.equal(s.items.length, 10);
});

test("an empty batch gives an empty sample", () => {
  const s = sample([]);
  assert.equal(s.items.length, 0);
  assert.equal(s.rule, "empty batch");
});
