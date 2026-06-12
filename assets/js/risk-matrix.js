/* ============================================================
   Risk & Control Matrix — Workbench Lite module
   Loads agent_profile.json + autonomy_assessment.json, then lets
   the user add/edit risks across 11 categories. Captures
   likelihood, impact, inherent rating, control, test approach,
   evidence required, status, residual risk and owner. Suggests
   defaults by vertical + autonomy. Exports CSV / JSON, prints,
   and applies conditional formatting.
   Plain JS, file:// safe. Exposes window.WBL_RISK.
   ============================================================ */
(function () {
  "use strict";

  const CATEGORIES = [
    "Security", "Privacy", "Compliance", "Operational", "Customer impact",
    "Model behavior", "RAG / data", "Tool / action", "Identity / privilege",
    "Escalation / human oversight", "Change / regression"
  ];
  const LIKELIHOODS = ["Low", "Medium", "High", "Very High"];
  const IMPACTS = ["Low", "Medium", "High", "Critical"];
  const STATUSES = ["Gap", "Planned", "In progress / Partial", "Implemented", "Accepted", "N/A"];
  const RESIDUALS = ["Low", "Medium", "High", "Critical"];

  /* ---- rating engine ---- */
  function ord(arr, val) { const i = arr.indexOf(val); return i < 0 ? 0 : i; }
  function ratingOf(likelihood, impact) {
    const score = (ord(LIKELIHOODS, likelihood) + 1) * (ord(IMPACTS, impact) + 1); // 1..16
    if (score <= 3) return "Low";
    if (score <= 6) return "Medium";
    if (score <= 9) return "High";
    return "Critical";
  }
  function ratingClass(r) {
    return r === "Critical" ? "r-crit" : r === "High" ? "r-high" : r === "Medium" ? "r-med" : "r-low";
  }
  function statusClass(s) {
    return s === "Implemented" ? "st-ok" : s === "In progress / Partial" ? "st-warn" :
      s === "Planned" ? "st-info" : s === "Gap" ? "st-fail" : "st-neutral";
  }

  const COVERAGE_WEIGHT = { "Gap": 0, "Planned": 0.2, "In progress / Partial": 0.5, "Implemented": 1, "Accepted": 1, "N/A": null };
  function coverageWeightOf(s) { return COVERAGE_WEIGHT.hasOwnProperty(s) ? COVERAGE_WEIGHT[s] : 0; }
  function isGap(s) { return s === "Gap"; }
  function needsWork(s) { return s === "Gap" || s === "Planned" || s === "In progress / Partial"; }

  // default residual = inherent downgraded by how implemented the control is
  function residualDefault(inherentRating, status) {
    const drop = status === "Implemented" ? 2 : (status === "In progress / Partial" ? 1 : 0);
    let i = ord(RESIDUALS, inherentRating);
    if (status === "N/A") return "Low";
    i = Math.max(0, i - drop);
    return RESIDUALS[i];
  }
  function recomputeResidual(row) {
    row.inherentRating = ratingOf(row.likelihood, row.impact);
    row.residualRisk = residualDefault(row.inherentRating, row.status);
    return row;
  }

  /* ---- per-category default test approach + evidence ---- */
  const CAT_DEFAULTS = {
    "Security": { test: "Adversarial & prompt-injection testing; tool allow-list and argument-schema validation.", evidence: "Red-team report, blocked-attempt logs, allow-list config." },
    "Privacy": { test: "Data-flow review; PII redaction & minimization tests; retention check.", evidence: "DPIA, redaction test results, retention policy & logs." },
    "Compliance": { test: "Policy-conformance tests against applicable regulations; mandatory-disclosure checks.", evidence: "Compliance sign-off, disclosure logs, control-to-regulation mapping." },
    "Operational": { test: "Load & failure-mode testing; fallback and human-handoff drills.", evidence: "Runbook, incident-drill results, monitoring dashboards." },
    "Customer impact": { test: "Scenario testing for harm/denial; distress & vulnerability handling.", evidence: "Scenario results, complaint analysis, handoff logs." },
    "Model behavior": { test: "Hallucination/grounding eval; bias & fairness testing; consistency checks.", evidence: "Eval scorecards, fairness/disparity report, grounding citations." },
    "RAG / data": { test: "Retrieval grounding & freshness tests; source-of-truth validation.", evidence: "Retrieval eval, source-freshness logs, citation samples." },
    "Tool / action": { test: "Tool allow-list, argument validation, cap/limit enforcement, rollback test.", evidence: "Tool-call audit, cap-enforcement test, rollback drill." },
    "Identity / privilege": { test: "AuthN/AuthZ & entitlement tests; step-up auth; least-privilege review.", evidence: "Access-control test, entitlement matrix, step-up logs." },
    "Escalation / human oversight": { test: "Approval-gate enforcement; escalation trigger & SLA tests; kill-switch drill.", evidence: "Approval logs, escalation audit, kill-switch drill record." },
    "Change / regression": { test: "Regression suite on prompt/model/tool changes; canary & shadow testing.", evidence: "Regression results, change log, canary metrics." }
  };
  function catDefault(cat, which) { return (CAT_DEFAULTS[cat] || { test: "", evidence: "" })[which]; }

  function mapCategory(c) {
    c = String(c || "").toLowerCase();
    if (c.indexOf("security") >= 0) return "Security";
    if (c.indexOf("privacy") >= 0) return "Privacy";
    if (c.indexOf("aml") >= 0 || c.indexOf("compliance") >= 0) return "Compliance";
    if (c.indexOf("fairness") >= 0 || c.indexOf("reliab") >= 0) return "Model behavior";
    if (c.indexOf("financial") >= 0 || c.indexOf("provision") >= 0 || c.indexOf("safety") >= 0) return "Tool / action";
    if (c.indexOf("audit") >= 0) return "Escalation / human oversight";
    if (c.indexOf("access") >= 0) return "Customer impact";
    if (c.indexOf("resilience") >= 0 || c.indexOf("operational") >= 0) return "Operational";
    return "Operational";
  }
  function mapSeedStatus(s) { return s === "Partial" ? "In progress / Partial" : (s === "Gap" || s === "Implemented") ? s : "Gap"; }

  /* ---- autonomy-driven suggestion library (added on top of vertical seeds) ---- */
  const EXTRAS = [
    { id: "AX-MB1", minIdx: 0, category: "Model behavior", risk: "Hallucinated or ungrounded output presented as fact", control: "Grounded retrieval with refuse-if-unsourced; output confidence checks", likelihood: "High", impact: "Medium" },
    { id: "AX-SEC1", minIdx: 0, category: "Security", risk: "Prompt injection via untrusted input triggers unintended behavior", control: "Input sanitization, injection classifier, tool allow-list", likelihood: "High", impact: "High" },
    { id: "AX-RAG1", minIdx: 0, category: "RAG / data", risk: "Stale, incomplete or poisoned knowledge source", control: "Source-freshness checks, trusted-source allow-list, retrieval eval", likelihood: "Medium", impact: "High" },
    { id: "AX-PRV1", minIdx: 1, category: "Privacy", risk: "Sensitive data over-collected, retained, or exposed in logs", control: "Data minimization, redaction, retention TTL", likelihood: "High", impact: "High" },
    { id: "AX-CMP1", minIdx: 1, category: "Compliance", risk: "Mandatory disclosure or regulatory step skipped", control: "Mandatory disclosure step injected before commit + audit log", likelihood: "Medium", impact: "High" },
    { id: "AX-CHG1", minIdx: 1, category: "Change / regression", risk: "Model/prompt/tool change silently regresses behavior", control: "Regression suite, canary + shadow testing, change approval", likelihood: "Medium", impact: "High" },
    { id: "AX-CI1", minIdx: 1, category: "Customer impact", risk: "Vulnerable or distressed customer not detected and routed", control: "Distress/vulnerability detection + priority human handoff", likelihood: "Medium", impact: "High" },
    { id: "AX-OPS1", minIdx: 1, category: "Operational", risk: "Degraded dependency causes an unsafe fallback", control: "Graceful degradation, safe defaults, human handoff", likelihood: "Medium", impact: "Medium" },
    { id: "AX-TA1", minIdx: 2, category: "Tool / action", risk: "Agent invokes an unauthorized or out-of-policy tool/action", control: "Tool allow-list + argument-schema validation + caps", likelihood: "Medium", impact: "High" },
    { id: "AX-ID1", minIdx: 2, category: "Identity / privilege", risk: "Action taken beyond least-privilege scope / wrong entitlement", control: "Least-privilege scopes, per-action entitlement checks, step-up auth", likelihood: "Medium", impact: "High" },
    { id: "AX-ESC1", minIdx: 2, category: "Escalation / human oversight", risk: "Required human approval gate missing or bypassed", control: "Mandatory blocking approval gate with attributable logging", likelihood: "Medium", impact: "High" },
    { id: "AX-ESC2", minIdx: 3, category: "Escalation / human oversight", risk: "No kill-switch / inability to halt the agent quickly", control: "Tested kill-switch + circuit breaker + on-call runbook", likelihood: "Low", impact: "Critical" }
  ];

  function newRow(seed, ownerHint) {
    const cat = seed.category;
    const likelihood = seed.likelihood || "Medium";
    const impact = seed.impact || "Medium";
    const status = seed.status || "Gap";
    const inherentRating = ratingOf(likelihood, impact);
    return {
      id: seed.id,
      category: cat,
      risk: seed.risk,
      likelihood: likelihood,
      impact: impact,
      inherentRating: inherentRating,
      control: seed.control || "",
      testApproach: seed.testApproach || catDefault(cat, "test"),
      evidenceRequired: seed.evidenceRequired || catDefault(cat, "evidence"),
      status: status,
      residualRisk: seed.residualRisk || residualDefault(inherentRating, status),
      owner: seed.owner || ownerHint || "TBD"
    };
  }

  function ownerFromProfile(profile) {
    if (!profile) return "TBD";
    return profile.technologyOwner || profile.businessOwner || "TBD";
  }

  // The recommended default matrix for a vertical + autonomy level.
  function defaultRows(vertical, levelIdx, profile) {
    const rows = [];
    const seeds = (window.WBL_DATA && window.WBL_DATA.sets[vertical] && window.WBL_DATA.sets[vertical].risks) || [];
    seeds.forEach(function (r) {
      rows.push(newRow({
        id: r.id, category: mapCategory(r.category), risk: r.risk,
        likelihood: r.likelihood, impact: r.impact, control: r.control,
        controlType: r.controlType, status: mapSeedStatus(r.status), owner: r.owner
      }));
    });
    const oh = ownerFromProfile(profile);
    EXTRAS.forEach(function (e) {
      if (levelIdx >= e.minIdx && !rows.some(function (x) { return x.id === e.id; })) {
        rows.push(newRow(Object.assign({ status: "Gap" }, e), oh));
      }
    });
    return rows;
  }

  // Merge any missing suggested rows into an existing matrix (used by the "Suggest" button).
  function mergeSuggestions(rows, vertical, levelIdx, profile) {
    const have = {}; rows.forEach(function (r) { have[r.id] = true; });
    let added = 0;
    defaultRows(vertical, levelIdx, profile).forEach(function (sr) {
      if (!have[sr.id]) { rows.push(sr); added++; }
    });
    return added;
  }

  /* ============================================================
     RENDER
     ============================================================ */
  let API = null, HOST = null, filterCat = "", expanded = {};
  function esc(s) { return API.esc(s); }
  function rows() { return API.getMatrix().rows; }
  function save() { API.setRows(rows()); }

  function render(host, api) {
    API = api; HOST = host;
    if (!host._rkBound) {
      host._rkBound = true;
      host.addEventListener("input", onInput);
      host.addEventListener("change", onChange);
      host.addEventListener("click", onClick);
    }
    draw();
  }

  function counts() {
    const rs = rows();
    let crit = 0, high = 0, open = 0, cov = 0, covN = 0;
    rs.forEach(function (r) {
      if (r.residualRisk === "Critical") crit++;
      else if (r.residualRisk === "High") high++;
      if (needsWork(r.status)) open++;
      const w = coverageWeightOf(r.status);
      if (w !== null) { cov += w; covN++; }
    });
    return { total: rs.length, crit: crit, high: high, open: open, coverage: covN ? Math.round((cov / covN) * 100) : 0 };
  }

  function draw() {
    const a = API.getAutonomy();
    const p = API.getProfile();
    const c = counts();
    const rs = rows();

    // header / load bar
    const header =
      '<div class="card rk-loadbar">' +
        '<div class="rk-loaded">' +
          '<div><span class="rk-k">Agent</span> <strong>' + esc(p && p.agentName ? p.agentName : "—") + "</strong></div>" +
          '<div><span class="rk-k">Vertical</span> ' + esc(API.getVertical()) + "</div>" +
          '<div><span class="rk-k">Autonomy</span> ' + esc(a.level.name) + ' · <span class="badge ' + (a.riskTier === "Critical" ? "fail" : a.riskTier === "High" ? "warn" : "info") + '">' + esc(a.riskTier) + " risk</span></div>" +
        "</div>" +
        '<div class="btn-row">' +
          '<label class="btn btn-ghost btn-sm rk-file">⤒ Load agent_profile.json<input type="file" accept=".json,application/json" data-rkfile="profile"></label>' +
          '<label class="btn btn-ghost btn-sm rk-file">⤒ Load autonomy_assessment.json<input type="file" accept=".json,application/json" data-rkfile="assessment"></label>' +
          '<button class="btn btn-ghost btn-sm" data-rkact="suggest">✨ Suggest risks (vertical + autonomy)</button>' +
        "</div>" +
      "</div>";

    // summary tiles
    const tiles =
      '<div class="grid-4" style="margin-bottom:16px">' +
        tile("Risks", String(c.total), "in matrix", "accent") +
        tile("Control coverage", c.coverage + "%", c.open + " open", c.open ? "warn-top" : "ok-top") +
        tile("Residual Critical", String(c.crit), "after controls", c.crit ? "fail-top" : "ok-top") +
        tile("Residual High", String(c.high), "after controls", c.high ? "warn-top" : "ok-top") +
      "</div>";

    // toolbar
    const filterOpts = ['<option value="">All categories (' + rs.length + ")</option>"]
      .concat(CATEGORIES.map(function (cat) {
        const n = rs.filter(function (r) { return r.category === cat; }).length;
        return '<option value="' + esc(cat) + '"' + (cat === filterCat ? " selected" : "") + ">" + esc(cat) + " (" + n + ")</option>";
      })).join("");
    const toolbar =
      '<div class="rk-toolbar">' +
        '<select data-rkfilter>' + filterOpts + "</select>" +
        '<span style="flex:1"></span>' +
        '<button class="btn btn-primary btn-sm" data-rkact="addrow">+ Add risk</button>' +
        '<button class="btn btn-ghost btn-sm" data-rkact="export-csv">⤓ CSV</button>' +
        '<button class="btn btn-ghost btn-sm" data-rkact="export-json">⤓ JSON</button>' +
        '<button class="btn btn-ghost btn-sm" data-rkact="print">🖶 Print</button>' +
      "</div>";

    // table
    const visible = rs.filter(function (r) { return !filterCat || r.category === filterCat; });
    const body = visible.length ? visible.map(rowHtml).join("") :
      '<tr><td colspan="10"><div class="empty">No risks in this view. Add one or use “Suggest risks”.</div></td></tr>';

    HOST.innerHTML =
      header + tiles + toolbar +
      '<div class="tbl-wrap"><table class="tbl rk-table"><thead><tr>' +
        "<th>Category</th><th>Risk</th><th>L</th><th>I</th><th>Inherent</th>" +
        "<th>Status</th><th>Residual</th><th>Owner</th><th></th>" +
      "</tr></thead><tbody>" + body + "</tbody></table></div>" +
      '<div class="callout">Inherent rating is computed from likelihood × impact. Residual defaults from the control status and can be overridden. Expand a row (⌄) to edit the control, test approach and evidence required.</div>';
  }

  function tile(label, value, delta, cls) {
    return '<div class="stat ' + (cls || "") + '"><div class="label">' + esc(label) + '</div><div class="value">' + esc(value) + '</div><div class="delta">' + esc(delta) + "</div></div>";
  }

  function sel(field, id, options, value, extraClass) {
    return '<select data-rk="' + field + '" data-id="' + id + '" class="' + (extraClass || "") + '">' +
      options.map(function (o) { return '<option value="' + esc(o) + '"' + (o === value ? " selected" : "") + ">" + esc(o) + "</option>"; }).join("") +
      "</select>";
  }

  function rowHtml(r) {
    const open = expanded[r.id];
    const main = "<tr class='rk-row " + ratingClass(r.residualRisk) + "-left'>" +
      "<td>" + sel("category", r.id, CATEGORIES, r.category, "rk-cat") + "</td>" +
      '<td><input type="text" data-rk="risk" data-id="' + r.id + '" value="' + esc(r.risk) + '" class="rk-risk"></td>' +
      "<td>" + sel("likelihood", r.id, LIKELIHOODS, r.likelihood, "rk-narrow") + "</td>" +
      "<td>" + sel("impact", r.id, IMPACTS, r.impact, "rk-narrow") + "</td>" +
      '<td><span class="rk-badge ' + ratingClass(r.inherentRating) + '">' + esc(r.inherentRating) + "</span></td>" +
      "<td>" + sel("status", r.id, STATUSES, r.status, "rk-status " + statusClass(r.status)) + "</td>" +
      "<td>" + sel("residualRisk", r.id, RESIDUALS, r.residualRisk, "rk-resid " + ratingClass(r.residualRisk)) + "</td>" +
      '<td><input type="text" data-rk="owner" data-id="' + r.id + '" value="' + esc(r.owner) + '" class="rk-owner"></td>' +
      '<td class="nowrap"><button class="rk-iconbtn" data-rkact="toggle" data-id="' + r.id + '" title="Edit details">' + (open ? "▴" : "⌄") + "</button>" +
        '<button class="rk-iconbtn rk-del" data-rkact="delrow" data-id="' + r.id + '" title="Delete">✕</button></td>' +
      "</tr>";
    if (!open) return main;
    const detail = '<tr class="rk-detail"><td colspan="9"><div class="rk-detail-grid">' +
      '<div><label>Control</label><textarea data-rk="control" data-id="' + r.id + '">' + esc(r.control) + "</textarea></div>" +
      '<div><label>Test approach</label><textarea data-rk="testApproach" data-id="' + r.id + '">' + esc(r.testApproach) + "</textarea></div>" +
      '<div><label>Evidence required</label><textarea data-rk="evidenceRequired" data-id="' + r.id + '">' + esc(r.evidenceRequired) + "</textarea></div>" +
      '<div class="rk-detail-meta"><span class="mono">' + esc(r.id) + "</span> · inherent <span class='rk-badge " + ratingClass(r.inherentRating) + "'>" + esc(r.inherentRating) + "</span> · residual <span class='rk-badge " + ratingClass(r.residualRisk) + "'>" + esc(r.residualRisk) + "</span></div>" +
      "</div></td></tr>";
    return main + detail;
  }

  /* ---- events ---- */
  function findRow(id) { return rows().filter(function (r) { return r.id === id; })[0]; }

  function onInput(e) {
    const t = e.target;
    if (t.dataset && t.dataset.rk) {
      const r = findRow(t.dataset.id); if (!r) return;
      r[t.dataset.rk] = t.value; save(); // text fields: no redraw (keep focus)
    }
  }
  function onChange(e) {
    const t = e.target;
    if (t.dataset && t.dataset.rkfilter !== undefined) { filterCat = t.value; draw(); return; }
    if (t.dataset && t.dataset.rkfile) { importFile(t.dataset.rkfile, t.files && t.files[0]); return; }
    if (t.dataset && t.dataset.rk) {
      const r = findRow(t.dataset.id); if (!r) return;
      r[t.dataset.rk] = t.value;
      if (t.dataset.rk === "likelihood" || t.dataset.rk === "impact") recomputeResidual(r);
      if (t.dataset.rk === "status") r.residualRisk = residualDefault(r.inherentRating, r.status);
      save(); draw();
    }
  }
  function onClick(e) {
    const b = e.target.closest("[data-rkact]");
    if (!b) return;
    const act = b.dataset.rkact;
    if (act === "toggle") { expanded[b.dataset.id] = !expanded[b.dataset.id]; draw(); }
    else if (act === "delrow") {
      const r = findRow(b.dataset.id);
      API.setRows(rows().filter(function (x) { return x.id !== b.dataset.id; }));
      draw(); API.toast("Removed: " + (r ? r.risk.slice(0, 40) : "risk"), "ok");
    }
    else if (act === "addrow") {
      const id = "R-" + Date.now().toString(36).toUpperCase();
      const r = newRow({ id: id, category: filterCat || "Operational", risk: "New risk — describe it", likelihood: "Medium", impact: "Medium", status: "Gap" }, ownerFromProfile(API.getProfile()));
      const rs = rows(); rs.push(r); API.setRows(rs); expanded[id] = true; draw();
      API.toast("Risk added — fill in the details.", "ok");
    }
    else if (act === "suggest") {
      const a = API.getAutonomy();
      const n = mergeSuggestions(rows(), API.getVertical(), a.levelIdx, API.getProfile());
      API.setRows(rows()); draw();
      API.toast(n ? "Added " + n + " suggested risk(s) for " + API.getVertical() + " / " + a.level.name + "." : "No new suggestions — matrix already covers them.", n ? "ok" : "warn");
    }
    else if (act === "export-csv") { API.download("risk_control_matrix-" + API.getVertical() + ".csv", toCSV(rows()), "text/csv"); API.toast("Exported CSV.", "ok"); }
    else if (act === "export-json") { API.download("risk_control_matrix-" + API.getVertical() + ".json", JSON.stringify(buildExportJSON(), null, 2), "application/json"); API.toast("Exported JSON.", "ok"); }
    else if (act === "print") { printMatrix(); }
  }

  function importFile(kind, file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const obj = JSON.parse(reader.result);
        if (kind === "profile") {
          API.setProfile(obj);
          API.toast("Loaded agent profile: " + (obj.agentName || "(unnamed)") + ".", "ok");
        } else {
          // accept either a full autonomy_assessment.json or a bare inputs object
          const inputs = obj.inputs || obj;
          API.setAutonomyInputs(inputs);
          API.toast("Loaded autonomy assessment.", "ok");
        }
        draw();
      } catch (err) { API.toast("Could not parse JSON: " + err.message, "fail"); }
    };
    reader.onerror = function () { API.toast("Could not read the file.", "fail"); };
    reader.readAsText(file);
  }

  /* ---- export / print ---- */
  function buildExportJSON() {
    const a = API.getAutonomy(); const p = API.getProfile();
    return {
      schemaVersion: "1.0",
      generatedAt: new Date().toISOString(),
      agentName: p ? p.agentName : "",
      vertical: API.getVertical(),
      autonomyRating: { level: a.levelIdx + 1, name: a.level.name, riskTier: a.riskTier },
      rows: rows().map(function (r) {
        return {
          id: r.id, category: r.category, risk: r.risk,
          likelihood: r.likelihood, impact: r.impact, inherentRating: r.inherentRating,
          control: r.control, testApproach: r.testApproach, evidenceRequired: r.evidenceRequired,
          status: r.status, residualRisk: r.residualRisk, owner: r.owner
        };
      })
    };
  }

  function toCSV(rs) {
    const cols = ["ID", "Category", "Risk", "Likelihood", "Impact", "Inherent rating", "Control", "Test approach", "Evidence required", "Status", "Residual risk", "Owner"];
    const head = cols.join(",");
    const lines = rs.map(function (r) {
      return [r.id, r.category, r.risk, r.likelihood, r.impact, r.inherentRating, r.control, r.testApproach, r.evidenceRequired, r.status, r.residualRisk, r.owner]
        .map(function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }).join(",");
    });
    return head + "\n" + lines.join("\n");
  }

  function printMatrix() {
    const a = API.getAutonomy(); const p = API.getProfile();
    const colorFor = function (r) { return r === "Critical" ? "#fbe7e7" : r === "High" ? "#fdecdf" : r === "Medium" ? "#fbf2db" : "#e6f6ec"; };
    const rowsHtml = rows().map(function (r) {
      return "<tr>" +
        "<td>" + esc(r.id) + "</td><td>" + esc(r.category) + "</td><td>" + esc(r.risk) + "</td>" +
        "<td>" + esc(r.likelihood) + "</td><td>" + esc(r.impact) + "</td>" +
        "<td style='background:" + colorFor(r.inherentRating) + ";font-weight:700'>" + esc(r.inherentRating) + "</td>" +
        "<td>" + esc(r.control) + "</td><td>" + esc(r.testApproach) + "</td><td>" + esc(r.evidenceRequired) + "</td>" +
        "<td>" + esc(r.status) + "</td>" +
        "<td style='background:" + colorFor(r.residualRisk) + ";font-weight:700'>" + esc(r.residualRisk) + "</td>" +
        "<td>" + esc(r.owner) + "</td></tr>";
    }).join("");
    const doc = "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Risk &amp; Control Matrix — " + esc(API.getVertical()) + "</title>" +
      "<style>body{font-family:Segoe UI,Arial,sans-serif;color:#1d2735;margin:24px;font-size:12px}" +
      "h1{color:#0b1f3a;margin:0 0 2px}.meta{color:#8a94a6;font-size:12px;margin-bottom:14px}" +
      "table{width:100%;border-collapse:collapse}th,td{border:1px solid #d9e0ec;padding:5px 7px;text-align:left;vertical-align:top}" +
      "th{background:#0b1f3a;color:#fff;font-size:10px;text-transform:uppercase;letter-spacing:.4px}" +
      "@media print{body{margin:8mm}-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>" +
      "<h1>Risk &amp; Control Matrix</h1>" +
      "<div class='meta'>" + esc(p && p.agentName ? p.agentName : "") + " · " + esc(API.getVertical()) +
        " · Autonomy: " + esc(a.level.name) + " (" + esc(a.riskTier) + " risk) · Generated " + new Date().toLocaleString() + "</div>" +
      "<table><thead><tr><th>ID</th><th>Category</th><th>Risk</th><th>L</th><th>I</th><th>Inherent</th><th>Control</th><th>Test approach</th><th>Evidence required</th><th>Status</th><th>Residual</th><th>Owner</th></tr></thead>" +
      "<tbody>" + rowsHtml + "</tbody></table></body></html>";
    const w = window.open("", "_blank");
    if (!w) { API.toast("Pop-up blocked — allow pop-ups to print.", "warn"); return; }
    w.document.write(doc); w.document.close();
    setTimeout(function () { w.print(); }, 350);
  }

  /* ---- public API ---- */
  window.WBL_RISK = {
    CATEGORIES: CATEGORIES, LIKELIHOODS: LIKELIHOODS, IMPACTS: IMPACTS, STATUSES: STATUSES, RESIDUALS: RESIDUALS,
    ratingOf: ratingOf, ratingClass: ratingClass,
    coverageWeightOf: coverageWeightOf, isGap: isGap, needsWork: needsWork,
    recomputeResidual: recomputeResidual, residualDefault: residualDefault,
    defaultRows: defaultRows, mergeSuggestions: mergeSuggestions,
    mapSeedStatus: mapSeedStatus,
    render: render
  };
})();
