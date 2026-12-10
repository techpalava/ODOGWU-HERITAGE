import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create, type ReactTestInstance } from "react-test-renderer";
import DatabaseView from "./src/components/DatabaseView";
import { createStyleBaseGarmentSpec } from "./src/config/StyleFabricCapacityConfig";
import { DEFAULT_BUSINESS_SETTINGS } from "./src/data/mockData";
import { getFabricGarmentLabel } from "./src/engine/FabricCapacityEngine";
import { DesignStyleAuthorityService } from "./src/services/designStyleAuthorityService";
import { DesignStyleCategoryService } from "./src/services/designStyleCategoryService";
import { useAppStore } from "./src/store/useAppStore";
import type {
  Customer,
  DesignStyleCategory,
  StyleCategory,
} from "./src/types";
import { resolveStyleApplicability } from "./src/utils/designStudioFutureDesignStyle";
import {
  ADAPTABLE_DESIGN_STYLE_GARMENT_TYPES,
  applyOutfitTypeToStyleDraft,
  createDefaultDesignStyleDraft,
  DEFAULT_ADMIN_STYLE_OUTFIT_TYPE,
  getOutfitTypeGarmentPreset,
  getUnifiedStyleGarmentTypes,
  deriveFeaturesMaleAndFemale,
  getDefaultOutfitTypeForGender,
  mergeOutfitTypesWithDefaults,
  resolveGroupedOutfitTypeOptions,
} from "./src/utils/designStyleAdminDefaults";
import type { AuthoritativeDesignStyleRecordV1 } from "./src/utils/designStyleAuthority";
import {
  parseAuthoritativeDesignStyleRecord,
  prepareAuthoritativeDesignStyleRecord,
  projectDesignStyleRecordForAdmin,
  projectPublishedDesignStyleRecord,
} from "./src/utils/designStyleAuthority";
import {
  publishDesignStyleWithDependencies,
  type DesignStylePublicationDependencies,
  type PublishDesignStyleInput,
} from "./src/utils/designStylePublication";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const textContent = (node: ReactTestInstance | string): string =>
  typeof node === "string"
    ? node
    : node.children
        .map((child) => textContent(child as ReactTestInstance | string))
        .join("");

let committedRecord: AuthoritativeDesignStyleRecordV1 | null = null;
const publicationInputs: PublishDesignStyleInput[] = [];
const subscribers = new Set<
  (snapshot: {
    styles: ReturnType<typeof projectDesignStyleRecordForAdmin>[];
    diagnostics: never[];
  }) => void
>();

// Extra styles injected into the admin list (pagination tests).
let extraAdminStyles: ReturnType<typeof projectDesignStyleRecordForAdmin>[] = [];
const emitAdminSnapshot = () => {
  const snapshot = {
    styles: [
      ...extraAdminStyles,
      ...(committedRecord ? [projectDesignStyleRecordForAdmin(committedRecord)] : []),
    ],
    diagnostics: [] as never[],
  };
  subscribers.forEach((subscriber) => subscriber(snapshot));
};

const uploadedStyleImages: string[] = [];
const cardScrollCalls: string[] = [];
const cardFocusCalls: string[] = [];

// Minimal FileReader so the Add Design upload path runs under Node.
class FakeFileReader {
  result: string | null = null;
  error: unknown = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readAsDataURL(_file: unknown) {
    this.result = "data:image/png;base64,iVBORw0KGgo=";
    queueMicrotask(() => this.onload?.());
  }
}
Object.assign(globalThis, { FileReader: FakeFileReader });

const persistence: DesignStylePublicationDependencies = {
  readCurrent: async () =>
    committedRecord
      ? {
          record: committedRecord,
          legacyMigrationAllowed: false,
          currentImage: committedRecord.presentation.image,
        }
      : null,
  uploadReplacementImage: async (styleId, dataUrl) => {
    assert.match(dataUrl, /^data:image\//, "only the Add Design data URL is uploaded");
    uploadedStyleImages.push(styleId);
    return `https://example.test/uploads/${styleId}.webp`;
  },
  commitAuthoritativeRecord: async ({ record, expectedPublicRevision }) => {
    assert.equal(expectedPublicRevision, committedRecord?.publicRevision ?? 0);
    committedRecord = record;
    emitAdminSnapshot();
  },
  canDeleteSupersededImage: async () => false,
  deleteImage: async () => undefined,
};

const originalSubscribe = DesignStyleAuthorityService.subscribeToAdminRecords;
const originalPublish = DesignStyleAuthorityService.publish;
const originalCategorySubscribe = DesignStyleCategoryService.subscribe;
const originalStoreState = useAppStore.getState();
let renderer: ReturnType<typeof create> | undefined;

const sampleCategories: DesignStyleCategory[] = [
  {
    id: "standard-length-shirt",
    name: "Standard Length Shirt",
    displayOrder: 0,
    enabled: true,
  },
  {
    id: "short-sleeve",
    name: "Short Sleeve",
    displayOrder: 1,
    enabled: true,
  },
  {
    id: "ceremonial",
    name: "Ceremonial",
    displayOrder: 2,
    enabled: true,
  },
];

const findStyleForm = () => {
  const form = renderer!.root
    .findAllByType("form")
    .find(
      (candidate) =>
        candidate.findAllByProps({ "aria-label": "Collection Audience" })
          .length > 0,
    );
  assert.ok(form, "Design Style editor form must be mounted.");
  return form;
};

const submitStyleForm = async () => {
  const form = findStyleForm();
  await act(async () => {
    await form.props.onSubmit({ preventDefault: () => undefined });
  });
};

const findEditButton = () =>
  renderer!.root
    .findAllByType("button")
    .find((btn) => textContent(btn).trim() === "Edit Garment Option");

const openFirstStyleInList = async () => {
  if (!findEditButton()) {
    // Published/disabled styles are listed under All Styles, not Drafts.
    const allStylesTab = renderer!.root
      .findAllByProps({ role: "tab" })
      .find((tab) => textContent(tab).trim() === "All Styles");
    assert.ok(allStylesTab, "All Styles tab must exist.");
    await act(async () => {
      allStylesTab.props.onClick();
    });
  }
  const editButton = findEditButton();
  assert.ok(editButton, "Edit Garment Option button must exist.");
  await act(async () => {
    editButton.props.onClick();
  });
};

const findDesignAudienceCheckbox = (gender: "male" | "female") => {
  const form = findStyleForm();
  const audienceContainer = form.findAllByType("div").find((div) => {
    const labels = div.findAllByType("label");
    return (
      labels.length > 0 &&
      textContent(labels[0]).trim() === "Design audience"
    );
  });
  assert.ok(audienceContainer, "Design audience section must be mounted.");
  const targetLabel = audienceContainer
    .findAllByType("label")
    .find((label) => textContent(label).trim() === gender);
  assert.ok(targetLabel, `Design audience checkbox label for ${gender} must exist.`);
  return targetLabel.findByType("input");
};

try {
  DesignStyleAuthorityService.subscribeToAdminRecords = ((onSnapshot) => {
    subscribers.add(onSnapshot as never);
    emitAdminSnapshot();
    return () => subscribers.delete(onSnapshot as never);
  }) as typeof DesignStyleAuthorityService.subscribeToAdminRecords;

  DesignStyleCategoryService.subscribe = ((onCategories) => {
    onCategories(sampleCategories);
    return () => undefined;
  }) as typeof DesignStyleCategoryService.subscribe;

  DesignStyleAuthorityService.publish = (async (input) => {
    publicationInputs.push(input);
    return publishDesignStyleWithDependencies(input, persistence);
  }) as typeof DesignStyleAuthorityService.publish;

  useAppStore.setState({
    currentUser: {
      name: "Admin Tester",
      email: "techpalavabox@gmail.com",
      phone: "+234000000000",
      role: "Administrator",
    } satisfies Customer,
    referenceData: [],
    customDetailCatalog: [],
  });

  const noop = () => undefined;
  const editorScrollCalls: unknown[] = [];
  const editorFocusCalls: unknown[] = [];
  await act(async () => {
    renderer = create(
      createElement(DatabaseView, {
        customers: [],
        setCustomers: noop,
        styles: [],
        setStyles: noop,
        fabrics: [],
        setFabrics: noop,
        customGroups: [],
        setCustomGroups: noop,
        orders: [],
        setOrders: noop,
        batches: [],
        setBatches: noop,
        businessSettings: DEFAULT_BUSINESS_SETTINGS,
        setBusinessSettings: noop,
        initialTab: "styles",
      }),
      {
        createNodeMock: (element) => {
          const testId = String(element.props?.["data-testid"] ?? "");
          if (testId === "admin-record-editor") {
            return {
              scrollIntoView: (options?: unknown) => {
                editorScrollCalls.push(options);
              },
              focus: (options?: unknown) => {
                editorFocusCalls.push(options);
              },
            };
          }
          if (testId.startsWith("admin-style-card-")) {
            const cardId = testId.slice("admin-style-card-".length);
            return {
              scrollIntoView: () => {
                cardScrollCalls.push(cardId);
              },
              focus: () => {
                cardFocusCalls.push(cardId);
              },
            };
          }
          return null;
        },
      },
    );
  });

  // The old "Add Design Style" button is now an "Add Design" tab whose panel
  // only shows an upload dropzone.
  assert.equal(
    renderer!.root
      .findAllByType("button")
      .some((btn) => textContent(btn).includes("Add Design Style")),
    false,
    "The Add Design Style button must be replaced by the Add Design tab.",
  );
  const tabs = () => renderer!.root.findAllByProps({ role: "tab" });
  assert.deepEqual(
    tabs().map((tab) => textContent(tab).replace(/\d+$/, "").trim()),
    ["Add Design", "All Styles", "Drafts", "Categories", "Custom Detail Catalogue"],
  );
  assert.equal(
    renderer!.root.findAllByProps({ role: "tablist" }).length,
    1,
  );
  const selectedTabLabel = () =>
    textContent(tabs().find((tab) => tab.props["aria-selected"] === true)!)
      .replace(/\d+$/, "")
      .trim();
  assert.equal(selectedTabLabel(), "All Styles");
  assert.deepEqual(
    tabs().map((tab) => tab.props.tabIndex),
    [-1, 0, -1, -1, -1],
    "roving tabindex: only the selected tab is tabbable",
  );

  // Arrow keys move between tabs (wrapping) and Home/End jump to the ends.
  const pressTabKey = async (key: string) => {
    await act(async () => {
      renderer!.root.findByProps({ role: "tablist" }).props.onKeyDown({
        key,
        preventDefault: () => undefined,
      });
    });
  };
  await pressTabKey("ArrowRight");
  assert.equal(selectedTabLabel(), "Drafts");
  await pressTabKey("ArrowLeft");
  assert.equal(selectedTabLabel(), "All Styles");
  await pressTabKey("Home");
  assert.equal(selectedTabLabel(), "Add Design");
  await pressTabKey("ArrowLeft");
  assert.equal(selectedTabLabel(), "Custom Detail Catalogue");
  await pressTabKey("End");
  assert.equal(selectedTabLabel(), "Custom Detail Catalogue");
  await pressTabKey("ArrowRight");
  assert.equal(selectedTabLabel(), "Add Design");

  // Add Design panel: only the upload dropzone (no form fields, no buttons).
  const addPanel = renderer!.root.findByProps({ "data-testid": "admin-add-design-panel" });
  assert.equal(addPanel.props.role, "tabpanel");
  assert.equal(addPanel.props["aria-labelledby"], "style-tab-add");
  assert.equal(addPanel.findAllByType("button").length, 0);
  assert.equal(addPanel.findAllByType("select").length, 0);
  assert.equal(addPanel.findAllByType("textarea").length, 0);
  assert.equal(addPanel.findAllByType("input").length, 1);
  assert.equal(addPanel.findByType("input").props.type, "file");
  assert.equal(addPanel.findByType("input").props.accept, "image/*");
  // Compact dropzone: visible "Upload Photo" label and muted click-or-drag hint
  // (input accept is "image/*", so no specific file-type list).
  const visiblePanelText = textContent(addPanel);
  assert.match(visiblePanelText, /Upload Photo/);
  assert.match(visiblePanelText, /Click or drag an image here/);
  assert.doesNotMatch(visiblePanelText, /JPG|PNG or WebP/);
  const dropzone = addPanel.findByProps({ "data-testid": "admin-add-design-dropzone" });
  assert.ok(String(dropzone.props.className).includes("min-h-[150px]"), "dropzone must be compact (min-h-[150px])");
  assert.match(String(dropzone.props.className), /flex-col/);
  assert.equal(dropzone.findAllByType("svg").length, 1);
  assert.ok(String(dropzone.findByType("svg").props.className).includes("h-7 w-7"), "upload icon must be 28px (h-7 w-7)");
  assert.doesNotMatch(textContent(addPanel), /kaftan|knicker/i);

  // A non-image file is rejected without opening the editor.
  await act(async () => {
    addPanel.findByType("input").props.onChange({
      target: { files: [{ type: "text/plain", name: "notes.txt" }], value: "" },
    });
  });
  assert.equal(
    renderer!.root.findAllByProps({ "data-testid": "admin-record-editor" }).length,
    0,
    "A non-image upload must not open the editor.",
  );

  // Uploading an image opens the new-style editor with the image prefilled.
  await act(async () => {
    addPanel.findByType("input").props.onChange({
      target: { files: [{ type: "image/png", name: "suit.png" }], value: "" },
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  assert.ok(
    renderer!.root.findAllByProps({ "data-testid": "admin-record-editor" }).length > 0,
    "Uploading an image must open the new-style editor.",
  );
  assert.equal(
    renderer!.root.findByProps({ alt: "Style Preview" }).props.src,
    "data:image/png;base64,iVBORw0KGgo=",
    "The uploaded image must be prefilled in the editor.",
  );

  const audienceSelect = renderer!.root.findByProps({
    "aria-label": "Collection Audience",
  });
  const outfitSelect = renderer!.root.findByProps({
    "aria-label": "Outfit Type",
  });
  const compositionInput = renderer!.root.findByProps({
    "aria-label": "Garment Composition",
  });
  const applicabilitySelect = renderer!.root.findByProps({
    "aria-label": "Style Applicability Mode",
  });
  const cuffCheckbox = renderer!.root.findByProps({
    "aria-label": "Monogram on sleeve cuff eligible",
  });
  const embroiderySelect = renderer!.root.findByProps({
    "aria-label": "Embroidery Prominence",
  });
  const wearerCheckbox = renderer!.root.findByProps({
    "aria-label": "Style photo shows a wearer",
  });

  assert.equal(audienceSelect.props.value, "male");
  assert.equal(outfitSelect.props.value, "Senator Set");
  assert.equal(compositionInput.props.readOnly, true);
  assert.equal(compositionInput.props.value, "Standard Shirt + Long Shirt");
  assert.doesNotMatch(
    compositionInput.props.value,
    /kaftan/i,
    "Must never expose Kaftan in derived Garment Composition",
  );
  assert.equal(
    renderer!.root.findAllByProps({ "aria-label": "Style Fabric Category" }).length,
    0,
    "Style Fabric Category control must be hidden from Admin form",
  );
  assert.equal(
    renderer!.root.findAllByProps({ "aria-label": "Style Feature Options" }).length,
    0,
    "Style Feature Options control must be hidden from Admin form",
  );
  assert.equal(applicabilitySelect.props.value, "exact_only");
  assert.equal(cuffCheckbox.props.checked, false);
  assert.equal(embroiderySelect.props.value, "standard");
  assert.equal(wearerCheckbox.props.checked, false);

  const visibleOptionTexts = [
    ...outfitSelect.findAllByType("option"),
  ].map((opt) => textContent(opt));
  for (const label of visibleOptionTexts) {
    assert.doesNotMatch(label, /kaftan/i, `Must never expose Kaftan in Admin UI: ${label}`);
  }

  const nameInput = renderer!.root.findByProps({
    placeholder: "e.g. Royal Senator",
  });
  const standardLengthChip = renderer!.root.findByProps({
    "aria-label": "Category Standard Length Shirt",
  });
  const shortSleeveChip = renderer!.root.findByProps({
    "aria-label": "Category Short Sleeve",
  });

  await act(async () => {
    nameInput.props.onChange({ target: { value: "Emerald Collar Test Shirt" } });
  });
  await act(async () => {
    standardLengthChip.props.onClick();
  });
  await act(async () => {
    shortSleeveChip.props.onClick();
  });

  await submitStyleForm();

  assert.equal(publicationInputs.length, 1);
  assert.ok(committedRecord, "New draft record must be committed.");
  assert.deepEqual(uploadedStyleImages, [committedRecord.id]);

  // After saving, the Drafts tab (which contains the new draft) is selected,
  // the saved card is scrolled into view, focused and highlighted.
  assert.equal(selectedTabLabel(), "Drafts");
  assert.equal(
    renderer!.root.findByProps({ "data-testid": "admin-style-drafts-count" }).children[0],
    "1",
  );
  const savedCardId = `admin-style-card-${committedRecord.id}`;
  const savedCard = renderer!.root.findByProps({ "data-testid": savedCardId });
  assert.equal(savedCard.props.tabIndex, -1);
  assert.equal(savedCard.props["data-highlighted"], "true");
  assert.ok(cardScrollCalls.includes(committedRecord.id), "saved card must be scrolled into view");
  assert.ok(cardFocusCalls.includes(committedRecord.id), "saved card must receive focus");
  assert.equal(
    renderer!.root.findByProps({ role: "tabpanel" }).props["aria-labelledby"],
    "style-tab-drafts",
  );
  const parsed = parseAuthoritativeDesignStyleRecord(
    committedRecord.id,
    committedRecord,
  );
  assert.equal(parsed.status, "valid");
  assert.equal(committedRecord.lifecycle, "draft");
  assert.equal(committedRecord.presentation.gender, "male");
  assert.equal(committedRecord.presentation.outfitType, "Senator Set");
  assert.equal(committedRecord.presentation.garmentComposition, "Shirt Only");
  assert.equal(committedRecord.presentation.fabricCategory, "HiTarget Ankara");
  assert.equal(committedRecord.presentation.monogramCuffEligible, false);
  assert.equal(committedRecord.presentation.embroideryProminence, "standard");
  assert.equal("showsWearer" in committedRecord.presentation, false);
  assert.deepEqual(committedRecord.presentation.categoryIds, [
    "standard-length-shirt",
    "short-sleeve",
  ]);
  assert.deepEqual(committedRecord.presentation.designCategories, [
    "Standard Length Shirt",
    "Short Sleeve",
  ]);
  assert.deepEqual(committedRecord.presentation.options, []);
  assert.deepEqual(committedRecord.eligibility, {
    garmentTypes: ["kaftan", "shirt"],
    demographics: ["male"],
    adaptability: {
      mode: "exact_only",
      garmentTypes: [],
      demographics: [],
    },
  });
  assert.deepEqual(committedRecord.referenceComposition, {
    status: "known",
    garmentTypes: ["shirt"],
  });
  assert.deepEqual(committedRecord.presentation.customDetailConfiguration, {
    supportedGarmentGroups: ["neck", "shirt"],
    requiredSelectionGroups: ["neck_design", "shirt_construction", "shirt_pockets"],
    enabled: true,
  });
  assert.deepEqual(committedRecord.presentation.includedDesignFeatures, {
    hasMonogram: false,
    hasEmbroidery: false,
    hasMonogramTrimming: false,
    hasLining: false,
    hasNet: false,
  });

  // 2. Zero-drift unchanged save test with non-default hidden fields preserved
  const seededStyle: StyleCategory = {
    id: "ODGH-099",
    name: "Legacy Preserved Style",
    description: "Existing style with legacy metadata preserved on unchanged save.",
    gender: "unisex",
    outfitType: "Senator Set",
    garmentComposition: "Legacy 2-Piece",
    fabricCategory: "Wax Print",
    options: ["Mandarin Collar", "Hidden Placket"],
    designCategories: ["Ceremonial"],
    detectedColors: { main: "#112233", secondary: "#445566" },
    constructionDetails: [],
    fabricCapacityComposition: [
      createStyleBaseGarmentSpec("shirt"),
      createStyleBaseGarmentSpec("trouser"),
    ],
    customDetailConfig: {
      representedGenders: ["male", "female"],
      featuresMaleAndFemale: true,
      supportedGarmentGroups: ["shirt", "neck", "trousers"],
      requiredSelectionGroups: ["shirt_construction", "trouser_fastening"],
      enabled: true,
    },
    includedDesignFeatures: {
      hasMonogram: false,
      hasEmbroidery: false,
      hasMonogramTrimming: false,
      hasLining: false,
      hasNet: false,
    },
    monogramCuffEligible: false,
    embroideryProminence: "standard",
    defaultGarmentDetails: {},
    styleApplicability: { mode: "exact_only" },
  };
  const seededRecord = prepareAuthoritativeDesignStyleRecord({
    style: seededStyle,
    lifecycle: "published",
    displayOrder: 4,
    referenceComposition: { status: "known", garmentTypes: ["shirt", "trouser"] },
    currentRecord: null,
  });
  committedRecord = seededRecord;
  await act(async () => {
    emitAdminSnapshot();
  });

  await openFirstStyleInList();
  assert.equal(
    renderer!.root.findByProps({ "aria-label": "Garment Composition" }).props.value,
    "Standard Shirt + Trouser",
  );
  assert.equal(
    renderer!.root.findAllByProps({ "aria-label": "Style Fabric Category" }).length,
    0,
  );
  assert.equal(
    renderer!.root.findAllByProps({ "aria-label": "Style Feature Options" }).length,
    0,
  );
  await submitStyleForm();

  assert.equal(committedRecord.publicRevision, seededRecord.publicRevision + 1);
  assert.deepEqual(committedRecord.presentation, seededRecord.presentation);
  assert.deepEqual(committedRecord.eligibility, seededRecord.eligibility);
  assert.equal(
    committedRecord.eligibilityRevision,
    seededRecord.eligibilityRevision,
  );
  assert.equal(
    committedRecord.eligibilityFingerprint,
    seededRecord.eligibilityFingerprint,
  );
  assert.deepEqual(
    committedRecord.referenceComposition,
    seededRecord.referenceComposition,
  );

  // 3. Derived featuresMaleAndFemale test (helper + Design audience checkbox toggles)
  assert.equal(deriveFeaturesMaleAndFemale(undefined), false);
  assert.equal(deriveFeaturesMaleAndFemale(["male"]), false);
  assert.equal(deriveFeaturesMaleAndFemale(["female"]), false);
  assert.equal(deriveFeaturesMaleAndFemale(["male", "female"]), true);

  await openFirstStyleInList();
  await act(async () => {
    findDesignAudienceCheckbox("female").props.onChange({
      target: { checked: false },
    });
  });
  await submitStyleForm();
  assert.deepEqual(committedRecord.eligibility.demographics, ["male"]);
  assert.equal(
    projectDesignStyleRecordForAdmin(committedRecord).customDetailConfig
      ?.featuresMaleAndFemale,
    false,
  );

  await openFirstStyleInList();
  await act(async () => {
    findDesignAudienceCheckbox("female").props.onChange({
      target: { checked: true },
    });
  });
  await submitStyleForm();
  assert.deepEqual(committedRecord.eligibility.demographics, ["female", "male"]);
  assert.equal(
    projectDesignStyleRecordForAdmin(committedRecord).customDetailConfig
      ?.featuresMaleAndFemale,
    true,
  );

  // 4. styleApplicability Admin UI toggle test (exact_only <-> adaptable + optional demographics)
  await openFirstStyleInList();
  const modeSelect = renderer!.root.findByProps({
    "aria-label": "Style Applicability Mode",
  });
  assert.equal(modeSelect.props.value, "exact_only");

  await act(async () => {
    modeSelect.props.onChange({ target: { value: "adaptable" } });
  });

  const adaptableLabels = ADAPTABLE_DESIGN_STYLE_GARMENT_TYPES.map((g) =>
    getFabricGarmentLabel(g),
  );
  for (const label of adaptableLabels) {
    assert.doesNotMatch(label, /kaftan/i);
    assert.ok(
      renderer!.root.findByProps({ "aria-label": `Adaptable garment ${label}` }),
      `Adaptable checkbox must exist for ${label}`,
    );
  }
  assert.equal(
    renderer!.root.findAllByProps({ "aria-label": "Adaptable garment Long Skirt" })
      .length,
    0,
    "long_skirt is not in firestore.rules adaptability allow-list and must not render",
  );

  const dressCheckbox = renderer!.root.findByProps({
    "aria-label": "Adaptable garment Standard Dress",
  });
  await act(async () => {
    dressCheckbox.props.onChange({ target: { checked: true } });
  });

  const eligibilityRevBeforeAdaptable = committedRecord.eligibilityRevision;
  await submitStyleForm();

  assert.equal(committedRecord.eligibility.adaptability.mode, "adaptable");
  assert.equal(
    committedRecord.eligibility.adaptability.garmentTypes.includes("dress"),
    true,
  );
  assert.deepEqual(committedRecord.eligibility.adaptability.demographics, []);
  assert.equal(
    committedRecord.eligibilityRevision,
    eligibilityRevBeforeAdaptable + 1,
  );
  const adaptableProjection = projectPublishedDesignStyleRecord(committedRecord);
  assert.ok(adaptableProjection);
  const resolvedAdaptable = resolveStyleApplicability(adaptableProjection);
  assert.equal(resolvedAdaptable.mode, "adaptable");
  if (resolvedAdaptable.mode === "adaptable") {
    assert.equal(resolvedAdaptable.garmentTypes.includes("dress"), true);
    assert.equal(resolvedAdaptable.demographics, null);
  }

  await openFirstStyleInList();
  const adaptableFemaleCheckbox = renderer!.root.findByProps({
    "aria-label": "Adaptable audience female",
  });
  await act(async () => {
    adaptableFemaleCheckbox.props.onChange({ target: { checked: true } });
  });
  await submitStyleForm();
  assert.deepEqual(committedRecord.eligibility.adaptability.demographics, [
    "female",
  ]);
  const adaptableFemaleProjection =
    projectPublishedDesignStyleRecord(committedRecord);
  assert.ok(adaptableFemaleProjection);
  const resolvedAdaptableFemale = resolveStyleApplicability(
    adaptableFemaleProjection,
  );
  assert.equal(resolvedAdaptableFemale.mode, "adaptable");
  if (resolvedAdaptableFemale.mode === "adaptable") {
    assert.deepEqual(resolvedAdaptableFemale.demographics, ["female"]);
  }

  const scrollCountBeforeOpen = editorScrollCalls.length;
  const focusCountBeforeOpen = editorFocusCalls.length;
  await openFirstStyleInList();
  assert.equal(editorScrollCalls.length, scrollCountBeforeOpen + 1);
  assert.equal(editorFocusCalls.length, focusCountBeforeOpen + 1);
  assert.deepEqual(editorScrollCalls.at(-1), {
    behavior: "auto",
    block: "start",
  });
  assert.deepEqual(editorFocusCalls.at(-1), { preventScroll: true });
  const editorNode = renderer!.root.findByProps({
    "data-testid": "admin-record-editor",
  });
  assert.equal(editorNode.props.tabIndex, -1);
  assert.equal(
    String(editorNode.props.className).includes("scroll-mt-28"),
    true,
  );

  await act(async () => {
    renderer!.root
      .findByProps({ "aria-label": "Style Applicability Mode" })
      .props.onChange({ target: { value: "exact_only" } });
  });
  assert.equal(editorScrollCalls.length, scrollCountBeforeOpen + 1);
  assert.equal(editorFocusCalls.length, focusCountBeforeOpen + 1);

  await submitStyleForm();
  assert.deepEqual(committedRecord.eligibility.adaptability, {
    mode: "exact_only",
    garmentTypes: [],
    demographics: [],
  });
  assert.equal(editorScrollCalls.length, scrollCountBeforeOpen + 1);
  assert.equal(editorFocusCalls.length, focusCountBeforeOpen + 1);

  await openFirstStyleInList();
  assert.equal(editorScrollCalls.length, scrollCountBeforeOpen + 2);
  assert.equal(editorFocusCalls.length, focusCountBeforeOpen + 2);

  await openFirstStyleInList();
  assert.equal(editorScrollCalls.length, scrollCountBeforeOpen + 3);
  assert.equal(editorFocusCalls.length, focusCountBeforeOpen + 3);
  assert.deepEqual(editorScrollCalls.at(-1), {
    behavior: "auto",
    block: "start",
  });
  assert.deepEqual(editorFocusCalls.at(-1), { preventScroll: true });

  // Saving a style lands on the tab that lists it: Drafts for a draft, Style
  // Configuration otherwise, even when a search filter would have hidden it.
  const findLifecycleSelect = () => {
    const select = renderer!.root
      .findAllByType("select")
      .find(
        (candidate) =>
          candidate.findAllByType("option").some((option) => option.props.value === "published") &&
          candidate.findAllByType("option").some((option) => option.props.value === "archived"),
      );
    assert.ok(select, "Publication Lifecycle select must exist.");
    return select;
  };
  await openFirstStyleInList();
  await act(async () => {
    findLifecycleSelect().props.onChange({ target: { value: "draft" } });
  });
  await submitStyleForm();
  assert.equal(committedRecord.lifecycle, "draft");
  assert.equal(selectedTabLabel(), "Drafts");
  assert.equal(cardFocusCalls.at(-1), committedRecord.id);

  await openFirstStyleInList();
  await act(async () => {
    renderer!.root
      .findByProps({ placeholder: "Search styles..." })
      .props.onChange({ target: { value: "zzz-no-such-style" } });
  });
  await act(async () => {
    findLifecycleSelect().props.onChange({ target: { value: "published" } });
  });
  const focusCallsBeforePublish = cardFocusCalls.length;
  await submitStyleForm();
  assert.equal(committedRecord.lifecycle, "published");
  assert.equal(selectedTabLabel(), "All Styles");
  assert.equal(
    renderer!.root.findByProps({ placeholder: "Search styles..." }).props.value,
    "",
    "Saving clears the search filter so the saved style is visible.",
  );
  assert.equal(cardFocusCalls.length, focusCallsBeforePublish + 1);
  assert.equal(cardFocusCalls.at(-1), committedRecord.id);
  assert.equal(
    renderer!.root.findByProps({ "data-testid": `admin-style-card-${committedRecord.id}` }).props["data-highlighted"],
    "true",
  );
  // The Drafts tab no longer lists the published style.
  await act(async () => {
    renderer!.root
      .findAllByProps({ role: "tab" })
      .find((tab) => textContent(tab).trim() === "Drafts")!
      .props.onClick();
  });
  assert.equal(
    renderer!.root.findAllByProps({ "data-testid": "admin-style-drafts-count" }).length,
    0,
  );
  assert.match(
    textContent(renderer!.root.findByProps({ "data-testid": "admin-style-list-empty" })),
    /No draft Design Styles/,
  );

  // 5. Floating side photo panel & collapsible auto-synced overrides
  await openFirstStyleInList();
  const floatingPhotoAside = renderer!.root.findByProps({
    "data-testid": "admin-style-floating-photo",
  });
  assert.equal(
    String(floatingPhotoAside.props.className).includes("lg:sticky"),
    true,
    "Floating style photo card must use sticky desktop positioning.",
  );
  assert.equal(
    String(floatingPhotoAside.props.className).includes("order-first lg:order-last"),
    true,
    "Floating style photo card must sit first on mobile and on the side on desktop.",
  );
  assert.ok(
    floatingPhotoAside.findByProps({ id: "style-file-input" }),
    "Style file input must live inside the floating photo panel.",
  );

  // 5b. Floating Publish/Save action bar above the Design Style Image card
  {
    await openFirstStyleInList();
    const floatingAside = renderer!.root.findByProps({
      "data-testid": "admin-style-floating-photo",
    });
    const actionBar = floatingAside.findByProps({
      "data-testid": "admin-style-floating-actions",
    });
    const barClass = String(actionBar.props.className);
    assert.ok(
      barClass.includes("max-lg:fixed") && barClass.includes("max-lg:bottom-0"),
      "On stacked (narrow) screens the action bar must stick to the bottom of the viewport.",
    );
    const floatingPublish = actionBar.findByProps({
      "data-testid": "admin-style-publish-floating",
    });
    const bottomPublish = findStyleForm().findByProps({
      "data-testid": "admin-style-publish-bottom",
    });
    assert.equal(floatingPublish.props.type, "submit");
    assert.equal(bottomPublish.props.type, "submit");
    assert.equal(
      textContent(floatingPublish).trim(),
      textContent(bottomPublish).trim(),
      "Floating and bottom save buttons must share the same label.",
    );
    assert.match(textContent(floatingPublish).trim(), /^(Publish Style|Save Style Record)$/);
    assert.equal(floatingPublish.props.disabled, false);
    assert.equal(
      renderer!.root.findAllByProps({ "data-testid": "admin-style-publish-floating" }).length,
      1,
    );
    assert.equal(
      actionBar.findAllByType("button").filter((b) => textContent(b).trim() === "Cancel").length,
      1,
      "The floating action bar includes Cancel.",
    );
    // The bar precedes the "Design Style Image" header inside the card.
    const asideChildren = floatingAside.children.filter(
      (child): child is ReactTestInstance => typeof child !== "string",
    );
    assert.equal(
      asideChildren[0].props["data-testid"],
      "admin-style-floating-actions",
    );

    // Same save path, with a controllable in-flight publish.
    let releasePublish: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      releasePublish = resolve;
    });
    const passthroughPublish = DesignStyleAuthorityService.publish;
    let gatedCalls = 0;
    DesignStyleAuthorityService.publish = (async (input) => {
      gatedCalls += 1;
      await gate;
      return passthroughPublish(input);
    }) as typeof DesignStyleAuthorityService.publish;
    try {
      const form = findStyleForm();
      let firstSubmit: Promise<unknown> | undefined;
      await act(async () => {
        firstSubmit = form.props.onSubmit({ preventDefault: () => undefined });
        await Promise.resolve();
      });
      assert.equal(gatedCalls, 1);
      for (const testId of [
        "admin-style-publish-floating",
        "admin-style-publish-bottom",
      ]) {
        const button = renderer!.root.findByProps({ "data-testid": testId });
        assert.equal(button.props.disabled, true, `${testId} disabled while saving`);
        assert.equal(button.props["aria-busy"], true);
        assert.equal(textContent(button).trim(), "Saving...");
      }
      // A second submit while the first is in flight is ignored.
      await act(async () => {
        await form.props.onSubmit({ preventDefault: () => undefined });
      });
      assert.equal(gatedCalls, 1, "Duplicate submits while saving are ignored.");
      await act(async () => {
        releasePublish();
        await firstSubmit;
      });
      assert.equal(
        renderer!.root.findAllByProps({ "data-testid": "admin-style-publish-floating" }).length,
        0,
        "Editor closes after a successful save.",
      );
    } finally {
      DesignStyleAuthorityService.publish = passthroughPublish;
    }
  }
  await openFirstStyleInList();
  const advancedDetails = renderer!.root.findByProps({
    "data-testid": "admin-style-advanced-overrides",
  });
  assert.equal(advancedDetails.type, "details");
  assert.equal(
    Boolean(advancedDetails.props.open),
    false,
    "Advanced garment & audience overrides must start collapsed.",
  );

  await act(async () => {
    renderer!.root
      .findByProps({ "aria-label": "Collection Audience" })
      .props.onChange({ target: { value: "female" } });
  });
  await submitStyleForm();
  assert.deepEqual(committedRecord.eligibility.demographics, ["female"]);
  assert.equal(
    projectDesignStyleRecordForAdmin(committedRecord).customDetailConfig
      ?.featuresMaleAndFemale,
    false,
  );

  // 6. Suit Jacket & Waistcoat / Suit Jacket / Crop Blazer outfit types sync
  // "Garments Included" and the Garment Guidance checkboxes.
  await openFirstStyleInList();

  // Garment Guidance: fabric-units helper note under the checkbox grid (labels unchanged).
  {
    const unitsNote = renderer!.root.findByProps({
      "data-testid": "admin-style-fabric-units-note",
    });
    assert.equal(
      textContent(unitsNote),
      "Number = fabric units. 1 Fabric = 2 units, so (1) shares a Fabric and (2) needs a whole one.",
    );
    assert.equal(
      String(unitsNote.props.className),
      "text-[10px] text-heritage-ink/60",
    );
  }

  const guidanceChecked = (label: string): boolean => {
    const row = renderer!.root
      .findAllByType("label")
      .find((candidate) => textContent(candidate).trim() === label);
    assert.ok(row, `Garment Guidance checkbox "${label}" must exist.`);
    return Boolean(row.findByType("input").props.checked);
  };
  const guidanceCheckedLabels = (): string[] =>
    ["Standard Shirt (1)", "Trouser (1)", "Long Shirt (1)", "Suit Jacket (2)", "Waistcoat (1)", "Crop Blazer (1)"].filter(
      guidanceChecked,
    );
  const selectOutfitType = async (value: string) => {
    await act(async () => {
      renderer!.root
        .findByProps({ "aria-label": "Outfit Type" })
        .props.onChange({ target: { value } });
    });
  };
  const readComposition = () =>
    renderer!.root.findByProps({ "aria-label": "Garment Composition" }).props.value;

  await selectOutfitType("Suit Jacket & Waistcoat");
  assert.equal(readComposition(), "Suit Jacket + Waistcoat");
  assert.deepEqual(guidanceCheckedLabels(), ["Suit Jacket (2)", "Waistcoat (1)"]);
  assert.equal(guidanceChecked("Trouser (1)"), false, "Suit Jacket & Waistcoat must not include Trouser");

  await selectOutfitType("Suit Jacket");
  assert.equal(readComposition(), "Suit Jacket");
  assert.deepEqual(guidanceCheckedLabels(), ["Suit Jacket (2)"]);

  await selectOutfitType("Crop Blazer");
  assert.equal(readComposition(), "Crop Blazer");
  assert.deepEqual(guidanceCheckedLabels(), ["Crop Blazer (1)"]);

  // An outfit type without a preset never touches the garment selection.
  await selectOutfitType("Senator Set");
  assert.equal(readComposition(), "Crop Blazer");
  assert.deepEqual(guidanceCheckedLabels(), ["Crop Blazer (1)"]);

  // Manual checkbox toggles still work after a preset (Trouser added).
  await selectOutfitType("Suit Jacket & Waistcoat");
  await act(async () => {
    renderer!.root
      .findAllByType("label")
      .find((candidate) => textContent(candidate).trim() === "Trouser (1)")!
      .findByType("input")
      .props.onChange();
  });
  assert.equal(readComposition(), "Trouser + Suit Jacket + Waistcoat");
  assert.deepEqual(guidanceCheckedLabels(), ["Trouser (1)", "Suit Jacket (2)", "Waistcoat (1)"]);

  // Saving persists both compositions in lockstep.
  await selectOutfitType("Suit Jacket & Waistcoat");
  await submitStyleForm();
  assert.equal(committedRecord.presentation.outfitType, "Suit Jacket & Waistcoat");
  assert.deepEqual(committedRecord.referenceComposition, {
    status: "known",
    garmentTypes: ["suit_jacket", "waistcoat"],
  });
  assert.deepEqual(committedRecord.eligibility.garmentTypes, ["suit_jacket", "waistcoat"]);
  // 8. All Styles pagination: 24 per page, Prev/Next, page numbers, filter reset,
  // and post-save landing on the page that contains the saved style.
  {
    const clickTab = async (label: string) => {
      await act(async () => {
        renderer!.root
          .findAllByProps({ role: "tab" })
          .find((tab) => textContent(tab).replace(/\d+$/, "").trim() === label)!
          .props.onClick();
      });
    };
    await clickTab("All Styles");
    // This block asserts the legacy display-order layout (fillers first, committed
    // style last); the default sort is now "Newest first", so select Display order.
    await act(async () => {
      renderer!.root
        .findByProps({ "data-testid": "admin-style-sort" })
        .props.onChange({ target: { value: "display_order" } });
    });

    // Template for filler styles: a published clone of the committed record.
    const template = projectDesignStyleRecordForAdmin(committedRecord!);
    const makeFiller = (n: number, lifecycle: "draft" | "published") => {
      const id = `DS-FILL-${String(n).padStart(3, "0")}`;
      return {
        ...template,
        id,
        name: `Filler Style ${String(n).padStart(3, "0")}`,
        designStyleAuthority: { ...template.designStyleAuthority, lifecycle },
      };
    };
    // 30 published fillers + the committed (published) style = 31 in All Styles.
    extraAdminStyles = Array.from({ length: 30 }, (_, i) => makeFiller(i + 1, "published"));
    await act(async () => emitAdminSnapshot());

    const cardIds = () =>
      renderer!.root
        .findAll(
          (node) =>
            typeof node.props?.["data-testid"] === "string" &&
            String(node.props["data-testid"]).startsWith("admin-style-card-"),
        )
        .map((node) => String(node.props["data-testid"]).slice("admin-style-card-".length));
    const summary = () =>
      textContent(
        renderer!.root.findByProps({ "data-testid": "admin-style-pagination-summary" }),
      ).trim();
    const currentPageButton = () =>
      renderer!.root
        .findAllByProps({ "aria-label": "Design Styles pagination" })[0]
        ?.findAll((node) => node.props?.["aria-current"] === "page")
        .map((node) => textContent(node).trim());
    const clickTestId = async (id: string) => {
      await act(async () => {
        renderer!.root.findByProps({ "data-testid": id }).props.onClick();
      });
    };
    const clickPage = async (page: number) => {
      await act(async () => {
        renderer!.root.findByProps({ "aria-label": `Page ${page}` }).props.onClick();
      });
    };

    assert.equal(cardIds().length, 24, "page 1 shows 24 cards");
    assert.equal(cardIds()[0], "DS-FILL-001");
    assert.equal(summary(), "Showing 1–24 of 31");
    assert.equal(
      renderer!.root.findByProps({ "data-testid": "admin-style-pagination-prev" }).props.disabled,
      true,
    );
    assert.deepEqual(currentPageButton(), ["1"]);

    await clickTestId("admin-style-pagination-next");
    assert.equal(cardIds().length, 7, "page 2 shows the remaining 7 cards");
    assert.equal(cardIds()[0], "DS-FILL-025");
    assert.equal(cardIds().at(-1), committedRecord!.id);
    assert.equal(summary(), "Showing 25–31 of 31");
    assert.deepEqual(currentPageButton(), ["2"]);
    assert.equal(
      renderer!.root.findByProps({ "data-testid": "admin-style-pagination-next" }).props.disabled,
      true,
    );

    await clickPage(1);
    assert.equal(cardIds()[0], "DS-FILL-001");
    await clickTestId("admin-style-pagination-next");
    // Search filter resets to page 1.
    await act(async () => {
      renderer!.root
        .findByProps({ placeholder: "Search styles..." })
        .props.onChange({ target: { value: "Filler" } });
    });
    assert.equal(cardIds().length, 24);
    assert.equal(cardIds()[0], "DS-FILL-001");
    assert.equal(summary(), "Showing 1–24 of 30");
    await act(async () => {
      renderer!.root
        .findByProps({ placeholder: "Search styles..." })
        .props.onChange({ target: { value: "" } });
    });

    // Category filter change resets to page 1 as well.
    await clickTestId("admin-style-pagination-next");
    assert.equal(summary(), "Showing 25–31 of 31");
    await act(async () => {
      renderer!.root
        .findByProps({ "aria-label": "Filter styles by category" })
        .props.onChange({ target: { value: "all" } });
    });
    assert.equal(summary(), "Showing 1–24 of 31");

    // Post-save: saving the last style in the list must switch to its page (2)
    // before scrolling/focusing its card. Open that style's own card (the first
    // Edit button belongs to a filler).
    await clickTestId("admin-style-pagination-next");
    await act(async () => {
      renderer!.root
        .findByProps({ "data-testid": `admin-style-card-${committedRecord!.id}` })
        .findAllByType("button")
        .find((btn) => textContent(btn).trim() === "Edit Garment Option")!
        .props.onClick();
    });
    const focusCallsBefore = cardFocusCalls.length;
    await submitStyleForm();
    assert.equal(selectedTabLabel(), "All Styles");
    assert.equal(summary(), "Showing 25–31 of 31");
    assert.ok(cardIds().includes(committedRecord!.id), "saved card is on the shown page");
    assert.equal(cardFocusCalls.length, focusCallsBefore + 1);
    assert.equal(cardFocusCalls.at(-1), committedRecord!.id);

    // Drafts reuses the same paginated grid: 25 drafts -> 24 + 1.
    extraAdminStyles = Array.from({ length: 25 }, (_, i) => makeFiller(i + 1, "draft"));
    await act(async () => emitAdminSnapshot());
    await clickTab("Drafts");
    await clickPage(1); // page state is shared with All Styles; start Drafts from page 1
    assert.equal(cardIds().length, 24);
    assert.equal(summary(), "Showing 1–24 of 25");
    await clickTestId("admin-style-pagination-next");
    assert.equal(cardIds().length, 1);
    assert.equal(summary(), "Showing 25–25 of 25");

    extraAdminStyles = [];
    await act(async () => emitAdminSnapshot());
    await clickTab("All Styles");
  }

  // 9. Admin Sort select: default "Newest first" (by catalogue ID sequence),
  // switching sorts, pagination interaction, and post-save page under the sort.
  {
    const clickTab = async (label: string) => {
      await act(async () => {
        renderer!.root
          .findAllByProps({ role: "tab" })
          .find((tab) => textContent(tab).replace(/\d+$/, "").trim() === label)!
          .props.onClick();
      });
    };
    const sortSelect = () =>
      renderer!.root.findByProps({ "data-testid": "admin-style-sort" });
    const setSort = async (value: string) => {
      await act(async () => {
        sortSelect().props.onChange({ target: { value } });
      });
    };
    const cardIds = () =>
      renderer!.root
        .findAll(
          (node) =>
            typeof node.props?.["data-testid"] === "string" &&
            String(node.props["data-testid"]).startsWith("admin-style-card-"),
        )
        .map((node) => String(node.props["data-testid"]).slice("admin-style-card-".length));
    const summary = () =>
      textContent(
        renderer!.root.findByProps({ "data-testid": "admin-style-pagination-summary" }),
      ).trim();
    const clickTestId = async (id: string) => {
      await act(async () => {
        renderer!.root.findByProps({ "data-testid": id }).props.onClick();
      });
    };

    const template = projectDesignStyleRecordForAdmin(committedRecord!);
    const makeSequenced = (
      id: string,
      displayOrder: number,
      lifecycle: "draft" | "published" = "published",
    ) => ({
      ...template,
      id,
      name: `Sequenced ${id}`,
      designStyleAuthority: {
        ...template.designStyleAuthority,
        lifecycle,
        displayOrder,
      },
    });
    // Sequenced IDs deliberately disagree with display order: ODGH-071 is the
    // newest but has the highest displayOrder.
    extraAdminStyles = [
      makeSequenced("ODGH-069", 1),
      makeSequenced("ODGH-070", 2),
      makeSequenced("ODGH-071", 3),
      makeSequenced("ODG-005", 4),
      makeSequenced("legacy-style-x", 5),
    ];
    await act(async () => emitAdminSnapshot());
    await clickTab("All Styles");

    const options = sortSelect()
      .findAllByType("option")
      .map((option) => `${option.props.value}=${textContent(option).trim()}`);
    assert.deepEqual(options, [
      "newest=Newest first",
      "oldest=Oldest first",
      "display_order=Display order",
    ]);
    // Section 8 selected "Display order"; default behaviour is covered by the
    // fresh-mount check below, so restore Newest first here.
    await setSort("newest");
    assert.equal(sortSelect().props.value, "newest", "Newest first is the default sort.");
    assert.equal(committedRecord!.id, "ODGH-099", "seeded committed style id");
    assert.deepEqual(cardIds(), [
      "ODGH-099",
      "ODGH-071",
      "ODGH-070",
      "ODGH-069",
      "ODG-005",
      "legacy-style-x",
    ]);

    await setSort("oldest");
    assert.deepEqual(cardIds(), [
      "ODG-005",
      "ODGH-069",
      "ODGH-070",
      "ODGH-071",
      "ODGH-099",
      "legacy-style-x",
    ]);
    await setSort("display_order");
    assert.deepEqual(
      cardIds().filter((id) => id !== "ODGH-099"),
      ["ODGH-069", "ODGH-070", "ODGH-071", "ODG-005", "legacy-style-x"],
    );
    await setSort("newest");

    // Pagination interaction: 30 sequenced fillers (ODGH-101..130) plus the
    // committed ODGH-099 = 31 published styles, newest first.
    extraAdminStyles = Array.from({ length: 30 }, (_, i) =>
      makeSequenced(`ODGH-${String(i + 101).padStart(3, "0")}`, i + 1),
    );
    await act(async () => emitAdminSnapshot());
    assert.equal(cardIds()[0], "ODGH-130");
    assert.equal(summary(), "Showing 1–24 of 31");
    await clickTestId("admin-style-pagination-next");
    assert.equal(summary(), "Showing 25–31 of 31");
    assert.equal(cardIds().at(-1), "ODGH-099", "oldest sequenced style is last");
    // Changing the sort returns to page 1.
    await setSort("oldest");
    assert.equal(summary(), "Showing 1–24 of 31");
    assert.equal(cardIds()[0], "ODGH-099");
    await clickTestId("admin-style-pagination-next");
    await setSort("newest");
    assert.equal(summary(), "Showing 1–24 of 31");
    assert.equal(cardIds()[0], "ODGH-130");

    // Drafts uses the same sort.
    extraAdminStyles = Array.from({ length: 26 }, (_, i) =>
      makeSequenced(`ODGH-${String(i + 1).padStart(3, "0")}`, i + 1, "draft"),
    );
    await act(async () => emitAdminSnapshot());
    await clickTab("Drafts");
    assert.equal(cardIds()[0], "ODGH-026");
    assert.equal(sortSelect().props.value, "newest");

    extraAdminStyles = [];
    await act(async () => emitAdminSnapshot());
    await clickTab("All Styles");

    // Post-save page under the active sort. The saved record is the committed
    // ODGH-099. The snapshot lists extras ODGH-101..ODGH-130 plus ODGH-099.
    // Newest first: ODGH-099 is the oldest sequenced style -> last page (2).
    // Oldest first: ODGH-099 is first -> page 1.
    await setSort("newest");
    extraAdminStyles = Array.from({ length: 30 }, (_, i) =>
      makeSequenced(`ODGH-${String(i + 101).padStart(3, "0")}`, i + 1),
    );
    await act(async () => emitAdminSnapshot());
    await clickTab("All Styles");
    const openCommitted = async () => {
      await act(async () => {
        renderer!.root
          .findByProps({ "data-testid": `admin-style-card-${committedRecord!.id}` })
          .findAllByType("button")
          .find((btn) => textContent(btn).trim() === "Edit Garment Option")!
          .props.onClick();
      });
    };
    // ODGH-099 is on page 2 under newest: go there to open it.
    await clickTestId("admin-style-pagination-next");
    assert.equal(summary(), "Showing 25–31 of 31");
    await openCommitted();
    await submitStyleForm();
    assert.equal(sortSelect().props.value, "newest");
    assert.equal(summary(), "Showing 25–31 of 31");
    assert.ok(cardIds().includes("ODGH-099"));

    await setSort("oldest");
    await openCommitted();
    await submitStyleForm();
    assert.equal(summary(), "Showing 1–24 of 31");
    assert.equal(cardIds()[0], "ODGH-099");
    await setSort("newest");
    extraAdminStyles = [];
    await act(async () => emitAdminSnapshot());
  }
} finally {
  await act(async () => renderer?.unmount());
  DesignStyleAuthorityService.subscribeToAdminRecords = originalSubscribe;
  DesignStyleAuthorityService.publish = originalPublish;
  DesignStyleCategoryService.subscribe = originalCategorySubscribe;
  useAppStore.setState(originalStoreState);
}

// ---------------------------------------------------------------------------
// Pure unit coverage: grouped outfit type options + gender defaults
// ---------------------------------------------------------------------------
type OutfitTypeEntries = NonNullable<(typeof DEFAULT_BUSINESS_SETTINGS)["outfitTypes"]>;
const defaultOutfitTypes: OutfitTypeEntries =
  DEFAULT_BUSINESS_SETTINGS.outfitTypes || [];
const outfitEntry = (
  id: string,
  name: string,
  gender: string | undefined,
  displayOrder?: number,
  enabled?: boolean,
): OutfitTypeEntries[number] =>
  ({ id, name, gender, displayOrder, enabled }) as unknown as OutfitTypeEntries[number];
const groupLabels = (groups: ReturnType<typeof resolveGroupedOutfitTypeOptions>) =>
  groups.map((group) => group.label);
const allOptionLabels = (
  groups: ReturnType<typeof resolveGroupedOutfitTypeOptions>,
) => groups.flatMap((group) => [...group.options]);
const BANNED_OUTFIT_LABEL = /\b(kaftan|knicker)/i;
const groupOptions = (
  groups: ReturnType<typeof resolveGroupedOutfitTypeOptions>,
  label: string,
) => [...(groups.find((group) => group.label === label)?.options ?? [])];
const assertNoDuplicatesWithinEachGroup = (
  groups: ReturnType<typeof resolveGroupedOutfitTypeOptions>,
  context: string,
) => {
  for (const group of groups) {
    const lower = group.options.map((label) => label.toLowerCase());
    assert.equal(
      new Set(lower).size,
      lower.length,
      `${context}: optgroup "${group.label}" must not repeat a label: ${group.options.join(", ")}`,
    );
  }
};

{
  // enabled !== false filtering: only explicitly disabled entries are dropped.
  const groups = resolveGroupedOutfitTypeOptions({
    businessSettings: {
      outfitTypes: [
        outfitEntry("a", "Alpha Set", "male", 1, true),
        outfitEntry("b", "Bravo Set", "male", 2, undefined),
        outfitEntry("c", "Charlie Set", "male", 3, false),
      ],
    },
    fallbackOutfitTypes: defaultOutfitTypes,
  });
  assert.deepEqual(groups, [
    { label: "Menswear", options: ["Alpha Set", "Bravo Set"] },
  ]);
}

{
  // displayOrder first, then alphabetical (missing displayOrder sorts last).
  const groups = resolveGroupedOutfitTypeOptions({
    businessSettings: {
      outfitTypes: [
        outfitEntry("z", "Zulu Set", "male", 1),
        outfitEntry("y", "Yankee Set", "male", 2),
        outfitEntry("b", "Bravo Set", "male", 2),
        outfitEntry("n", "No Order Set", "male", undefined),
        outfitEntry("a", "Alpha Set", "male", undefined),
      ],
    },
    fallbackOutfitTypes: defaultOutfitTypes,
  });
  assert.deepEqual(groups[0].options, [
    "Zulu Set",
    "Bravo Set",
    "Yankee Set",
    "Alpha Set",
    "No Order Set",
  ]);
}

{
  // customerCatalogueLabel normalization of names and the saved current value.
  const groups = resolveGroupedOutfitTypeOptions({
    businessSettings: {
      outfitTypes: [
        outfitEntry("k", "Kaftan", "male", 1),
        outfitEntry("s", "  Senator Set  ", "male", 2),
      ],
    },
    fallbackOutfitTypes: defaultOutfitTypes,
    currentValue: "  Knicker  ",
  });
  const labels = allOptionLabels(groups);
  assert.equal(
    labels.some((label) => BANNED_OUTFIT_LABEL.test(label)),
    false,
    `Normalized labels must not contain Kaftan/Knicker: ${labels.join(", ")}`,
  );
  assert.ok(labels.includes("Senator Set"));
  assert.equal(labels.every((label) => label === label.trim()), true);
}

{
  // Per-optgroup, case-insensitive deduplication: a label never repeats inside
  // one optgroup; shared ("unisex") labels are offered under BOTH Menswear and
  // Womenswear; "Other / Saved" never repeats a label offered earlier.
  const groups = resolveGroupedOutfitTypeOptions({
    businessSettings: {
      outfitTypes: [
        outfitEntry("m1", "Senator Set", "male", 1),
        outfitEntry("m2", "senator set", "male", 2),
        outfitEntry("u1", "SENATOR SET", "unisex", 3),
        outfitEntry("f1", "Senator Set", "female", 4),
        outfitEntry("f2", "Boubou", "female", 5),
        outfitEntry("c1", "boubou", "couple", 6),
        outfitEntry("fa1", "Family Collection", "family", 7),
        outfitEntry("o1", "family collection", "mystery", 8),
        outfitEntry("o2", "Custom Robe", undefined, 9),
      ],
    },
    fallbackOutfitTypes: defaultOutfitTypes,
    currentValue: "BOUBOU",
  });
  assertNoDuplicatesWithinEachGroup(groups, "per-group dedupe");
  assert.deepEqual(groups, [
    { label: "Menswear", options: ["Senator Set"] },
    { label: "Womenswear", options: ["SENATOR SET", "Boubou"] },
    { label: "Couple & Family", options: ["boubou", "Family Collection"] },
    { label: "Other / Saved", options: ["Custom Robe"] },
  ]);
}

{
  // Shared ("unisex") entries appear in BOTH Menswear and Womenswear, keep
  // the global displayOrder position inside each bucket, and are still
  // deduped case-insensitively within each bucket.
  const groups = resolveGroupedOutfitTypeOptions({
    businessSettings: {
      outfitTypes: [
        outfitEntry("senator-set", "Senator Set", "unisex", 1),
        outfitEntry("senator-shirt", "Senator Shirt", "male", 2),
        outfitEntry("standard-shirt", "Standard Shirt", "unisex", 3),
        outfitEntry("dup-shirt", "standard shirt", "male", 4),
        outfitEntry("dup-shirt-f", "STANDARD SHIRT", "female", 5),
        outfitEntry("top-only", "Top Only", "female", 6),
        outfitEntry("standard-dress", "Standard Dress", "unisex", 7),
        outfitEntry("long-dress", "Long Dress", "female", 8),
        outfitEntry("couple", "Couple Collection", "couple", 9),
      ],
    },
    fallbackOutfitTypes: defaultOutfitTypes,
    selectedGender: "male",
  });
  assertNoDuplicatesWithinEachGroup(groups, "unisex in both");
  assert.deepEqual(groups, [
    {
      label: "Menswear",
      options: ["Senator Set", "Senator Shirt", "Standard Shirt", "Standard Dress"],
    },
    {
      label: "Womenswear",
      options: ["Senator Set", "Standard Shirt", "Top Only", "Standard Dress", "Long Dress"],
    },
    { label: "Couple & Family", options: ["Couple Collection"] },
  ]);
  // A saved shared value is already offered, so no "Other / Saved" bucket.
  const withCurrent = resolveGroupedOutfitTypeOptions({
    businessSettings: {
      outfitTypes: [
        outfitEntry("standard-shirt", "Standard Shirt", "unisex", 1),
        outfitEntry("top-only", "Top Only", "female", 2),
      ],
    },
    fallbackOutfitTypes: defaultOutfitTypes,
    selectedGender: "female",
    currentValue: "standard shirt",
  });
  assert.deepEqual(withCurrent, [
    { label: "Womenswear", options: ["Standard Shirt", "Top Only"] },
    { label: "Menswear", options: ["Standard Shirt"] },
  ]);
}

{
  // Gender-first bucket ordering (selectedGender is trimmed + lowercased).
  const outfitTypes = [
    outfitEntry("m", "Senator Set", "male", 1),
    outfitEntry("f", "Long Dress", "female", 2),
    outfitEntry("c", "Couple Collection", "couple", 3),
    outfitEntry("fa", "Family Collection", "family", 4),
    outfitEntry("o", "Mystery Outfit", "other-gender", 5),
  ];
  const orderForWithShared = (selectedGender?: string) =>
    groupLabels(
      resolveGroupedOutfitTypeOptions({
        businessSettings: {
          outfitTypes: [
            outfitEntry("u", "Standard Shirt", "unisex", 1),
            outfitEntry("c", "Couple Collection", "couple", 2),
          ],
        },
        fallbackOutfitTypes: defaultOutfitTypes,
        selectedGender,
      }),
    );
  // A list with ONLY shared entries still renders both Menswear and
  // Womenswear, with the selected gender's bucket first.
  assert.deepEqual(orderForWithShared("male"), ["Menswear", "Womenswear", "Couple & Family"]);
  assert.deepEqual(orderForWithShared("unisex"), ["Menswear", "Womenswear", "Couple & Family"]);
  assert.deepEqual(orderForWithShared("female"), ["Womenswear", "Menswear", "Couple & Family"]);
  assert.deepEqual(orderForWithShared("couple"), ["Couple & Family", "Menswear", "Womenswear"]);
  assert.deepEqual(orderForWithShared("family"), ["Couple & Family", "Menswear", "Womenswear"]);
  const orderFor = (selectedGender?: string) =>
    groupLabels(
      resolveGroupedOutfitTypeOptions({
        businessSettings: { outfitTypes },
        fallbackOutfitTypes: defaultOutfitTypes,
        selectedGender,
      }),
    );
  const base = ["Menswear", "Womenswear", "Couple & Family", "Other / Saved"];
  assert.deepEqual(orderFor("male"), base);
  assert.deepEqual(orderFor(undefined), base);
  assert.deepEqual(orderFor("unisex"), base);
  assert.deepEqual(orderFor("female"), [
    "Womenswear",
    "Menswear",
    "Couple & Family",
    "Other / Saved",
  ]);
  assert.deepEqual(orderFor("  Female "), orderFor("female"));
  const coupleFirst = ["Couple & Family", "Menswear", "Womenswear", "Other / Saved"];
  assert.deepEqual(orderFor("couple"), coupleFirst);
  assert.deepEqual(orderFor("family"), coupleFirst);
  assert.deepEqual(orderFor("FAMILY"), coupleFirst);
  assert.deepEqual(orderFor("alien"), base);
}

{
  // "Other / Saved" preserves legacy/disabled saved values (e.g. Agbada) and
  // enabled entries whose gender is unknown/missing.
  const defaultsGroups = resolveGroupedOutfitTypeOptions({
    businessSettings: { outfitTypes: [] },
    fallbackOutfitTypes: defaultOutfitTypes,
    selectedGender: "male",
    currentValue: "Agbada",
  });
  const agbadaDefault = defaultOutfitTypes.find((entry) => entry.name === "Agbada");
  assert.equal(agbadaDefault?.enabled, false, "Agbada is disabled by default.");
  const otherBucket = defaultsGroups.find((group) => group.label === "Other / Saved");
  assert.deepEqual(otherBucket?.options, ["Agbada"]);
  assert.equal(
    allOptionLabels(defaultsGroups).filter((label) => label === "Agbada").length,
    1,
  );

  const legacyGroups = resolveGroupedOutfitTypeOptions({
    businessSettings: {
      outfitTypes: [
        outfitEntry("m", "Senator Set", "male", 1),
        outfitEntry("ag", "Agbada", "male", 2, false),
        outfitEntry("u1", "Legacy Wrapper", undefined, 3),
        outfitEntry("u2", "Ceremonial Robe", "ceremonial", 4),
      ],
    },
    fallbackOutfitTypes: defaultOutfitTypes,
    currentValue: "Agbada",
  });
  assert.deepEqual(legacyGroups, [
    { label: "Menswear", options: ["Senator Set"] },
    {
      label: "Other / Saved",
      options: ["Legacy Wrapper", "Ceremonial Robe", "Agbada"],
    },
  ]);

  // A saved value already offered in an earlier bucket is not repeated.
  const alreadyOffered = resolveGroupedOutfitTypeOptions({
    businessSettings: { outfitTypes: [] },
    fallbackOutfitTypes: defaultOutfitTypes,
    currentValue: "senator set",
  });
  assert.equal(
    alreadyOffered.some((group) => group.label === "Other / Saved"),
    false,
  );
}

{
  // getDefaultOutfitTypeForGender canonical defaults against the real defaults.
  const settings = { outfitTypes: [] };
  assert.equal(DEFAULT_ADMIN_STYLE_OUTFIT_TYPE, "Senator Set");
  assert.equal(
    getDefaultOutfitTypeForGender("female", settings, defaultOutfitTypes),
    "Long Dress",
  );
  assert.equal(
    getDefaultOutfitTypeForGender("couple", settings, defaultOutfitTypes),
    "Couple Collection",
  );
  assert.equal(
    getDefaultOutfitTypeForGender("family", settings, defaultOutfitTypes),
    "Family Collection",
  );
  assert.equal(
    getDefaultOutfitTypeForGender("male", settings, defaultOutfitTypes),
    "Senator Set",
  );
  assert.equal(
    getDefaultOutfitTypeForGender("unisex", settings, defaultOutfitTypes),
    "Senator Set",
  );
  assert.equal(
    getDefaultOutfitTypeForGender(undefined, settings, defaultOutfitTypes),
    "Senator Set",
  );
  assert.equal(
    getDefaultOutfitTypeForGender(" Female ", settings, defaultOutfitTypes),
    "Long Dress",
  );

  // Canonical default is matched case-insensitively.
  assert.equal(
    getDefaultOutfitTypeForGender(
      "female",
      {
        outfitTypes: [
          outfitEntry("mg", "Maxi Gown", "female", 1),
          outfitEntry("ld", "long dress", "female", 2),
        ],
      },
      defaultOutfitTypes,
    ),
    "Long Dress",
  );
  // Falls back to the first enabled entry in the gender group.
  assert.equal(
    getDefaultOutfitTypeForGender(
      "female",
      {
        outfitTypes: [
          outfitEntry("ld", "Long Dress", "female", 1, false),
          outfitEntry("mg", "Maxi Gown", "female", 3),
          outfitEntry("b", "Boubou", "female", 2),
        ],
      },
      defaultOutfitTypes,
    ),
    "Boubou",
  );
  // Female falls back to a shared ("unisex") entry when no female entry exists.
  assert.equal(
    getDefaultOutfitTypeForGender(
      "female",
      {
        outfitTypes: [
          outfitEntry("m", "Trouser", "male", 1),
          outfitEntry("sd", "Standard Dress", "unisex", 2),
        ],
      },
      defaultOutfitTypes,
    ),
    "Standard Dress",
  );
  // Finally falls back to the canonical default string.
  assert.equal(
    getDefaultOutfitTypeForGender(
      "couple",
      { outfitTypes: [outfitEntry("m", "Trouser", "male", 1)] },
      defaultOutfitTypes,
    ),
    "Couple Collection",
  );
  assert.equal(
    getDefaultOutfitTypeForGender(
      "male",
      { outfitTypes: [outfitEntry("f", "Boubou", "female", 1)] },
      defaultOutfitTypes,
    ),
    "Senator Set",
  );
}

{
  // Zero Kaftan/Knicker labels in the defaults and the resolved output.
  const defaultNames = defaultOutfitTypes.map((entry) => entry.name);
  assert.ok(defaultNames.length > 0);
  assert.deepEqual(
    defaultNames.filter((name) => BANNED_OUTFIT_LABEL.test(name)),
    [],
  );
  for (const selectedGender of ["male", "female", "couple", "family", "unisex"]) {
    const labels = allOptionLabels(
      resolveGroupedOutfitTypeOptions({
        businessSettings: DEFAULT_BUSINESS_SETTINGS,
        fallbackOutfitTypes: defaultOutfitTypes,
        selectedGender,
        currentValue: "Agbada",
      }),
    );
    assert.deepEqual(
      labels.filter((label) => BANNED_OUTFIT_LABEL.test(label)),
      [],
    );
    const groups = resolveGroupedOutfitTypeOptions({
      businessSettings: DEFAULT_BUSINESS_SETTINGS,
      fallbackOutfitTypes: defaultOutfitTypes,
      selectedGender,
      currentValue: "Agbada",
    });
    assertNoDuplicatesWithinEachGroup(groups, `defaults (${selectedGender})`);
    for (const shared of ["Senator Set", "Standard Shirt", "Standard Dress"]) {
      assert.ok(groupOptions(groups, "Menswear").includes(shared), `Menswear must offer ${shared}`);
      assert.ok(groupOptions(groups, "Womenswear").includes(shared), `Womenswear must offer ${shared}`);
      assert.equal(groupOptions(groups, "Couple & Family").includes(shared), false);
      assert.equal(groupOptions(groups, "Other / Saved").includes(shared), false);
    }
    assert.equal(groupOptions(groups, "Womenswear").includes("Senator Shirt"), false);
    assert.equal(groupOptions(groups, "Menswear").includes("Long Dress"), false);
  }
}

{
  // DEFAULT_BUSINESS_SETTINGS.outfitTypes sequential displayOrder (1..32) + new Womenswear labels
  assert.deepEqual(
    defaultOutfitTypes.map((entry) => entry.displayOrder),
    Array.from({ length: 32 }, (_, i) => i + 1),
  );
  // Shared Men & Women built-in outfit types.
  for (const [id, name] of [
    ["senator-set", "Senator Set"],
    ["standard-shirt", "Standard Shirt"],
    ["standard-dress", "Standard Dress"],
  ] as const) {
    const entry = defaultOutfitTypes.find((candidate) => candidate.id === id);
    assert.equal(entry?.name, name);
    assert.equal(entry?.gender, "unisex", `${name} must be shared (unisex)`);
    assert.equal(entry?.enabled, true, `${name} must be enabled`);
  }
  const defaultIds = defaultOutfitTypes.map((entry) => entry.id);
  assert.equal(new Set(defaultIds).size, defaultIds.length, "Default outfit type ids must be unique");
  assert.equal(
    defaultOutfitTypes.find((entry) => entry.name === "Agbada")?.enabled,
    false,
  );
  const womenswearNames = defaultOutfitTypes
    .filter(
      (entry) =>
        (entry.gender === "female" || entry.gender === "unisex") &&
        entry.enabled !== false,
    )
    .map((entry) => entry.name);
  for (const requiredLabel of [
    "Top Only",
    "Top & Trouser",
    "Top & Skirt",
    "Dress",
    "Standard Dress",
    "Long Dress",
    "Standard Skirt",
    "Long Skirt",
  ]) {
    assert.ok(
      womenswearNames.includes(requiredLabel),
      `DEFAULT_BUSINESS_SETTINGS must include Womenswear label "${requiredLabel}"`,
    );
  }
}

{
  // Legacy Firestore outfitTypes list merges with built-in defaults without resurrecting disabled entries
  const legacySavedOutfitTypes: OutfitTypeEntries = [
    outfitEntry("senator-set", "Senator Set", "male", 1, true),
    outfitEntry("agbada", "Agbada", "male", 2, false),
    outfitEntry("maxi-gown", "Maxi Gown", "female", 3, true),
    outfitEntry("midi-gown", "Midi Gown", "female", 4, true),
    outfitEntry("shift-dress", "Shift Dress", "female", 5, true),
    outfitEntry("boubou", "Boubou", "female", 6, true),
    outfitEntry("long-dress", "Long Dress", "female", 7, true),
    outfitEntry("kimono-set", "Kimono Set", "female", 8, true),
    outfitEntry("blouse", "Blouse", "female", 9, true),
    outfitEntry("top-skirt", "Top & Skirt", "female", 10, true),
    outfitEntry("wrapper-set", "Wrapper Set", "female", 11, true),
    outfitEntry("skirt-set", "Skirt Set", "female", 12, true),
    outfitEntry("palazzo-trouser", "Palazzo Trouser", "female", 13, true),
    outfitEntry("jumpsuit", "Jumpsuit", "female", 14, true),
  ];
  const merged = mergeOutfitTypesWithDefaults(
    legacySavedOutfitTypes,
    defaultOutfitTypes,
  );
  assert.equal(
    merged.find((entry) => entry.name === "Agbada")?.enabled,
    false,
    "Disabled saved Agbada must not be resurrected by merge",
  );
  // Saved single-gender built-in Senator Set is upgraded to shared (unisex),
  // keeping its saved displayOrder; the input array is not mutated.
  assert.deepEqual(
    merged.find((entry) => entry.id === "senator-set"),
    outfitEntry("senator-set", "Senator Set", "unisex", 1, true),
  );
  assert.equal(legacySavedOutfitTypes[0]?.gender, "male", "merge must not mutate saved settings");
  // Missing built-ins merge in once (Standard Shirt + Standard Dress as unisex).
  assert.equal(merged.filter((entry) => entry.id === "standard-shirt").length, 1);
  assert.equal(merged.find((entry) => entry.id === "standard-shirt")?.gender, "unisex");
  assert.equal(merged.find((entry) => entry.id === "standard-dress")?.gender, "unisex");
  assert.equal(merged.filter((entry) => entry.id === "senator-set").length, 1);
  const grouped = resolveGroupedOutfitTypeOptions({
    businessSettings: { outfitTypes: merged },
    fallbackOutfitTypes: defaultOutfitTypes,
    selectedGender: "female",
  });
  assert.equal(grouped[0]?.label, "Womenswear");
  const womenswearOptions = grouped[0]?.options ?? [];
  for (const label of [
    "Senator Set",
    "Standard Shirt",
    "Top Only",
    "Top & Trouser",
    "Dress",
    "Standard Dress",
    "Standard Skirt",
    "Long Skirt",
    "Shift Dress",
    "Blouse",
    "Palazzo Trouser",
    "Jumpsuit",
  ]) {
    assert.ok(
      womenswearOptions.includes(label),
      `Merged Womenswear dropdown must include "${label}"`,
    );
  }
  const allLabels = allOptionLabels(grouped);
  assert.equal(allLabels.includes("Agbada"), false);
  assert.equal(
    allLabels.some((label) => BANNED_OUTFIT_LABEL.test(label)),
    false,
  );
  assertNoDuplicatesWithinEachGroup(grouped, "merged legacy settings");
  for (const shared of ["Senator Set", "Standard Shirt", "Standard Dress"]) {
    assert.ok(groupOptions(grouped, "Menswear").includes(shared), `Merged Menswear must include "${shared}"`);
  }
}

{
  // Saved single-gender Standard Dress / Senator Set upgrade to unisex while
  // preserving an explicit enabled: false; non-shared entries and saved
  // "unisex"/"family" values are untouched; Standard Shirt merges once.
  const saved: OutfitTypeEntries = [
    outfitEntry("senator-set", "Senator Set", "male", 3, false),
    outfitEntry("standard-dress", "Standard Dress", "female", 7, true),
    outfitEntry("senator-shirt", "Senator Shirt", "male", 4, true),
    outfitEntry("long-dress", "Long Dress", "female", 8, true),
    outfitEntry("couple-collection", "Couple Collection", "family", 9, true),
  ];
  const merged = mergeOutfitTypesWithDefaults(saved, defaultOutfitTypes);
  assert.deepEqual(
    merged.slice(0, saved.length),
    [
      outfitEntry("senator-set", "Senator Set", "unisex", 3, false),
      outfitEntry("standard-dress", "Standard Dress", "unisex", 7, true),
      outfitEntry("senator-shirt", "Senator Shirt", "male", 4, true),
      outfitEntry("long-dress", "Long Dress", "female", 8, true),
      outfitEntry("couple-collection", "Couple Collection", "family", 9, true),
    ],
  );
  assert.equal(merged.filter((entry) => entry.id === "senator-set").length, 1);
  assert.equal(merged.filter((entry) => entry.id === "standard-shirt").length, 1);
  const grouped = resolveGroupedOutfitTypeOptions({
    businessSettings: { outfitTypes: merged },
    fallbackOutfitTypes: defaultOutfitTypes,
    selectedGender: "female",
  });
  assertNoDuplicatesWithinEachGroup(grouped, "upgrade merge");
  // Disabled Senator Set stays hidden everywhere.
  assert.equal(allOptionLabels(grouped).includes("Senator Set"), false);
  assert.ok(groupOptions(grouped, "Womenswear").includes("Standard Dress"));
  assert.ok(groupOptions(grouped, "Menswear").includes("Standard Dress"));
  assert.ok(groupOptions(grouped, "Womenswear").includes("Standard Shirt"));
  assert.ok(groupOptions(grouped, "Menswear").includes("Standard Shirt"));
  // Saved "unisex" stays unisex; an empty saved list returns the defaults.
  assert.equal(
    mergeOutfitTypesWithDefaults(
      [outfitEntry("standard-shirt", "Standard Shirt", "unisex", 2, true)],
      defaultOutfitTypes,
    ).filter((entry) => entry.id === "standard-shirt").length,
    1,
  );
  assert.deepEqual(mergeOutfitTypesWithDefaults([], defaultOutfitTypes), [...defaultOutfitTypes]);
}

{
  // Suit Jacket & Waistcoat / Suit Jacket / Crop Blazer built-in outfit types
  const byName = (name: string) => defaultOutfitTypes.find((entry) => entry.name === name);
  assert.equal(byName("Suit Jacket & Waistcoat")?.gender, "male");
  assert.equal(byName("Suit Jacket")?.gender, "unisex");
  assert.equal(byName("Crop Blazer")?.gender, "female");
  for (const name of ["Suit Jacket & Waistcoat", "Suit Jacket", "Crop Blazer"]) {
    assert.equal(byName(name)?.enabled, true, `${name} must be enabled`);
  }
  assert.deepEqual(
    ["suit-jacket-waistcoat", "suit-jacket", "crop-blazer"].map(
      (id) => defaultOutfitTypes.find((entry) => entry.id === id)?.name,
    ),
    ["Suit Jacket & Waistcoat", "Suit Jacket", "Crop Blazer"],
  );

  // Fresh install (no saved list) + legacy Firestore list that predates them.
  const savedLegacy: OutfitTypeEntries = [
    outfitEntry("senator-set", "Senator Set", "unisex", 1, true),
    outfitEntry("traditional-suit", "Traditional Suit", "male", 2, true),
    outfitEntry("blouse", "Blouse", "female", 3, true),
  ];
  for (const [label, source] of [
    ["defaults", DEFAULT_BUSINESS_SETTINGS.outfitTypes],
    ["legacy saved", mergeOutfitTypesWithDefaults(savedLegacy, defaultOutfitTypes)],
  ] as const) {
    const maleGroups = resolveGroupedOutfitTypeOptions({
      businessSettings: { outfitTypes: source },
      fallbackOutfitTypes: defaultOutfitTypes,
      selectedGender: "male",
    });
    const femaleGroups = resolveGroupedOutfitTypeOptions({
      businessSettings: { outfitTypes: source },
      fallbackOutfitTypes: defaultOutfitTypes,
      selectedGender: "female",
    });
    assert.equal(maleGroups[0]?.label, "Menswear", label);
    assert.ok(groupOptions(maleGroups, "Menswear").includes("Suit Jacket & Waistcoat"), `${label}: Menswear needs Suit Jacket & Waistcoat`);
    assert.ok(groupOptions(maleGroups, "Menswear").includes("Suit Jacket"), `${label}: Menswear needs Suit Jacket`);
    assert.equal(groupOptions(maleGroups, "Menswear").includes("Crop Blazer"), false, `${label}: Crop Blazer is not Menswear`);
    assert.equal(femaleGroups[0]?.label, "Womenswear", label);
    assert.ok(groupOptions(femaleGroups, "Womenswear").includes("Crop Blazer"), `${label}: Womenswear needs Crop Blazer`);
    assert.ok(groupOptions(femaleGroups, "Womenswear").includes("Suit Jacket"), `${label}: Suit Jacket is shared with Womenswear`);
    assert.equal(groupOptions(femaleGroups, "Womenswear").includes("Suit Jacket & Waistcoat"), false, `${label}: waistcoat set is Menswear only`);
    assertNoDuplicatesWithinEachGroup(maleGroups, `${label} male`);
    assertNoDuplicatesWithinEachGroup(femaleGroups, `${label} female`);
  }
  // Saved list that already carries an equivalent name does not get a duplicate.
  const dupMerged = mergeOutfitTypesWithDefaults(
    [outfitEntry("custom-sj", "suit jacket", "male", 1, true)],
    defaultOutfitTypes,
  );
  assert.equal(
    dupMerged.filter((entry) => entry.name.toLowerCase() === "suit jacket").length,
    1,
  );
  // A saved single-gender Suit Jacket is upgraded to shared (unisex).
  const upgraded = mergeOutfitTypesWithDefaults(
    [outfitEntry("suit-jacket", "Suit Jacket", "male", 5, true)],
    defaultOutfitTypes,
  );
  assert.equal(upgraded.find((entry) => entry.id === "suit-jacket")?.gender, "unisex");
}

{
  // Outfit type -> garment preset mapping (Garment Guidance sync)
  assert.deepEqual(getOutfitTypeGarmentPreset("Suit Jacket & Waistcoat"), ["suit_jacket", "waistcoat"]);
  assert.deepEqual(getOutfitTypeGarmentPreset("  suit jacket "), ["suit_jacket"]);
  assert.deepEqual(getOutfitTypeGarmentPreset("CROP BLAZER"), ["crop_blazer"]);
  for (const unmapped of ["Senator Set", "Shirt & Trouser", "Top Only", "", undefined]) {
    assert.equal(getOutfitTypeGarmentPreset(unmapped), undefined);
  }

  const draft = createDefaultDesignStyleDraft("style-x", 0);
  const jw = applyOutfitTypeToStyleDraft(draft, "Suit Jacket & Waistcoat");
  assert.equal(jw.outfitType, "Suit Jacket & Waistcoat");
  assert.deepEqual(getUnifiedStyleGarmentTypes(jw), ["suit_jacket", "waistcoat"]);
  assert.deepEqual(jw.fabricCapacityComposition.map((spec) => spec.garmentType), ["suit_jacket", "waistcoat"]);
  assert.deepEqual(jw.designStyleAuthority.referenceComposition, {
    status: "known",
    garmentTypes: ["suit_jacket", "waistcoat"],
  });
  assert.equal(draft.outfitType, "Senator Set", "must not mutate the input draft");

  const cb = applyOutfitTypeToStyleDraft(jw, "Crop Blazer");
  assert.deepEqual(getUnifiedStyleGarmentTypes(cb), ["crop_blazer"]);
  const sj = applyOutfitTypeToStyleDraft(cb, "Suit Jacket");
  assert.deepEqual(getUnifiedStyleGarmentTypes(sj), ["suit_jacket"]);

  // Unmapped outfit types only change the label and keep the garments.
  const senator = applyOutfitTypeToStyleDraft(jw, "Senator Set");
  assert.equal(senator.outfitType, "Senator Set");
  assert.deepEqual(getUnifiedStyleGarmentTypes(senator), ["suit_jacket", "waistcoat"]);
  const untouched = applyOutfitTypeToStyleDraft(draft, "Top Only");
  assert.deepEqual(untouched.fabricCapacityComposition, draft.fabricCapacityComposition);
  assert.deepEqual(untouched.designStyleAuthority.referenceComposition, draft.designStyleAuthority.referenceComposition);

  for (const name of Object.keys({
    "Suit Jacket & Waistcoat": 1,
    "Suit Jacket": 1,
    "Crop Blazer": 1,
  })) {
    assert.doesNotMatch(name, BANNED_OUTFIT_LABEL);
  }
}

console.log(
  "PASS: resolveGroupedOutfitTypeOptions grouping/dedupe/ordering/Other-Saved and getDefaultOutfitTypeForGender defaults",
);

console.log(
  "PASS: Add Design Style Admin UI defaults, zero-drift unchanged save, derived featuresMaleAndFemale, and styleApplicability controls",
);
