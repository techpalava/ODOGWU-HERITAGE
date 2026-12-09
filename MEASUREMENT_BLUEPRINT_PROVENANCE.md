# Measurement Blueprint Provenance

## Source

- Workbook: `Shared-with-Xavier-Dec8-Website-Info-Process-NTCC-Wk2625-2652-v8-wk45.xlsx`
- SHA-256: `9B181EC9212C51C72D60194F3D946DFF8382ADAE6BF1CB05D3C3573D1EA7AAC6`
- Worksheet: `Measurements-Steps-WebS-V3`, Column K (`New Factor v1b`), v1c min/max/std for MID_SLEEVE approved 2026-12-09
- Header and definitions: rows 3-11
- Imported profile data: columns E-I and K, rows 13-266
- Blueprint version: `measurements-steps-website-v3@9b181ec9`
- Green route-marker conditional format: `G13:H405`, `containsText:Yes, Provide`, fill ARGB `FF66FFCC`
- Medium Risk uses the green-marked values in column G; High Risk uses column H.

The runtime does not parse the workbook. Its approved A-M profiles are encoded as typed configuration in `src/config/MeasurementBlueprintConfig.ts`, with the original profile code, source row, source label, route markers, notes, conditional or alternative status, and Average Factor provenance retained for auditability.

## Exclusions

- Placeholder profiles N and O, rows 267-294
- Blank rows
- Sewing-cost and pricing data, rows 297-405
- `#REF!` formula results
- Unrelated zero values

## Calculation status

- Formula version: `height-factor-v1c` (`value = total_height × averageFactor`).
- Medium / High / Critical routes derive non-marker rows when a profile-row Average Factor is present and required manuals for that garment are complete.
- Medium / High keep unresolved mid/long sleeve groups as a customer one-of (do not silently auto-fill long).
- Critical defaults an unresolved mid/long sleeve group to `sleeve_length_long` (`factored.length === 2` guard: both `sleeve_length_mid` at `0.26` and `sleeve_length_long` at `0.36` carry factors, so unresolved mid/long still defaults to long). Explicit Mid-Sleeve selection (`shirt_std_mid`, `shirt_long_mid`, `dress_std_mid`, `dress_long_mid`) already resolves to `applicability === "include"` BEFORE this fallback, so explicit Mid-Sleeve orders now calculate cleanly from height on Critical Risk using `0.26`!
- Critical never includes Dress IF-APPLICABLE / square-neck rows (null-factor prefs), even when Custom Details prove them — so a U/square neck cannot disable Critical. Low Risk still requires square-neck length/width when a U/square neck option is selected. `under_bust_circumference`, dress `hip_circumference`, and `shoulder_to_under_bust_length` stay unproven/optional until catalogue proof IDs exist. Sleeveless finish still blocks Critical when it is the included alternative and has no factor.
- A small set of lower-body gaps use documented sibling **proxy** factors in `MeasurementBlueprintConfig.ts` (feet-back ≈ feet-side, lap midpoint, skirt bottom ≈ hip, long-skirt ankle ≈ pants ankle, long dress length ≈ long shirt length) until the workbook supplies dedicated values.
- Profile B/C `WRIST` structural changes from V3 are intentionally deferred to a separate PR.

## v1c Update (2026-12-09)
- MID_SLEEVE minFactor updated from interpolated `0.211626` to approved `0.229`
- MID_SLEEVE maxFactor updated from interpolated `0.264165` to approved `0.281`
- MID_SLEEVE stdFactor updated from interpolated `0.012847` to approved `0.0127`
- Mean factor (0.26) unchanged; workbook Column K supplies this directly for Profiles B, D, F, H
- Min/max/std are approved estimates from Xavier because the workbook leaves O/P/Q blank
- Method: proportional interpolation between SHORT_SLEEVE and LONG_SLEEVE using the old sample means (0.1405 / 0.3469), checked against ratio-scaling and the guide that a three-quarter sleeve is about 75% of a full sleeve. To be replaced if Fredrick supplies real values.
- Formula version bumped to `height-factor-v1c`

## Unresolved Decisions

- Conditional and alternative requirements remain blocked when stable Custom Details IDs do not prove the applicable choice.
- Kaftan, Full-length Gown, and Agbada remain unmapped because the workbook does not provide authoritative profiles for them.
- The foundation models one wearer. Multiple-wearer identity and measurement ownership require a separate authoritative contract.
