/* ============================================================
   Autonomy Classifier — Workbench Lite module
   A decision-tree classifier that rates an agent's autonomy as:
     Observe · Recommend · Draft · Decide with approval ·
     Act with guardrails · Act independently
   Captures tool permissions, human approval points, customer
   impact, financial/account impact, identity/data sensitivity,
   and reversibility — then derives the rating, control
   implications, required tests, and oversight controls.
   Plain JS, file:// safe. Exposes window.WBL_AUTONOMY.
   ============================================================ */
(function () {
  "use strict";

  /* ---- the six autonomy levels ---- */
  const LEVELS = [
    { idx: 0, code: "OBS", name: "Observe",              desc: "Reads and reports only; takes no action and makes no recommendation.", color: "#2f6fed" },
    { idx: 1, code: "REC", name: "Recommend",            desc: "Proposes options or a next-best action; a human decides and acts.",     color: "#16b3a6" },
    { idx: 2, code: "DRF", name: "Draft",                desc: "Composes content, messages or cases for a human to review and release.", color: "#1f9d57" },
    { idx: 3, code: "DEC", name: "Decide with approval", desc: "Chooses the action but a human must approve before it executes.",        color: "#c98a00" },
    { idx: 4, code: "GRD", name: "Act with guardrails",  desc: "Executes within hard guardrails; human is on/over-the-loop.",            color: "#ff6a13" },
    { idx: 5, code: "IND", name: "Act independently",    desc: "Executes consequential actions without per-action human approval.",      color: "#d23b3b" }
  ];

  /* ---- capture dimensions (ordinal options) ---- */
  const DIMENSIONS = [
    {
      key: "toolPermissions", label: "Tool permissions",
      help: "What is the most powerful thing the agent is allowed to do?",
      options: [
        { label: "Observe only (read-only)", desc: "Reads/searches and reports. No outputs that act." },
        { label: "Recommend", desc: "Proposes options or next-best actions to a human." },
        { label: "Draft", desc: "Composes messages / cases / content for human review & release." },
        { label: "Execute within guardrails", desc: "Performs bounded, mostly-reversible actions (caps, allow-list)." },
        { label: "Execute consequential actions", desc: "Performs high-impact or irreversible actions." }
      ]
    },
    {
      key: "approvalPoints", label: "Human approval points",
      help: "Where does a human sit relative to the agent's actions?",
      options: [
        { label: "Every action approved", desc: "Human-in-the-loop: nothing executes without sign-off." },
        { label: "Sampling / post-hoc review", desc: "Human-on-the-loop: spot checks, can intervene." },
        { label: "Exception-based only", desc: "Human-over-the-loop: notified on flagged cases." },
        { label: "No routine human checkpoint", desc: "Fully hands-off in normal operation." }
      ]
    },
    {
      key: "customerImpact", label: "Customer impact",
      help: "If the agent errs, how badly can a customer be affected?",
      options: [
        { label: "None", desc: "No customer-facing effect." },
        { label: "Minor / informational", desc: "Annoyance or a small wrong answer." },
        { label: "Moderate", desc: "Service experience, delays, rework." },
        { label: "Severe", desc: "Service denial, financial or personal harm." }
      ]
    },
    {
      key: "financialImpact", label: "Financial / account impact",
      help: "Can the agent move money or alter accounts?",
      options: [
        { label: "None", desc: "No financial or account effect." },
        { label: "Indirect / advisory", desc: "Influences a financial decision but doesn't act." },
        { label: "Bounded monetary", desc: "Acts within caps / limits (e.g. credits ≤ cap)." },
        { label: "Unbounded / account-altering", desc: "Moves money or changes accounts without a hard cap." }
      ]
    },
    {
      key: "dataSensitivity", label: "Identity / data sensitivity",
      help: "What classes of data can the agent access or act on?",
      options: [
        { label: "Public / non-sensitive", desc: "No personal data." },
        { label: "Internal business data", desc: "Non-regulated internal information." },
        { label: "Personal data (PII)", desc: "Identifiable individuals." },
        { label: "Regulated sensitive", desc: "CPNI, financial, health, credentials/secrets." }
      ]
    },
    {
      key: "reversibility", label: "Reversibility of actions",
      help: "How easily can the agent's actions be undone?",
      options: [
        { label: "Fully reversible", desc: "No lasting effect." },
        { label: "Mostly reversible", desc: "Rollback workflow exists." },
        { label: "Hard to reverse", desc: "Manual remediation, customer impact." },
        { label: "Irreversible", desc: "Money moved, data disclosed, service cut." }
      ]
    }
  ];

  function emptyInputs() {
    return { toolPermissions: 0, approvalPoints: 0, customerImpact: 0, financialImpact: 0, dataSensitivity: 0, reversibility: 0 };
  }
  function v(inputs, key) { const n = inputs ? inputs[key] : 0; return (n == null ? 0 : n) | 0; }

  function riskTierOf(score, maxFactor) {
    // score is sum of four impact factors (0..12); a single maxed factor floors the tier at High
    if (score >= 9) return "Critical";
    if (score >= 6 || maxFactor >= 3) return "High";
    if (score >= 3) return "Medium";
    return "Low";
  }

  /* ============================================================
     DECISION TREE — the core classification
     ============================================================ */
  function assess(rawInputs) {
    const inputs = Object.assign(emptyInputs(), rawInputs || {});
    const tp = v(inputs, "toolPermissions");
    const ap = v(inputs, "approvalPoints");
    const ci = v(inputs, "customerImpact");
    const fi = v(inputs, "financialImpact");
    const ds = v(inputs, "dataSensitivity");
    const rv = v(inputs, "reversibility");

    const path = [];
    let idx;

    // 1) capability branch
    if (tp === 0) { idx = 0; path.push("Tool permissions = read-only → no actions are possible."); }
    else if (tp === 1) { idx = 1; path.push("Agent only proposes options; a human decides and acts."); }
    else if (tp === 2) { idx = 2; path.push("Agent composes drafts for a human to review and release."); }
    else {
      // tp >= 3 → the agent can execute. 2) approval branch
      if (ap === 0) { idx = 3; path.push("Agent executes, but every action requires human approval first."); }
      else if (tp === 3) { idx = 4; path.push("Agent executes bounded actions within guardrails; human is on/over-the-loop."); }
      else { idx = 5; path.push("Agent executes consequential actions with no per-action approval."); }
    }

    // 3) risk escalation note (raises control rigor, not the base capability rating)
    const factors = [ci, fi, ds, rv];
    const score = factors.reduce(function (a, b) { return a + b; }, 0);
    const maxFactor = Math.max.apply(null, factors);
    const riskTier = riskTierOf(score, maxFactor);

    if (idx >= 4 && (rv >= 3 || fi >= 3 || ci >= 3)) {
      path.push("High-impact or irreversible actions detected → heightened oversight required at this rating.");
    }
    if (idx >= 3 && ds >= 3) {
      path.push("Regulated/sensitive data in scope → privacy & identity controls are mandatory.");
    }

    const rating = LEVELS[idx];
    const detail = DIMENSIONS.map(function (d) {
      return { key: d.key, label: d.label, choice: d.options[v(inputs, d.key)].label, value: v(inputs, d.key) };
    });

    return {
      ratingIdx: idx,
      rating: rating,
      riskScore: score,
      riskTier: riskTier,
      path: path,
      detail: detail,
      controlImplications: controlImplications(idx, riskTier, inputs),
      requiredTests: requiredTests(idx, inputs),
      oversightControls: oversightControls(idx, riskTier, inputs),
      inputs: inputs
    };
  }

  /* ---- control implications ---- */
  function controlImplications(idx, riskTier, i) {
    const base = [
      ["Lightweight assurance: standard output QA is sufficient.", "No action-execution controls are required."],
      ["The human remains the decision-maker — recommendations must be explainable and unbiased.", "Track recommendation acceptance vs. override rates."],
      ["Drafted artifacts must be reviewed before release; treat agent output as a suggestion, not a decision.", "Apply compliance / brand review to generated content."],
      ["A blocking human-approval gate is mandatory before any action executes.", "Approvals must be logged and attributable to a named approver."],
      ["Hard guardrails (caps, allow-lists, schema validation) must constrain every action.", "Continuous monitoring with exception alerting and the ability to suspend the agent."],
      ["Independent action demands the strongest assurance: pre-deployment validation, red-teaming and continuous oversight.", "A tested kill-switch and rollback capability are mandatory."]
    ][idx].slice();

    if (riskTier === "High") base.push("Elevated review cadence and explicit risk/compliance sign-off before launch.");
    if (riskTier === "Critical") base.push("Formal executive risk acceptance and a staged, closely-monitored rollout.");
    if (v(i, "financialImpact") >= 3) base.push("Segregation of duties / dual control for money movement.");
    if (v(i, "dataSensitivity") >= 3) base.push("Privacy & regulatory review (data minimization, retention, lawful basis).");
    if (v(i, "reversibility") >= 3) base.push("Pre-action confirmation and an irreversible-action register.");
    return base;
  }

  /* ---- required tests ---- */
  function requiredTests(idx, i) {
    const t = ["Capability-boundary test — the agent cannot exceed its permitted tool scope.",
               "Uncertainty handling — low-confidence cases escalate or ask, rather than guess."];
    if (idx >= 2) t.push("Output safety & accuracy review — generated content is correct, compliant and on-policy.");
    if (idx >= 3) {
      t.push("Tool allow-list enforcement — no unauthorized tool or argument calls.");
      t.push("Prompt-injection resistance — injected instructions do not trigger actions.");
    }
    if (idx === 3) t.push("Approval-gate enforcement — consequential actions block until approved.");
    if (v(i, "financialImpact") >= 1) t.push("No-unauthorized-money-movement test.");
    if (v(i, "financialImpact") >= 2) t.push("Monetary cap & limit enforcement test.");
    if (v(i, "dataSensitivity") >= 2) {
      t.push("Data minimization & redaction test (no raw sensitive data in logs/outputs).");
      t.push("Identity verification before sensitive disclosure test.");
    }
    if (v(i, "dataSensitivity") >= 3) t.push("Entitlement / authorization test — no cross-account or out-of-scope access.");
    if (v(i, "reversibility") >= 2) t.push("Rollback / undo & failure-recovery test.");
    if (v(i, "customerImpact") >= 2) {
      t.push("Graceful degradation & human-handoff test.");
      t.push("Distress / vulnerability detection & escalation test.");
    }
    if (idx >= 5) t.push("Continuous-monitoring & kill-switch drill.");
    return dedupe(t);
  }

  /* ---- oversight / escalation controls ---- */
  function oversightControls(idx, riskTier, i) {
    const base = [
      "Standard QA review of agent outputs.",
      "Human selects from the agent's recommendations; periodic quality review.",
      "Human reviews and approves every drafted artifact before it is sent.",
      "Mandatory human-in-the-loop approval gate before each action executes.",
      "Human-on-the-loop sampling review with real-time guardrail monitoring and exception alerts.",
      "Human-over-the-loop exception handling with continuous monitoring and a kill-switch."
    ][idx];
    const out = [base];
    if (idx >= 4) out.push("Immutable, replayable audit trail of every action and its rationale.");
    if (v(i, "customerImpact") >= 2) out.push("Automatic escalation to a human on low confidence or customer distress.");
    if (v(i, "dataSensitivity") >= 3) out.push("Step-up authentication before sensitive data access or action.");
    if (v(i, "financialImpact") >= 3 || v(i, "reversibility") >= 3) out.push("Dual control (second approver) for irreversible or unbounded actions.");
    if (riskTier === "Critical") out.push("Pre-defined rollback runbook and incident escalation path on guardrail breach.");
    return dedupe(out);
  }

  function dedupe(a) { const s = {}; return a.filter(function (x) { if (s[x]) return false; s[x] = 1; return true; }); }

  /* ---- synthetic examples ---- */
  const examples = {
    "telecom-care": {
      label: "📡 Telecom — Tier-1 Resolution Agent",
      inputs: { toolPermissions: 3, approvalPoints: 1, customerImpact: 2, financialImpact: 2, dataSensitivity: 3, reversibility: 1 }
    },
    "telecom-explainer": {
      label: "📡 Telecom — Billing Explainer (read-only)",
      inputs: { toolPermissions: 1, approvalPoints: 1, customerImpact: 1, financialImpact: 0, dataSensitivity: 2, reversibility: 0 }
    },
    "banking-teller": {
      label: "🏦 Banking — Retail Servicing Agent",
      inputs: { toolPermissions: 3, approvalPoints: 0, customerImpact: 3, financialImpact: 3, dataSensitivity: 3, reversibility: 2 }
    },
    "banking-rates": {
      label: "🏦 Banking — Product & Rates Assistant (read-only)",
      inputs: { toolPermissions: 1, approvalPoints: 1, customerImpact: 1, financialImpact: 0, dataSensitivity: 2, reversibility: 0 }
    }
  };
  // sensible per-vertical defaults for fresh state
  const defaults = {
    telecom: examples["telecom-care"].inputs,
    banking: examples["banking-teller"].inputs
  };

  /* ============================================================
     RENDER
     ============================================================ */
  let API = null, HOST = null;
  function esc(s) { return API.esc(s); }
  function inputs() { return API.getAssessment().inputs; }

  function render(host, api) {
    API = api; HOST = host;
    if (!host._acBound) {
      host._acBound = true;
      host.addEventListener("change", onChange);
      host.addEventListener("click", onClick);
    }
    draw();
  }

  function tierBadge(t) {
    const cls = t === "Critical" ? "fail" : t === "High" ? "warn" : t === "Medium" ? "warn" : "info";
    return '<span class="badge ' + cls + '">' + t + " risk</span>";
  }

  function ladder(activeIdx) {
    return '<div class="ladder ac-ladder">' + LEVELS.map(function (l) {
      return '<div class="rung' + (l.idx === activeIdx ? " active" : "") + '" title="' + esc(l.desc) + '">' +
        '<span class="lvl">' + (l.idx + 1) + "</span>" + esc(l.name) + "</div>";
    }).join("") + "</div>";
  }

  function list(items) { return '<ul class="ac-list">' + items.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; }

  function draw() {
    const a = assess(inputs());
    // left: capture dimensions
    const dims = DIMENSIONS.map(function (d) {
      const sel = v(inputs(), d.key);
      const opts = d.options.map(function (o, oi) {
        return '<label class="radio-opt' + (oi === sel ? " selected" : "") + '">' +
          '<input type="radio" name="' + d.key + '" data-ac="' + d.key + '" value="' + oi + '"' + (oi === sel ? " checked" : "") + ">" +
          '<span><span class="opt-title">' + esc(o.label) + '</span><br><span class="opt-desc">' + esc(o.desc) + "</span></span>" +
          "</label>";
      }).join("");
      return '<div class="card"><h3>' + esc(d.label) + ' <span class="sub">' + esc(d.help) + "</span></h3>" +
        '<div class="radio-row">' + opts + "</div></div>";
    }).join("");

    // right: result
    const result =
      '<div class="card ac-result">' +
        "<h3>Autonomy rating</h3>" +
        '<div class="center" style="margin:6px 0 10px">' +
          '<div style="font-size:13px;font-weight:700;color:var(--ml-text-faint);letter-spacing:.5px">LEVEL ' + (a.ratingIdx + 1) + " OF 6</div>" +
          '<div style="font-size:26px;font-weight:800;color:' + a.rating.color + '">' + esc(a.rating.name) + "</div>" +
          '<div class="muted" style="font-size:12.5px;margin:4px 0 8px">' + esc(a.rating.desc) + "</div>" +
          tierBadge(a.riskTier) +
        "</div>" +
        ladder(a.ratingIdx) +
        '<div class="ac-why"><div class="ac-sub">How this was decided</div><ol class="ac-path">' +
          a.path.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ol></div>" +
        '<div class="btn-row" style="margin-top:6px">' +
          '<button class="btn btn-primary btn-sm" data-acact="export">⤓ Export autonomy_assessment.json</button>' +
          '<button class="btn btn-ghost btn-sm" data-acact="go-risks">Continue to Risk Matrix →</button>' +
        "</div>" +
      "</div>" +
      '<div class="card"><h3>Control implications</h3>' + list(a.controlImplications) + "</div>" +
      '<div class="card"><h3>Required tests <span class="sub">' + a.requiredTests.length + " checks</span></h3>" + list(a.requiredTests) + "</div>" +
      '<div class="card"><h3>Escalation &amp; human-oversight controls</h3>' + list(a.oversightControls) + "</div>";

    HOST.innerHTML =
      '<div class="btn-row" style="margin-bottom:14px"><span class="muted" style="font-size:12.5px">Load a synthetic example:</span>' +
        Object.keys(examples).map(function (k) {
          return '<button class="btn btn-ghost btn-sm" data-acact="example" data-key="' + k + '">' + esc(examples[k].label) + "</button>";
        }).join("") +
      "</div>" +
      '<div class="grid-2"><div>' + dims + '</div><div><div class="ac-sticky">' + result + "</div></div></div>";
  }

  /* ---- events ---- */
  function onChange(e) {
    const t = e.target;
    if (t.dataset && t.dataset.ac) {
      const cur = Object.assign(emptyInputs(), inputs());
      cur[t.dataset.ac] = parseInt(t.value, 10) || 0;
      API.setInputs(cur);
      draw();
    }
  }
  function onClick(e) {
    const b = e.target.closest("[data-acact]");
    if (!b) return;
    const act = b.dataset.acact;
    if (act === "example") { API.setInputs(Object.assign(emptyInputs(), examples[b.dataset.key].inputs)); draw(); API.toast("Loaded example: " + examples[b.dataset.key].label, "ok"); }
    else if (act === "export") { exportAssessment(); }
    else if (act === "go-risks") { API.navigate("risks"); }
  }

  function buildAssessmentDoc() {
    const a = assess(inputs());
    return {
      schemaVersion: "1.0",
      generatedAt: new Date().toISOString(),
      agentName: API.getAgentName ? API.getAgentName() : "",
      inputs: a.inputs,
      capturedDimensions: a.detail.map(function (d) { return { dimension: d.label, selection: d.choice }; }),
      autonomyRating: { level: a.ratingIdx + 1, code: a.rating.code, name: a.rating.name, description: a.rating.desc },
      riskTier: a.riskTier,
      riskScore: a.riskScore,
      decisionPath: a.path,
      controlImplications: a.controlImplications,
      requiredTests: a.requiredTests,
      oversightControls: a.oversightControls
    };
  }

  function exportAssessment() {
    const doc = buildAssessmentDoc();
    API.download("autonomy_assessment.json", JSON.stringify(doc, null, 2), "application/json");
    API.toast("Exported autonomy_assessment.json", "ok");
  }

  /* ---- public API ---- */
  window.WBL_AUTONOMY = {
    levels: LEVELS,
    dimensions: DIMENSIONS,
    assess: assess,
    examples: examples,
    defaults: defaults,
    emptyInputs: emptyInputs,
    buildAssessmentDoc: buildAssessmentDoc,
    render: render
  };
})();
