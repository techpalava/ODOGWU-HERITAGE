import assert from "node:assert/strict";
import { sortAdminDesignStyles } from "./src/utils/designStyleAdminSort";

const s = (id: string, displayOrder: number, name = id) => ({
  id,
  name,
  designStyleAuthority: { displayOrder },
});
const ids = (list: { id: string }[]) => list.map((x) => x.id);

const input = [
  s("ODGH-069", 1),
  s("legacy-b", 2),
  s("ODGH-071", 3),
  s("ODG-005", 4),
  s("ODGH-070", 5),
  s("legacy-a", 0),
];
const snapshot = JSON.stringify(input);

assert.deepEqual(ids(sortAdminDesignStyles(input, "newest")), [
  "ODGH-071",
  "ODGH-070",
  "ODGH-069",
  "ODG-005",
  "legacy-a",
  "legacy-b",
]);
assert.deepEqual(ids(sortAdminDesignStyles(input, "oldest")), [
  "ODG-005",
  "ODGH-069",
  "ODGH-070",
  "ODGH-071",
  "legacy-a",
  "legacy-b",
]);
assert.deepEqual(ids(sortAdminDesignStyles(input, "display_order")), [
  "legacy-a",
  "ODGH-069",
  "legacy-b",
  "ODGH-071",
  "ODG-005",
  "ODGH-070",
]);
// Numeric, not lexicographic: ODGH-1000 > ODGH-999.
assert.deepEqual(
  ids(sortAdminDesignStyles([s("ODGH-999", 1), s("ODGH-1000", 2)], "newest")),
  ["ODGH-1000", "ODGH-999"],
);
assert.equal(JSON.stringify(input), snapshot, "sorting must not mutate its input");

console.log("PASS: admin Design Style sort modes (newest / oldest / display order)");