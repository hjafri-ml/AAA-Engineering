# Data Handling — Workbench Lite (Tier 1)

Workbench Lite runs entirely locally in your browser. It makes **no network calls** and stores working state only in your browser's `localStorage`, on the MobileLive engineer laptop. This guide covers the workspace modes, what may and may not be stored locally, how to delete client data, how to package outputs, and how to reset/wipe.

---

## 1. Workspace modes

The top-right **mode pill** and the banner under the header show the current mode. Switch modes in **Admin → Data Handling**.

| Mode | Use | Behaviour |
|---|---|---|
| **DEMO** (blue) | Demonstrations, training, internal practice. | Synthetic telecom/banking data only. Evidence packs carry a prominent **SIMULATED DATA** label. No real client data permitted. |
| **CLIENT** (red) | A live engagement with real client data. | Adds a persistent **CLIENT WORKSPACE — confidential** banner, lets you label the engagement, and replaces the simulated-data label on evidence with a **CLIENT-CONFIDENTIAL** label. |

**Rule:** real client data is only ever handled in **Client** mode, and only in the client workspace / `outputs` — never inside the synthetic demo packs.

---

## 2. What can and cannot be stored locally

**Allowed locally**
- The synthetic demo packs under `/data/demo-telecom`, `/data/demo-banking`, `/data/scenario-packs`.
- Engineer-entered working state (agent profile, autonomy inputs, risk matrix, scenario selection, test results, backlog) — held in browser `localStorage` only.
- Generated outputs (evidence pack, scorecard, test results, backlog, scenario inventory) saved into `/outputs`.

**Allowed only in Client mode, for the engagement duration**
- Client-specific profile and test evidence, kept in the client workspace / `outputs`, then moved to approved storage and removed from the laptop at closeout.

**Never**
- Real client PII inside the `/data/demo-*` packs.
- Credentials, secrets, or API keys anywhere in the workbench.
- Anything that must leave the device — the app has no transmission path; sharing is a manual, controlled step.

---

## 3. Deleting client data

1. In **Admin → Data Handling**, click **Wipe all local data** and confirm. This clears the saved workbench state and settings from this browser and resets to a clean **Demo** workspace.
2. Delete any client files you saved under `/outputs` (or the client workspace folder) once they have been moved to approved storage.
3. If the package was unzipped to a temporary location for the engagement, delete that copy.

Wiping affects only this browser's local storage; it cannot reach files you exported elsewhere — delete those manually.

---

## 4. Packaging outputs

1. Generate the deliverables (Evidence Generator → HTML/Markdown; Scorecard → JSON; Test Runner → `test_results.json`/CSV; Remediation → CSV/JSON; Scenario Library → `scenario_inventory.json`).
2. Save them into `/outputs` (or the client workspace folder).
3. Review for client-confidentiality and apply the documentation standards (naming, version, client-ready vs internal).
4. Move the client-ready set to approved storage, then **wipe** local data per section 3.

---

## 5. Reset vs Wipe

- **Demo Reset** (Admin → Demo Reset) restores the current vertical (or all verticals) to clean synthetic defaults — use between demos.
- **Wipe** (Admin → Data Handling) clears *all* local working state **and** settings and returns to a clean Demo workspace — use at engagement closeout or before sharing the package.

---

## 6. Folder-hygiene check

Run the static check before sharing the package or starting a new engagement to confirm the demo folders contain only the expected synthetic files:

```bash
node scripts/check-data-handling.js
```

It flags any unexpected file in `/data/demo-telecom` or `/data/demo-banking` (a sign client data may have been placed in a demo folder) and exits non-zero if it finds an issue.

---

*MobileLive does not provide legal certification or regulatory attestation. This workbench supports engineering assurance evidence only.*
