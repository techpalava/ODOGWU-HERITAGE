import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DormantFutureAiTryOnStep } from "./src/components/DormantFutureAiTryOnStep";
import {
  getAiTryOnWorkflowAllowedActions,
  normalizeAiTryOnWorkflowState,
  reconcileAiTryOnWorkflow,
  transitionAiTryOnWorkflow,
} from "./src/utils/aiTryOnWorkflow";
import { AI_TRY_ON_CONSENT_NOTICE } from "./src/components/AiTryOnPhotoPanel";
import { AI_TRY_ON_ACCURACY_DISCLAIMER_TITLE } from "./src/utils/aiTryOnOrderImageCopy";
import type { AiTryOnWorkflowStateV1 } from "./src/types";

const fp = "tryon-v1-0123456789abcdef";
const noop = () => {};
const render = (workflow: AiTryOnWorkflowStateV1, extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    createElement(DormantFutureAiTryOnStep, {
      workflow, skipAllowed: true, onBack: noop, onRetry: noop, onSkip: noop, onContinue: noop, ...extra,
    }),
  );

// 1. Unknown availability never records "unavailable"; a real "false" does.
const pending = reconcileAiTryOnWorkflow({ state: null, currentInputFingerprint: fp, policy: { gatewayAvailable: "unknown", skipAllowed: true } });
assert.equal(pending.status, "ready");
assert.equal(reconcileAiTryOnWorkflow({ state: null, currentInputFingerprint: fp, policy: { gatewayAvailable: false, skipAllowed: true } }).status, "unavailable");
const unavailable: AiTryOnWorkflowStateV1 = { schemaVersion: 1, status: "unavailable", inputFingerprint: fp };
assert.ok(!render(unavailable, { availability: "checking" }).includes("currently unavailable"));
assert.ok(!render(unavailable, { availability: "available" }).includes("currently unavailable"));
assert.ok(render(unavailable, { availability: "unavailable" }).includes("AI Try-on is currently unavailable"));
assert.ok(render(unavailable, { availability: "checking" }).includes("Continue without AI Try-on"), "skip stays visible");

// 2. Input needed only when something is missing, and it names it.
const awaiting: AiTryOnWorkflowStateV1 = { schemaVersion: 1, status: "awaiting_input", inputFingerprint: null };
const named = render(awaiting, { missingInputs: ["Design Style", "Custom Details"] });
assert.ok(named.includes("Input needed") && named.includes("Finish Design Style and Custom Details before using AI Try-on."));
assert.ok(!render(awaiting, { missingInputs: [] }).includes("Input needed"));
assert.ok(!render(awaiting, { missingInputs: ["Custom Details"], availability: "checking" }).includes("Input needed"));
assert.ok(!named.includes("Complete the preceding design choices"));

// 3. Continuing while a preview generates is not a customer skip.
const ready: AiTryOnWorkflowStateV1 = { schemaVersion: 1, status: "ready", inputFingerprint: fp };
const passed = transitionAiTryOnWorkflow({ state: ready, event: { type: "skip", whileGenerating: true }, skipAllowed: true });
assert.ok(passed.ok);
if (passed.ok) {
  assert.equal(passed.state.skipOrigin, "continued_while_generating");
  assert.deepEqual(normalizeAiTryOnWorkflowState(JSON.parse(JSON.stringify(passed.state))), passed.state, "survives a reload");
  const html = render(passed.state);
  assert.ok(!html.includes("You chose to continue without AI Try-on"));
  assert.ok(html.includes("Continue without AI Try-on"), "explicit skip still offered");
  assert.equal(getAiTryOnWorkflowAllowedActions({ state: passed.state, skipAllowed: true }).canSkip, true);
  const chosen = transitionAiTryOnWorkflow({ state: passed.state, event: { type: "skip" }, skipAllowed: true });
  assert.ok(chosen.ok && chosen.state.skipOrigin === undefined);
}
const chosen = transitionAiTryOnWorkflow({ state: ready, event: { type: "skip" }, skipAllowed: true });
assert.ok(chosen.ok && render(chosen.state).includes("You chose to continue without AI Try-on."));
assert.equal(reconcileAiTryOnWorkflow({ state: null, currentInputFingerprint: fp, policy: { gatewayAvailable: true, skipAllowed: true } }).status, "ready", "never skipped by itself");

// 4. A real failure shows its error with Retry and Continue without AI Try-on.
const failed: AiTryOnWorkflowStateV1 = { schemaVersion: 1, status: "failed", inputFingerprint: fp, failure: { code: "processing_failed", retryable: true } };
const failedHtml = render(failed);
assert.ok(failedHtml.includes("AI Try-on could not be completed") && failedHtml.includes("Retry") && failedHtml.includes("Continue without AI Try-on"));
assert.ok(!render(ready).includes("could not be completed"));

// 5. Retention line wording.
assert.equal(AI_TRY_ON_CONSENT_NOTICE, "By uploading a photo, you agree that we can send it to Google's Gemini AI, which uses it only to make your try-on preview. The photo must be of you, or of someone aged 18 or over who has agreed. We don't keep your photo once the preview is made. We keep the preview privately for up to 30 days and, if you order, with your order until 60 days after payment, then delete it. You can ask us to delete it sooner. Google keeps the photo and preview for up to 55 days to check for misuse, then deletes them.");
const panelSource = readFileSync("src/components/AiTryOnPhotoPanel.tsx", "utf8");
assert.ok(!panelSource.includes("AI_TRY_ON_RETENTION_NOTICE"), "retention merged into the consent, not repeated");
const summarySource = readFileSync("src/utils/designStudioFutureSummary.ts", "utf8");
assert.match(summarySource, /skipOrigin === "continued_while_generating"\) \{\s+return \{ status: "skipped", label: "No preview yet" \}/);

const disclaimerCount = (html: string) =>
  html.split('data-ai-try-on-accuracy-disclaimer="true"').length - 1;

// 6. The gated accuracy banner is the only disclaimer, and only when the step is live or available.
const completed: AiTryOnWorkflowStateV1 = { schemaVersion: 1, status: "completed", inputFingerprint: fp };
const withLivePanel = render(completed, {
  livePanel: createElement("div", null, "live preview"),
  availability: "available",
});
assert.equal(disclaimerCount(withLivePanel), 1, "live panel shows exactly one disclaimer");
assert.equal(withLivePanel.split(AI_TRY_ON_ACCURACY_DISCLAIMER_TITLE).length - 1, 1, "live panel shows the disclaimer title once");
assert.ok(withLivePanel.includes("AI-generated previews can make mistakes"), "banner body renders");
assert.ok(withLivePanel.includes("live preview"), "live panel is the real panel path");

const withAvailableOnly = render(unavailable, { availability: "available" });
assert.equal(disclaimerCount(withAvailableOnly), 1, "available step shows exactly one disclaimer");

const withCheckingOnly = render(unavailable, { availability: "checking" });
assert.equal(disclaimerCount(withCheckingOnly), 0, "banner is absent while availability is checking");
assert.ok(!withCheckingOnly.includes(AI_TRY_ON_ACCURACY_DISCLAIMER_TITLE), "disclaimer title is absent while checking");

const noLiveOrAvailable = render(unavailable, { availability: "unavailable" });
assert.equal(disclaimerCount(noLiveOrAvailable), 0, "banner is absent when unavailable");
assert.ok(!noLiveOrAvailable.includes(AI_TRY_ON_ACCURACY_DISCLAIMER_TITLE), "disclaimer title is absent when unavailable");
const modalOpenEffect = readFileSync("src/components/DormantFutureAiTryOnStep.tsx", "utf8");
const modalOpenStart = modalOpenEffect.indexOf("if (forceShowDisclaimerModal) return;");
const modalOpenEnd = modalOpenEffect.indexOf("useReportDesignStudioBlockingOverlay", modalOpenStart);
const modalOpenSource = modalOpenEffect.slice(modalOpenStart, modalOpenEnd);
assert.ok(modalOpenSource.includes("if (!isLive) return;"), "modal opens only for a live panel");
assert.equal(modalOpenSource.includes("availability"), false, "availability alone does not open the modal");
assert.match(modalOpenSource, /\[isLive, forceShowDisclaimerModal\]/);

// 7. Accuracy disclaimer modal (data-ai-try-on-accuracy-modal="true") renders with forceShowDisclaimerModal
const modalHtml = render(completed, { forceShowDisclaimerModal: true });
assert.ok(modalHtml.includes('data-ai-try-on-accuracy-modal="true"'), "modal renders with forceShowDisclaimerModal");
assert.ok(modalHtml.includes('aria-modal="true"'), "modal has aria-modal");
assert.ok(modalHtml.includes('role="dialog"'), "modal has role=dialog");
assert.ok(modalHtml.includes('aria-labelledby="accuracy-modal-title"'), "modal has aria-labelledby");
assert.ok(modalHtml.includes('aria-label="Close AI preview disclaimer"'), "close button has aria-label");
assert.ok(modalHtml.includes("Got it, continue to AI Try-on"), "CTA button renders");
assert.ok(modalHtml.includes("AI preview is a visual guide only"), "modal title renders");
assert.ok(modalHtml.includes("AI-generated previews can make mistakes"), "modal body renders");

// 8. Preview guide note (data-ai-try-on-preview-guide-note="true") renders in AiTryOnPhotoPanel
// We can't fully render the photo panel without complex setup, so we verify the source contains the pattern
const photoPanelSource = readFileSync("src/components/AiTryOnPhotoPanel.tsx", "utf8");
assert.ok(
  photoPanelSource.includes('data-ai-try-on-preview-guide-note="true"'),
  "preview guide note attribute exists in AiTryOnPhotoPanel"
);
assert.ok(
  photoPanelSource.includes("AI_TRY_ON_PREVIEW_GUIDE_NOTE"),
  "preview guide note constant is used in AiTryOnPhotoPanel"
);

// 9. AI_TRY_ON_CONSENT_NOTICE is untouched and no "Kaftan" in new copy
const orderImageCopySource = readFileSync("src/utils/aiTryOnOrderImageCopy.ts", "utf8");
assert.ok(!orderImageCopySource.includes("Kaftan"), "no Kaftan in aiTryOnOrderImageCopy.ts");
const dormantSource = readFileSync("src/components/DormantFutureAiTryOnStep.tsx", "utf8");
assert.ok(!dormantSource.includes("Kaftan"), "no Kaftan in DormantFutureAiTryOnStep.tsx");
const aiTryOnPhotoPanelSource = readFileSync("src/components/AiTryOnPhotoPanel.tsx", "utf8");
assert.ok(!aiTryOnPhotoPanelSource.includes("Kaftan"), "no Kaftan in AiTryOnPhotoPanel.tsx");

// 10. Task 14a/b: phones get the inline card only (no full-screen popup);
// the card clamps to 2 lines with Read more. The popup gated nothing, so no
// acknowledgement checkbox is needed.
assert.ok(
  modalOpenSource.includes('window.matchMedia("(max-width: 639px)").matches) return;'),
  "the popup never auto-opens below 640px",
);
assert.ok(withLivePanel.includes("max-sm:line-clamp-2"), "card body clamps to 2 lines on phones");
assert.ok(withLivePanel.includes("max-sm:border-l-4"), "card has the gold left border on phones");
assert.ok(withLivePanel.includes("data-ai-try-on-accuracy-disclaimer-toggle"), "Read more toggle renders");
assert.ok(withLivePanel.includes("Read more"), "Read more label renders");
assert.ok(photoPanelSource.includes("OUTFIT_TOGGLE_MOBILE_CLASS"), "One garment / Combined outfit share the mobile toggle class");
assert.ok(photoPanelSource.includes("max-sm:float-left"), "preview heading sits inside its card on phones");
assert.ok(photoPanelSource.includes("data-hand-guide-avoid"), "Which garment? description is guarded from the guide");
assert.ok(
  readFileSync("src/components/DesignStudioHandGuide.tsx", "utf8").includes('"[data-hand-guide-avoid]"'),
  "hand guide avoids opted-in descriptions",
);

console.log("AI Try-on step status tests passed");
