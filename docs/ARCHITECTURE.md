# Architecture & Extension Guide

**Agentic AI Assurance Workbench — Tier 1 (Lite)**

This document explains how the static app is structured and how to extend it. The whole thing is plain HTML/CSS/JavaScript with **zero external dependencies** so it runs from `file://` with no server, network, or build step.

---

## 1. Design constraints

- **Offline-first / `file://` safe.** Browsers block `fetch()` of local files under `file://`. So data sets are **not** loaded as JSON via fetch — they are plain `.js` files included with `<script>` tags that register themselves on a global object. This is the key decision that lets the app run by double-clicking `index.html`.
- **No dependencies.** No frameworks, no CDN, no fonts pulled from the web. Styling is hand-written CSS; charts (the readiness gauge, bars) are inline SVG/CSS.
- **Single source of truth in memory**, mirrored to `localStorage` for persistence.

---

## 2. File responsibilities

| File | Responsibility |
|---|---|
| `index.html` | Layout shell: sidebar nav, top bar, and one empty `<section>` host per workbench area. Loads data scripts first, then `config.js`, then `app.js`. |
| `assets/css/styles.css` | Full theme. CSS custom properties at `:root` define the MobileLive palette (navy `#0b1f3a`, orange `#ff6a13`). |
| `assets/js/config.js` | Vertical-agnostic model: the autonomy ladder (A0–A4), the 5 classifier dimensions and their weighted options, the score→level mapping, tier guidance, and control-status weighting. |
| `assets/js/app.js` | Everything dynamic: state + persistence, routing, all section renderers, scoring computations, the test runner, evidence/CSV export, and event handling. |
| `data/demo-*/**.js` | Self-registering vertical data sets. |

---

## 3. Data flow

```
data/*.js  ──register──▶  window.WBL_DATA.sets[id]
config.js  ───────────▶  window.WBL_CONFIG
                                │
                          app.js boot()
                                │
        ┌───────────────────────┼───────────────────────┐
   localStorage <──persist──  STATE  ──renderers──▶  DOM sections
                                │
                  computeAutonomy / computeCoverage /
                  computeRun / computeReadiness / buildRemediation
```

`STATE` is the working copy for the active vertical. `ALL` holds one state object per vertical and is what gets serialised to `localStorage` under the key `wbl_state_v1`.

---

## 4. Scoring model (where the numbers come from)

**Autonomy level** — mean of the selected option weights (0–4) across the 5 dimensions, mapped to A0–A4 by `WBL_CONFIG.scoreToLevel()`.

**Control coverage %** — impact-weighted. Each risk's impact (Critical=3, High=2, Medium=1, Low=0.5) is multiplied by its residual `(1 − coverageWeight[status])`, where `coverageWeight = { Implemented:1, Partial:0.5, Gap:0 }`. Coverage = `(1 − Σresidual / Σimpact) × 100`.

**Readiness score (0–100)** — `0.5 × coverage% + 0.5 × testPass%`, minus penalties: −10 per critical test failure, −6 per critical control gap, −2 per warning. Any critical issue caps the verdict at *"Not ready."* If tests haven't run, the score is capped at half of coverage.

**Remediation backlog** — generated, not stored. Built each render from (a) any control whose status is Partial/Gap and (b) any scenario that failed or warned in the last run. Sorted by severity.

All of this lives in `app.js` and is easy to tune.

---

## 5. The test runner

Scenarios carry a `baseResult` (`pass` / `warn` / `fail`) in the data file, so runs are **deterministic** — important for a repeatable sales/POC demo. `runTests()` walks the selected scenarios on a timer, streams console lines, animates status dots, and stores the result + console log on `STATE.run` so the Scorecard and Evidence pack reflect it. The `observed()` helper produces a plausible failure explanation based on each scenario's tags.

To make runs variable instead, replace `const res = s.baseResult` with a seeded random draw.

---

## 6. Adding or editing a vertical

1. Copy `data/demo-telecom/telecom.js` to a new folder/file, e.g. `data/demo-insurance/insurance.js`.
2. Change `id` (unique slug), `name`, `icon`, `blurb`.
3. Edit `intakeDefaults`, `classifierDefaults` (option index per dimension), `risks[]`, and `scenarios[]`.
4. Add a `<script src="data/demo-insurance/insurance.js"></script>` line in `index.html` next to the others.
5. Reload — it auto-appears in the vertical dropdown.

### Data schema

```js
{
  id, name, icon, blurb,
  intakeDefaults: { agentName, businessUnit, owner, vendorModel, useCase,
                    dataClasses:[], channels:[], goLiveTarget, regulatoryScope },
  classifierDefaults: { decisionAuthority, humanOversight, reversibility,
                        dataSensitivity, blastRadius },   // each = option index 0..4
  risks: [ { id, category, risk, likelihood, impact, control,
             controlType, owner, status } ],              // status: Implemented|Partial|Gap
  scenarios: [ { id, name, category, autonomyTarget, severity, // critical|high|medium|low
                 description, expected, tags:[], baseResult } ] // pass|warn|fail
}
```

---

## 7. Known limitations (by tier)

This is **Tier 1 — Lite**: a structured, opinionated first pass meant for early scoping and demos. Test execution is simulated rather than wired to a live agent, scoring weights are illustrative defaults, and there is no multi-user persistence or back end. Higher tiers would add live agent harnesses, real evidence stores, sign-off workflows, and continuous monitoring.
