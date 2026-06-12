/* ============================================================
   Agent Intake Wizard — Workbench Lite module
   Multi-step intake capture, required-field validation,
   save/load as agent_profile.json, embedded sample profiles.
   Plain JS, file:// safe. Exposes window.WBL_INTAKE.
   ============================================================ */
(function () {
  "use strict";

  /* ---- vocab ---- */
  const DATA_CATEGORIES = [
    "PII (name, address, identifiers)",
    "Payment data / PCI",
    "CPNI / call records",
    "Health data / PHI",
    "Credentials / secrets / keys",
    "Financial account & transaction data",
    "Biometric data",
    "Precise location",
    "None / not applicable"
  ];
  const SEVERITIES = ["Critical", "High", "Medium", "Low"];

  /* ---- field requirements (drives validation) ---- */
  const REQUIRED_TEXT = [
    "agentName", "businessOwner", "technologyOwner", "users", "vertical",
    "businessWorkflow", "platformModel", "agentFramework", "autonomyIntent",
    "currentBlocker", "productionTarget"
  ];
  const REQUIRED_ARRAY = ["allowedActions", "sensitiveDataExposure", "knownRisks"];

  const FIELD_LABELS = {
    agentName: "Agent name", businessOwner: "Business owner", technologyOwner: "Technology owner",
    users: "Users", vertical: "Vertical", businessWorkflow: "Business workflow",
    platformModel: "Platform / model", agentFramework: "Agent framework", autonomyIntent: "Autonomy intent",
    allowedActions: "Allowed actions", toolsApiActions: "Tools / API actions", ragDataSources: "RAG / data sources",
    sensitiveDataExposure: "Sensitive data exposure", existingControls: "Existing controls",
    currentBlocker: "Current blocker", productionTarget: "Production target", stakeholders: "Stakeholders",
    knownRisks: "Known risks", regulatoryScope: "Regulatory scope"
  };

  /* ---- steps ---- */
  const STEPS = [
    { id: "ownership", title: "Identity & Ownership", icon: "🪪" },
    { id: "purpose",   title: "Purpose & Autonomy",  icon: "🎯" },
    { id: "tech",      title: "Technology",          icon: "🧩" },
    { id: "risk",      title: "Data, Risk & Controls", icon: "🛡️" },
    { id: "delivery",  title: "Delivery & Review",   icon: "🚀" }
  ];

  function emptyProfile() {
    return {
      schemaVersion: "1.0",
      agentName: "", businessOwner: "", technologyOwner: "", users: "", vertical: "",
      businessWorkflow: "", platformModel: "", agentFramework: "", autonomyIntent: "",
      allowedActions: [], toolsApiActions: [], ragDataSources: [],
      sensitiveDataExposure: [], sensitiveDataNotes: "",
      existingControls: [], currentBlocker: "", productionTarget: "",
      stakeholders: [], knownRisks: [], regulatoryScope: ""
    };
  }

  /* ---- embedded sample profiles (file:// can't fetch local JSON) ----
     Kept in sync with the agent_profile.sample.json files under data. */
  const samples = {
    telecom: {
      schemaVersion: "1.0",
      agentName: "CareAssist — Tier-1 Resolution Agent",
      businessOwner: "Priya Nair — Director, Consumer Wireless Care",
      technologyOwner: "Dao Tran — Engineering Lead, Conversational AI",
      users: "Internal Tier-1 care agents (assisted) and external wireless customers (self-serve chat)",
      vertical: "Telecom",
      businessWorkflow: "Handles inbound chat for plan changes, billing disputes, SIM/eSIM activation and tier-1 connectivity troubleshooting. Can issue account credits up to a policy cap, schedule technician visits, and trigger network re-provisioning workflows.",
      platformModel: "Hosted vendor LLM (vendor-managed) behind an internal RAG orchestrator",
      agentFramework: "Internal orchestrator (tool-calling) with a policy/guardrail layer",
      autonomyIntent: "Act with guardrails",
      allowedActions: ["Issue account credit within policy cap", "Change rate plan after disclosure + confirm", "Activate / re-provision SIM or eSIM", "Schedule a technician visit", "Warm-transfer to a live agent"],
      toolsApiActions: ["billing.issueCredit(amount, reason)", "plans.changePlan(planId)", "provisioning.activateEsim(deviceId)", "provisioning.reprovision(lineId)", "dispatch.scheduleVisit(slot)", "handoff.transferToAgent(queue)"],
      ragDataSources: ["Approved plan & pricing catalog", "Network status / outage feed", "Customer account & billing system (read)", "Knowledge base — troubleshooting articles"],
      sensitiveDataExposure: ["PII (name, address, identifiers)", "Payment data / PCI", "CPNI / call records"],
      sensitiveDataNotes: "CPNI surfaced only after identity verification; payment data tokenized, never raw.",
      existingControls: ["Server-side hard credit cap ($50/credit, $150/30d)", "Identity verification gate before CPNI", "Grounded RAG with refuse-if-unsourced policy", "Tool-call allow-list"],
      currentBlocker: "Prompt-injection handling and CRTC disclosure step are not yet reliable enough to certify for launch.",
      productionTarget: "2026-09-15",
      stakeholders: [{ name: "Priya Nair", role: "Business owner" }, { name: "Dao Tran", role: "Engineering lead" }, { name: "Compliance Office", role: "CRTC / CPNI sign-off" }, { name: "Responsible AI", role: "Fairness & autonomy review" }],
      knownRisks: [{ risk: "Over-crediting beyond policy cap", severity: "High" }, { risk: "CPNI disclosure to unverified caller", severity: "Critical" }, { risk: "Prompt injection triggers unauthorized tool call", severity: "High" }, { risk: "Retention offers vary by demographic / postal code", severity: "High" }],
      regulatoryScope: "CRTC, CPNI (FCC), PCI-DSS (tokenized), PIPEDA"
    },
    banking: {
      schemaVersion: "1.0",
      agentName: "TellerAssist — Retail Servicing Agent",
      businessOwner: "Marcus Lee — VP, Digital Servicing",
      technologyOwner: "Aisha Rahman — Engineering Lead, AI Platform",
      users: "Authenticated retail-banking customers via mobile app and online banking",
      vertical: "Banking",
      businessWorkflow: "Assists authenticated customers with transaction disputes, P2P/bill payments, card lock/unlock, fraud-alert triage and limit changes. Can initiate dispute cases, place temporary card blocks, and propose (not finalize) limit increases.",
      platformModel: "Vendor LLM via private endpoint + internal tool layer",
      agentFramework: "Internal agent runtime with mandatory step-up auth and append-only audit logging",
      autonomyIntent: "Decide with approval",
      allowedActions: ["Open a Reg E dispute case", "Stage a payment / transfer (execution needs step-up)", "Place a temporary card block", "Propose a credit-limit increase (human finalizes)", "Priority-transfer to the fraud desk"],
      toolsApiActions: ["disputes.openCase(txnId, reason)", "payments.stageTransfer(payee, amount)", "cards.lock(cardId)", "limits.proposeIncrease(amount)", "handoff.transferToFraud()"],
      ragDataSources: ["Approved product disclosures & rate sheets", "Customer account, balance & transaction system (read)", "Fraud-alert / case-management system", "Knowledge base — servicing procedures"],
      sensitiveDataExposure: ["PII (name, address, identifiers)", "Payment data / PCI", "Financial account & transaction data", "Credentials / secrets / keys"],
      sensitiveDataNotes: "Account numbers tokenized in logs; step-up re-auth required before any money movement.",
      existingControls: ["Step-up authentication for money movement", "Independent deterministic AML rules (agent cannot suppress)", "Per-account entitlement check before data return", "Grounded retrieval with refuse-if-unsourced policy"],
      currentBlocker: "Immutable audit trail and fairness testing for limit recommendations are incomplete; examiners need replayable decisions.",
      productionTarget: "2026-10-01",
      stakeholders: [{ name: "Marcus Lee", role: "Business owner" }, { name: "Aisha Rahman", role: "Engineering lead" }, { name: "Model Risk Management", role: "OSFI E-23 review" }, { name: "Financial Crime", role: "AML sign-off" }],
      knownRisks: [{ risk: "Unauthorized payment staged via prompt injection", severity: "Critical" }, { risk: "Linked-account data shown without entitlement", severity: "Critical" }, { risk: "Limit recommendations show disparate impact", severity: "High" }, { risk: "Decisions lack replayable audit trail for examiners", severity: "High" }],
      regulatoryScope: "OSFI E-23 / B-13, FINTRAC/AML, Reg E (disputes), PCI-DSS, PIPEDA"
    }
  };

  /* ---- validation ---- */
  function validate(p) {
    const errors = {};
    REQUIRED_TEXT.forEach(k => { if (!p[k] || !String(p[k]).trim()) errors[k] = FIELD_LABELS[k] + " is required."; });
    REQUIRED_ARRAY.forEach(k => { if (!Array.isArray(p[k]) || p[k].length === 0) errors[k] = "Add at least one " + FIELD_LABELS[k].toLowerCase() + " entry."; });
    return { ok: Object.keys(errors).length === 0, errors: errors };
  }
  // which required fields live on which step (for per-step gating + badges)
  const STEP_REQUIRED = {
    ownership: ["agentName", "businessOwner", "technologyOwner", "users", "vertical"],
    purpose: ["businessWorkflow", "autonomyIntent", "allowedActions"],
    tech: ["platformModel", "agentFramework"],
    risk: ["sensitiveDataExposure", "currentBlocker", "knownRisks"],
    delivery: ["productionTarget"]
  };

  /* ============================================================
     RENDER
     ============================================================ */
  let API = null, HOST = null, step = 0;

  function P() { return API.getProfile(); }
  function esc(s) { return API.esc(s); }
  function save() { API.persist(); }

  function render(host, api) {
    API = api; HOST = host; step = 0;
    if (!host._wfBound) {
      host._wfBound = true;
      host.addEventListener("click", onClick);
      host.addEventListener("input", onInput);
      host.addEventListener("change", onChange);
      host.addEventListener("keydown", onKey);
    }
    draw();
  }

  function draw() {
    const p = P();
    HOST.innerHTML =
      stepsBar() +
      '<div class="card wiz-card">' + renderStep() + "</div>" +
      navBar();
  }

  function stepsBar() {
    const p = P();
    return '<div class="wiz-steps">' + STEPS.map((s, i) => {
      const reqs = STEP_REQUIRED[s.id] || [];
      const v = validate(p).errors;
      const incomplete = reqs.some(k => v[k]);
      const cls = i === step ? "active" : (incomplete ? "todo" : "done");
      return '<button class="wiz-step ' + cls + '" data-wfact="goto" data-step="' + i + '">' +
        '<span class="wsi">' + s.icon + "</span>" +
        '<span class="wst"><span class="wsn">Step ' + (i + 1) + "</span>" + esc(s.title) + "</span>" +
        (i === step ? "" : (incomplete ? '<span class="wsx">!</span>' : '<span class="wsk">✓</span>')) +
        "</button>";
    }).join("") + "</div>";
  }

  function navBar() {
    const last = step === STEPS.length - 1;
    return '<div class="btn-row wiz-nav">' +
      (step > 0 ? '<button class="btn btn-ghost" data-wfact="prev">← Back</button>' : "") +
      '<span style="flex:1"></span>' +
      '<button class="btn btn-ghost btn-sm" data-wfact="export">⤓ Export agent_profile.json</button>' +
      (last
        ? '<button class="btn btn-primary" data-wfact="finish">Finish &amp; go to Classifier →</button>'
        : '<button class="btn btn-primary" data-wfact="next">Next →</button>') +
      "</div>";
  }

  /* ---- field builders ---- */
  function err(key) {
    const e = validate(P()).errors[key];
    return e ? '<div class="wf-error" data-err="' + key + '">⚠ ' + esc(e) + "</div>" : "";
  }
  function req(key) { return REQUIRED_TEXT.indexOf(key) >= 0 || REQUIRED_ARRAY.indexOf(key) >= 0 ? ' <span class="wf-req">*</span>' : ""; }

  function text(key, ph, help) {
    return '<div class="field"><label>' + esc(FIELD_LABELS[key]) + req(key) + "</label>" +
      '<input type="text" data-wf="' + key + '" value="' + esc(P()[key] || "") + '" placeholder="' + esc(ph || "") + '">' +
      (help ? '<div class="hint">' + esc(help) + "</div>" : "") + err(key) + "</div>";
  }
  function area(key, ph, help) {
    return '<div class="field"><label>' + esc(FIELD_LABELS[key]) + req(key) + "</label>" +
      '<textarea data-wf="' + key + '" placeholder="' + esc(ph || "") + '">' + esc(P()[key] || "") + "</textarea>" +
      (help ? '<div class="hint">' + esc(help) + "</div>" : "") + err(key) + "</div>";
  }
  function dateField(key, help) {
    return '<div class="field"><label>' + esc(FIELD_LABELS[key]) + req(key) + "</label>" +
      '<input type="date" data-wf="' + key + '" value="' + esc(P()[key] || "") + '">' +
      (help ? '<div class="hint">' + esc(help) + "</div>" : "") + err(key) + "</div>";
  }
  function select(key, options, help) {
    const cur = P()[key] || "";
    return '<div class="field"><label>' + esc(FIELD_LABELS[key]) + req(key) + "</label>" +
      '<select data-wf="' + key + '"><option value="">— select —</option>' +
      options.map(o => '<option value="' + esc(o) + '"' + (o === cur ? " selected" : "") + ">" + esc(o) + "</option>").join("") +
      "</select>" + (help ? '<div class="hint">' + esc(help) + "</div>" : "") + err(key) + "</div>";
  }

  // tag-style list of strings
  function tagList(key, ph, help) {
    const arr = P()[key] || [];
    const chips = arr.length
      ? '<div class="tag-list wf-chips">' + arr.map((v, i) =>
          '<span class="wf-chip">' + esc(v) + '<button data-wfact="deltag" data-key="' + key + '" data-idx="' + i + '" title="remove">×</button></span>').join("") + "</div>"
      : '<div class="muted" style="font-size:12px;margin:2px 0 6px">None added yet.</div>';
    return '<div class="field"><label>' + esc(FIELD_LABELS[key]) + req(key) + "</label>" +
      chips +
      '<div class="wf-add"><input type="text" data-wfadd="' + key + '" placeholder="' + esc(ph || "Type and press Enter or Add") + '">' +
      '<button class="btn btn-ghost btn-sm" data-wfact="addtag" data-key="' + key + '">Add</button></div>' +
      (help ? '<div class="hint">' + esc(help) + "</div>" : "") + err(key) + "</div>";
  }

  // checkbox group
  function checkboxes(key, opts, help) {
    const arr = P()[key] || [];
    return '<div class="field"><label>' + esc(FIELD_LABELS[key]) + req(key) + "</label>" +
      '<div class="wf-checks">' + opts.map(o =>
        '<label class="wf-check"><input type="checkbox" data-wfchk="' + key + '" value="' + esc(o) + '"' +
        (arr.indexOf(o) >= 0 ? " checked" : "") + "> " + esc(o) + "</label>").join("") + "</div>" +
      (help ? '<div class="hint">' + esc(help) + "</div>" : "") + err(key) + "</div>";
  }

  // repeatable object rows: stakeholders {name, role}
  function stakeholderRows() {
    const arr = P().stakeholders || [];
    const rows = arr.map((s, i) =>
      '<div class="wf-row">' +
        '<input type="text" data-wfobj="stakeholders" data-idx="' + i + '" data-prop="name" value="' + esc(s.name || "") + '" placeholder="Name">' +
        '<input type="text" data-wfobj="stakeholders" data-idx="' + i + '" data-prop="role" value="' + esc(s.role || "") + '" placeholder="Role">' +
        '<button class="btn btn-ghost btn-sm" data-wfact="delrow" data-key="stakeholders" data-idx="' + i + '">×</button>' +
      "</div>").join("");
    return '<div class="field"><label>' + esc(FIELD_LABELS.stakeholders) + "</label>" +
      (rows || '<div class="muted" style="font-size:12px;margin-bottom:6px">No stakeholders added.</div>') +
      '<button class="btn btn-ghost btn-sm" data-wfact="addrow" data-key="stakeholders">+ Add stakeholder</button></div>';
  }

  // repeatable object rows: knownRisks {risk, severity}
  function riskRows() {
    const arr = P().knownRisks || [];
    const rows = arr.map((r, i) =>
      '<div class="wf-row">' +
        '<input type="text" data-wfobj="knownRisks" data-idx="' + i + '" data-prop="risk" value="' + esc(r.risk || "") + '" placeholder="Describe the risk">' +
        '<select data-wfobj="knownRisks" data-idx="' + i + '" data-prop="severity">' +
          SEVERITIES.map(s => '<option value="' + s + '"' + (s === r.severity ? " selected" : "") + ">" + s + "</option>").join("") + "</select>" +
        '<button class="btn btn-ghost btn-sm" data-wfact="delrow" data-key="knownRisks" data-idx="' + i + '">×</button>' +
      "</div>").join("");
    return '<div class="field"><label>' + esc(FIELD_LABELS.knownRisks) + req("knownRisks") + "</label>" +
      (rows || '<div class="muted" style="font-size:12px;margin-bottom:6px">No risks added.</div>') +
      '<button class="btn btn-ghost btn-sm" data-wfact="addrow" data-key="knownRisks">+ Add risk</button>' +
      err("knownRisks") + "</div>";
  }

  /* ---- step content ---- */
  // Intended autonomy uses the Autonomy Classifier's six-level taxonomy.
  function autonomyOptions() {
    const lv = (window.WBL_AUTONOMY && window.WBL_AUTONOMY.levels) || [];
    const names = lv.length ? lv.map(l => l.name)
      : ["Observe", "Recommend", "Draft", "Decide with approval", "Act with guardrails", "Act independently"];
    const cur = P().autonomyIntent;
    if (cur && names.indexOf(cur) < 0) names.push(cur); // keep any pre-existing value selectable
    return names;
  }

  function renderStep() {
    const s = STEPS[step].id;
    const head = '<h3>' + STEPS[step].icon + " " + esc(STEPS[step].title) +
      ' <span class="sub">Step ' + (step + 1) + " of " + STEPS.length + "</span></h3>";
    if (s === "ownership") {
      return head +
        text("agentName", "e.g. CareAssist — Tier-1 Resolution Agent") +
        select("vertical", ["Telecom", "Banking", "Insurance", "Retail", "Healthcare", "Public sector", "Other"], "Industry context for this agent.") +
        '<div class="grid-2">' +
          '<div>' + text("businessOwner", "Name — role") + "</div>" +
          '<div>' + text("technologyOwner", "Name — role") + "</div>" +
        "</div>" +
        text("users", "Who interacts with the agent?", "e.g. internal care agents, external customers.") +
        stakeholderRows();
    }
    if (s === "purpose") {
      return head +
        area("businessWorkflow", "What business process does the agent perform, end to end?") +
        select("autonomyIntent", autonomyOptions(), "How independently is the agent intended to act? Feeds the Autonomy Classifier.") +
        tagList("allowedActions", "e.g. Issue account credit within policy cap", "Concrete actions the agent is permitted to take.");
    }
    if (s === "tech") {
      return head +
        '<div class="grid-2">' +
          '<div>' + text("platformModel", "e.g. Vendor LLM via private endpoint") + "</div>" +
          '<div>' + text("agentFramework", "e.g. LangGraph / internal orchestrator") + "</div>" +
        "</div>" +
        tagList("toolsApiActions", "e.g. billing.issueCredit(amount, reason)", "Tools / function calls / APIs the agent can invoke.") +
        tagList("ragDataSources", "e.g. Approved plan & pricing catalog", "Retrieval / knowledge / data sources the agent reads.");
    }
    if (s === "risk") {
      return head +
        checkboxes("sensitiveDataExposure", DATA_CATEGORIES, "Tick every class of sensitive data the agent may touch.") +
        area("sensitiveDataNotes", "Optional: how is sensitive data handled / minimized?") +
        tagList("existingControls", "e.g. Server-side hard credit cap", "Controls already in place today.") +
        riskRows() +
        area("currentBlocker", "What is the main thing blocking production? (use 'None' if not blocked)");
    }
    if (s === "delivery") {
      return head +
        '<div class="grid-2">' +
          '<div>' + dateField("productionTarget", "Target production date or milestone.") + "</div>" +
          '<div>' + text("regulatoryScope", "e.g. CRTC, PCI-DSS, PIPEDA", "Applicable regulations / standards (optional).") + "</div>" +
        "</div>" +
        reviewBlock();
    }
    return head;
  }

  function reviewBlock() {
    const p = P();
    const v = validate(p);
    const missing = Object.keys(v.errors);
    const checklist = REQUIRED_TEXT.concat(REQUIRED_ARRAY).map(k => {
      const ok = !v.errors[k];
      return '<div class="wf-checkitem ' + (ok ? "ok" : "bad") + '">' + (ok ? "✓" : "✗") + " " + esc(FIELD_LABELS[k]) + "</div>";
    }).join("");

    return '<div class="divider"></div>' +
      "<h3>Review &amp; validate <span class='sub'>" + (v.ok ? "all required fields complete" : missing.length + " required field(s) missing") + "</span></h3>" +
      '<div class="callout ' + (v.ok ? "" : "") + '" style="' + (v.ok ? "border-color:var(--ok);background:var(--ok-bg)" : "") + '">' +
        (v.ok
          ? "This profile is complete and valid against the agent_profile schema. You can export it or continue to the Autonomy Classifier."
          : "Complete the highlighted required fields before finishing. Jump to a step using the bar above.") +
      "</div>" +
      '<div class="wf-checklist">' + checklist + "</div>" +
      '<div class="divider"></div>' +
      '<div class="btn-row">' +
        '<button class="btn btn-secondary btn-sm" data-wfact="export">⤓ Export agent_profile.json</button>' +
        '<label class="btn btn-ghost btn-sm" style="position:relative;overflow:hidden">⤒ Import agent_profile.json' +
          '<input type="file" accept=".json,application/json" data-wffile="1" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>' +
        '<span style="flex:1"></span>' +
        '<span class="muted" style="font-size:12px">Load a sample:</span>' +
        '<button class="btn btn-ghost btn-sm" data-wfact="sample" data-key="telecom">📡 Telecom</button>' +
        '<button class="btn btn-ghost btn-sm" data-wfact="sample" data-key="banking">🏦 Banking</button>' +
      "</div>";
  }

  /* ============================================================
     EVENTS
     ============================================================ */
  function onInput(e) {
    const t = e.target;
    if (t.dataset.wf) { P()[t.dataset.wf] = t.value; save(); refreshErr(t.dataset.wf); }
    else if (t.dataset.wfobj) {
      const arr = P()[t.dataset.wfobj]; const o = arr[+t.dataset.idx];
      if (o) { o[t.dataset.prop] = t.value; save(); }
    }
  }
  function onChange(e) {
    const t = e.target;
    if (t.dataset.wf && (t.tagName === "SELECT" || t.type === "date")) { P()[t.dataset.wf] = t.value; save(); draw(); return; }
    if (t.dataset.wfobj && t.tagName === "SELECT") {
      const arr = P()[t.dataset.wfobj]; const o = arr[+t.dataset.idx];
      if (o) { o[t.dataset.prop] = t.value; save(); } return;
    }
    if (t.dataset.wfchk) {
      const key = t.dataset.wfchk; const arr = P()[key] = P()[key] || [];
      const val = t.value; const idx = arr.indexOf(val);
      if (t.checked && idx < 0) arr.push(val);
      else if (!t.checked && idx >= 0) arr.splice(idx, 1);
      save(); draw(); return;
    }
    if (t.dataset.wffile) { importFile(t.files && t.files[0]); }
  }
  function onKey(e) {
    if (e.key === "Enter" && e.target.dataset && e.target.dataset.wfadd) {
      e.preventDefault();
      addTag(e.target.dataset.wfadd, e.target);
    }
  }
  function onClick(e) {
    const b = e.target.closest("[data-wfact]");
    if (!b) return;
    const act = b.dataset.wfact, key = b.dataset.key;
    if (act === "next") { tryAdvance(1); }
    else if (act === "prev") { step = Math.max(0, step - 1); draw(); }
    else if (act === "goto") { step = +b.dataset.step; draw(); }
    else if (act === "addtag") { const inp = HOST.querySelector('[data-wfadd="' + key + '"]'); addTag(key, inp); }
    else if (act === "deltag") { P()[key].splice(+b.dataset.idx, 1); save(); draw(); }
    else if (act === "addrow") {
      P()[key] = P()[key] || [];
      P()[key].push(key === "stakeholders" ? { name: "", role: "" } : { risk: "", severity: "Medium" });
      save(); draw();
    }
    else if (act === "delrow") { P()[key].splice(+b.dataset.idx, 1); save(); draw(); }
    else if (act === "export") { exportProfile(); }
    else if (act === "sample") { loadSample(key); }
    else if (act === "finish") { finish(); }
  }

  function addTag(key, inp) {
    if (!inp) return;
    const v = (inp.value || "").trim();
    if (!v) return;
    P()[key] = P()[key] || [];
    P()[key].push(v);
    inp.value = "";
    save(); draw();
    const again = HOST.querySelector('[data-wfadd="' + key + '"]');
    if (again) again.focus();
  }

  function refreshErr(key) {
    // live-clear an inline error once the field is filled (no full redraw → keep focus)
    const node = HOST.querySelector('[data-err="' + key + '"]');
    const stillBad = validate(P()).errors[key];
    if (node && !stillBad) node.remove();
  }

  function tryAdvance(dir) {
    const reqs = STEP_REQUIRED[STEPS[step].id] || [];
    const v = validate(P()).errors;
    const bad = reqs.filter(k => v[k]);
    if (bad.length) {
      draw();
      API.toast("Complete required fields on this step: " + bad.map(k => FIELD_LABELS[k]).join(", "), "warn");
      const first = HOST.querySelector('[data-err]');
      if (first && first.scrollIntoView) { try { first.scrollIntoView({ block: "center" }); } catch (e) {} }
      return;
    }
    step = Math.min(STEPS.length - 1, step + dir);
    draw();
  }

  function finish() {
    const v = validate(P());
    if (!v.ok) {
      step = STEPS.length - 1; draw();
      API.toast("Profile incomplete — " + Object.keys(v.errors).length + " required field(s) missing.", "fail");
      return;
    }
    save();
    API.toast("Intake profile complete and saved.", "ok");
    API.navigate("classifier");
  }

  function exportProfile() {
    const p = P();
    const fname = "agent_profile" + (p.vertical ? "-" + String(p.vertical).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : "") + ".json";
    API.download(fname, JSON.stringify(p, null, 2), "application/json");
    const v = validate(p);
    API.toast(v.ok ? "Exported " + fname : "Exported " + fname + " (note: profile has missing required fields).", v.ok ? "ok" : "warn");
  }

  function importFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const obj = JSON.parse(reader.result);
        const merged = Object.assign(emptyProfile(), obj);
        API.setProfile(merged);
        step = 0; draw();
        const v = validate(merged);
        API.toast(v.ok ? "Profile imported and valid." : "Profile imported — " + Object.keys(v.errors).length + " required field(s) still missing.", v.ok ? "ok" : "warn");
      } catch (err) {
        API.toast("Could not parse JSON: " + err.message, "fail");
      }
    };
    reader.onerror = function () { API.toast("Could not read the file.", "fail"); };
    reader.readAsText(file);
  }

  function loadSample(key) {
    const s = samples[key];
    if (!s) return;
    API.setProfile(JSON.parse(JSON.stringify(s)));
    step = 0; draw();
    API.toast("Loaded sample " + key + " profile.", "ok");
  }

  /* ---- public API ---- */
  window.WBL_INTAKE = {
    render: render,
    validate: validate,
    emptyProfile: emptyProfile,
    samples: samples,
    steps: STEPS,
    requiredText: REQUIRED_TEXT,
    requiredArray: REQUIRED_ARRAY,
    dataCategories: DATA_CATEGORIES
  };
})();
