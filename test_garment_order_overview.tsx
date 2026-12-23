import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { act, create } from "react-test-renderer";
import type { Fabric } from "./src/types";
import { createFutureOrderV2Fixture } from "./testing/futureOrderV2Fixture";
import { createPersistedFutureOrderV2 } from "./src/utils/futureOrderV2PersistenceContract";
import {
  buildGarmentOrderOverviewFromStudioSummary,
  buildGarmentOrderOverviewFromV2Order,
  DRAFT_OVERVIEW_BANNER_LABEL,
  resolveGarmentSleeveLabel,
  TAILOR_DECLINED_DO_NOT_SEW_LABEL,
} from "./src/utils/garmentOrderOverview";
import {
  GarmentOrderOverviewDialog,
  GarmentOrderOverviewSheet,
} from "./src/components/GarmentOrderOverviewSheet";
import { CustomerFutureOrderV2Details } from "./src/components/CustomerFutureOrderV2Details";
import { DormantFutureSummaryStep } from "./src/components/DormantFutureSummaryStep";
import { SAMPLE_CLOTH_STAFF_METHOD_NOTE } from "./src/utils/tailoringMeasurementProjection";
import { MEASUREMENT_ONSITE_STAFF_METHOD_NOTE } from "./src/utils/measurementBlueprint";
import type { FutureOrderV2PersonalizedPriceRecord } from "./src/utils/futureOrderV2PersonalizedPrice";
import type { FutureDesignStudioSummary } from "./src/utils/designStudioFutureSummary";
import { UploadedDesignPreviewContext } from "./src/components/orderPictures/useUploadedDesignPreview";
import { createUploadedDesignPreviewLoader } from "./src/services/uploadedDesignPreviewLoader";

const OWNER_UID = "overview-test-owner";

const testFabrics: Fabric[] = [
  {
    id: "fab-indigo",
    code: "ODG-101",
    name: "Indigo Royal Ankara",
    description: "",
    color: "Blue",
    colorHex: "#102840",
    priceMultiplier: 1,
    stockStatus: "IN_STOCK",
    image: "https://img.example.test/indigo.jpg",
  },
  {
    id: "fab-gold",
    code: "ODG-202",
    name: "Gold Aso Oke",
    description: "",
    color: "Gold",
    colorHex: "#C5A85C",
    priceMultiplier: 1,
    stockStatus: "IN_STOCK",
    image: "https://img.example.test/gold.jpg",
  },
];

const makePersistedV2Order = (
  orderId: string,
  mutateCandidate?: (candidate: any) => void,
) => {
  const master = structuredClone(createFutureOrderV2Fixture(orderId)) as any;
  const candidate = master.cartItem.candidate;
  candidate.fabricAllocations = [
    {
      allocationId: "alloc-1",
      fabricId: "fab-indigo",
      fabricCode: "ODG-101",
      fabricName: "Indigo Royal Ankara",
      availability: "available",
      capacityUnits: 2,
      materialPriceCents: null,
      pricingTreatment: "included_in_garment_construction",
      garmentAssignments: [
        { garmentKey: "base:shirt", code: "ODG-101", garmentType: "shirt", fabricUnits: 1 },
        { garmentKey: "additional:shirt:1", code: "ODG-101", garmentType: "shirt", fabricUnits: 1 },
      ],
    },
    {
      allocationId: "alloc-2",
      fabricId: "fab-gold",
      fabricCode: "ODG-202",
      fabricName: "Gold Aso Oke",
      availability: "available",
      capacityUnits: 1,
      materialPriceCents: null,
      pricingTreatment: "included_in_garment_construction",
      garmentAssignments: [
        { garmentKey: "additional:shirt:2", code: "ODG-202", garmentType: "shirt", fabricUnits: 1 },
      ],
    },
  ];
  mutateCandidate?.(candidate);
  const persisted = createPersistedFutureOrderV2({
    masterOrder: master,
    owner: { uid: OWNER_UID, isAnonymous: false },
    customerOwnerUid: OWNER_UID,
    persistedAt: "2026-10-15T10:00:00.000Z",
  });
  if (persisted.status !== "valid") {
    throw new Error(`Expected valid persisted order for ${orderId}`);
  }
  return persisted.value;
};

// 1. Multi-wearer order: wearer names, grouping, shared + garment measurements (Customer vs Tailor).
{
  const multiWearerOrder = makePersistedV2Order("order-multi-wearer", (candidate) => {
    candidate.measurements = {
      schemaVersion: 2,
      wearers: [
        {
          wearerId: "wearer-amaka",
          displayName: "Amaka",
          fitContext: "female",
          presentationOrder: 0,
          measurement: {
            schemaVersion: 1,
            route: "low_risk",
            unit: "inch",
            entered: {
              shared: {
                total_height: { valueCm: 168, provenance: "customer_entered" },
                chest: { valueCm: 96.5, provenance: "customer_entered" },
              },
              byGarmentKey: {
                "base:shirt": {
                  sleeve_length: { valueCm: 61, provenance: "customer_entered" },
                },
              },
            },
            derived: { shared: {}, byGarmentKey: {} },
            blueprintVersion: "measurement-blueprint-v1",
            formulaVersion: "low-risk-formula-v1",
            inputFingerprint: "fp-amaka",
            calculationStatus: "complete",
            diagnostics: [],
            invalidInputKeys: [],
          },
        },
        {
          wearerId: "wearer-chidi",
          displayName: "Chidi",
          fitContext: "male",
          presentationOrder: 1,
          measurement: {
            schemaVersion: 1,
            route: "critical_risk",
            unit: "cm",
            entered: {
              shared: {
                total_height: { valueCm: 182, provenance: "customer_entered" },
              },
              byGarmentKey: {},
            },
            derived: {
              shared: {},
              byGarmentKey: {
                "additional:shirt:1": {
                  sleeve_length: {
                    valueCm: 64.2,
                    provenance: "calculated_average_factor",
                    calculation: { profileId: "shirt_male", averageFactor: 0.35 },
                  },
                },
                "additional:shirt:2": {
                  sleeve_length: {
                    valueCm: 64.2,
                    provenance: "calculated_average_factor",
                    calculation: { profileId: "shirt_male", averageFactor: 0.35 },
                  },
                },
              },
            },
            blueprintVersion: "measurement-blueprint-v1",
            formulaVersion: "low-risk-formula-v1",
            inputFingerprint: "fp-chidi",
            calculationStatus: "complete",
            diagnostics: [],
            invalidInputKeys: [],
          },
        },
      ],
      assignmentByGarmentKey: {
        "base:shirt": "wearer-amaka",
        "additional:shirt:1": "wearer-chidi",
        "additional:shirt:2": "wearer-chidi",
      },
    };
  });

  const customerModel = buildGarmentOrderOverviewFromV2Order({
    order: multiWearerOrder,
    audience: "customer",
    fabrics: testFabrics,
  });
  assert.equal(customerModel.isMultiWearer, true);
  assert.equal(customerModel.wearerGroups?.length, 2);
  assert.equal(customerModel.wearerGroups?.[0]?.label, "Amaka");
  assert.equal(customerModel.wearerGroups?.[0]?.garments.length, 1);
  assert.equal(customerModel.wearerGroups?.[1]?.label, "Chidi");
  assert.equal(customerModel.wearerGroups?.[1]?.garments.length, 2);
  assert.equal(customerModel.garments[0]?.wearerName, "Amaka");
  assert.equal(customerModel.garments[1]?.wearerName, "Chidi");
  assert.ok(
    customerModel.garments[0]?.measurements.sharedMeasurements.some(
      (entry) => entry.measurementId === "chest" && entry.displayText.includes("in"),
    ),
    "customer view keeps dual/preferred inch formatting",
  );
  assert.ok(
    customerModel.garments[0]?.measurements.garmentMeasurements.some(
      (entry) => entry.measurementId === "sleeve_length",
    ),
    "garment-specific measurements stay attached to the garment",
  );

  const tailorModel = buildGarmentOrderOverviewFromV2Order({
    order: multiWearerOrder,
    audience: "tailor",
    fabrics: testFabrics,
  });
  assert.equal(tailorModel.isMultiWearer, true);
  assert.ok(
    tailorModel.garments[1]?.measurements.garmentMeasurements.some(
      (entry) =>
        entry.measurementId === "sleeve_length" &&
        entry.displayText.includes("64.2 cm (estimated from height)") &&
        entry.estimated === true,
    ),
    "tailor view flags height-only estimates as (estimated from height)",
  );

  const customerHtml = renderToStaticMarkup(
    <CustomerFutureOrderV2Details
      order={multiWearerOrder}
      payment={undefined}
      fabrics={testFabrics}
      onClose={() => undefined}
    />,
  );
  assert.ok(customerHtml.includes('data-garment-overview-wearer="Amaka"'));
  assert.ok(customerHtml.includes('data-garment-overview-wearer="Chidi"'));
  assert.ok(customerHtml.includes('data-garment-overview-wearer-group="wearer:wearer-amaka"'));
  assert.ok(customerHtml.includes('data-garment-overview-wearer-group="wearer:wearer-chidi"'));
}

// 2. Solo unnamed order: wearerName is null (never prints "Person 1"), wearerGroups is null.
{
  const soloUnnamedOrder = makePersistedV2Order("order-solo-unnamed", (candidate) => {
    candidate.measurements = {
      schemaVersion: 2,
      wearers: [
        {
          wearerId: "wearer-1",
          displayName: "You",
          fitContext: "male",
          presentationOrder: 0,
          measurement: structuredClone(candidate.measurements),
        },
      ],
      assignmentByGarmentKey: {
        "base:shirt": "wearer-1",
        "additional:shirt:1": "wearer-1",
        "additional:shirt:2": "wearer-1",
      },
    };
  });
  const soloModel = buildGarmentOrderOverviewFromV2Order({
    order: soloUnnamedOrder,
    audience: "customer",
    fabrics: testFabrics,
  });
  assert.equal(soloModel.isMultiWearer, false);
  assert.equal(soloModel.wearerGroups, null);
  assert.ok(soloModel.garments.every((g) => g.wearerName === null));
  const soloHtml = renderToStaticMarkup(<GarmentOrderOverviewSheet model={soloModel} />);
  assert.equal(soloHtml.includes("Person 1"), false, "never prints generic Person 1 on unnamed solo order");
  assert.equal(soloHtml.includes("data-garment-overview-wearer="), false);
}

// 3. Sleeve resolution & deduplication across Step 1 presets, construction, and Step 4 custom details.
{
  assert.equal(
    resolveGarmentSleeveLabel({
      garmentKey: "base:preset:shirt_long_sleeve",
      garmentLabel: "Standard Shirt — Long Sleeve",
      construction: [
        {
          selectionGroup: "shirt_construction",
          optionId: "shirt_std_midlong",
          label: "Standard Length Shirt, Long Sleeve",
        },
      ],
      customDetails: [
        {
          selectionGroup: "shirt_construction",
          selectionGroupTitle: "Shirt Length and Sleeve Length",
          optionId: "shirt_std_midlong",
          optionLabel: "Standard Length Shirt, Long Sleeve",
        },
      ],
    }),
    "Long Sleeve",
  );
  assert.equal(
    resolveGarmentSleeveLabel({
      garmentKey: "base:dress",
      garmentLabel: "Standard Dress",
      construction: [
        {
          selectionGroup: "dress_construction",
          optionId: "dress_std_midlong",
          label: "Standard Length, Mid-to-Long Sleeve",
        },
      ],
      customDetails: [],
    }),
    "Long Sleeve",
  );
  assert.equal(
    resolveGarmentSleeveLabel({
      garmentKey: "base:preset:dress_sleeveless",
      garmentLabel: "Standard Dress — Sleeveless",
      construction: [],
      customDetails: [],
    }),
    "Sleeveless",
  );
  assert.equal(
    resolveGarmentSleeveLabel({
      garmentKey: "base:trouser",
      garmentLabel: "Trouser",
      construction: [
        {
          selectionGroup: "trouser_fastening",
          optionId: "trouser_rope",
          label: "With Rope",
        },
      ],
      customDetails: [],
    }),
    null,
  );

  // Full V2 order sleeve deduplication + Kaftan -> Long Shirt + Monogram placement + Declined DO NOT SEW.
  const specOrder = makePersistedV2Order("order-spec-dedupe", (candidate) => {
    candidate.garments[0].label = "Kaftan — Long Sleeve";
    candidate.garments[0].garmentType = "kaftan";
    candidate.garments[0].construction = [
      {
        componentKey: "kaftan:shirt_construction:shirt_long_midlong",
        selectionGroup: "shirt_construction",
        optionId: "shirt_long_midlong",
        label: "Long Length Shirt, Long Sleeve",
        priceCents: 7500,
      },
    ];
    candidate.occurrenceStyleSnapshots[0].catalogue.name = "Royal Kaftan Classic";
    candidate.customDetails = [
      {
        occurrenceKey: "base:shirt:shirt_construction:shirt_long_midlong",
        garmentKey: "base:shirt",
        garmentLabel: "Kaftan",
        selectionGroup: "shirt_construction",
        selectionGroupTitle: "Shirt Length and Sleeve Length",
        optionId: "shirt_long_midlong",
        optionLabel: "Long Length Shirt, Long Sleeve",
        priceStatus: "exact",
        priceCents: 0,
        personalizedText: null,
        snapshot: null,
      },
      {
        occurrenceKey: "base:shirt:neck_design:neck_vert_round",
        garmentKey: "base:shirt",
        garmentLabel: "Kaftan",
        selectionGroup: "neck_design",
        selectionGroupTitle: "Neck Design",
        optionId: "neck_vert_round",
        optionLabel: "Vertical Collar — Round",
        priceStatus: "exact",
        priceCents: 0,
        personalizedText: null,
        snapshot: null,
      },
      {
        occurrenceKey: "base:shirt:shirt_additional:Name Monogram",
        garmentKey: "base:shirt",
        garmentLabel: "Kaftan",
        selectionGroup: "shirt_additional",
        selectionGroupTitle: "Shirt Additions",
        optionId: "Name Monogram",
        optionLabel: "Name Monogram",
        priceStatus: "exact",
        priceCents: 1500,
        personalizedText: "ODOGWU",
        monogramPlacementLabel: "Left Chest",
        snapshot: null,
      },
      {
        occurrenceKey: "additional:shirt:1:personalized_additional:custom_embroidery",
        garmentKey: "additional:shirt:1",
        garmentLabel: "Shirt 2",
        selectionGroup: "personalized_additional",
        selectionGroupTitle: "Personalized Requirement",
        optionId: "custom_embroidery",
        optionLabel: "Custom Embroidery",
        priceStatus: "evaluation_required",
        priceCents: null,
        personalizedText: "Add gold kaftan crest embroidery on cuffs",
        snapshot: null,
      },
    ];
  });

  const declinedPriceRecord: FutureOrderV2PersonalizedPriceRecord = {
    schemaVersion: 1,
    orderId: "order-spec-dedupe",
    ownerUid: OWNER_UID,
    lines: [
      {
        occurrenceKey: "additional:shirt:1:personalized_additional:custom_embroidery",
        garmentKey: "additional:shirt:1",
        optionId: "custom_embroidery",
        requirementText: "Add gold kaftan crest embroidery on cuffs",
        pricingEvaluationRequired: false,
        status: "declined",
        amountCents: 4500,
        tailorNote: "Requires metallic thread",
        contactMessage: "",
        contactFollowUp: "",
      },
    ],
    additionPaidCents: null,
    additionPayments: [],
  };

  const tailorSpecModel = buildGarmentOrderOverviewFromV2Order({
    order: specOrder,
    audience: "tailor",
    fabrics: testFabrics,
    personalizedPrice: declinedPriceRecord,
  });
  const firstGarment = tailorSpecModel.garments[0]!;
  assert.equal(firstGarment.garmentLabel, "Long Shirt — Long Sleeve");
  assert.equal(firstGarment.designStyle.label, "Royal Long Shirt Classic");
  assert.equal(firstGarment.sleeveLabel, "Long Sleeve");
  assert.equal(
    firstGarment.customDetails.some((d) => d.groupTitle.includes("Sleeve")),
    false,
    "sleeve construction is promoted to sleeveLabel and not duplicated in Custom Details",
  );
  assert.equal(firstGarment.customDetails.length, 2, "Neck Design + Name Monogram remain");
  assert.equal(firstGarment.customDetails[1]?.personalizedText, "ODOGWU");
  assert.equal(firstGarment.customDetails[1]?.monogramPlacementLabel, "Left Chest");

  const secondGarment = tailorSpecModel.garments[1]!;
  assert.equal(secondGarment.roleLabel, "Additional garment");
  assert.equal(secondGarment.customDetails.length, 0, "evaluation_required addition is not duplicated in customDetails");
  assert.equal(secondGarment.additionals.length, 1);
  assert.equal(secondGarment.additionals[0]?.doNotSew, true);
  assert.equal(secondGarment.additionals[0]?.statusLabel, TAILOR_DECLINED_DO_NOT_SEW_LABEL);

  const visibleAndAltText = (html: string) =>
    `${html.replace(/<[^>]+>/g, " ")} ${(html.match(/alt="[^"]*"/g) ?? []).join(" ")}`;

  const tailorHtml = renderToStaticMarkup(<GarmentOrderOverviewSheet model={tailorSpecModel} />);
  assert.ok(tailorHtml.includes("Sleeve: Long Sleeve"));
  assert.ok(tailorHtml.includes("Placement: Left Chest"));
  assert.ok(tailorHtml.includes("DECLINED — DO NOT SEW"));
  assert.ok(tailorHtml.includes('data-garment-overview-do-not-sew="additional:shirt:1:personalized_additional:custom_embroidery"'));
  assert.equal(/kaftan/i.test(visibleAndAltText(tailorHtml)), false, "no customer/tailor-visible Kaftan wording leaks");

  const customerSpecModel = buildGarmentOrderOverviewFromV2Order({
    order: specOrder,
    audience: "customer",
    fabrics: testFabrics,
    personalizedPrice: declinedPriceRecord,
  });
  assert.equal(customerSpecModel.garments[1]?.additionals[0]?.doNotSew, false);
  const customerSpecHtml = renderToStaticMarkup(<GarmentOrderOverviewSheet model={customerSpecModel} />);
  assert.equal(customerSpecHtml.includes("DO NOT SEW"), false);
  assert.equal(/kaftan/i.test(visibleAndAltText(customerSpecHtml)), false);
}

// 4. Sample Cloth & On-Site Physical Measurements (Tailor vs Customer).
{
  const sampleClothOrder = makePersistedV2Order("order-sample-cloth", (candidate) => {
    candidate.measurements = {
      schemaVersion: 1,
      route: "sample_cloth",
      unit: "cm",
      entered: {
        shared: {
          waist_circumference: { valueCm: 46, provenance: "customer_entered" },
        },
        byGarmentKey: {
          "base:shirt": {
            sleeve_length: { valueCm: 62, provenance: "customer_entered" },
          },
        },
      },
      derived: {
        shared: {
          waist_circumference: { valueCm: 92, provenance: "system_derived" },
        },
        byGarmentKey: {},
      },
      blueprintVersion: "measurement-blueprint-v1",
      formulaVersion: "low-risk-formula-v1",
      inputFingerprint: "fp-sample",
      calculationStatus: "complete",
      diagnostics: [],
      invalidInputKeys: [],
    };
  });

  const tailorSampleModel = buildGarmentOrderOverviewFromV2Order({
    order: sampleClothOrder,
    audience: "tailor",
    fabrics: testFabrics,
  });
  assert.equal(
    tailorSampleModel.garments[0]?.measurements.methodNote,
    SAMPLE_CLOTH_STAFF_METHOD_NOTE,
  );
  assert.ok(
    tailorSampleModel.garments[0]?.measurements.sharedMeasurements.some((m) =>
      m.displayText.includes("46 cm laid flat (≈ 92 cm around)"),
    ),
    "Sample Cloth tailor readout includes laid flat (≈ ... cm around)",
  );
  const tailorSampleHtml = renderToStaticMarkup(<GarmentOrderOverviewSheet model={tailorSampleModel} />);
  const decodedSampleHtml = tailorSampleHtml.replace(/&#x27;/g, "'");
  assert.ok(decodedSampleHtml.includes(SAMPLE_CLOTH_STAFF_METHOD_NOTE));
  assert.ok(decodedSampleHtml.includes("46 cm laid flat (≈ 92 cm around)"));

  const onsiteOrder = makePersistedV2Order("order-onsite", (candidate) => {
    candidate.measurements = {
      schemaVersion: 1,
      route: "onsite_physical",
      unit: "cm",
      onsiteBookingAcknowledged: true,
      entered: { shared: {}, byGarmentKey: {} },
      derived: { shared: {}, byGarmentKey: {} },
      blueprintVersion: "measurement-blueprint-v1",
      formulaVersion: "low-risk-formula-v1",
      inputFingerprint: "fp-onsite",
      calculationStatus: "complete",
      diagnostics: [],
      invalidInputKeys: [],
    };
  });
  const tailorOnsiteModel = buildGarmentOrderOverviewFromV2Order({
    order: onsiteOrder,
    audience: "tailor",
    fabrics: testFabrics,
  });
  assert.equal(tailorOnsiteModel.garments[0]?.measurements.isOnsite, true);
  assert.equal(
    tailorOnsiteModel.garments[0]?.measurements.methodNote,
    MEASUREMENT_ONSITE_STAFF_METHOD_NOTE,
  );
  const tailorOnsiteHtml = renderToStaticMarkup(<GarmentOrderOverviewSheet model={tailorOnsiteModel} />);
  assert.ok(tailorOnsiteHtml.includes("Onsite Physical Measurements"));
  assert.ok(tailorOnsiteHtml.includes(MEASUREMENT_ONSITE_STAFF_METHOD_NOTE));
  assert.equal(tailorOnsiteHtml.includes("<dl"), false, "no blank measurement table on onsite order");
  assert.equal(tailorOnsiteHtml.includes("wa.me"), false, "tailor sheet omits customer WhatsApp CTA");
}

// 5. Draft Step 8 Studio Summary overview: Draft banner, never shows "Paid", opens from Step 8 button.
{
  const studioSummary: FutureDesignStudioSummary = {
    status: "ready",
    blockers: [],
    garmentSummary: [
      {
        garmentKey: "base:preset:shirt_long_sleeve",
        garmentType: "shirt",
        label: "Standard Shirt — Long Sleeve",
        role: "main",
        demographic: "male",
        fabricUnits: 1,
        physicalComponents: [
          {
            garmentKey: "base:preset:shirt_long_sleeve",
            garmentType: "shirt",
            label: "Standard Shirt",
          },
        ],
        construction: [
          {
            componentKey: "shirt:shirt_construction:shirt_std_midlong",
            selectionGroup: "shirt_construction",
            optionId: "shirt_std_midlong",
            label: "Standard Length Shirt, Long Sleeve",
            priceCents: 7000,
          },
        ],
        constructionTotalCents: 7000,
        wearerLabel: null,
        fitLabel: null,
      },
    ],
    fabricSummary: [
      {
        allocationId: "alloc-draft-1",
        fabricCode: "ODG-101",
        fabricName: "Indigo Royal Ankara",
        image: "https://img.example.test/indigo.jpg",
        colorHex: "#102840",
        availability: "available",
        capacityUnits: 1,
        materialPrice: null,
        pricingTreatment: "included_in_garment_construction",
        garments: [
          {
            garmentKey: "base:preset:shirt_long_sleeve",
            garmentType: "shirt",
            label: "Standard Shirt — Long Sleeve",
          },
        ],
      },
    ],
    designStyleSummary: null,
    designStyleOccurrences: [
      {
        garmentKey: "base:preset:shirt_long_sleeve",
        occurrenceLabel: "Standard Shirt — Long Sleeve",
        sourceKind: "catalogue",
        status: "selected",
        name: "Eko Classic",
        image: "https://img.example.test/eko.jpg",
        detail: "Standard Shirt",
      },
    ],
    customDetailsSummary: [
      {
        garmentKey: "base:preset:shirt_long_sleeve",
        garmentLabel: "Standard Shirt",
        occurrences: [
          {
            occurrenceKey: "base:preset:shirt_long_sleeve:shirt_pockets:shirt_pocket_1",
            garmentKey: "base:preset:shirt_long_sleeve",
            garmentLabel: "Standard Shirt",
            selectionGroup: "shirt_pockets",
            selectionGroupTitle: "Shirt Pockets",
            optionId: "shirt_pocket_1",
            optionLabel: "1 Chest Pocket",
            priceStatus: "exact",
            priceCents: 0,
            personalizedText: null,
          },
        ],
      },
    ],
    aiTryOnSummary: { status: "skipped", label: "Skipped by choice" },
    measurementSummary: {
      route: "low_risk",
      routeLabel: "Low Risk",
      unit: "cm",
      shared: [
        {
          requirementKey: "shared:chest",
          measurementId: "chest",
          garmentKey: null,
          label: "Chest",
          formattedValue: "102 cm (40.2 in)",
          formattedParts: { preferred: "102 cm", alternate: "40.2 in" },
          convertedFormattedValue: null,
          convertedFormattedParts: null,
          outsideUsualRange: false,
          convertedLabel: null,
          value: 102,
          unit: "cm",
          provenance: "customer_entered",
          profileId: "shirt_male",
          averageFactor: null,
        },
      ],
      byGarment: [],
    },
    pricingSummary: {
      status: "exact",
      garmentConstructionSubtotal: 70,
      customDetailsExactSubtotal: 0,
      selectedDesignPrice: null,
    },
  };

  const draftModel = buildGarmentOrderOverviewFromStudioSummary({
    summary: studioSummary,
    fabrics: testFabrics,
  });
  assert.equal(draftModel.isDraft, true);
  assert.equal(draftModel.audience, "customer");
  assert.equal(draftModel.garments[0]?.sleeveLabel, "Long Sleeve");
  assert.equal(draftModel.garments[0]?.wearerName, null);

  const draftHtml = renderToStaticMarkup(
    <GarmentOrderOverviewDialog model={draftModel} onClose={() => undefined} />,
  );
  assert.ok(draftHtml.includes(DRAFT_OVERVIEW_BANNER_LABEL));
  assert.ok(draftHtml.includes('data-garment-overview-draft-banner="true"'));
  assert.ok(draftHtml.includes("Sleeve: Long Sleeve"));
  assert.ok(draftHtml.includes("1 Chest Pocket"));
  assert.ok(draftHtml.includes("102 cm (40.2 in)"));
  assert.equal(/\bPaid\b/.test(draftHtml), false, "draft overview never displays Paid");

  // Interactive test: Step 8 Summary button opens and closes the Draft Order Overview dialog.
  const keyListeners = new Set<(event: { key: string }) => void>();
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    window: {
      addEventListener: (_type: string, listener: (event: { key: string }) => void) =>
        keyListeners.add(listener),
      removeEventListener: (_type: string, listener: (event: { key: string }) => void) =>
        keyListeners.delete(listener),
      print: () => undefined,
    },
  });
  let summaryTree!: ReturnType<typeof create>;
  act(() => {
    summaryTree = create(
      <DormantFutureSummaryStep
        summary={studioSummary}
        fabrics={testFabrics}
        onBack={() => undefined}
        onEditGarments={() => undefined}
        onEditFabrics={() => undefined}
        onEditDesignStyle={() => undefined}
        onEditCustomDetails={() => undefined}
        onEditAiTryOn={() => undefined}
        onEditMeasurements={() => undefined}
        canContinueToShipping
        onContinueToShipping={() => undefined}
      />,
    );
  });
  const overviewBtn = summaryTree.root.findByProps({
    "data-summary-order-overview-button": "true",
  });
  assert.equal(
    summaryTree.root.findAll((n) => n.props.role === "dialog").length,
    0,
  );
  act(() => overviewBtn.props.onClick());
  assert.equal(
    summaryTree.root.findAll((n) => n.props.role === "dialog").length,
    1,
    "clicking Order Overview / Print PDF opens the draft overview modal",
  );
  act(() => {
    summaryTree.root
      .findByProps({ "data-garment-overview-dialog-close": "true" })
      .props.onClick();
  });
  assert.equal(
    summaryTree.root.findAll((n) => n.props.role === "dialog").length,
    0,
    "close button closes the draft overview modal",
  );
  act(() => summaryTree.unmount());
}

// 6. Print readiness: Print / Save PDF waits for uploaded-design settle() before calling window.print().
await (async () => {
  const events: string[] = [];
  let resolveSettle!: () => void;
  const pendingSettle = new Promise<void>((resolve) => {
    resolveSettle = resolve;
  });
  const baseLoader = createUploadedDesignPreviewLoader({
    readBlob: async () => new Blob([]),
    createObjectUrl: () => "blob:test/1",
    revokeObjectUrl: () => undefined,
  });
  const mockedLoader = {
    ...baseLoader,
    settle: async () => {
      events.push("settle:start");
      await pendingSettle;
      events.push("settle:done");
    },
  };
  const viewer = {
    subscribe: () => () => {},
    getSnapshot: () => OWNER_UID,
    getServerSnapshot: () => OWNER_UID,
  };
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    window: {
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      print: () => {
        events.push("window.print");
      },
    },
  });

  const order = makePersistedV2Order("order-print-ready");
  const model = buildGarmentOrderOverviewFromV2Order({
    order,
    audience: "tailor",
    fabrics: testFabrics,
  });

  let tree!: ReturnType<typeof create>;
  const fakeDialogElement = {
    querySelectorAll: () => [],
  };
  act(() => {
    tree = create(
      <UploadedDesignPreviewContext.Provider value={{ loader: mockedLoader, viewer }}>
        <GarmentOrderOverviewDialog
          model={model}
          allowAudienceToggle
          onAudienceChange={() => undefined}
          onClose={() => undefined}
        />
      </UploadedDesignPreviewContext.Provider>,
      {
        createNodeMock: (element) =>
          element.props["data-garment-overview-print-dialog"] === "true"
            ? fakeDialogElement
            : null,
      },
    );
  });

  const printBtn = tree.root.findByProps({
    "data-garment-overview-print-button": "true",
  });
  let printPromise!: Promise<void>;
  act(() => {
    printPromise = Promise.resolve(printBtn.props.onClick());
  });
  assert.deepEqual(events, ["settle:start"], "print waits while uploaded designs settle");
  resolveSettle();
  await act(async () => {
    await printPromise;
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  assert.deepEqual(
    events,
    ["settle:start", "settle:done", "window.print"],
    "window.print runs only after waitForOrderPicturesBeforePrint settles",
  );
  act(() => tree.unmount());
})();

// 7. Print isolation CSS + Staff Hub wiring checks.
{
  const css = readFileSync("src/index.css", "utf8");
  assert.match(css, /@page\s*\{\s*size:\s*A4;\s*margin:\s*12mm;\s*\}/);
  assert.match(css, /@media print/);
  assert.match(css, /data-garment-overview-print-active="true"/);
  assert.match(css, /data-garment-overview-print-root="true"/);
  assert.match(css, /overflow:\s*visible\s*!important/);

  const databaseViewSource = readFileSync("src/components/DatabaseView.tsx", "utf8");
  assert.match(databaseViewSource, /data-admin-v2-tailor-sheet=\{history\.orderId\}/);
  assert.match(databaseViewSource, /buildGarmentOrderOverviewFromV2Order/);
  assert.match(databaseViewSource, /<GarmentOrderOverviewDialog/);
  assert.match(databaseViewSource, /allowAudienceToggle/);

  // CustomerFutureOrderV2Details picture & print assertions (matching test_cart_dashboard_pictures contracts).
  const pictureOrder = makePersistedV2Order("order-picture-contract");
  const detailsHtml = renderToStaticMarkup(
    <CustomerFutureOrderV2Details
      order={pictureOrder}
      payment={undefined}
      onClose={() => undefined}
      fabrics={testFabrics}
    />,
  );
  assert.equal((detailsHtml.match(/data-customer-v2-order-garment-pictures=/g) ?? []).length, 3);
  assert.match(detailsHtml, /Style: Shirt Historical Style/);
  assert.match(detailsHtml, /Fabric: Indigo Royal Ankara/);
  assert.match(detailsHtml, /alt="Indigo Royal Ankara fabric swatch"/);
  assert.match(detailsHtml, />Your uploaded design</);
  for (const block of detailsHtml.split("data-customer-v2-order-garment=").slice(1)) {
    const pictures = block.slice(0, block.indexOf("font-serif font-bold text-heritage-green"));
    assert.equal(/print:hidden/.test(pictures), false, "pictures print with Save PDF");
    assert.match(pictures, /print:overflow-visible/, "no scroll clipping in print");
  }
  assert.match(detailsHtml, /break-inside-avoid/);
  const detailsSource = readFileSync("src/components/CustomerFutureOrderV2Details.tsx", "utf8");
  assert.match(detailsSource, /<OrderGarmentPictureTiles[\s\S]{0,200}?\beager\b/);
  assert.match(detailsSource, /waitForOrderPicturesBeforePrint\(/);
  assert.equal(/onClick=\{\(\) => window\.print\(\)\}/.test(detailsSource), false);
}

console.log("PASS: unified garment order overview & print/PDF sheet tests");
