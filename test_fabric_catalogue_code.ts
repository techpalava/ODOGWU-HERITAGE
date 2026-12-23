import assert from "node:assert/strict";
import {
  compareFabricCodesForAdmin,
  executeFabricCodeTransaction,
  findMissingOdgFabricCodes,
  getNextSequentialOdgFabricCode,
  normalizeFabricCode,
  parseOdgFabricCodeNumber,
  suggestInitialFabricCode,
  validateFabricCode,
} from "./src/utils/fabricCatalogueCode";

// 1. Normalization & parsing
assert.equal(normalizeFabricCode("  odg-004 "), "ODG-004");
assert.equal(normalizeFabricCode("ank_01a"), "ANK_01A");
assert.equal(parseOdgFabricCodeNumber("ODG-004"), 4);
assert.equal(parseOdgFabricCodeNumber("odg-1000"), 1000);
assert.equal(parseOdgFabricCodeNumber("ODG-007A"), null);
assert.equal(parseOdgFabricCodeNumber("ANK-01"), null);

// 2. Format & duplicate validation
const existing = [
  { id: "ODG-001", code: "ODG-001" },
  { id: "ODG-003", code: "ODG-003" },
  { id: "ODG-007A", code: "ODG-007A" },
];

assert.deepEqual(validateFabricCode("odg-002", existing), {
  valid: true,
  normalized: "ODG-002",
  error: null,
});
assert.deepEqual(validateFabricCode("ank-01.v2_a", existing), {
  valid: true,
  normalized: "ANK-01.V2_A",
  error: null,
});

for (const bad of [
  "",
  "   ",
  "Generating...",
  ".",
  "..",
  "__reserved__",
  "ODG/004",
  "ODG 004",
  "-ODG-004",
  "A".repeat(41),
]) {
  const res = validateFabricCode(bad, existing);
  assert.equal(res.valid, false, `Expected "${bad}" to be invalid`);
  assert.ok(res.error);
}

// Case-insensitive duplicate rejection
const dupCreate = validateFabricCode("odg-003", existing);
assert.equal(dupCreate.valid, false);
assert.match(dupCreate.error || "", /already exists/);

// Same doc edit keeps its own code valid
const editOwn = validateFabricCode("odg-003", existing, {
  excludeDocId: "ODG-003",
});
assert.deepEqual(editOwn, {
  valid: true,
  normalized: "ODG-003",
  error: null,
});

// Renaming onto another existing doc is rejected
const editCollide = validateFabricCode("odg-001", existing, {
  excludeDocId: "ODG-003",
});
assert.equal(editCollide.valid, false);

// 3. Gap detection & default suggestion
const gapped = [
  { code: "ODG-001" },
  { code: "ODG-002" },
  { code: "ODG-005" },
  { code: "ANK-01" },
];
assert.deepEqual(findMissingOdgFabricCodes(gapped), ["ODG-003", "ODG-004"]);
assert.equal(getNextSequentialOdgFabricCode(gapped), "ODG-006");
assert.deepEqual(suggestInitialFabricCode(gapped), {
  suggestedCode: "ODG-003",
  missingGapCodes: ["ODG-003", "ODG-004"],
  nextSequentialCode: "ODG-006",
});

// Sequence higher than max existing (e.g. ODG-006 was deleted)
assert.deepEqual(suggestInitialFabricCode(gapped, 6), {
  suggestedCode: "ODG-003",
  missingGapCodes: ["ODG-003", "ODG-004", "ODG-006"],
  nextSequentialCode: "ODG-007",
});

// No gaps -> defaults to next sequential
const contiguous = [{ code: "ODG-001" }, { code: "ODG-002" }, { code: "ODG-003" }];
assert.deepEqual(suggestInitialFabricCode(contiguous, 3), {
  suggestedCode: "ODG-004",
  missingGapCodes: [],
  nextSequentialCode: "ODG-004",
});

// 4-digit codes
assert.deepEqual(
  suggestInitialFabricCode([{ code: "ODG-999" }, { code: "ODG-1001" }]),
  {
    suggestedCode: "ODG-001",
    missingGapCodes: [
      ...Array.from({ length: 998 }, (_, i) => `ODG-${String(i + 1).padStart(3, "0")}`),
      "ODG-1000",
    ],
    nextSequentialCode: "ODG-1002",
  },
);

// 4. Natural admin table sorting
const unsorted = [
  { code: "ODG-1000" },
  { code: "ANK-01" },
  { code: "ODG-010" },
  { code: "ODG-004" },
  { code: "ODG-007A" },
  { code: "ODG-001" },
];
assert.deepEqual(
  [...unsorted].sort(compareFabricCodesForAdmin).map((f) => f.code),
  ["ODG-001", "ODG-004", "ODG-010", "ODG-1000", "ANK-01", "ODG-007A"],
);

// 5. Atomic create/rename transaction helper
{
  const docs = new Map<string, Record<string, unknown>>([
    ["ODG-001", { id: "ODG-001", code: "ODG-001", image: "https://firebasestorage.googleapis.com/a.jpg" }],
    ["ODG-007", { id: "ODG-007", code: "ODG-007", image: "https://firebasestorage.googleapis.com/b.jpg" }],
  ]);
  let seqCurrent = 7;

  const makeOps = () => ({
    getFabricExists: async (docId: string) => docs.has(docId),
    getSequenceCurrent: async () => seqCurrent,
    setFabric: (docId: string, data: Record<string, unknown>) => {
      docs.set(docId, data);
    },
    deleteFabric: (docId: string) => {
      docs.delete(docId);
    },
    setSequenceCurrent: (nextCurrent: number) => {
      seqCurrent = nextCurrent;
    },
  });

  // Create in gap ODG-004 -> does not lower seqCurrent
  await executeFabricCodeTransaction(makeOps(), {
    isNewRecord: true,
    previousDocId: "",
    targetCode: "ODG-004",
    sanitizedFabric: { id: "ODG-004", code: "ODG-004", name: "Gap Fill" },
  });
  assert.equal(docs.has("ODG-004"), true);
  assert.equal(seqCurrent, 7);

  // Create higher ODG-012 -> bumps seqCurrent to 12
  await executeFabricCodeTransaction(makeOps(), {
    isNewRecord: true,
    previousDocId: "",
    targetCode: "ODG-012",
    sanitizedFabric: { id: "ODG-012", code: "ODG-012", name: "Higher" },
  });
  assert.equal(docs.has("ODG-012"), true);
  assert.equal(seqCurrent, 12);

  // Create duplicate throws
  await assert.rejects(
    executeFabricCodeTransaction(makeOps(), {
      isNewRecord: true,
      previousDocId: "",
      targetCode: "ODG-004",
      sanitizedFabric: { id: "ODG-004", code: "ODG-004" },
    }),
    /already exists/,
  );

  // Rename ODG-007 -> ODG-002 moves doc, deletes old, preserves image URL, keeps seqCurrent=12
  const prevImg = docs.get("ODG-007")?.image;
  await executeFabricCodeTransaction(makeOps(), {
    isNewRecord: false,
    previousDocId: "ODG-007",
    targetCode: "ODG-002",
    sanitizedFabric: { id: "ODG-002", code: "ODG-002", image: prevImg },
  });
  assert.equal(docs.has("ODG-007"), false);
  assert.equal(docs.get("ODG-002")?.image, prevImg);
  assert.equal(seqCurrent, 12);

  // Rename onto existing code throws without deleting source
  await assert.rejects(
    executeFabricCodeTransaction(makeOps(), {
      isNewRecord: false,
      previousDocId: "ODG-002",
      targetCode: "ODG-001",
      sanitizedFabric: { id: "ODG-001", code: "ODG-001" },
    }),
    /already exists/,
  );
  assert.equal(docs.has("ODG-002"), true);

  // Rename missing source throws
  await assert.rejects(
    executeFabricCodeTransaction(makeOps(), {
      isNewRecord: false,
      previousDocId: "ODG-999",
      targetCode: "ODG-003",
      sanitizedFabric: { id: "ODG-003", code: "ODG-003" },
    }),
    /no longer exists/,
  );
}

console.log("PASS: fabric catalogue code utility & transaction tests");
