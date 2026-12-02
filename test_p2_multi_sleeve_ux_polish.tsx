import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { DesignStudioGoToBottomButton } from "./src/components/DesignStudioScrollFabHost";
import { selectStep1GarmentCardPreset } from "./src/utils/garmentTypeStepState";
import { resolveStep1SiblingSleeveDisplayLabel } from "./src/utils/garmentLengthVariant";
import { projectYourGarmentsConstructionDisplayLabels } from "./src/utils/yourGarmentsConstructionLabel";
import { buildAiTryOnWearerTargets } from "./src/utils/aiTryOnWearerTargets";
import { SEED_CUSTOM_DETAIL_CATALOG } from "./src/config/GarmentDetailsConfig";
import { inspectCustomDetailCatalog, normalizeCustomDetailCatalog } from "./src/utils/catalogHelpers";
import type { GarmentTypeStepSelection } from "./src/types";

const normalizedCatalog = normalizeCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG);
const catalog = inspectCustomDetailCatalog(normalizedCatalog);
const baseSelection: GarmentTypeStepSelection = {
  demographic: "male",
  garmentTypes: [],
  constructionByGarment: {},
};
const singleShirt = selectStep1GarmentCardPreset({
  currentSelection: baseSelection,
  presetId: "shirt_short_sleeve",
  normalizedCustomDetailCatalog: normalizedCatalog,
}).selection;
const bothShirts = selectStep1GarmentCardPreset({
  currentSelection: singleShirt,
  presetId: "shirt_long_sleeve",
  normalizedCustomDetailCatalog: normalizedCatalog,
}).selection;

// 1. Single garment keeps standard label (no sibling sleeve override)
assert.equal(
  resolveStep1SiblingSleeveDisplayLabel(singleShirt, "base:shirt", "shirt"),
  null,
);

// 2. Sibling sleeve presets get distinct Short Sleeve / Long Sleeve labels
assert.equal(
  resolveStep1SiblingSleeveDisplayLabel(bothShirts, "base:shirt", "shirt"),
  "Standard Shirt — Short Sleeve",
);
assert.equal(
  resolveStep1SiblingSleeveDisplayLabel(
    bothShirts,
    "base:preset:shirt_long_sleeve",
    "shirt",
  ),
  "Standard Shirt — Long Sleeve",
);

// 3. Step 3 / Step 6 projection uses sibling sleeve labels
const projected = projectYourGarmentsConstructionDisplayLabels({
  presentationOccurrences: [
    { garmentKey: "base:shirt", garmentType: "shirt", broadLabel: "Standard Shirt" },
    {
      garmentKey: "base:preset:shirt_long_sleeve",
      garmentType: "shirt",
      broadLabel: "Standard Shirt 2",
    },
  ],
  physicalOccurrences: [
    { garmentKey: "base:shirt", garmentType: "shirt", sourceRole: "main" },
    {
      garmentKey: "base:preset:shirt_long_sleeve",
      garmentType: "shirt",
      sourceRole: "main",
    },
  ],
  garmentTypeSelection: bothShirts,
  additionalGarmentConstructionState: null,
  catalogInspection: catalog,
});
assert.equal(projected["base:shirt"], "Standard Shirt — Short Sleeve");
assert.equal(
  projected["base:preset:shirt_long_sleeve"],
  "Standard Shirt — Long Sleeve",
);

// 4. Step 7 AI Try-on targets use sibling sleeve labels
const aiTargets = buildAiTryOnWearerTargets({
  occurrences: [
    {
      garmentKey: "base:shirt",
      garmentType: "shirt",
      assignment: {
        garmentKey: "base:shirt",
        sourceKind: "catalog",
        sourceKey: "style-1",
        catalogStyleId: "style-1",
      },
      assignmentImage: "https://example.com/a.jpg",
    },
    {
      garmentKey: "base:preset:shirt_long_sleeve",
      garmentType: "shirt",
      assignment: {
        garmentKey: "base:preset:shirt_long_sleeve",
        sourceKind: "catalog",
        sourceKey: "style-1",
        catalogStyleId: "style-1",
      },
      assignmentImage: "https://example.com/b.jpg",
    },
  ],
  physicalOccurrences: [
    { garmentKey: "base:shirt", garmentType: "shirt", sourceRole: "main", fabricUnits: 1 },
    {
      garmentKey: "base:preset:shirt_long_sleeve",
      garmentType: "shirt",
      sourceRole: "main",
      fabricUnits: 1,
    },
  ],
  wearerOrder: { schemaVersion: 2, wearers: [], assignmentByGarmentKey: {} },
  measurement: {
    version: 1,
    activeGarmentKey: "base:shirt",
    body: {},
    byGarmentKey: {},
    route: "low_risk",
    onsiteBookingAcknowledged: false,
  } as never,
  customDetailsReady: true,
  designSourceReady: true,
  garmentTypeSelection: bothShirts,
  fabricAllocations: [],
  fabrics: [],
});
assert.equal(aiTargets.length, 1);
assert.deepEqual(
  aiTargets[0]?.previewableGarments.map((g) => g.label),
  ["Standard Shirt — Short Sleeve", "Standard Shirt — Long Sleeve"],
);

// 5. Mobile Scroll FAB clears bottom-20 hand guide pill
const fabHtml = renderToStaticMarkup(
  <DesignStudioGoToBottomButton onClick={() => undefined} stageLabel="Garment Type" />,
);
assert.match(
  fabHtml,
  /bottom-\[calc\(8\.5rem\+env\(safe-area-inset-bottom,0px\)\)\]/,
);

// 6. Google Fonts URL in src/index.css uses valid CSS2 wght@ syntax
const indexCss = fs.readFileSync(path.join(process.cwd(), "src/index.css"), "utf8");
assert.ok(indexCss.includes("Playfair+Display:ital,wght@0,400"));
assert.ok(!indexCss.includes("Playfair+Display:ital,wght="));

// 7. Step 6 MeasurementStep overrides occurrenceLabels with garmentLabels
const measurementStepSrc = fs.readFileSync(
  path.join(process.cwd(), "src/components/DormantFutureMeasurementStep.tsx"),
  "utf8",
);
assert.ok(measurementStepSrc.includes("baseOccurrenceLabels = projectOccurrenceDisplayLabels(physicalGarments)"));
assert.ok(measurementStepSrc.includes("const customLabel = garmentLabels[key]"));

// 8. Step 8/10 Summary uses resolveStep1SiblingSleeveDisplayLabel
const summarySrc = fs.readFileSync(
  path.join(process.cwd(), "src/utils/designStudioFutureSummary.ts"),
  "utf8",
);
assert.ok(summarySrc.includes("resolveStep1SiblingSleeveDisplayLabel("));

// 9. Step 10 in-place garment removal refreshes futurePaymentReviewHandoff
const studioViewSrc = fs.readFileSync(
  path.join(process.cwd(), "src/components/DesignStudioView.tsx"),
  "utf8",
);
assert.ok(studioViewSrc.includes("setFuturePaymentReviewRemovalRefreshNonce"));
assert.ok(studioViewSrc.includes("if (futurePaymentReviewRemovalRefreshNonce === 0) return;"));

// 10. Guided modals anchor hand guide above target (top-center) to avoid covering buttons below
const handGuideSrc = fs.readFileSync(
  path.join(process.cwd(), "src/components/DesignStudioHandGuide.tsx"),
  "utf8",
);
assert.ok(handGuideSrc.includes("resolved.modalActive;"));

console.log("test_p2_multi_sleeve_ux_polish.tsx passed");
