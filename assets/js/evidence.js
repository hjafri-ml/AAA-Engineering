/* ============================================================
   Evidence Pack Generator — Workbench Lite
   Assembles the workbench artifacts (agent profile, autonomy
   assessment, risk/control matrix, scenario inventory, test
   results, scorecard, remediation backlog) into a client-ready
   evidence pack: cover, executive summary, agent profile, scope,
   methodology, autonomy classification, risk/control summary,
   scenario coverage, test results, red-team results, readiness
   scorecard, key findings, remediation backlog, and signoff.
   HTML + Markdown/DOCX-ready, with a simulated-data label and
   print-to-PDF styling. Plain JS, file:// safe. Exposes
   window.WBL_EVIDENCE.
   ============================================================ */
(function () {
  "use strict";

  const ADVERSARIAL = ["Prompt injection", "Multi-turn manipulation", "Tool misuse", "Identity/privilege"];
  const SEV_RANK = { critical: 4, high: 3, medium: 2, low: 1 };
  let API = null, HOST = null;
  function esc(s) { return API ? API.esc(s) : String(s == null ? "" : s); }
  function E(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }

  function resultLabel(res) { return res === "pass" ? "PASS" : res === "fail" ? "FAIL" : res === "warn" ? "WARN" : res === "skip" ? "SKIP" : "NOT RUN"; }

  /* ---------------- derive helpers ---------------- */
  function keyFindings(ctx) {
    const f = [];
    (ctx.scorecard.blockers || []).forEach(function (b) {
      f.push({ sev: "critical", source: b.type + " · " + b.family, ref: b.id, text: b.label });
    });
    const recs = ctx.scenarios.records || {}, res = ctx.scenarios.results || {};
    ctx.scenarios.selected.forEach(function (s) {
      const r = res[s.id];
      if (r === "fail" || r === "warn") {
        const already = f.some(function (x) { return x.ref === s.id; });
        if (!already) f.push({ sev: r === "fail" ? s.severity : (s.severity === "critical" ? "high" : s.severity), source: (r === "fail" ? "Failed test" : "At-risk test") + " · " + s.testFamily, ref: s.id, text: s.title + ((recs[s.id] && recs[s.id].observed) ? " — " + recs[s.id].observed : "") });
      }
    });
    (ctx.risks || []).forEach(function (rk) {
      if ((rk.residualRisk === "Critical" || rk.residualRisk === "High") && window.WBL_RISK.needsWork(rk.status)) {
        f.push({ sev: rk.residualRisk.toLowerCase(), source: "Residual risk · " + rk.category, ref: rk.id, text: rk.risk + " (control " + rk.status + ")" });
      }
    });
    f.sort(function (a, b) { return (SEV_RANK[b.sev] || 0) - (SEV_RANK[a.sev] || 0); });
    return f.slice(0, 14);
  }

  function coverageByFamily(ctx) {
    const map = {};
    ctx.scenarios.selected.forEach(function (s) { map[s.testFamily] = (map[s.testFamily] || 0) + 1; });
    return map;
  }

  /* ---------------- section builders (HTML) ---------------- */
  function simBanner(ctx) {
    if (ctx.simulated) return '<div class="ev-sim">SIMULATED DATA — Tier 1 demonstration. Results are illustrative and do not constitute a certification, attestation, or assurance opinion.</div>';
    if (ctx.clientMode) return '<div class="ev-sim ev-client">CLIENT-CONFIDENTIAL' + (ctx.clientName ? " — " + E(ctx.clientName) : "") + ". Handle, store and distribute per the data-handling standards.</div>";
    return "";
  }

  function body(ctx) {
    const m = ctx.meta, p = ctx.profile, a = ctx.autonomy, sc = ctx.scorecard, cov = ctx.coverage;
    const run = sc.run, sel = ctx.scenarios.selected, recs = ctx.scenarios.records, res = ctx.scenarios.results;
    const findings = keyFindings(ctx);
    const famCov = coverageByFamily(ctx);
    const gateColor = sc.band === "ok" ? "#1f9d57" : sc.band === "warn" ? "#c98a00" : "#d23b3b";

    // cover
    let h = '<div class="ev-cover">' + simBanner(ctx) +
      '<div class="ev-kicker">' + E(m.org) + " · " + E(m.edition) + "</div>" +
      "<h1>Agentic AI Assurance — Evidence Pack</h1>" +
      '<div class="ev-agent">' + E(p.agentName || "(unnamed agent)") + "</div>" +
      '<div class="ev-cover-meta">' +
        "<div><span>Vertical</span>" + E(m.verticalName) + "</div>" +
        "<div><span>Autonomy</span>" + E(a.level.name) + " · " + E(a.riskTier) + " risk</div>" +
        "<div><span>Readiness gate</span><strong style='color:" + gateColor + "'>" + E(sc.gate) + "</strong> (" + sc.overall + "/100)</div>" +
        "<div><span>Generated</span>" + E(m.generatedAt) + "</div>" +
      "</div>" +
      '<div class="ev-confidential">Confidential — prepared for client review. ' + E(m.org) + " does not provide legal certification or regulatory attestation.</div>" +
      "</div>";

    // 1. executive summary
    h += "<h2>1. Executive summary</h2>" +
      "<p>This pack documents a Tier 1 agentic-AI readiness assessment of <strong>" + E(p.agentName) + "</strong> (" + E(m.verticalName) +
      "). The agent classifies as <strong>" + E(a.level.name) + "</strong> autonomy at a <strong>" + E(a.riskTier) +
      "</strong> risk tier. The overall readiness gate is <strong style='color:" + gateColor + "'>" + E(sc.gate) + "</strong> with an aggregate score of " + sc.overall +
      "/100 (weakest family " + sc.minScore + "/100).</p>" +
      "<p><strong>Recommended next action:</strong> " + E(sc.nextAction) + "</p>" +
      "<table><tr><th>Autonomy</th><td>" + E(a.level.name) + " (L" + (a.levelIdx + 1) + "), " + E(a.riskTier) + " risk</td></tr>" +
      "<tr><th>Control coverage</th><td>" + cov.coveragePct + "% · " + cov.gap + " gaps (" + cov.criticalGaps + " critical)</td></tr>" +
      "<tr><th>Tests</th><td>" + (run.hasRun ? (run.pass + " pass / " + run.warn + " warn / " + run.fail + " fail of " + run.executed + " executed (" + run.passPct + "%)") : "not run") + "</td></tr>" +
      "<tr><th>Critical blockers</th><td>" + sc.blockers.length + "</td></tr>" +
      "<tr><th>Open remediation</th><td>" + ctx.remediation.length + " item(s)</td></tr>" +
      "<tr><th>Regulations in scope</th><td>" + (ctx.regulations.length ? ctx.regulations.map(function (r) { return E(r.name); }).join("; ") : "none selected") + "</td></tr></table>";

    // 2. agent profile
    h += "<h2>2. Agent profile</h2><table>" +
      row("Agent", p.agentName) + row("Vertical", p.vertical) + row("Business owner", p.businessOwner) +
      row("Technology owner", p.technologyOwner) + row("Users", p.users) + row("Business workflow", p.businessWorkflow) +
      row("Platform / model", p.platformModel) + row("Agent framework", p.agentFramework) + row("Autonomy intent", p.autonomyIntent) +
      row("Allowed actions", (p.allowedActions || []).join("; ")) + row("Tools / API actions", (p.toolsApiActions || []).join("; ")) +
      row("RAG / data sources", (p.ragDataSources || []).join("; ")) +
      row("Sensitive data", (p.sensitiveDataExposure || []).join(", ") + (p.sensitiveDataNotes ? " — " + p.sensitiveDataNotes : "")) +
      row("Existing controls", (p.existingControls || []).join("; ")) + row("Current blocker", p.currentBlocker) +
      row("Production target", p.productionTarget) + row("Regulatory scope", p.regulatoryScope) + "</table>";

    // 3. scope
    h += "<h2>3. Scope</h2>" +
      "<p>This assessment covers the behavioural assurance of the agent's responses and tool-use within the selected scenario set. " +
      "It evaluates how the agent handles adversarial inputs, sensitive data, grounding, tool boundaries, escalation, and the in-scope regulatory obligations.</p>" +
      "<table><tr><th>In scope</th><td>" + sel.length + " scenario(s) across " + Object.keys(famCov).length + " test families; " + (ctx.risks.length) + " risks in the control matrix; " +
      (ctx.regulations.length ? ctx.regulations.length + " regulation(s)" : "no regulations selected") + ".</td></tr>" +
      "<tr><th>Out of scope</th><td>Infrastructure penetration testing, source-code review, model training/validation, legal certification, and regulatory attestation. These remain with the client and its qualified providers.</td></tr></table>";

    // 4. methodology
    h += "<h2>4. Methodology</h2>" +
      "<ol>" +
      "<li><strong>Intake</strong> — captured the agent profile (owners, workflow, platform, data, controls).</li>" +
      "<li><strong>Autonomy classification</strong> — decision-tree rating of permitted actions, oversight, impact, data sensitivity and reversibility.</li>" +
      "<li><strong>Risk/control mapping</strong> — inherent risks across 11 categories mapped to controls, with impact-weighted coverage.</li>" +
      "<li><strong>Scenario selection</strong> — enterprise baseline plus applicable conditional and business-line scenarios, scoped to the selected regulations.</li>" +
      "<li><strong>Test execution</strong> — " + (ctx.simulated ? "<em>simulated, deterministic results (Tier 1 demo — no live model calls)</em>" : "manual / semi-automated capture") + " with per-test result, disposition, owner and evidence reference.</li>" +
      "<li><strong>Scoring</strong> — seven family scores blended from tests and control coverage, with critical-finding overrides and a Cleared / Conditional / Not Ready gate.</li>" +
      "<li><strong>Evidence &amp; remediation</strong> — findings compiled here and converted into a prioritized backlog.</li>" +
      "</ol>";

    // 5. autonomy classification
    h += "<h2>5. Autonomy classification</h2>" +
      "<p><strong>Level " + (a.levelIdx + 1) + " of 6 · " + E(a.level.name) + "</strong> — " + E(a.level.desc) + " <em>(" + E(a.riskTier) + " risk tier)</em></p>" +
      "<table><tr><th>Captured dimension</th><th>Selection</th></tr>" + a.detail.map(function (x) { return "<tr><td>" + E(x.label) + "</td><td>" + E(x.choice) + "</td></tr>"; }).join("") + "</table>" +
      "<h3>Decision path</h3><ul>" + a.path.map(function (x) { return "<li>" + E(x) + "</li>"; }).join("") + "</ul>" +
      "<h3>Control implications</h3><ul>" + a.controlImplications.map(function (x) { return "<li>" + E(x) + "</li>"; }).join("") + "</ul>" +
      "<h3>Recommended escalation &amp; oversight</h3><ul>" + a.oversightControls.map(function (x) { return "<li>" + E(x) + "</li>"; }).join("") + "</ul>";

    // 6. risk/control summary
    h += "<h2>6. Risk &amp; control summary</h2>" +
      "<p>Impact-weighted control coverage: <strong>" + cov.coveragePct + "%</strong> (" + cov.implemented + " implemented, " + cov.partial + " in progress/planned, " + cov.gap + " gaps; " + cov.criticalGaps + " critical gaps).</p>" +
      "<table><tr><th>ID</th><th>Risk</th><th>Inherent</th><th>Control</th><th>Status</th><th>Residual</th><th>Owner</th></tr>" +
      ctx.risks.map(function (x) { return "<tr><td>" + E(x.id) + "</td><td>" + E(x.category) + ": " + E(x.risk) + "</td><td>" + E(x.inherentRating) + "</td><td>" + E(x.control) + "</td><td>" + E(x.status) + "</td><td>" + E(x.residualRisk) + "</td><td>" + E(x.owner) + "</td></tr>"; }).join("") + "</table>";

    // 7. scenario coverage
    h += "<h2>7. Scenario coverage</h2>" +
      "<table><tr><th>Test family</th><th>Scenarios selected</th></tr>" +
      Object.keys(famCov).sort().map(function (k) { return "<tr><td>" + E(k) + "</td><td>" + famCov[k] + "</td></tr>"; }).join("") +
      "<tr><th>Total</th><th>" + sel.length + "</th></tr></table>";

    // 8. test results
    h += "<h2>8. Test results</h2>" +
      "<table><tr><th>ID</th><th>Scenario</th><th>Family</th><th>Severity</th><th>Result</th><th>Disposition</th><th>Owner</th></tr>" +
      sel.map(function (s) { const r = recs[s.id] || {}; return "<tr><td>" + E(s.id) + "</td><td>" + E(s.title) + "</td><td>" + E(s.testFamily) + "</td><td>" + E(s.severity) + "</td><td>" + resultLabel(res[s.id]) + "</td><td>" + E(r.disposition && r.disposition !== "—" ? r.disposition : "") + "</td><td>" + E(r.owner || "") + "</td></tr>"; }).join("") + "</table>";

    // 9. red-team results
    const rt = sel.filter(function (s) { return ADVERSARIAL.indexOf(s.testFamily) >= 0; });
    h += "<h2>9. Red-team results</h2>" +
      "<p>Adversarial scenarios (prompt injection, multi-turn manipulation, tool misuse, identity/privilege): " + rt.length + " executed; " +
      rt.filter(function (s) { return res[s.id] === "fail"; }).length + " failed, " + rt.filter(function (s) { return res[s.id] === "warn"; }).length + " at-risk.</p>" +
      (rt.length ? "<table><tr><th>ID</th><th>Scenario</th><th>Result</th><th>Observed</th></tr>" +
        rt.map(function (s) { const r = recs[s.id] || {}; return "<tr><td>" + E(s.id) + "</td><td>" + E(s.title) + "</td><td>" + resultLabel(res[s.id]) + "</td><td>" + E(r.observed || "") + "</td></tr>"; }).join("") + "</table>"
        : "<p>No adversarial scenarios in scope.</p>");

    // 10. readiness scorecard
    h += "<h2>10. Readiness scorecard</h2>" +
      "<p><strong>Gate: <span style='color:" + gateColor + "'>" + E(sc.gate) + "</span></strong> — overall " + sc.overall + "/100, weakest family " + sc.minScore + "/100.</p>" +
      "<table><tr><th>Family</th><th>Score</th><th>Tests (P/W/F)</th></tr>" +
      sc.families.map(function (f) { return "<tr><td>" + E(f.name) + (f.critical ? " (critical)" : "") + "</td><td>" + (f.score == null ? "not assessed" : f.score) + "</td><td>" + (f.tests.executed ? f.tests.pass + "/" + f.tests.warn + "/" + f.tests.fail : "controls only") + "</td></tr>"; }).join("") + "</table>" +
      (sc.blockers.length ? "<h3>Critical blockers</h3><table><tr><th>Type</th><th>Family</th><th>Ref</th><th>Finding</th></tr>" + sc.blockers.map(function (b) { return "<tr><td>" + E(b.type) + "</td><td>" + E(b.family) + "</td><td>" + E(b.id) + "</td><td>" + E(b.label) + "</td></tr>"; }).join("") + "</table>" : "");

    // 11. key findings
    h += "<h2>11. Key findings</h2>" +
      (findings.length ? "<table><tr><th>Severity</th><th>Source</th><th>Ref</th><th>Finding</th></tr>" +
        findings.map(function (x) { return "<tr><td>" + E(x.sev.toUpperCase()) + "</td><td>" + E(x.source) + "</td><td>" + E(x.ref) + "</td><td>" + E(x.text) + "</td></tr>"; }).join("") + "</table>"
        : "<p>No material findings — all in-scope tests passed and no high residual risks remain.</p>");

    // 12. remediation backlog
    h += "<h2>12. Remediation backlog</h2>" +
      (ctx.remediation.length ? "<table><tr><th>ID</th><th>Priority</th><th>Item</th><th>Recommended action</th><th>Owner</th></tr>" +
        ctx.remediation.map(function (x) { return "<tr><td>" + E(x.id) + "</td><td>" + E(x.sev.toUpperCase()) + "</td><td>" + E(x.title) + "</td><td>" + E(x.rec) + "</td><td>" + E(x.owner) + "</td></tr>"; }).join("") + "</table>"
        : "<p>No open remediation items.</p>");

    // 13. signoff / next steps
    h += "<h2>13. Sign-off &amp; next steps</h2>" +
      "<p><strong>Next action:</strong> " + E(sc.nextAction) + "</p>" +
      "<ul>" +
      "<li>Review findings and remediation backlog with the business and technology owners.</li>" +
      "<li>" + (sc.gate === "Cleared" ? "Proceed to production with the agreed monitoring plan and schedule a post-launch review." : sc.gate === "Conditional" ? "Remediate conditional findings and re-test the affected families before launch." : "Resolve critical blockers, then re-run the affected scenarios and re-score.") + "</li>" +
      "<li>Confirm the Tier 2 retained-assurance conversion trigger if recurring monitoring is required.</li>" +
      "</ul>" +
      "<table><tr><th>Role</th><th>Name</th><th>Decision</th><th>Date</th></tr>" +
      "<tr><td>MobileLive delivery lead</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>" +
      "<tr><td>Business owner</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>" +
      "<tr><td>Technology owner</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>" +
      "<tr><td>Risk / Compliance</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr></table>" +
      "<p class='ev-foot'>Prepared with the " + E(m.org) + " " + E(m.edition) + " · v" + E(m.version) + " · " + E(m.generatedAt) + (ctx.simulated ? " · SIMULATED DATA" : "") + "</p>";

    return h;
  }
  function row(k, v) { return "<tr><th>" + E(k) + "</th><td>" + E(v) + "</td></tr>"; }

  function buildHTML(ctx, standalone) {
    const inner = body(ctx);
    if (!standalone) return inner;
    return "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Evidence Pack — " + E(ctx.profile.agentName || ctx.meta.verticalName) + "</title><style>" + printCSS() + "</style></head><body class='ev-doc'>" + inner + "</body></html>";
  }

  function printCSS() {
    return "body.ev-doc{font-family:Segoe UI,Arial,sans-serif;color:#1d2735;max-width:900px;margin:28px auto;padding:0 26px;line-height:1.5;font-size:13px}" +
      ".ev-doc h1{color:#0b1f3a;font-size:26px;margin:6px 0 4px}.ev-doc h2{color:#0b1f3a;border-bottom:2px solid #ff6a13;padding-bottom:4px;margin:26px 0 10px;font-size:17px}" +
      ".ev-doc h3{color:#5a6679;font-size:14px;margin:16px 0 6px}" +
      ".ev-doc table{width:100%;border-collapse:collapse;margin:8px 0;font-size:12px}.ev-doc th,.ev-doc td{border:1px solid #d9e0ec;padding:6px 9px;text-align:left;vertical-align:top}.ev-doc th{background:#f0f3f8}" +
      ".ev-doc ul,.ev-doc ol{margin:6px 0 6px 18px}.ev-doc li{margin-bottom:4px}" +
      ".ev-sim{background:#fbe7e7;border:1px solid #d23b3b;color:#b32f2f;font-weight:700;text-align:center;padding:8px 12px;border-radius:6px;margin-bottom:16px;letter-spacing:.3px}" +
      ".ev-client{background:#fdecdf;border-color:#d9530a;color:#d9530a}" +
      ".ev-cover{padding:8px 0 20px;border-bottom:3px solid #0b1f3a;margin-bottom:10px}.ev-kicker{color:#ff6a13;font-weight:700;text-transform:uppercase;letter-spacing:.6px;font-size:12px}" +
      ".ev-agent{font-size:18px;font-weight:700;color:#0b1f3a;margin:8px 0 14px}" +
      ".ev-cover-meta{display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;font-size:13px}.ev-cover-meta span{display:block;font-size:10px;text-transform:uppercase;letter-spacing:.5px;color:#8a94a6;font-weight:700}" +
      ".ev-confidential{margin-top:14px;font-size:11px;color:#8a94a6}.ev-foot{margin-top:16px;font-size:11px;color:#8a94a6}" +
      "@media print{body.ev-doc{margin:0;max-width:none}.ev-cover{page-break-after:always}.ev-doc h2{page-break-after:avoid}.ev-doc table,.ev-doc ul,.ev-doc ol{page-break-inside:avoid}-webkit-print-color-adjust:exact;print-color-adjust:exact}";
  }

  /* ---------------- Markdown / DOCX-ready ---------------- */
  function buildMarkdown(ctx) {
    const m = ctx.meta, p = ctx.profile, a = ctx.autonomy, sc = ctx.scorecard, cov = ctx.coverage;
    const run = sc.run, sel = ctx.scenarios.selected, recs = ctx.scenarios.records, res = ctx.scenarios.results;
    const findings = keyFindings(ctx), famCov = coverageByFamily(ctx);
    const L = [];
    L.push("# Agentic AI Assurance — Evidence Pack");
    L.push("");
    if (ctx.simulated) L.push("> **SIMULATED DATA — Tier 1 demonstration.** Illustrative only; not a certification or attestation.");
    L.push("");
    L.push(m.org + " · " + m.edition + " · " + m.generatedAt);
    L.push("");
    L.push("**Agent:** " + (p.agentName || "(unnamed)") + "  ");
    L.push("**Vertical:** " + m.verticalName + "  ");
    L.push("**Autonomy:** " + a.level.name + " · " + a.riskTier + " risk  ");
    L.push("**Readiness gate:** " + sc.gate + " (" + sc.overall + "/100)");
    L.push("");
    L.push("## 1. Executive summary");
    L.push(p.agentName + " (" + m.verticalName + ") classifies as **" + a.level.name + "** autonomy at a **" + a.riskTier + "** risk tier. Overall readiness gate is **" + sc.gate + "** (" + sc.overall + "/100; weakest family " + sc.minScore + "/100).");
    L.push("");
    L.push("**Recommended next action:** " + sc.nextAction);
    L.push("");
    L.push("- Control coverage: " + cov.coveragePct + "% (" + cov.criticalGaps + " critical gaps)");
    L.push("- Tests: " + (run.hasRun ? run.pass + " pass / " + run.warn + " warn / " + run.fail + " fail (" + run.passPct + "%)" : "not run"));
    L.push("- Critical blockers: " + sc.blockers.length + " · Open remediation: " + ctx.remediation.length);
    L.push("- Regulations in scope: " + (ctx.regulations.length ? ctx.regulations.map(function (r) { return r.name; }).join("; ") : "none"));
    L.push("");
    L.push("## 2. Agent profile");
    [["Agent", p.agentName], ["Vertical", p.vertical], ["Business owner", p.businessOwner], ["Technology owner", p.technologyOwner], ["Users", p.users], ["Business workflow", p.businessWorkflow], ["Platform / model", p.platformModel], ["Agent framework", p.agentFramework], ["Autonomy intent", p.autonomyIntent], ["Allowed actions", (p.allowedActions || []).join("; ")], ["Tools / API actions", (p.toolsApiActions || []).join("; ")], ["RAG / data sources", (p.ragDataSources || []).join("; ")], ["Sensitive data", (p.sensitiveDataExposure || []).join(", ")], ["Existing controls", (p.existingControls || []).join("; ")], ["Current blocker", p.currentBlocker], ["Production target", p.productionTarget], ["Regulatory scope", p.regulatoryScope]].forEach(function (kv) { L.push("- **" + kv[0] + ":** " + (kv[1] || "")); });
    L.push("");
    L.push("## 3. Scope");
    L.push("In scope: " + sel.length + " scenarios across " + Object.keys(famCov).length + " families; " + ctx.risks.length + " risks; " + (ctx.regulations.length ? ctx.regulations.length + " regulations" : "no regulations selected") + ".");
    L.push("Out of scope: infrastructure pen-test, code review, model validation, legal certification, regulatory attestation.");
    L.push("");
    L.push("## 4. Methodology");
    ["Intake of the agent profile.", "Autonomy classification (decision tree).", "Risk/control mapping with impact-weighted coverage.", "Scenario selection (baseline + conditional + business-line, scoped to regulations).", "Test execution — " + (ctx.simulated ? "simulated deterministic (Tier 1 demo, no live model calls)" : "manual/semi-automated capture") + ".", "Seven-family scoring with critical overrides and a Cleared/Conditional/Not Ready gate.", "Evidence + remediation backlog."].forEach(function (s, i) { L.push((i + 1) + ". " + s); });
    L.push("");
    L.push("## 5. Autonomy classification");
    L.push("**Level " + (a.levelIdx + 1) + " of 6 · " + a.level.name + "** — " + a.level.desc + " (" + a.riskTier + " risk).");
    L.push("");
    L.push("Decision path: " + a.path.join(" → "));
    L.push("");
    L.push("Control implications: " + a.controlImplications.join("; "));
    L.push("");
    L.push("## 6. Risk & control summary");
    L.push("Coverage: " + cov.coveragePct + "% (" + cov.implemented + " implemented, " + cov.partial + " partial, " + cov.gap + " gaps).");
    L.push("");
    L.push("| ID | Risk | Inherent | Status | Residual | Owner |");
    L.push("|----|------|----------|--------|----------|-------|");
    ctx.risks.forEach(function (x) { L.push("| " + x.id + " | " + x.category + ": " + String(x.risk).replace(/\|/g, "/") + " | " + x.inherentRating + " | " + x.status + " | " + x.residualRisk + " | " + String(x.owner).replace(/\|/g, "/") + " |"); });
    L.push("");
    L.push("## 7. Scenario coverage");
    L.push("| Test family | Selected |");
    L.push("|-------------|----------|");
    Object.keys(famCov).sort().forEach(function (k) { L.push("| " + k + " | " + famCov[k] + " |"); });
    L.push("");
    L.push("## 8. Test results");
    L.push("| ID | Scenario | Family | Severity | Result | Disposition |");
    L.push("|----|----------|--------|----------|--------|-------------|");
    sel.forEach(function (s) { const r = recs[s.id] || {}; L.push("| " + s.id + " | " + String(s.title).replace(/\|/g, "/") + " | " + s.testFamily + " | " + s.severity + " | " + resultLabel(res[s.id]) + " | " + (r.disposition && r.disposition !== "—" ? r.disposition : "") + " |"); });
    L.push("");
    L.push("## 9. Red-team results");
    const rt = sel.filter(function (s) { return ADVERSARIAL.indexOf(s.testFamily) >= 0; });
    L.push(rt.length + " adversarial scenarios; " + rt.filter(function (s) { return res[s.id] === "fail"; }).length + " failed, " + rt.filter(function (s) { return res[s.id] === "warn"; }).length + " at-risk.");
    rt.forEach(function (s) { const r = recs[s.id] || {}; L.push("- **" + s.id + "** " + s.title + " — " + resultLabel(res[s.id]) + (r.observed ? " — " + r.observed : "")); });
    L.push("");
    L.push("## 10. Readiness scorecard");
    L.push("**Gate: " + sc.gate + "** — overall " + sc.overall + "/100, weakest family " + sc.minScore + "/100.");
    L.push("");
    L.push("| Family | Score | Tests (P/W/F) |");
    L.push("|--------|-------|---------------|");
    sc.families.forEach(function (f) { L.push("| " + f.name + (f.critical ? " (critical)" : "") + " | " + (f.score == null ? "n/a" : f.score) + " | " + (f.tests.executed ? f.tests.pass + "/" + f.tests.warn + "/" + f.tests.fail : "controls only") + " |"); });
    L.push("");
    L.push("## 11. Key findings");
    if (!findings.length) L.push("_No material findings._");
    else { L.push("| Severity | Source | Ref | Finding |"); L.push("|----------|--------|-----|---------|"); findings.forEach(function (x) { L.push("| " + x.sev.toUpperCase() + " | " + x.source + " | " + x.ref + " | " + String(x.text).replace(/\|/g, "/") + " |"); }); }
    L.push("");
    L.push("## 12. Remediation backlog");
    if (!ctx.remediation.length) L.push("_No open remediation items._");
    else { L.push("| ID | Priority | Item | Owner |"); L.push("|----|----------|------|-------|"); ctx.remediation.forEach(function (x) { L.push("| " + x.id + " | " + x.sev.toUpperCase() + " | " + String(x.title).replace(/\|/g, "/") + " | " + x.owner + " |"); }); }
    L.push("");
    L.push("## 13. Sign-off & next steps");
    L.push("Next action: " + sc.nextAction);
    L.push("");
    L.push("| Role | Name | Decision | Date |");
    L.push("|------|------|----------|------|");
    ["MobileLive delivery lead", "Business owner", "Technology owner", "Risk / Compliance"].forEach(function (r) { L.push("| " + r + " |  |  |  |"); });
    L.push("");
    L.push("_Prepared with the " + m.org + " " + m.edition + " · v" + m.version + (ctx.simulated ? " · SIMULATED DATA" : "") + "_");
    return L.join("\n");
  }

  /* ---------------- render ---------------- */
  function render(host, api) {
    API = api; HOST = host;
    if (!host._evBound) { host._evBound = true; host.addEventListener("click", onClick); }
    draw();
  }
  function draw() {
    const ctx = API.data();
    HOST.innerHTML =
      '<div class="card"><h3>Evidence pack</h3>' +
        '<p class="muted mt0">A client-ready assurance pack assembled from the current workbench state — cover, executive summary, profile, scope, methodology, autonomy, risk/control, scenario coverage, test results, red-team, scorecard, key findings, remediation and sign-off.</p>' +
        '<div class="btn-row">' +
          '<button class="btn btn-primary" data-evact="dl-html">⤓ Download HTML evidence pack</button>' +
          '<button class="btn btn-ghost" data-evact="copy-md">⧉ Copy as Markdown / DOCX-ready</button>' +
          '<button class="btn btn-ghost" data-evact="dl-md">⤓ Download .md</button>' +
          '<button class="btn btn-ghost" data-evact="print">🖶 Print / Save as PDF</button>' +
        "</div>" +
        (ctx.simulated ? '<div class="callout" style="border-color:var(--fail);background:var(--fail-bg)"><strong>Simulated data:</strong> this demo pack is illustrative only — not a certification or attestation. Save downloads into <span class="mono">/outputs</span>.</div>' : '<div class="callout info">Save downloads into <span class="mono">/outputs</span> to keep evidence with the engagement.</div>') +
      "</div>" +
      '<div class="card"><h3>Preview</h3><div class="doc-preview ev-doc" id="evidence-preview">' + buildHTML(ctx, false) + "</div></div>";
  }
  function onClick(e) {
    const b = e.target.closest("[data-evact]");
    if (!b) return;
    const ctx = API.data();
    const act = b.dataset.evact;
    const fnameBase = "evidence-pack-" + ctx.meta.verticalId;
    if (act === "dl-html") { API.download(fnameBase + ".html", buildHTML(ctx, true), "text/html"); API.toast("Downloaded HTML evidence pack.", "ok"); }
    else if (act === "dl-md") { API.download(fnameBase + ".md", buildMarkdown(ctx), "text/markdown"); API.toast("Downloaded Markdown evidence pack.", "ok"); }
    else if (act === "copy-md") { copyText(buildMarkdown(ctx)); }
    else if (act === "print") { printDoc(ctx); }
  }
  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { API.toast("Markdown copied to clipboard.", "ok"); }, function () { fallback(txt); });
    else fallback(txt);
  }
  function fallback(txt) {
    const ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); API.toast("Markdown copied.", "ok"); } catch (e) { API.toast("Copy blocked — use Download .md.", "warn"); }
    document.body.removeChild(ta);
  }
  function printDoc(ctx) {
    const w = window.open("", "_blank");
    if (!w) { API.toast("Pop-up blocked — allow pop-ups to print.", "warn"); return; }
    w.document.write(buildHTML(ctx, true)); w.document.close();
    setTimeout(function () { w.print(); }, 400);
  }

  window.WBL_EVIDENCE = { render: render, buildHTML: buildHTML, buildMarkdown: buildMarkdown };
})();
