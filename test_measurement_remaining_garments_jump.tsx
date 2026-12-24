/**
 * Remaining-only garment jump strip below Required Measurements:
 * - Hidden on single-garment orders and onsite_physical.
 * - Renders directly after Required Measurements and before Calculated from height.
 * - Shows ONLY unfinished garments (never Done); top picker keeps all garments.
 * - Uses dedicated data-measurement-remaining-garment* hooks (never duplicating top hooks).
 * - Clicking a remaining pill switches garment and jumps scroll + focus to __shared__
 *   (when shared required fields remain) or to that garment's required group heading.
 * - Completing a garment removes its pill immediately; completing all removes the strip.
 */
import assert from "node:assert/strict";
import { createElement, useState } from "react";
import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { DormantFutureMeasurementStep } from "./src/components/DormantFutureMeasurementStep";
import type {
  FutureMeasurementStateV1,
  GarmentTypeStepSelection,
  MeasurementRiskRoute,
} from "./src/types";
import {
  createEmptyFutureMeasurementState,
  planMeasurementRequirements,
  reconcileFutureMeasurementState,
  setFutureMeasurementInput,
  setFutureMeasurementRoute,
} from "./src/utils/measurementBlueprint";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Run requestAnimationFrame synchronously with reduced motion so scroll/focus are deterministic.
(globalThis as { window?: unknown }).window = {
  requestAnimationFrame: (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  },
  cancelAnimationFrame: () => undefined,
  matchMedia: () => ({ matches: true }),
};

const shirtConstruction = {
  status: "resolved" as const,
  garmentType: "shirt" as const,
  components: [
    {
      componentKey: "shirt:shirt_construction:shirt_std_short",
      optionId: "shirt_std_short",
      selectionGroup: "shirt_construction" as const,
      priceCents: 1,
      price: 0.01,
    },
  ],
  totalPriceCents: 1,
  totalPrice: 0.01,
};

const shirtSelection: GarmentTypeStepSelection = {
  garmentTypes: ["shirt"],
  demographic: "male",
  constructionByGarment: { shirt: shirtConstruction },
};

const threeShirts = [
  { garmentKey: "base:shirt", garmentType: "shirt" as const },
  { garmentKey: "additional:shirt:1", garmentType: "shirt" as const },
  { garmentKey: "additional:shirt:2", garmentType: "shirt" as const },
];

const additionalConstructions = {
  schemaVersion: 1 as const,
  byGarmentKey: {
    "additional:shirt:1": shirtConstruction,
    "additional:shirt:2": shirtConstruction,
  },
};

type JumpEvent = {
  heading: string;
  kind: "scroll" | "focus";
  opts: unknown;
};

const buildPlan = (
  route: MeasurementRiskRoute | "onsite_physical",
  garments: typeof threeShirts,
) =>
  planMeasurementRequirements({
    route,
    garmentTypeSelection: shirtSelection,
    physicalGarments: garments,
    additionalGarmentConstructions: additionalConstructions,
  });

const fillRequirements = (
  startState: FutureMeasurementStateV1,
  plan: ReturnType<typeof buildPlan>,
  predicate: (req: ReturnType<typeof buildPlan>["requirements"][number]) => boolean,
) => {
  let next = startState;
  for (const requirement of plan.requirements.filter(
    (req) => req.section === "required" && req.directInput && predicate(req),
  )) {
    next = setFutureMeasurementInput({
      state: next,
      requirement,
      displayValue: requirement.measurementId === "total_height" ? 180 : 90,
    });
  }
  return reconcileFutureMeasurementState({ state: next, plan });
};

const mountHarness = (params: {
  initialState: FutureMeasurementStateV1;
  garments: typeof threeShirts;
  route: MeasurementRiskRoute | "onsite_physical";
}) => {
  const plan = buildPlan(params.route, params.garments);
  const events: JumpEvent[] = [];
  let latestState = reconcileFutureMeasurementState({ state: params.initialState, plan });

  const Harness = () => {
    const [state, setState] = useState(latestState);
    latestState = state;
    return createElement(DormantFutureMeasurementStep, {
      plan,
      state,
      physicalGarments: params.garments,
      onChange: (next: FutureMeasurementStateV1) => {
        const reconciled = reconcileFutureMeasurementState({ state: next, plan });
        latestState = reconciled;
        setState(reconciled);
      },
      onRouteChange: () => undefined,
      onBack: () => undefined,
      onContinue: () => undefined,
    });
  };

  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(createElement(Harness), {
      createNodeMock: (node) => {
        const heading = node.props?.["data-measurement-group-heading"];
        if (typeof heading !== "string") return null;
        return {
          scrollIntoView: (opts?: unknown) => events.push({ heading, kind: "scroll", opts }),
          focus: (opts?: unknown) => events.push({ heading, kind: "focus", opts }),
        };
      },
    });
  });

  const fillAndCommit = (
    predicate: (req: ReturnType<typeof buildPlan>["requirements"][number]) => boolean,
  ) => {
    const requiredInputs = plan.requirements.filter(
      (req) => req.section === "required" && req.directInput && predicate(req),
    );
    assert.ok(requiredInputs.length > 0, "expected at least one matching required field");
    for (const requirement of requiredInputs) {
      const value = requirement.measurementId === "total_height" ? "180" : "90";
      const groupKey = requirement.scope === "shared" ? "shared" : requirement.garmentKey;
      const requiredSection = renderer.root.findByProps({ "data-measurement-section": "required" });
      const group = requiredSection.findByProps({ "data-measurement-group": groupKey });
      const fieldWrapper = group.findByProps({
        "data-measurement-field": requirement.measurementId,
      });
      const input = fieldWrapper.findByType("input");
      act(() => {
        input.props.onChange({ target: { value } });
      });
    }
  };

  return {
    renderer,
    plan,
    events,
    getState: () => latestState,
    fillAndCommit,
  };
};

const orderedSectionTags = (renderer: ReactTestRenderer): string[] => {
  const tags: string[] = [];
  const walk = (node: ReactTestInstance | string) => {
    if (typeof node === "string") return;
    if (node.props?.["data-measurement-section"]) {
      tags.push(`section:${node.props["data-measurement-section"]}`);
    }
    if (node.props?.["data-measurement-remaining-garments-jump"] === "true") {
      tags.push("remaining-jump");
    }
    for (const child of node.children) {
      walk(child);
    }
  };
  walk(renderer.root);
  return tags;
};

// 1. Single-garment orders and onsite_physical do NOT render the bottom jump strip.
{
  const oneGarment = [threeShirts[0]];
  const singleState = setFutureMeasurementRoute(
    createEmptyFutureMeasurementState("high_risk", "cm"),
    "high_risk",
  );
  const single = mountHarness({
    initialState: singleState,
    garments: oneGarment,
    route: "high_risk",
  });
  assert.equal(
    single.renderer.root.findAllByProps({ "data-measurement-remaining-garments-jump": "true" })
      .length,
    0,
    "single-garment order hides the bottom jump strip",
  );

  const onsiteState = setFutureMeasurementRoute(
    createEmptyFutureMeasurementState("onsite_physical", "cm"),
    "onsite_physical",
  );
  const onsite = mountHarness({
    initialState: onsiteState,
    garments: threeShirts,
    route: "onsite_physical",
  });
  assert.equal(
    onsite.renderer.root.findAllByProps({ "data-measurement-remaining-garments-jump": "true" })
      .length,
    0,
    "onsite_physical hides the bottom jump strip",
  );
}

// 2 & 3. Empty shared required inputs: clicking another remaining pill switches garment
//        and jumps scroll + focus to __shared__.
{
  const baseState = setFutureMeasurementRoute(
    createEmptyFutureMeasurementState("high_risk", "cm"),
    "high_risk",
  );
  const h = mountHarness({
    initialState: baseState,
    garments: threeShirts,
    route: "high_risk",
  });

  assert.ok(
    h.plan.requirements.some((req) => req.inputSource === "calculated_average_factor"),
    "high_risk shirt plan includes calculated section",
  );
  const order = orderedSectionTags(h.renderer);
  const reqIdx = order.indexOf("section:required");
  const jumpIdx = order.indexOf("remaining-jump");
  const calcIdx = order.indexOf("section:calculated");
  assert.ok(reqIdx >= 0 && jumpIdx > reqIdx && calcIdx > jumpIdx, `unexpected DOM order: ${order}`);

  const strip = h.renderer.root.findByProps({ "data-measurement-remaining-garments-jump": "true" });
  // Ensure top picker hooks are NOT duplicated on the bottom strip.
  assert.equal(strip.findAllByProps({ "data-measurement-garment-picker": "true" }).length, 0);
  assert.equal(
    strip.findAll((node) => typeof node.props?.["data-measurement-garment"] === "string").length,
    0,
  );
  assert.equal(
    strip.findAll((node) => typeof node.props?.["data-measurement-go-to-next"] === "string").length,
    0,
  );
  assert.equal(
    strip.findAll((node) => node.props?.["data-measurement-guide-beam"] === "true").length,
    0,
  );

  h.events.length = 0;
  act(() => {
    strip
      .findByProps({ "data-measurement-remaining-garment": "additional:shirt:1" })
      .props.onClick();
  });
  assert.equal(h.getState().activeGarmentKey, "additional:shirt:1");
  assert.deepEqual(
    h.events.map((e) => [e.heading, e.kind]),
    [
      ["shared", "scroll"],
      ["shared", "focus"],
    ],
    "when shared required fields are empty, jump targets shared",
  );
  assert.equal((h.events[0].opts as { block?: string })?.block, "start");
  assert.deepEqual(h.events[1].opts, { preventScroll: true });
}

// 4, 5 & 6. Garment 1 Done + shared filled; Done pill excluded; click Garment 3 jumps to its heading;
//           completing Garment 3 removes its pill immediately; completing Garment 2 removes the strip.
{
  const plan = buildPlan("low_risk", threeShirts);
  const startState = setFutureMeasurementRoute(
    createEmptyFutureMeasurementState("low_risk", "cm"),
    "low_risk",
  );
  const sharedAndG1Done = fillRequirements(
    startState,
    plan,
    (req) => req.scope === "shared" || req.garmentKey === "base:shirt",
  );

  // Confirm test setup really leaves Garment 1 Done and Garments 2 & 3 incomplete.
  const g2Required = plan.requirements.filter(
    (req) => req.section === "required" && req.scope !== "shared" && req.garmentKey === "additional:shirt:1",
  );
  const g3Required = plan.requirements.filter(
    (req) => req.section === "required" && req.scope !== "shared" && req.garmentKey === "additional:shirt:2",
  );
  assert.ok(g2Required.length > 0 && g3Required.length > 0, "each additional shirt has required garment-specific fields");

  const h = mountHarness({
    initialState: { ...sharedAndG1Done, activeGarmentKey: "additional:shirt:1" },
    garments: threeShirts,
    route: "low_risk",
  });

  // Top picker keeps all 3 garments including Done Garment 1.
  const topPicker = h.renderer.root.findByProps({ "data-measurement-garment-picker": "true" });
  assert.equal(
    topPicker.findByProps({ "data-measurement-garment": "base:shirt" }).props[
      "data-measurement-garment-chip"
    ],
    "done",
  );
  assert.equal(
    topPicker.findAll((node) => typeof node.props?.["data-measurement-garment"] === "string")
      .length,
    3,
  );

  // Bottom strip excludes Done Garment 1 and shows only Garments 2 & 3.
  const stripBefore = h.renderer.root.findByProps({
    "data-measurement-remaining-garments-jump": "true",
  });
  assert.equal(
    stripBefore.findByProps({ "data-measurement-remaining-garments-total": "2" }).props.children,
    "2 garments left",
  );
  assert.equal(
    stripBefore.findAllByProps({ "data-measurement-remaining-garment": "base:shirt" }).length,
    0,
    "Done garment must not appear in the bottom jump strip",
  );
  assert.equal(
    stripBefore.findAllByProps({ "data-measurement-remaining-garment": "additional:shirt:1" })
      .length,
    1,
  );
  assert.equal(
    stripBefore.findAllByProps({ "data-measurement-remaining-garment": "additional:shirt:2" })
      .length,
    1,
  );

  // Click Garment 3 pill -> switches activeGarmentKey and jumps scroll + focus to Garment 3 heading.
  h.events.length = 0;
  act(() => {
    stripBefore
      .findByProps({ "data-measurement-remaining-garment": "additional:shirt:2" })
      .props.onClick();
  });
  assert.equal(h.getState().activeGarmentKey, "additional:shirt:2");
  assert.deepEqual(
    h.events.map((e) => [e.heading, e.kind]),
    [
      ["additional:shirt:2", "scroll"],
      ["additional:shirt:2", "focus"],
    ],
    "clicking Garment 3 jumps to its garment-specific Required Measurements heading",
  );
  assert.equal((h.events[0].opts as { block?: string })?.block, "start");
  assert.deepEqual(h.events[1].opts, { preventScroll: true });

  // Fill Garment 3's remaining required input -> Garment 3 pill disappears immediately.
  h.fillAndCommit((req) => req.scope !== "shared" && req.garmentKey === "additional:shirt:2");
  const stripAfterG3 = h.renderer.root.findByProps({
    "data-measurement-remaining-garments-jump": "true",
  });
  assert.equal(
    stripAfterG3.findByProps({ "data-measurement-remaining-garments-total": "1" }).props.children,
    "1 garment left",
  );
  assert.equal(
    stripAfterG3.findAllByProps({ "data-measurement-remaining-garment": "additional:shirt:2" })
      .length,
    0,
    "completed Garment 3 pill disappears immediately",
  );
  assert.equal(
    stripAfterG3.findAllByProps({ "data-measurement-remaining-garment": "additional:shirt:1" })
      .length,
    1,
  );

  // Click Garment 2 pill and fill its remaining required input -> entire strip unmounts.
  act(() => {
    stripAfterG3
      .findByProps({ "data-measurement-remaining-garment": "additional:shirt:1" })
      .props.onClick();
  });
  assert.equal(h.getState().activeGarmentKey, "additional:shirt:1");
  h.fillAndCommit((req) => req.scope !== "shared" && req.garmentKey === "additional:shirt:1");
  assert.equal(
    h.renderer.root.findAllByProps({ "data-measurement-remaining-garments-jump": "true" }).length,
    0,
    "bottom jump strip unmounts completely when all garments are Done",
  );
}

console.log("PASS: remaining-only garment jump strip placement, filtering, jump scroll/focus, and dismissal");
