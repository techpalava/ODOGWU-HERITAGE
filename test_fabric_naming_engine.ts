import assert from "node:assert/strict";
import {
  getClosestColorName,
  getEditorialColorWord,
} from "./src/utils/colorMatcher";
import {
  extractFabricPaletteFromPixels,
  generateFabricNameSuggestionsFromTraits,
} from "./src/lib/fabricNamingEngine";

// 1. Perceptual color classification (specifically regression-testing #4f5b52 grey/slate)
assert.equal(getClosestColorName("#4f5b52"), "Charcoal");
assert.notEqual(getClosestColorName("#4f5b52"), "Emerald Green");
assert.equal(getClosestColorName("#808080"), "Grey");
assert.equal(getClosestColorName("#14244b"), "Navy");
assert.equal(getClosestColorName("#15803d"), "Emerald Green");
assert.equal(getClosestColorName("#c48a2b"), "Ochre");
assert.equal(getClosestColorName("#e17515"), "Orange");
assert.equal(getClosestColorName("#7f1d2c"), "Burgundy");
assert.equal(getClosestColorName("#faf6ee"), "Ivory");
assert.equal(getClosestColorName("#0e0e0e"), "Black");

assert.equal(getEditorialColorWord("Emerald Green"), "Emerald");
assert.equal(getEditorialColorWord("Navy"), "Midnight");
assert.equal(getEditorialColorWord("Grey"), "Slate");

// 2. Center-weighted palette extraction: fabric on beige/grey tiled floor
// Outer 25% border is beige tiles (#c8bfb0); inner swatch is Navy (#14244b) + Ochre (#c48a2b) stripes.
{
  const width = 40;
  const height = 40;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const onFabric = x >= 10 && x < 30 && y >= 8 && y < 32;
      if (!onFabric) {
        // Beige/grey tiled floor around edges
        rgba[idx] = 200;
        rgba[idx + 1] = 191;
        rgba[idx + 2] = 176;
        rgba[idx + 3] = 255;
      } else if (x % 3 !== 0) {
        // Primary deep navy fabric body (2/3 of swatch)
        rgba[idx] = 20;
        rgba[idx + 1] = 36;
        rgba[idx + 2] = 75;
        rgba[idx + 3] = 255;
      } else {
        // Secondary ochre stripes (1/3 of swatch)
        rgba[idx] = 196;
        rgba[idx + 1] = 138;
        rgba[idx + 2] = 43;
        rgba[idx + 3] = 255;
      }
    }
  }

  const palette = extractFabricPaletteFromPixels(rgba, width, height);
  assert.equal(
    palette.primaryColor,
    "Navy",
    `Expected Navy primary on tiled floor photo, got ${palette.primaryColor} (${palette.primaryHex})`,
  );
  assert.equal(
    palette.secondaryColor,
    "Ochre",
    `Expected Ochre secondary accent, got ${palette.secondaryColor} (${palette.secondaryHex})`,
  );
}

// 3. Monochrome ivory/cream fabric still detects Ivory/Cream cleanly (no false vibrant color)
{
  const width = 20;
  const height = 20;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    rgba[i * 4] = 245;
    rgba[i * 4 + 1] = 238;
    rgba[i * 4 + 2] = 224;
    rgba[i * 4 + 3] = 255;
  }
  const palette = extractFabricPaletteFromPixels(rgba, width, height);
  assert.ok(
    palette.primaryColor === "Cream" || palette.primaryColor === "Ivory",
    `Expected Cream/Ivory for monochrome cloth, got ${palette.primaryColor}`,
  );
  assert.equal(palette.secondaryColor, null);
}

// 4. Suggestion variety, category awareness, and zero catalogue/history duplicates
{
  const batch1 = generateFabricNameSuggestionsFromTraits({
    primaryColor: "Navy",
    secondaryColor: "Ochre",
    category: "Hollandis Ankara",
    existingFabricNames: ["Midnight & Ochre Wax", "Zaria Midnight Print"],
    previousSuggestions: [],
    seed: 101,
    count: 4,
  });

  assert.equal(batch1.length, 4);
  assert.deepEqual(
    batch1.map((b) => b.style),
    ["Descriptive", "Heritage", "Editorial", "Modern"],
  );

  // None of the suggestions may collide with existingFabricNames
  for (const item of batch1) {
    assert.notEqual(item.name.toLowerCase(), "midnight & ochre wax");
    assert.notEqual(item.name.toLowerCase(), "zaria midnight print");
    assert.equal(
      /\bkaftan\b/i.test(item.name),
      false,
      "Must never emit forbidden wording.",
    );
  }

  // Distinct first words and distinct last words across the batch (no 3x "Emerald ...")
  const firstWords = new Set(
    batch1.map((item) => item.name.split(/\s+/)[0].toLowerCase()),
  );
  const lastWords = new Set(
    batch1.map((item) => {
      const parts = item.name.split(/\s+/);
      return parts[parts.length - 1].toLowerCase();
    }),
  );
  assert.equal(firstWords.size, 4, "Every suggestion in a batch should have a distinct opening word.");
  assert.equal(lastWords.size, 4, "Every suggestion in a batch should have a distinct closing motif.");

  // Regeneration passing previousSuggestions produces 4 brand-new names
  const batch2 = generateFabricNameSuggestionsFromTraits({
    primaryColor: "Navy",
    secondaryColor: "Ochre",
    category: "Hollandis Ankara",
    existingFabricNames: ["Midnight & Ochre Wax", "Zaria Midnight Print"],
    previousSuggestions: batch1.map((b) => b.name),
    seed: 202,
    count: 4,
  });
  assert.equal(batch2.length, 4);
  const batch1Set = new Set(batch1.map((b) => b.name.toLowerCase()));
  for (const item of batch2) {
    assert.equal(
      batch1Set.has(item.name.toLowerCase()),
      false,
      `Regenerated batch repeated "${item.name}"`,
    );
  }
}

// 5. Category-aware vocabulary (Aso-Oke vs Adire vs Lace)
{
  const asoOke = generateFabricNameSuggestionsFromTraits({
    primaryColor: "Burgundy",
    secondaryColor: "Gold",
    category: "Aso-Oke",
    seed: 77,
    count: 4,
  });
  const lace = generateFabricNameSuggestionsFromTraits({
    primaryColor: "Ivory",
    secondaryColor: null,
    category: "Lace",
    seed: 77,
    count: 4,
  });
  assert.match(
    asoOke.map((s) => s.name).join(" | "),
    /\b(Loom|Weave|Brocade|Stripe|Drape|Band|Thread)\b/,
  );
  assert.match(
    lace.map((s) => s.name).join(" | "),
    /\b(Filigree|Voile|Bloom|Guipure|Lacework|Grace|Petal)\b/,
  );
}

console.log("PASS: fabric naming engine & color matcher tests");
