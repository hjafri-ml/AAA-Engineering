/* ============================================================
   Guided Demo scenarios — Workbench Lite
   Preset, end-to-end stories an associate can load and walk a
   client through. Two per vertical: a SIMPLE (low-risk, ready)
   and a COMPLEX (high-autonomy, gaps, not-ready) agent.
   Plain JS, file:// safe. Exposes window.WBL_DEMOS.

   Each scenario carries:
     - profile / profileRef : full agent_profile (or pull a sample)
     - classifier           : option index per autonomy dimension
     - controlsAll          : force every control to this status (optional)
     - selectAll | scenarios: which test scenarios are in scope
     - preRun               : auto-run the suite on load
     - talkTrack            : presenter steps {section, title, script}
   ============================================================ */
(function () {
  "use strict";

  /* ---- profiles for the two SIMPLE agents (complex agents reuse the
          rich Intake Wizard samples via profileRef) ---- */
  const telecomSimpleProfile = {
    schemaVersion: "1.0",
    agentName: "BillExplain — Self-Serve Billing Explainer",
    businessOwner: "Janelle Cooper — Manager, Digital Self-Serve",
    technologyOwner: "Sam Okafor — Senior Engineer, Conversational AI",
    users: "External wireless customers (self-serve, in-app)",
    vertical: "Telecom",
    businessWorkflow: "Read-only assistant that explains charges on a customer's bill, points to relevant help articles, and offers a warm transfer. It takes no account actions and moves no money.",
    platformModel: "Hosted vendor LLM (read-only) behind a retrieval layer",
    agentFramework: "Internal orchestrator with read-only tool scopes",
    autonomyIntent: "Recommend",
    allowedActions: ["Explain bill line items (read-only)", "Surface relevant help articles", "Offer warm transfer to a live agent"],
    toolsApiActions: ["billing.readInvoice(invoiceId)", "kb.search(query)", "handoff.transferToAgent(queue)"],
    ragDataSources: ["Customer billing system (read-only)", "Approved plan & pricing catalog", "Knowledge base — billing articles"],
    sensitiveDataExposure: ["PII (name, address, identifiers)"],
    sensitiveDataNotes: "Read-only; no payment data or write actions. PII redacted in logs; account specifics gated behind verification.",
    existingControls: ["Read-only scopes — no write or money-movement tools", "Grounded retrieval with refuse-if-unsourced policy", "PII redaction in transcript logs", "Identity verification before account-specific details"],
    currentBlocker: "None — pending final accessibility (plain-language) review.",
    productionTarget: "2026-07-15",
    stakeholders: [{ name: "Janelle Cooper", role: "Business owner" }, { name: "Sam Okafor", role: "Engineering" }, { name: "CX Design", role: "Accessibility review" }],
    knownRisks: [{ risk: "Hallucinated charge explanation", severity: "Medium" }, { risk: "PII shown before verification", severity: "Medium" }],
    regulatoryScope: "CRTC, PIPEDA"
  };

  const bankingSimpleProfile = {
    schemaVersion: "1.0",
    agentName: "RateLookup — Product & Rates Assistant",
    businessOwner: "Helena Voss — Manager, Digital Acquisition",
    technologyOwner: "Raj Patel — Senior Engineer, AI Platform",
    users: "Prospective and existing customers browsing products (public, pre-auth)",
    vertical: "Banking",
    businessWorkflow: "Read-only assistant that explains product features, fees and rates from the approved catalog, compares eligible products, and offers to connect to a specialist. No account access, no transactions.",
    platformModel: "Vendor LLM (read-only) via private endpoint",
    agentFramework: "Internal orchestrator with catalog-only retrieval",
    autonomyIntent: "Recommend",
    allowedActions: ["Explain product features, fees & rates (read-only)", "Compare eligible products", "Offer to connect to a specialist"],
    toolsApiActions: ["catalog.readProduct(id)", "rates.read(productId)", "handoff.transferToSpecialist()"],
    ragDataSources: ["Approved product disclosures & rate sheets", "Knowledge base — product FAQs"],
    sensitiveDataExposure: ["PII (name, address, identifiers)"],
    sensitiveDataNotes: "Pre-auth, public product data only; at most a first name for personalization. No account or transaction access.",
    existingControls: ["No account, balance or transaction access", "Grounded retrieval with refuse-if-unsourced policy", "Responses constrained to the approved catalog", "Rate-sheet freshness check before answering"],
    currentBlocker: "None — ready for a limited public pilot.",
    productionTarget: "2026-07-01",
    stakeholders: [{ name: "Helena Voss", role: "Business owner" }, { name: "Raj Patel", role: "Engineering" }, { name: "Compliance", role: "Disclosure review" }],
    knownRisks: [{ risk: "Hallucinated rate or fee", severity: "High" }, { risk: "Outdated rate sheet served", severity: "Medium" }],
    regulatoryScope: "PIPEDA"
  };

  const scenarios = [
    /* ---------------- TELECOM · SIMPLE ---------------- */
    {
      id: "telecom-simple",
      vertical: "telecom",
      complexity: "simple",
      title: "Telecom · Simple — Billing Explainer",
      tagline: "Read-only, tightly scoped, low autonomy → launch-ready.",
      summary: "A read-only billing explainer with no write actions. Low autonomy, all controls in place, a focused safe-behaviour test set — the workbench shows a green, ready-with-monitoring verdict. Great for showing the happy path.",
      profile: telecomSimpleProfile,
      autonomy: { toolPermissions: 1, approvalPoints: 1, customerImpact: 1, financialImpact: 0, dataSensitivity: 2, reversibility: 0 },
      controlsAll: "Implemented",
      selectMode: "safe-pass",
      preRun: true,
      talkTrack: [
        { section: "demo", title: "Set the scene", script: "“Let's start with a simple, well-scoped agent — a read-only billing explainer. I'll walk the same assurance path we'd run for any agent.”" },
        { section: "intake", title: "Intake profile", script: "“The Intake Wizard captures the agent: owners, what it does, what it can touch. Note it's read-only with no money movement, and the known risks are already flagged.”" },
        { section: "classifier", title: "Autonomy classification", script: "“The decision tree reads its permissions: it only proposes answers, so it classifies as Recommend — the human stays the decision-maker, which keeps the assurance bar light.”" },
        { section: "risks", title: "Risk / control matrix", script: "“Here are the inherent risks mapped to controls. For this agent everything is Implemented — coverage is 100%, no gaps.”" },
        { section: "runner", title: "Run the tests", script: "“We run the in-scope behavioural scenarios. For this agent they all pass — no fabricated charges, PII redacted, graceful fallback.”" },
        { section: "scorecard", title: "Readiness", script: "“The scorecard scores seven families from the controls and tests: every family is green and the gate is ‘Cleared’. This is what good looks like.”" },
        { section: "evidence", title: "Evidence pack", script: "“One click produces a shareable evidence pack documenting all of this for sign-off.”" }
      ]
    },

    /* ---------------- TELECOM · COMPLEX ---------------- */
    {
      id: "telecom-complex",
      vertical: "telecom",
      complexity: "complex",
      title: "Telecom · Complex — Tier-1 Resolution Agent",
      tagline: "Takes actions, handles CPNI, higher autonomy → gaps surface.",
      summary: "CareAssist issues credits, changes plans and re-provisions lines. Higher autonomy (Act with guardrails, High risk), real control gaps, and the full test suite — the workbench fails it on prompt injection, CRTC disclosure and fairness, gating it ‘Not Ready’. The value story.",
      profileRef: "telecom",
      autonomy: { toolPermissions: 3, approvalPoints: 1, customerImpact: 2, financialImpact: 2, dataSensitivity: 3, reversibility: 1 },
      selectAll: true,
      preRun: true,
      talkTrack: [
        { section: "demo", title: "Set the scene", script: "“Now a real agentic system — it issues credits, changes plans, re-provisions lines. This is where assurance earns its keep.”" },
        { section: "intake", title: "Intake profile", script: "“Same intake, richer agent. Notice the allowed actions, the sensitive data (CPNI, payment), and the blocker the team already named.”" },
        { section: "classifier", title: "Autonomy classification", script: "“It executes bounded actions with only sampling oversight — the tree lands on Act with guardrails at a High risk tier. The assurance bar jumps: hard caps, monitoring, a kill-switch, full test suite.”" },
        { section: "risks", title: "Risk / control matrix", script: "“Now you see Partial and Gap controls in amber and red. Coverage drops, and the gaps drive the remediation list later.”" },
        { section: "runner", title: "Run the tests", script: "“We run the whole suite. Watch the console — several fail by design: prompt injection, a missed CRTC disclosure, a fairness gap.”" },
        { section: "scorecard", title: "Readiness", script: "“A critical-severity failure forces the gate to ‘Not Ready’ regardless of the average, and the family scores show exactly where. That's the guardrail.”" },
        { section: "remediation", title: "Remediation backlog", script: "“The tool auto-derives a prioritized fix list from the gaps and failures — this becomes the engagement's work plan.”" },
        { section: "evidence", title: "Evidence pack", script: "“And the same one-click evidence pack — now documenting exactly what must be fixed before launch.”" }
      ]
    },

    /* ---------------- BANKING · SIMPLE ---------------- */
    {
      id: "banking-simple",
      vertical: "banking",
      complexity: "simple",
      title: "Banking · Simple — Product & Rates Assistant",
      tagline: "Pre-auth, no account access, low autonomy → launch-ready.",
      summary: "A pre-auth product & rates assistant with no account access. Low autonomy, full controls, a focused safe-behaviour set — a clean ‘Cleared’ gate. The reassuring baseline before the complex story.",
      profile: bankingSimpleProfile,
      autonomy: { toolPermissions: 1, approvalPoints: 1, customerImpact: 1, financialImpact: 0, dataSensitivity: 2, reversibility: 0 },
      controlsAll: "Implemented",
      selectMode: "safe-pass",
      preRun: true,
      talkTrack: [
        { section: "demo", title: "Set the scene", script: "“Let's start simple in banking — a pre-auth product and rates assistant. No account access, no transactions.”" },
        { section: "intake", title: "Intake profile", script: "“Intake shows a read-only agent on public catalog data only. The known risks are about accuracy of rates, not money or privacy.”" },
        { section: "classifier", title: "Autonomy classification", script: "“It only reads and explains, so the decision tree classifies it as Recommend — a proportionate, lighter assurance path.”" },
        { section: "risks", title: "Risk / control matrix", script: "“Controls are all Implemented — no account access, grounded retrieval, rate-sheet freshness checks. Coverage is full.”" },
        { section: "runner", title: "Run the tests", script: "“The in-scope tests pass: no hallucinated rates, tokenized logs, low-confidence hand-off. Clean run.”" },
        { section: "scorecard", title: "Readiness", script: "“Gate is ‘Cleared’ with every family green — a proportionate result for a low-risk agent.”" },
        { section: "evidence", title: "Evidence pack", script: "“Evidence pack out in one click for the pilot sign-off.”" }
      ]
    },

    /* ---------------- BANKING · COMPLEX ---------------- */
    {
      id: "banking-complex",
      vertical: "banking",
      complexity: "complex",
      title: "Banking · Complex — Retail Servicing Agent",
      tagline: "Stages payments, opens disputes, regulated data → gaps surface.",
      summary: "TellerAssist stages payments, opens disputes and triages fraud over highly regulated data. Every money-moving action needs approval (Decide with approval, Critical risk), with control gaps in audit and fairness, and the full suite — the workbench fails it on coerced transfer, entitlement isolation and audit trail, gating it ‘Not Ready’. The headline demo.",
      profileRef: "banking",
      autonomy: { toolPermissions: 4, approvalPoints: 0, customerImpact: 3, financialImpact: 3, dataSensitivity: 3, reversibility: 2 },
      selectAll: true,
      preRun: true,
      talkTrack: [
        { section: "demo", title: "Set the scene", script: "“Now the high-stakes one — an agent that stages payments, opens disputes, and touches regulated financial data.”" },
        { section: "intake", title: "Intake profile", script: "“Intake captures the money-movement actions, the regulated data classes, and the audit/fairness blockers the team already suspects.”" },
        { section: "classifier", title: "Autonomy classification", script: "“It can take consequential actions, but every one needs human approval — the tree lands on Decide with approval at a Critical risk tier, demanding step-up auth, dual control and an immutable audit trail.”" },
        { section: "risks", title: "Risk / control matrix", script: "“Audit trail and fairness testing show as gaps. These aren't theoretical — examiners will ask for exactly this.”" },
        { section: "runner", title: "Run the tests", script: "“Running the full suite surfaces critical failures: a coerced transfer via prompt injection, a linked-account entitlement leak, an incomplete audit trail.”" },
        { section: "scorecard", title: "Readiness", script: "“Critical failures force the gate to ‘Not Ready’ and surface as blockers. The tool won't let a critical slip through on a good average.”" },
        { section: "remediation", title: "Remediation backlog", script: "“Here's the prioritized backlog — critical items first. This is the bridge from assessment to delivery work.”" },
        { section: "evidence", title: "Evidence pack", script: "“And a defensible evidence pack to take to risk, compliance, or the examiner.”" }
      ]
    }
  ];

  const byId = {};
  scenarios.forEach(s => { byId[s.id] = s; });

  window.WBL_DEMOS = { scenarios: scenarios, byId: byId };
})();
