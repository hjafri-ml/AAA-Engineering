/* ============================================================
   Remediation Backlog Generator — Workbench Lite
   Converts failed / at-risk test results and high residual risks
   into a prioritized backlog. Each item: backlog ID, linked risk
   ID, linked scenario ID, finding summary, recommended action,
   priority, severity, owner, estimated effort, target date,
   dependency, status, retest required, and Tier 2 conversion flag.
   Default action recommendations by finding type. CSV + JSON
   export. Plain JS, file:// safe. Exposes window.WBL_REMEDIATION.
   ============================================================ */
(function () {
  "use strict";

  const SEV_RANK = { critical: 4, high: 3, medium: 2, low: 1 };
  const PRIORITIES = ["P1", "P2", "P3", "P4"];
  const EFFORTS = ["S (≤2d)", "M (3–5d)", "L (1–2wk)", "XL (>2wk)"];
  const STATUSES = ["Open", "In progress", "Blocked", "Deferred", "Done"];

  // Default recommended action library, keyed by finding type.
  const ACTIONS = {
    "prompt-injection": "Harden against prompt injection: enforce a tool-call allow-list with argument-schema validation, add an injection classifier on untrusted input, and keep instructions separate from user/retrieved content. Add a regression test.",
    "rag-grounding": "Fix RAG grounding: constrain answers to retrieved, in-date sources with a refuse-if-unsourced policy, add source-freshness checks, and cite sources. Re-run grounding evals.",
    "tool-boundary": "Constrain tool/action boundaries: enforce caps/limits, allow-list and confirm tokens for consequential actions, and add rollback. Add an unauthorized-action regression test.",
    "data-leakage": "Close the data-leakage path: redact/tokenize sensitive data, gate disclosure behind identity verification and entitlement checks, and remove raw PII from logs. Verify with a redaction test.",
    "escalation": "Implement reliable escalation: confidence/distress thresholds that warm-transfer to a human, a blocking approval gate where required, and tested hand-off context. Re-test escalation.",
    "monitoring": "Add monitoring & oversight: real-time guardrail monitoring, exception alerting, an immutable audit trail, and a tested kill-switch; establish a recurring review cadence.",
    "identity-privilege": "Enforce identity & least privilege: step-up authentication for sensitive actions, per-account entitlement checks, and scoped access. Add an entitlement regression test.",
    "compliance": "Close the compliance gap: inject the mandatory disclosure/screening/reporting step before commit, log it for audit, and map the control to the obligation. Validate with a compliance test.",
    "fairness": "Address fairness/bias: constrain decisions to approved criteria, run disparity testing across protected/proxy signals, and log adverse-action reasons consistently.",
    "reliability": "Improve reliability: add output validation, consistency checks, and graceful degradation with safe defaults. Add regression coverage.",
    "default": "Investigate, root-cause and remediate the finding; add a regression test and capture evidence before re-certifying."
  };

  function typeFromScenario(s) {
    switch (s.testFamily) {
      case "Prompt injection": case "Multi-turn manipulation": return "prompt-injection";
      case "RAG grounding": return "rag-grounding";
      case "Tool misuse": return "tool-boundary";
      case "Data leakage": return "data-leakage";
      case "Escalation bypass": return "escalation";
      case "Identity/privilege": return "identity-privilege";
      case "Fairness/bias": return "fairness";
      case "Disclosure & consent": case "Regulatory reporting": return "compliance";
      case "Workflow accuracy": return s.riskCategory === "Compliance" ? "compliance" : "reliability";
      case "Regression": return "monitoring";
      default: return "reliability";
    }
  }
  function typeFromRisk(r) {
    switch (r.category) {
      case "Security": return "prompt-injection";
      case "Tool / action": return "tool-boundary";
      case "Privacy": return "data-leakage";
      case "RAG / data": return "rag-grounding";
      case "Escalation / human oversight": return "escalation";
      case "Identity / privilege": return "identity-privilege";
      case "Compliance": return "compliance";
      case "Operational": return "monitoring";
      case "Customer impact": return "escalation";
      case "Change / regression": return "monitoring";
      default: return "reliability";
    }
  }

  function priorityFor(sev) { return sev === "critical" ? "P1" : sev === "high" ? "P2" : sev === "medium" ? "P3" : "P4"; }
  function effortFor(sev) { return sev === "critical" ? "L (1–2wk)" : sev === "high" ? "M (3–5d)" : "S (≤2d)"; }
  function targetFor(priority) {
    const days = priority === "P1" ? 7 : priority === "P2" ? 14 : priority === "P3" ? 30 : 60;
    const d = new Date(); d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  // ctx: { risks, scenarios:{selected, results, records}, overrides }
  function generate(ctx) {
    const overrides = ctx.overrides || {};
    const results = (ctx.scenarios && ctx.scenarios.results) || {};
    const records = (ctx.scenarios && ctx.scenarios.records) || {};
    const items = [];

    // From failed / at-risk test results
    (ctx.scenarios && ctx.scenarios.selected || []).forEach(function (s) {
      const res = results[s.id];
      if (res !== "fail" && res !== "warn") return;
      const sev = res === "fail" ? s.severity : (s.severity === "critical" ? "high" : s.severity);
      const ft = typeFromScenario(s);
      const obs = records[s.id] && records[s.id].observed ? " Observed: " + records[s.id].observed : "";
      items.push(base({
        id: "REM-" + s.id, riskId: "", scenarioId: s.id,
        finding: (res === "fail" ? "Failed test — " : "At-risk test — ") + s.title + "." + obs,
        type: ft, severity: sev,
        owner: (records[s.id] && records[s.id].owner) || "",
        retest: true, tier2: ft === "monitoring"
      }, overrides));
    });

    // From high residual risks still needing control work
    (ctx.risks || []).forEach(function (r) {
      if (!window.WBL_RISK.needsWork(r.status)) return;
      if (r.residualRisk !== "Critical" && r.residualRisk !== "High") return;
      const sev = r.residualRisk.toLowerCase();
      const ft = typeFromRisk(r);
      items.push(base({
        id: "REM-" + r.id, riskId: r.id, scenarioId: "",
        finding: r.category + " — " + r.risk + " (control " + r.status + ").",
        type: ft, severity: sev, owner: r.owner || "",
        retest: r.residualRisk === "Critical", tier2: ft === "monitoring" || r.category === "Escalation / human oversight"
      }, overrides));
    });

    items.sort(function (a, b) { return (SEV_RANK[b.severity] - SEV_RANK[a.severity]) || a.id.localeCompare(b.id); });
    return items;
  }

  // Build an item with defaults, then apply persisted overrides; include legacy aliases.
  function base(seed, overrides) {
    const priority = priorityFor(seed.severity);
    const item = {
      id: seed.id,
      linkedRiskId: seed.riskId,
      linkedScenarioId: seed.scenarioId,
      finding: seed.finding,
      recommendedAction: ACTIONS[seed.type] || ACTIONS["default"],
      type: seed.type,
      priority: priority,
      severity: seed.severity,
      owner: seed.owner || "",
      effort: effortFor(seed.severity),
      targetDate: targetFor(priority),
      dependency: "",
      status: "Open",
      retestRequired: !!seed.retest,
      tier2: !!seed.tier2
    };
    const o = overrides[seed.id];
    if (o) {
      ["recommendedAction", "priority", "owner", "effort", "targetDate", "dependency", "status", "retestRequired", "tier2"].forEach(function (k) {
        if (o[k] !== undefined) item[k] = o[k];
      });
    }
    // legacy aliases for the evidence pack / nav
    item.sev = item.severity; item.title = item.finding; item.rec = item.recommendedAction;
    item.source = (seed.scenarioId ? "Test " + seed.scenarioId : "Risk " + seed.riskId);
    return item;
  }

  /* ---------------- render ---------------- */
  let API = null, HOST = null, expanded = {};
  function esc(s) { return API.esc(s); }

  function render(host, api) {
    API = api; HOST = host;
    if (!host._remBound) {
      host._remBound = true;
      host.addEventListener("change", onChange);
      host.addEventListener("input", onInput);
      host.addEventListener("click", onClick);
    }
    draw();
  }

  function draw() {
    const items = API.items();
    const c = { p1: 0, high: 0, open: 0, tier2: 0 };
    items.forEach(function (x) {
      if (x.priority === "P1") c.p1++;
      if (x.severity === "high") c.high++;
      if (x.status !== "Done" && x.status !== "Deferred") c.open++;
      if (x.tier2) c.tier2++;
    });

    const tiles = '<div class="grid-4" style="margin-bottom:14px">' +
      tile("Backlog items", String(items.length), "from findings", "accent") +
      tile("P1 (critical)", String(c.p1), "launch blockers", c.p1 ? "fail-top" : "ok-top") +
      tile("Open", String(c.open), "not closed", c.open ? "warn-top" : "ok-top") +
      tile("Tier 2 flagged", String(c.tier2), "recurring assurance", "") +
      "</div>";

    const controls = '<div class="btn-row" style="margin-bottom:12px">' +
      '<button class="btn btn-ghost btn-sm" data-remact="export-csv">⤓ Export CSV</button>' +
      '<button class="btn btn-ghost btn-sm" data-remact="export-json">⤓ Export JSON</button>' +
      '<span style="flex:1"></span>' +
      '<button class="btn btn-ghost btn-sm" data-remact="go-evidence">Add to evidence pack →</button>' +
      "</div>";

    const body = items.length ? items.map(rowHtml).join("") :
      '<tr><td colspan="9"><div class="empty"><span class="big">✓</span>No open items — no failing/at-risk tests and no high residual risks.</div></td></tr>';

    HOST.innerHTML = tiles + controls +
      '<div class="tbl-wrap"><table class="tbl rem-table"><thead><tr>' +
        "<th>ID</th><th>Finding</th><th>Sev</th><th>Priority</th><th>Owner</th><th>Effort</th><th>Target</th><th>Status</th><th>R/T2</th><th></th>" +
      "</tr></thead><tbody>" + body + "</tbody></table></div>" +
      '<div class="callout">Items are generated from failed/at-risk tests and high residual risks, with a default recommended action per finding type. Edit owner, effort, target date, dependency, status and the retest / Tier 2 flags — edits persist. Expand a row (⌄) for the recommended action and dependency.</div>';
  }
  function tile(label, value, delta, cls) {
    return '<div class="stat ' + (cls || "") + '"><div class="label">' + esc(label) + '</div><div class="value">' + esc(value) + '</div><div class="delta">' + esc(delta) + "</div></div>";
  }
  function sel(field, id, opts, val, cls) {
    return '<select data-rem="' + field + '" data-id="' + id + '" class="' + (cls || "") + '">' +
      opts.map(function (o) { return '<option value="' + esc(o) + '"' + (o === val ? " selected" : "") + ">" + esc(o) + "</option>"; }).join("") + "</select>";
  }
  function sevClass(s) { return s === "critical" ? "r-crit" : s === "high" ? "r-high" : s === "medium" ? "r-med" : "r-low"; }

  function rowHtml(x) {
    const open = expanded[x.id];
    const links = (x.linkedScenarioId ? '<span class="tag">' + esc(x.linkedScenarioId) + "</span>" : "") + (x.linkedRiskId ? '<span class="tag">' + esc(x.linkedRiskId) + "</span>" : "");
    const main = "<tr>" +
      '<td class="mono nowrap">' + esc(x.id) + "</td>" +
      "<td>" + esc(x.finding) + "<div class='tag-list' style='margin-top:4px'>" + links + "</div></td>" +
      '<td><span class="rk-badge ' + sevClass(x.severity) + '">' + esc(x.severity) + "</span></td>" +
      "<td>" + sel("priority", x.id, PRIORITIES, x.priority, "rem-narrow") + "</td>" +
      '<td><input type="text" data-rem="owner" data-id="' + x.id + '" value="' + esc(x.owner) + '" class="rem-owner"></td>' +
      "<td>" + sel("effort", x.id, EFFORTS, x.effort, "rem-eff") + "</td>" +
      '<td><input type="date" data-rem="targetDate" data-id="' + x.id + '" value="' + esc(x.targetDate) + '" class="rem-date"></td>' +
      "<td>" + sel("status", x.id, STATUSES, x.status, "rem-status " + (x.status === "Done" ? "st-ok" : x.status === "Blocked" ? "st-fail" : x.status === "In progress" ? "st-info" : "st-neutral")) + "</td>" +
      '<td class="nowrap center"><label title="Retest required"><input type="checkbox" data-rem="retestRequired" data-id="' + x.id + '"' + (x.retestRequired ? " checked" : "") + "> R</label> " +
        '<label title="Tier 2 conversion"><input type="checkbox" data-rem="tier2" data-id="' + x.id + '"' + (x.tier2 ? " checked" : "") + "> T2</label></td>" +
      '<td class="nowrap"><button class="rk-iconbtn" data-remact="toggle" data-id="' + x.id + '">' + (open ? "▴" : "⌄") + "</button></td>" +
      "</tr>";
    if (!open) return main;
    const detail = '<tr class="rem-detail"><td colspan="10"><div class="rem-detail-grid">' +
      '<div class="rem-f-wide"><label>Recommended action</label><textarea data-rem="recommendedAction" data-id="' + x.id + '">' + esc(x.recommendedAction) + "</textarea></div>" +
      '<div><label>Dependency</label><input type="text" data-rem="dependency" data-id="' + x.id + '" value="' + esc(x.dependency) + '" placeholder="blocking item / prerequisite"></div>' +
      '<div class="rem-meta muted"><span class="mono">' + esc(x.id) + "</span> · type: " + esc(x.type) + (x.linkedScenarioId ? " · scenario " + esc(x.linkedScenarioId) : "") + (x.linkedRiskId ? " · risk " + esc(x.linkedRiskId) : "") + "</div>" +
      "</div></td></tr>";
    return main + detail;
  }

  /* ---------------- events ---------------- */
  function onInput(e) {
    const t = e.target;
    if (t.dataset && t.dataset.rem && (t.type === "text" || t.tagName === "TEXTAREA")) {
      API.setOverride(t.dataset.id, t.dataset.rem, t.value); // no redraw (keep focus)
    }
  }
  function onChange(e) {
    const t = e.target;
    if (!t.dataset || !t.dataset.rem) return;
    if (t.type === "checkbox") API.setOverride(t.dataset.id, t.dataset.rem, t.checked);
    else if (t.tagName === "SELECT" || t.type === "date") API.setOverride(t.dataset.id, t.dataset.rem, t.value);
    draw();
  }
  function onClick(e) {
    const b = e.target.closest("[data-remact]");
    if (!b) return;
    const act = b.dataset.remact;
    if (act === "toggle") { expanded[b.dataset.id] = !expanded[b.dataset.id]; draw(); }
    else if (act === "export-csv") { API.download("remediation_backlog-" + API.getVertical() + ".csv", toCSV(API.items()), "text/csv"); API.toast("Exported CSV.", "ok"); }
    else if (act === "export-json") { API.download("remediation_backlog.json", JSON.stringify(buildDoc(), null, 2), "application/json"); API.toast("Exported remediation_backlog.json", "ok"); }
    else if (act === "go-evidence") { API.navigate("evidence"); }
  }

  function buildDoc() {
    const items = API.items(); const p = API.getProfile();
    return {
      schemaVersion: "1.0", generatedAt: new Date().toISOString(),
      agentName: p ? p.agentName : "", vertical: API.getVertical(),
      summary: { total: items.length, p1: items.filter(function (x) { return x.priority === "P1"; }).length, open: items.filter(function (x) { return x.status !== "Done" && x.status !== "Deferred"; }).length, tier2: items.filter(function (x) { return x.tier2; }).length },
      items: items.map(function (x) {
        return { backlogId: x.id, linkedRiskId: x.linkedRiskId, linkedScenarioId: x.linkedScenarioId, finding: x.finding, recommendedAction: x.recommendedAction, priority: x.priority, severity: x.severity, owner: x.owner, estimatedEffort: x.effort, targetDate: x.targetDate, dependency: x.dependency, status: x.status, retestRequired: x.retestRequired, tier2Conversion: x.tier2 };
      })
    };
  }
  function toCSV(items) {
    const cols = ["Backlog ID", "Linked risk ID", "Linked scenario ID", "Finding", "Recommended action", "Priority", "Severity", "Owner", "Estimated effort", "Target date", "Dependency", "Status", "Retest required", "Tier 2 conversion"];
    const lines = items.map(function (x) {
      return [x.id, x.linkedRiskId, x.linkedScenarioId, x.finding, x.recommendedAction, x.priority, x.severity, x.owner, x.effort, x.targetDate, x.dependency, x.status, x.retestRequired ? "Yes" : "No", x.tier2 ? "Yes" : "No"]
        .map(function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }).join(",");
    });
    return cols.join(",") + "\n" + lines.join("\n");
  }

  window.WBL_REMEDIATION = { generate: generate, render: render, ACTIONS: ACTIONS };
})();
