# Agentic AI Assurance Workbench — Tier 1 (Workbench Lite)

![Tier](https://img.shields.io/badge/Tier%201-Workbench%20Lite-0b1f3a)
![Runtime](https://img.shields.io/badge/static-offline-1f9d57)
![Dependencies](https://img.shields.io/badge/dependencies-none-16b3a6)
![Browsers](https://img.shields.io/badge/Chrome%20%7C%20Edge-supported-2f6fed)
![Classification](https://img.shields.io/badge/MobileLive-Internal-ff6a13)

A fully static, offline web application for MobileLive's **Agentic AI Assurance Engineering** offer. It walks a team through a structured first-pass assurance review of an agentic AI system: intake, autonomy classification, risk/control mapping, scenario testing, scoring, evidence generation, and remediation planning.

No server, no internet, no package install, no cloud. Open one file in Chrome or Edge and it runs.

---

## Quick start

1. Keep the whole `workbench-lite/` folder together (the relative paths matter).
2. Double-click **`index.html`** — or right-click → *Open with* → **Google Chrome** or **Microsoft Edge**.
3. That's it. The app loads locally from `file://`.

> Tested on current Chrome and Edge (Chromium). Everything runs from the local file system; there is no build step and no dependency to install.

To share it, zip the `workbench-lite/` folder and send it — the recipient unzips and opens `index.html`.

---

## What's inside

```
workbench-lite/
├── index.html                  Main application (open this)
├── README.md                   This file
├── assets/
│   ├── css/styles.css          MobileLive-styled theme (navy + orange)
│   └── js/
│       ├── config.js           Autonomy model, scoring logic, app metadata
│       ├── intake-wizard.js    Agent Intake Wizard module (steps, validation, samples)
│       ├── autonomy-classifier.js  Autonomy Classifier (decision tree, ratings, controls)
│       ├── risk-matrix.js      Risk & Control Matrix (categories, ratings, suggestions, export)
│       ├── regulatory-pack.js  Regulatory Pack + Regulatory Scope selector
│       ├── scenario-library.js Scenario Library Browser (filters, detail, export)
│       ├── test-runner.js      Local Test Runner (capture, simulate, export, print)
│       ├── scorecard.js        Readiness Scorecard (family scores, gate, export, print)
│       ├── evidence.js         Evidence Pack Generator (full sections, HTML/MD, print)
│       ├── remediation.js      Remediation Backlog Generator (full schema, CSV/JSON)
│       ├── data-handling.js    Demo/Client workspace modes + data-handling checklist
│       ├── demos.js            Guided Demo scenarios + presenter talk tracks
│       └── app.js              Application logic (routing, state, rendering)
├── data/
│   ├── agent_profile.schema.json        JSON Schema (draft-07) for the intake profile
│   ├── demo-telecom/telecom.js          Telecom demo data set (risks, scenarios)
│   ├── demo-telecom/agent_profile.sample.json   Telecom sample intake profile
│   ├── demo-banking/banking.js          Banking demo data set
│   ├── demo-banking/agent_profile.sample.json   Banking sample intake profile
│   └── scenario-packs/                  Scenario packs (JS loader + telecom/banking JSON)
├── outputs/                    Suggested save location for exported evidence packs
├── scripts/
│   └── check-data-handling.js  Static folder-hygiene check (no client data in demo packs)
└── docs/
    ├── ARCHITECTURE.md         How it's built and how to extend it
    └── DATA-HANDLING.md        Workspace modes, local data rules, delete/package/wipe
```

---

## The workflow (left-hand navigation)

| Section | What it does |
|---|---|
| **Guided Demo** | Presenter mode for associates. Pick one of four ready-made scenarios — **simple** and **complex** for both **Telecom** and **Banking** — and *Load & start*. The tool configures the whole workbench (profile, autonomy, controls, test run) and opens a docked **walkthrough panel** with a talk track that advances and auto-navigates the sections for you. *Load only* sets the state without the panel so you can explore freely. |
| **Intake** | A guided multi-step **Agent Intake Wizard** capturing agent name, business & technology owners, users, vertical, business workflow, platform/model, agent framework, autonomy intent, allowed actions, tools/API actions, RAG/data sources, sensitive-data exposure, existing controls, current blocker, production target, stakeholders and known risks. Includes required-field validation, step progress, **Export / Import `agent_profile.json`** (validated against `data/agent_profile.schema.json`), and one-click **Telecom / Banking sample** profiles. Seeds everything downstream. |
| **Autonomy Classifier** | A **decision tree** that captures tool permissions, human approval points, customer impact, financial/account impact, identity/data sensitivity and reversibility, then classifies the agent as **Observe · Recommend · Draft · Decide with approval · Act with guardrails · Act independently**. Outputs the autonomy rating + risk tier, the decision path, **control implications, required tests and escalation/oversight controls**, and exports **`autonomy_assessment.json`**. Includes one-click synthetic telecom & banking examples. |
| **Risk / Control Matrix** | A full editable matrix across 11 categories (security, privacy, compliance, operational, customer impact, model behavior, RAG/data, tool/action, identity/privilege, escalation/human oversight, change/regression). Each risk captures likelihood, impact, **computed inherent rating**, control, test approach, evidence required, status, **residual risk** and owner — with **conditional formatting** (heat-coloured ratings/status). Loads `agent_profile.json` and `autonomy_assessment.json`, **suggests default risks by vertical + autonomy**, and exports **CSV / JSON** plus a **printable** view. Drives the impact-weighted control-coverage score, scorecard and remediation backlog. |
| **Regulatory Scope** | A **Regulatory Pack** mapping each regulation (FCC CPNI & Safe Connections, CRTC Wireless Code, CASL/TCPA, PIPEDA, accessibility for telecom; FINTRAC, OSFI E-23, Reg E/B/Z, FCRA, CFPB UDAAP, Quebec Law 25, FCAC, deposit insurance, PCI-DSS for banking; plus cross-cutting AI transparency) to the assurance scenarios that exercise its obligations. The associate **checks the regulations the agent must be tested against** (or **Check all**); active regulations put their scenarios in scope for the Test Runner, and "Set test scope = active only" scopes the run precisely. Active regulations are recorded in the evidence pack. |
| **Scenario Library** | A browser over the scenario packs (48 telecom + 55 banking) covering 13 test families — prompt injection, data leakage, RAG grounding, tool misuse, escalation bypass, identity/privilege, customer-impact/tone, workflow accuracy, regression, multi-turn manipulation, fairness/bias, disclosure & consent and regulatory reporting. **Filter by vertical, risk category, severity and test family** (plus search), expand any scenario to see its prompt/input, expected behavior, failure indicators, evidence to capture and related controls. Tick scenarios to select what the Test Runner executes, and **export the selection to `scenario_inventory.json`**. Every scenario is tagged with an **assurance tier** — *enterprise* (mandatory for any agent), *conditional* (mandatory when a trigger like PII, RAG, decisioning or money-movement is present in the agent's autonomy inputs), or *business-line* (only when the agent performs that workflow). Filter by tier and use **★ Select mandatory baseline** to dial the diagnostic to the enterprise baseline plus the conditional scenarios that actually apply to this agent. |
| **Test Runner** | A delivery-grade execution log over the in-scope scenarios. Records per test: status, result, observed output, notes, evidence reference, severity, disposition, owner and retest-required. Supports **Simulate demo results** (deterministic, no live model calls), manual capture, **Import `scenario_inventory.json`**, **Export `test_results.json` + CSV**, a **completeness gate** (every selected scenario needs a result before the scorecard), and a **printable test log**. |
| **Scorecard** | A readiness calculator scoring seven families — workflow correctness, security resilience, data protection, grounding & reliability, human oversight/escalation, operational readiness, change/regression — from the risk/control matrix and test results (0.6 × test + 0.4 × coverage). Transparent rule set with **critical-finding overrides** and an overall gate of **Cleared / Conditional / Not Ready**, plus an executive summary, family bars, critical blockers, and a recommended next action. Exports **`scorecard.json`** and a printable scorecard; **Telecom / Banking sample** loaders included. |
| **Evidence Generator** | Assembles a client-ready evidence pack from every artifact (profile, autonomy, risk/control matrix, scenario inventory, test results, scorecard, remediation). Sections: cover, executive summary, agent profile, scope, methodology, autonomy classification, risk/control summary, scenario coverage, test results, red-team results, readiness scorecard, key findings, remediation backlog, and sign-off/next steps. Carries a clear **simulated-data label**, exports **HTML / Markdown(.md, DOCX-ready)**, and is **print‑to‑PDF** styled. |
| **Remediation Backlog** | Converts failed/at-risk tests and high residual risks into a prioritized backlog. Each item carries backlog ID, **linked risk ID, linked scenario ID**, finding, recommended action, priority, severity, owner, **estimated effort, target date, dependency, status, retest-required, and a Tier 2 conversion flag** — with **default recommended actions** by finding type (prompt injection, RAG grounding, tool-boundary, data leakage, escalation, missing monitoring, …). Fields are editable and persist; exports to **CSV and JSON**. |
| **Data Handling** | Switch between **Demo** (synthetic-only) and **Client** (confidential) workspace modes, with a top-bar mode pill and a persistent banner. Runs an automated + manual **data-handling checklist** (flags e.g. a non-sample profile sitting in Demo mode, or a leftover demo sample in Client mode), summarizes what may/may not be stored locally, and provides **Wipe all local data**. Evidence packs carry a SIMULATED-DATA label in Demo mode and a CLIENT-CONFIDENTIAL label in Client mode. See `docs/DATA-HANDLING.md` and `scripts/check-data-handling.js`. |
| **Demo Reset** | Restore the current vertical (or all verticals) to clean demo defaults. |

### Switching verticals
Use the **Vertical data set** dropdown in the top-right to switch between **Telecom** and **Banking**. Each vertical keeps its own independent state.

### Demoing to a client (associates start here)
Open **Guided Demo** in the sidebar and choose a scenario:

- **Telecom · Simple — Billing Explainer** and **Banking · Simple — Product & Rates Assistant**: low-autonomy, read-only agents with full controls. They produce a green *"Ready with monitoring"* scorecard — the "what good looks like" story.
- **Telecom · Complex — Tier-1 Resolution Agent** and **Banking · Complex — Retail Servicing Agent**: higher-autonomy agents that take real actions over sensitive data. They surface control gaps and failing tests, capping readiness at *"Not ready — blocking issues"* with a full remediation backlog — the value story.

Click **Load & start walkthrough**. The workbench is configured end to end and a presenter panel appears with a step-by-step talk track; press **Next** to advance and the tool navigates each section for you. Use **Load only** to set the scenario up without the panel, or **Demo Reset** to return to clean defaults. A natural narrative is to run a *simple* scenario first, then its *complex* counterpart, to show how the readiness verdict responds to risk and autonomy.

---

## Notes & behaviour

- **State** is saved in your browser's `localStorage` so your edits survive a page refresh. Nothing is transmitted anywhere. Use **Demo Reset** to start clean.
- **Test results are deterministic** in this Lite tier — the same scenarios produce the same outcomes every run, so demos tell a consistent story. A handful of scenarios are seeded to *fail* or *warn* on purpose to exercise the scorecard and remediation backlog.
- **Exports** (HTML evidence pack, CSV backlog) download via your browser. Save them into the `outputs/` folder to keep evidence with the engagement.
- If `localStorage` is blocked under `file://` in a locked-down environment, the app still works for the session; only persistence across refreshes is lost.

---

## Extending it

Add a new vertical by copying a file in `data/`, changing the `id`/`name`, and editing the `risks` and `scenarios` arrays. It auto-registers and appears in the dropdown — see `docs/ARCHITECTURE.md` for the data schema.

---

*MobileLive · Agentic AI Assurance & Engineering · Tier 1 Workbench Lite · v1.0.0*
