import { FABRIC_GARMENT_CAPACITY_UNITS, STYLE_BASE_GARMENT_TYPES } from "./src/config/StyleFabricCapacityConfig";
import { SUIT_STEP1_BUNDLES, getSuitBundleFabricUnits, isSuitGarmentType } from "./src/utils/suitCategoryConfig";
import { resolveGarmentConstructionPricing } from "./src/utils/garmentConstructionPricing";
import { CUSTOMER_SELECTABLE_GARMENT_TYPES, STEP_1_SELECTABLE_GARMENT_TYPES } from "./src/utils/garmentConstructionPricing";

// 1. FABRIC_GARMENT_CAPACITY_UNITS unit math
console.assert(FABRIC_GARMENT_CAPACITY_UNITS["suit_jacket"] === 2, "suit_jacket should have 2 units");
console.assert(FABRIC_GARMENT_CAPACITY_UNITS["waistcoat"] === 1, "waistcoat should have 1 unit");

// 2. SUIT_STEP1_BUNDLES unit math
const standalone = SUIT_STEP1_BUNDLES.find((b) => b.id === "suit_jacket_standalone");
console.assert(standalone !== undefined, "standalone bundle should exist");
console.assert(standalone?.fabricUnits === 2, "Standalone suit jacket = 2 units / 1 fabric");

const twoPiece = SUIT_STEP1_BUNDLES.find((b) => b.id === "suit_two_piece");
console.assert(twoPiece?.fabricUnits === 3, "2-Piece suit = 3 units / 1.5 fabrics");

const threePiece = SUIT_STEP1_BUNDLES.find((b) => b.id === "suit_three_piece");
console.assert(threePiece?.fabricUnits === 4, "3-Piece suit = 4 units / 2 fabrics");

const skirtSuit = SUIT_STEP1_BUNDLES.find((b) => b.id === "suit_womens_skirt_set");
console.assert(skirtSuit?.fabricUnits === 3, "Women's Skirt Suit = 3 units / 1.5 fabrics");

// 3. Fail-closed pricing & customer gate
console.assert(
  CUSTOMER_SELECTABLE_GARMENT_TYPES.includes("suit_jacket") === false,
  "suit_jacket should be excluded from CUSTOMER_SELECTABLE_GARMENT_TYPES"
);
console.assert(
  CUSTOMER_SELECTABLE_GARMENT_TYPES.includes("waistcoat") === false,
  "waistcoat should be excluded from CUSTOMER_SELECTABLE_GARMENT_TYPES"
);
console.assert(
  STEP_1_SELECTABLE_GARMENT_TYPES.includes("suit_jacket") === false,
  "suit_jacket should be excluded from STEP_1_SELECTABLE_GARMENT_TYPES"
);
console.assert(
  STEP_1_SELECTABLE_GARMENT_TYPES.includes("waistcoat") === false,
  "waistcoat should be excluded from STEP_1_SELECTABLE_GARMENT_TYPES"
);

// resolveGarmentConstructionPricing fail-closed
const jacketPricing = resolveGarmentConstructionPricing("suit_jacket", []);
console.assert(
  jacketPricing.status === "unresolved",
  "resolveGarmentConstructionPricing('suit_jacket') should fail closed"
);
console.assert(
  jacketPricing.reason === "missing_construction_configuration",
  "resolveGarmentConstructionPricing('suit_jacket') reason should be missing_construction_configuration"
);

const waistcoatPricing = resolveGarmentConstructionPricing("waistcoat", []);
console.assert(
  waistcoatPricing.status === "unresolved",
  "resolveGarmentConstructionPricing('waistcoat') should fail closed"
);
console.assert(
  waistcoatPricing.reason === "missing_construction_configuration",
  "resolveGarmentConstructionPricing('waistcoat') reason should be missing_construction_configuration"
);

// 4. isSuitGarmentType
console.assert(isSuitGarmentType("suit_jacket") === true, "suit_jacket should be recognized as suit garment type");
console.assert(isSuitGarmentType("waistcoat") === true, "waistcoat should be recognized as suit garment type");
console.assert(isSuitGarmentType("shirt") === false, "shirt should not be a suit garment type");

// 5. SUIT_GARMENT_TYPES
console.assert(
  SUIT_GARMENT_TYPES.includes("suit_jacket"),
  "SUIT_GARMENT_TYPES should include suit_jacket"
);
console.assert(
  SUIT_GARMENT_TYPES.includes("waistcoat"),
  "SUIT_GARMENT_TYPES should include waistcoat"
);

console.log("All test_suit_category_phase1.ts assertions passed!");
