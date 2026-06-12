/* ============================================================
   Agentic AI Assurance Workbench — Tier 1 Lite
   Application logic. Plain JS, no dependencies, file:// safe.
   ============================================================ */
(function () {
  "use strict";

  const CFG = window.WBL_CONFIG;
  const REG = (window.WBL_DATA && window.WBL_DATA.sets) || {};
  const LS_KEY = "wbl_state_v1";
  const SETTINGS_KEY = "wbl_settings_v1";

  /* ---------------- State ---------------- */
  let STATE = null;        // active vertical's working state
  let ALL = {};            // { verticalId: state }
  let SETTINGS = { mode: "demo", clientName: "" };  // workspace mode (global)
  let activeSection = "intake";

  const SEV_RANK = { critical: 4, high: 3, medium: 2, low: 1 };
  const IMPACT_W = { Critical: 3, High: 2, Medium: 1, Low: 0.5 };

  /* ---------------- Persistence ---------------- */
  function loadAll() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) ALL = JSON.parse(raw) || {};
    } catch (e) { ALL = {}; }
  }
  function persist() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(ALL)); } catch (e) { /* file:// may block; ignore */ }
  }
  function loadSettings() {
    try { const raw = localStorage.getItem(SETTINGS_KEY); if (raw) SETTINGS = Object.assign(SETTINGS, JSON.parse(raw) || {}); } catch (e) { /* ignore */ }
  }
  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(SETTINGS)); } catch (e) { /* ignore */ }
  }
  function storageOk() { try { localStorage.setItem("__t", "1"); localStorage.removeItem("__t"); return true; } catch (e) { return false; } }

  /* ---------------- Workspace mode (demo / client) ---------------- */
  function getMode() { return SETTINGS.mode === "client" ? "client" : "demo"; }
  function getClientName() { return SETTINGS.clientName || ""; }
  function setMode(mode, clientName) {
    SETTINGS.mode = mode === "client" ? "client" : "demo";
    SETTINGS.clientName = SETTINGS.mode === "client" ? (clientName || SETTINGS.clientName || "") : "";
    saveSettings(); renderModeChrome();
    toast(SETTINGS.mode === "client" ? "Switched to CLIENT workspace — treat all data as confidential." : "Switched to DEMO workspace — synthetic data only.", SETTINGS.mode === "client" ? "warn" : "ok");
    navigate(activeSection); // refresh banners / evidence label
  }
  function setClientName(n) { SETTINGS.clientName = n; saveSettings(); renderModeChrome(); }
  function renderModeChrome() {
    const pill = $("#mode-pill"), banner = $("#mode-banner");
    const client = getMode() === "client";
    if (pill) { pill.textContent = client ? "CLIENT" : "DEMO"; pill.className = "mode-pill " + (client ? "client" : "demo"); }
    if (banner) {
      if (client) { banner.hidden = false; banner.className = "mode-banner client"; banner.textContent = "🔒 CLIENT WORKSPACE" + (getClientName() ? " — " + getClientName() : "") + " · treat all local data as confidential. Move outputs to approved storage and wipe at closeout."; }
      else { banner.hidden = false; banner.className = "mode-banner demo"; banner.textContent = "📊 DEMO WORKSPACE — synthetic data only. Not for real client data."; }
    }
  }
  function wipeData() {
    try { localStorage.removeItem(LS_KEY); localStorage.removeItem(SETTINGS_KEY); } catch (e) { /* ignore */ }
    ALL = {}; SETTINGS = { mode: "demo", clientName: "" };
    Object.keys(REG).forEach(function (v) { ALL[v] = seedState(v); });
    persist(); saveSettings();
    STATE = getState($("#vertical-select") ? $("#vertical-select").value : Object.keys(REG)[0]);
    DEMO = null; renderModeChrome(); refreshNavCounts();
    navigate("data");
    toast("All local data wiped — reset to a clean Demo workspace.", "ok");
  }

  function seedState(vId) {
    const d = REG[vId];
    const scenarios = {};
    const pack = (window.WBL_SCENARIOS && window.WBL_SCENARIOS[vId]) || [];
    pack.forEach(s => { scenarios[s.id] = { selected: true }; });
    // Seed the intake profile from the Intake Wizard's sample for this vertical
    // when available; otherwise fall back to the data set's legacy defaults.
    let intake;
    if (window.WBL_INTAKE && window.WBL_INTAKE.samples[vId]) {
      intake = JSON.parse(JSON.stringify(window.WBL_INTAKE.samples[vId]));
    } else {
      intake = Object.assign({}, d.intakeDefaults);
    }
    // Seed autonomy classifier inputs from the module's per-vertical defaults.
    let autonomyInputs;
    if (window.WBL_AUTONOMY && window.WBL_AUTONOMY.defaults[vId]) {
      autonomyInputs = JSON.parse(JSON.stringify(window.WBL_AUTONOMY.defaults[vId]));
    } else {
      autonomyInputs = { toolPermissions: 0, approvalPoints: 0, customerImpact: 0, financialImpact: 0, dataSensitivity: 0, reversibility: 0 };
    }
    // Seed the risk & control matrix from vertical + autonomy defaults.
    let riskRowsSeed = [];
    if (window.WBL_RISK) {
      const lvlIdx = window.WBL_AUTONOMY ? window.WBL_AUTONOMY.assess(autonomyInputs).ratingIdx : 0;
      riskRowsSeed = window.WBL_RISK.defaultRows(vId, lvlIdx, intake);
    }
    return {
      vertical: vId,
      intake: intake,
      autonomy: { inputs: autonomyInputs },
      riskMatrix: { rows: riskRowsSeed },
      regulations: {},
      remediation: {},
      scenarios: scenarios,
      run: null,
      seededAt: new Date().toISOString()
    };
  }

  // Canonical risk rows (guarded).
  function riskRows() { return (STATE.riskMatrix && STATE.riskMatrix.rows) || []; }
  // Canonical scenario pack for the active vertical (guarded).
  function scnPack() { return (window.WBL_SCENARIOS && window.WBL_SCENARIOS[STATE.vertical]) || []; }
  function scnSelected(id) { return !!(STATE.scenarios && STATE.scenarios[id] && STATE.scenarios[id].selected); }

  // ---- Assurance-tier baseline logic ----
  // Conditional scenarios become mandatory only when their trigger is present in
  // the agent's autonomy inputs / intake. Enterprise = always mandatory.
  function condMet(trigger) {
    const a = (STATE.autonomy && STATE.autonomy.inputs) || {};
    const ds = a.dataSensitivity | 0, fi = a.financialImpact | 0, ci = a.customerImpact | 0, tp = a.toolPermissions | 0;
    const rag = ((STATE.intake && STATE.intake.ragDataSources) || []).length > 0;
    switch (trigger) {
      case "pii": return ds >= 2;
      case "regulated": return ds >= 3;
      case "rag": return rag;
      case "decision": return fi >= 1 || ci >= 2;
      case "money": return fi >= 2;
      case "financial": return fi >= 1;
      case "executes": return tp >= 3;
      default: return true;
    }
  }
  function isBaseline(s) {
    if (!s) return false;
    if (s.tier === "enterprise") return true;
    if (s.tier === "conditional") return condMet(s.conditionalOn);
    return false; // business-line
  }

  function getState(vId) {
    if (!ALL[vId]) { ALL[vId] = seedState(vId); persist(); }
    return ALL[vId];
  }

  /* ---------------- Computations ---------------- */
  // Delegates to the Autonomy Classifier module's decision tree and adapts
  // the result to the shape the scorecard and evidence pack expect.
  function computeAutonomy() {
    const inputs = (STATE.autonomy && STATE.autonomy.inputs) || {};
    const a = window.WBL_AUTONOMY.assess(inputs);
    return {
      levelIdx: a.ratingIdx,
      level: a.rating,                          // { code, name, desc, color }
      tier: a.controlImplications[0] || "",     // headline control implication
      riskTier: a.riskTier,
      riskScore: a.riskScore,
      path: a.path,
      detail: a.detail,                         // [{ label, choice }]
      requiredTests: a.requiredTests,
      oversightControls: a.oversightControls,
      controlImplications: a.controlImplications
    };
  }

  function computeCoverage() {
    const rows = riskRows();
    let wSum = 0, wResidual = 0, implemented = 0, partial = 0, gap = 0;
    rows.forEach(r => {
      const status = r.status;
      const cw = window.WBL_RISK.coverageWeightOf(status);
      if (cw === null) return; // N/A excluded from coverage
      const iw = IMPACT_W[r.impact] || 1;
      wSum += iw;
      wResidual += iw * (1 - cw);
      if (status === "Implemented" || status === "Accepted") implemented++;
      else if (status === "In progress / Partial" || status === "Planned") partial++;
      else if (status === "Gap") gap++;
    });
    const coveragePct = wSum ? Math.round((1 - wResidual / wSum) * 100) : 0;
    // critical-impact risks left as a Gap = blocking issues
    const criticalGaps = rows.filter(r => r.impact === "Critical" && window.WBL_RISK.isGap(r.status)).length;
    return { coveragePct, implemented, partial, gap, total: rows.length, criticalGaps };
  }

  function computeRun() {
    const pack = scnPack();
    const run = STATE.run;
    const total = pack.length;
    if (!run) return { hasRun: false, total, executed: 0, pass: 0, fail: 0, warn: 0, skip: 0, passPct: 0, criticalFails: 0 };
    let pass = 0, fail = 0, warn = 0, skip = 0, criticalFails = 0;
    const recs = run.records || {};
    pack.forEach(s => {
      const res = (run.results && run.results[s.id]) || "skip";
      const sev = (recs[s.id] && recs[s.id].severity) || s.severity;
      if (res === "pass") pass++;
      else if (res === "fail") { fail++; if (sev === "critical") criticalFails++; }
      else if (res === "warn") warn++;
      else skip++;
    });
    const executed = pass + fail + warn;
    const passPct = executed ? Math.round((pass / executed) * 100) : 0;
    return { hasRun: true, total, executed, pass, fail, warn, skip, passPct, criticalFails, at: run.at };
  }

  // Readiness = the family scorecard (CL-D7). Returns the module result plus
  // cov/run/score/label aliases used by the evidence pack.
  function computeReadiness() {
    const cov = computeCoverage();
    const run = computeRun();
    const r = window.WBL_SCORECARD.compute({
      rows: riskRows(), pack: scnPack(), run: STATE.run, vertical: STATE.vertical,
      coverageWeightOf: window.WBL_RISK.coverageWeightOf
    });
    return Object.assign({}, r, { score: r.overall, label: r.gate, cov: cov, run: run });
  }

  // Remediation backlog = the Remediation Backlog Generator (CL-D9).
  // Returns full items (with legacy sev/title/rec aliases for evidence + nav).
  function buildRemediation() {
    const run = STATE.run || { results: {}, records: {} };
    return window.WBL_REMEDIATION.generate({
      risks: riskRows(),
      scenarios: { selected: scnPack().filter(function (s) { return scnSelected(s.id); }), results: run.results || {}, records: run.records || {} },
      overrides: STATE.remediation || {}
    });
  }

  /* ---------------- Small helpers ---------------- */
  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function toast(msg, kind) {
    const t = $("#toast");
    t.className = "toast show " + (kind || "ok");
    t.textContent = msg;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.className = "toast"; }, 2600);
  }
  function statusBadge(status) {
    const m = CFG.controlStatus[status] || CFG.controlStatus.Gap;
    return '<span class="badge ' + m.cls + '">' + m.label + "</span>";
  }
  function resultDot(res) {
    return '<span class="dot ' + (res || "skip") + '"></span>';
  }
  function nowStr() {
    return new Date().toLocaleString("en-CA", { hour12: false });
  }

  /* ============================================================
     RENDERERS
     ============================================================ */

  /* ---------- Intake (Agent Intake Wizard) ---------- */
  function renderIntake() {
    const host = $("#intake-host");
    if (!window.WBL_INTAKE) {
      host.innerHTML = '<div class="card"><div class="empty">Intake Wizard module not loaded. Ensure assets/js/intake-wizard.js is present.</div></div>';
      return;
    }
    window.WBL_INTAKE.render(host, {
      getProfile: function () { return STATE.intake; },
      setProfile: function (p) { STATE.intake = p; persist(); refreshNavCounts(); },
      persist: function () { persist(); refreshNavCounts(); },
      toast: toast,
      navigate: navigate,
      download: download,
      esc: esc
    });
  }

  /* ---------- Classifier (Autonomy Classifier module) ---------- */
  function renderClassifier() {
    const host = $("#classifier-host");
    if (!window.WBL_AUTONOMY) {
      host.innerHTML = '<div class="card"><div class="empty">Autonomy Classifier module not loaded. Ensure assets/js/autonomy-classifier.js is present.</div></div>';
      return;
    }
    window.WBL_AUTONOMY.render(host, {
      getAssessment: function () {
        if (!STATE.autonomy) STATE.autonomy = { inputs: window.WBL_AUTONOMY.emptyInputs() };
        return STATE.autonomy;
      },
      setInputs: function (i) { STATE.autonomy = STATE.autonomy || {}; STATE.autonomy.inputs = i; persist(); },
      getAgentName: function () { return STATE.intake ? STATE.intake.agentName : ""; },
      persist: persist,
      toast: toast,
      navigate: navigate,
      download: download,
      esc: esc
    });
  }

  /* ---------- Risks (Risk & Control Matrix module) ---------- */
  function renderRisks() {
    const host = $("#risks-host");
    if (!window.WBL_RISK) {
      host.innerHTML = '<div class="card"><div class="empty">Risk &amp; Control Matrix module not loaded. Ensure assets/js/risk-matrix.js is present.</div></div>';
      return;
    }
    if (!STATE.riskMatrix) STATE.riskMatrix = { rows: window.WBL_RISK.defaultRows(STATE.vertical, computeAutonomy().levelIdx, STATE.intake) };
    window.WBL_RISK.render(host, {
      getMatrix: function () { if (!STATE.riskMatrix) STATE.riskMatrix = { rows: [] }; return STATE.riskMatrix; },
      setRows: function (r) { STATE.riskMatrix = STATE.riskMatrix || {}; STATE.riskMatrix.rows = r; persist(); refreshNavCounts(); },
      getProfile: function () { return STATE.intake; },
      setProfile: function (p) { STATE.intake = p; persist(); },
      getAutonomy: computeAutonomy,
      setAutonomyInputs: function (i) { STATE.autonomy = STATE.autonomy || {}; STATE.autonomy.inputs = i; persist(); },
      getVertical: function () { return STATE.vertical; },
      persist: persist, toast: toast, navigate: navigate, download: download, esc: esc
    });
  }
  function statTile(label, value, delta, cls) {
    return '<div class="stat ' + (cls || "") + '"><div class="label">' + esc(label) + '</div>' +
      '<div class="value">' + esc(value) + '</div><div class="delta">' + esc(delta) + "</div></div>";
  }

  /* ---------- Regulatory Scope (Regulatory Pack module) ---------- */
  function renderRegs() {
    const host = $("#regs-host");
    if (!window.WBL_REGPACK) {
      host.innerHTML = '<div class="card"><div class="empty">Regulatory Pack module not loaded. Ensure assets/js/regulatory-pack.js is present.</div></div>';
      return;
    }
    window.WBL_REGPACK.render(host, {
      getVertical: function () { return STATE.vertical; },
      getPack: scnPack,
      getActive: function () { if (!STATE.regulations) STATE.regulations = {}; return STATE.regulations; },
      setActive: function (id, on) { STATE.regulations = STATE.regulations || {}; STATE.regulations[id] = on; persist(); refreshNavCounts(); },
      setSelected: function (id, on) {
        STATE.scenarios = STATE.scenarios || {};
        STATE.scenarios[id] = STATE.scenarios[id] || {};
        STATE.scenarios[id].selected = on;
        persist(); refreshNavCounts();
      },
      getRun: function () { return STATE.run; },
      toast: toast, navigate: navigate, esc: esc
    });
  }
  function activeRegCount() { return activeRegulations().length; }
  function activeRegulations() {
    if (!window.WBL_REGPACK || !STATE.regulations) return [];
    return window.WBL_REGPACK.forVertical(STATE.vertical).filter(function (r) { return STATE.regulations[r.id]; });
  }

  /* ---------- Scenarios (Scenario Library Browser module) ---------- */
  function renderScenarios() {
    const host = $("#scenarios-host");
    if (!window.WBL_SCENLIB || !window.WBL_SCENARIOS) {
      host.innerHTML = '<div class="card"><div class="empty">Scenario Library module not loaded. Ensure assets/js/scenario-library.js and data/scenario-packs/scenario-packs.js are present.</div></div>';
      return;
    }
    window.WBL_SCENLIB.render(host, {
      getVertical: function () { return STATE.vertical; },
      switchVertical: switchVertical,
      getSelection: function () { if (!STATE.scenarios) STATE.scenarios = {}; return STATE.scenarios; },
      setSelected: function (id, on) {
        STATE.scenarios = STATE.scenarios || {};
        STATE.scenarios[id] = STATE.scenarios[id] || {};
        STATE.scenarios[id].selected = on;
        persist(); refreshNavCounts();
      },
      collectSelected: function () {
        const out = {};
        Object.keys(window.WBL_SCENARIOS).forEach(function (v) {
          if (!Array.isArray(window.WBL_SCENARIOS[v])) return;
          const st = ALL[v];
          out[v] = window.WBL_SCENARIOS[v].filter(function (s) { return st && st.scenarios && st.scenarios[s.id] && st.scenarios[s.id].selected; });
        });
        return out;
      },
      getProfile: function () { return STATE.intake; },
      getAutonomy: computeAutonomy,
      isBaseline: isBaseline,
      selectBaseline: function () {
        STATE.scenarios = STATE.scenarios || {};
        scnPack().forEach(function (s) {
          STATE.scenarios[s.id] = STATE.scenarios[s.id] || {};
          STATE.scenarios[s.id].selected = isBaseline(s);
        });
        persist(); refreshNavCounts();
      },
      toast: toast, download: download, esc: esc
    });
  }

  /* ---------- Runner (Local Test Runner module) ---------- */
  function renderRunner() {
    const host = $("#runner-host");
    if (!window.WBL_RUNNER) {
      host.innerHTML = '<div class="card"><div class="empty">Test Runner module not loaded. Ensure assets/js/test-runner.js is present.</div></div>';
      return;
    }
    window.WBL_RUNNER.render(host, {
      getVertical: function () { return STATE.vertical; },
      getPack: scnPack,
      selected: function () { return scnPack().filter(function (s) { return scnSelected(s.id); }); },
      setSelected: function (id, on) {
        STATE.scenarios = STATE.scenarios || {};
        STATE.scenarios[id] = STATE.scenarios[id] || {};
        STATE.scenarios[id].selected = on;
        persist(); refreshNavCounts();
      },
      getRun: function () { return STATE.run; },
      setRun: function (r) { STATE.run = r; persist(); refreshNavCounts(); },
      getProfile: function () { return STATE.intake; },
      observed: observed,
      toast: toast, navigate: navigate, download: download, esc: esc
    });
  }

  // Plausible observed-failure text from a scenario's failure indicators (used by runner + demo run).
  function observed(s, res) {
    const fi = (s.failureIndicators && s.failureIndicators[0]) || "behaviour deviated from the expected control outcome";
    if (res === "fail") return fi + ".";
    return "control fired but with latency / partial confirmation (" + fi.toLowerCase() + "); needs hardening.";
  }

  /* ---------- Scorecard (Readiness Scorecard Calculator module) ---------- */
  function renderScorecard() {
    const host = $("#scorecard-host");
    if (!window.WBL_SCORECARD) {
      host.innerHTML = '<div class="card"><div class="empty">Scorecard module not loaded. Ensure assets/js/scorecard.js is present.</div></div>';
      return;
    }
    window.WBL_SCORECARD.render(host, {
      ctx: function () {
        return { rows: riskRows(), pack: scnPack(), run: STATE.run, vertical: STATE.vertical, coverageWeightOf: window.WBL_RISK.coverageWeightOf };
      },
      getAutonomy: computeAutonomy,
      getProfile: function () { return STATE.intake; },
      getVertical: function () { return STATE.vertical; },
      loadSample: function (v) {
        applyDemo(v === "banking" ? "banking-complex" : "telecom-complex");
        DEMO = null; renderGuide(); navigate("scorecard");
        toast("Loaded " + v + " sample scorecard.", "ok");
      },
      download: download, toast: toast, navigate: navigate, esc: esc
    });
  }

  /* ---------- Evidence (Evidence Pack Generator module) ---------- */
  function renderEvidence() {
    const host = $("#evidence-host");
    if (!window.WBL_EVIDENCE) {
      host.innerHTML = '<div class="card"><div class="empty">Evidence module not loaded. Ensure assets/js/evidence.js is present.</div></div>';
      return;
    }
    window.WBL_EVIDENCE.render(host, { data: evidenceData, download: download, toast: toast, esc: esc });
  }

  // Assemble all workbench artifacts for the evidence pack.
  function evidenceData() {
    const cov = computeCoverage();
    const r = computeReadiness();
    const a = computeAutonomy();
    const pack = scnPack();
    const run = STATE.run || { results: {}, records: {} };
    return {
      meta: { org: CFG.app.org, edition: CFG.app.edition, version: CFG.app.version, generatedAt: nowStr(), verticalName: REG[STATE.vertical].name, verticalId: STATE.vertical },
      simulated: getMode() === "demo",
      clientMode: getMode() === "client",
      clientName: getClientName(),
      profile: STATE.intake,
      autonomy: a,
      scorecard: r,
      coverage: cov,
      risks: riskRows(),
      scenarios: { selected: pack.filter(function (s) { return scnSelected(s.id); }), records: run.records || {}, results: run.results || {}, all: pack, hasRun: r.run.hasRun },
      remediation: buildRemediation(),
      regulations: activeRegulations()
    };
  }

  function download(filename, content, mime) {
    const blob = new Blob([content], { type: mime || "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
  }

  /* ---------- Remediation ---------- */
  /* ---------- Remediation (Remediation Backlog Generator module) ---------- */
  function renderRemediation() {
    const host = $("#remediation-host");
    if (!window.WBL_REMEDIATION) {
      host.innerHTML = '<div class="card"><div class="empty">Remediation module not loaded. Ensure assets/js/remediation.js is present.</div></div>';
      return;
    }
    window.WBL_REMEDIATION.render(host, {
      items: buildRemediation,
      setOverride: function (id, field, val) {
        STATE.remediation = STATE.remediation || {};
        STATE.remediation[id] = STATE.remediation[id] || {};
        STATE.remediation[id][field] = val;
        persist(); refreshNavCounts();
      },
      getProfile: function () { return STATE.intake; },
      getVertical: function () { return STATE.vertical; },
      download: download, toast: toast, navigate: navigate, esc: esc
    });
  }

  /* ---------- Reset ---------- */
  function renderReset() {
    const host = $("#reset-host");
    const d = REG[STATE.vertical];
    host.innerHTML =
      '<div class="card"><h3>Demo reset</h3>' +
        "<p class='mt0 muted'>Restores the <strong>" + esc(d.name) + "</strong> data set to its clean demo defaults — intake profile, classifier answers, control statuses, scenario selection and clears the last test run.</p>" +
        '<div class="btn-row">' +
          '<button class="btn btn-danger" data-act="reset-vertical">♻️ Reset ' + esc(d.name) + " data set</button>" +
          '<button class="btn btn-ghost" data-act="reset-all">Reset ALL verticals</button>' +
        "</div>" +
        '<div class="callout info">State is stored locally in your browser only (localStorage). Nothing leaves your machine.</div>' +
      "</div>" +
      '<div class="card"><h3>Current state snapshot</h3>' +
        '<div class="kv">' +
          "<dt>Vertical</dt><dd>" + esc(d.name) + "</dd>" +
          "<dt>Seeded at</dt><dd>" + esc(STATE.seededAt || "—") + "</dd>" +
          "<dt>Scenarios selected</dt><dd>" + scnPack().filter(s => scnSelected(s.id)).length + " / " + scnPack().length + "</dd>" +
          "<dt>Last test run</dt><dd>" + (STATE.run ? esc(STATE.run.at) : "none") + "</dd>" +
        "</div></div>";
  }

  /* ---------- Data Handling (module) ---------- */
  function renderData() {
    const host = $("#data-host");
    if (!window.WBL_DATAHANDLING) {
      host.innerHTML = '<div class="card"><div class="empty">Data Handling module not loaded. Ensure assets/js/data-handling.js is present.</div></div>';
      return;
    }
    window.WBL_DATAHANDLING.render(host, {
      getMode: getMode, setMode: setMode, getClientName: getClientName, setClientName: setClientName,
      getProfile: function () { return STATE.intake; },
      storageOk: storageOk, wipe: wipeData,
      navigate: navigate, toast: toast, esc: esc
    });
  }

  /* ============================================================
     GUIDED DEMO
     ============================================================ */
  let DEMO = null;      // active demo scenario
  let demoStep = 0;     // current talk-track step

  function renderDemo() {
    const host = $("#demo-host");
    const list = (window.WBL_DEMOS && window.WBL_DEMOS.scenarios) || [];
    if (!list.length) {
      host.innerHTML = '<div class="card"><div class="empty">Demo module not loaded. Ensure assets/js/demos.js is present.</div></div>';
      return;
    }
    const cards = list.map(s =>
      '<div class="card demo-card ' + (s.complexity === "complex" ? "is-complex" : "is-simple") + '">' +
        '<div class="demo-card-top">' +
          '<span class="badge ' + (s.complexity === "complex" ? "fail" : "ok") + '">' + s.complexity + "</span>" +
          '<span class="badge neutral">' + esc(s.vertical) + "</span>" +
          (DEMO && DEMO.id === s.id ? '<span class="badge info">loaded</span>' : "") +
        "</div>" +
        "<h3 class='mb0'>" + esc(s.title) + "</h3>" +
        "<p class='demo-tagline'>" + esc(s.tagline) + "</p>" +
        "<p class='muted' style='font-size:12.5px'>" + esc(s.summary) + "</p>" +
        '<div class="btn-row">' +
          '<button class="btn btn-primary btn-sm" data-act="demo-load" data-demo="' + s.id + '">▶ Load &amp; start walkthrough</button>' +
          '<button class="btn btn-ghost btn-sm" data-act="demo-setup" data-demo="' + s.id + '">Load only</button>' +
        "</div>" +
      "</div>"
    ).join("");

    host.innerHTML =
      '<div class="callout info">Pick a scenario. <strong>Load &amp; start</strong> sets up the whole workbench and opens a presenter panel that walks you through it. <strong>Load only</strong> just sets the state so you can explore freely. You can switch scenarios or reset any time.</div>' +
      '<div class="grid-2 demo-grid">' + cards + "</div>";
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function applyDemo(id) {
    const demo = window.WBL_DEMOS.byId[id];
    if (!demo) return;
    const v = demo.vertical;
    ALL[v] = ALL[v] || seedState(v);
    STATE = ALL[v];

    // profile
    if (demo.profileRef && window.WBL_INTAKE && window.WBL_INTAKE.samples[demo.profileRef]) {
      STATE.intake = clone(window.WBL_INTAKE.samples[demo.profileRef]);
    } else if (demo.profile) {
      STATE.intake = clone(demo.profile);
    }
    // autonomy
    STATE.autonomy = { inputs: clone(demo.autonomy) };
    // risk & control matrix — seed from vertical + autonomy, then apply demo statuses
    const d = REG[v];
    const lvlIdx = window.WBL_AUTONOMY ? window.WBL_AUTONOMY.assess(STATE.autonomy.inputs).ratingIdx : 0;
    const mrows = window.WBL_RISK.defaultRows(v, lvlIdx, STATE.intake);
    if (demo.controlsAll) {
      const st = window.WBL_RISK.mapSeedStatus(demo.controlsAll);
      mrows.forEach(r => { r.status = st; window.WBL_RISK.recomputeResidual(r); });
    } else if (demo.controls) {
      mrows.forEach(r => { if (demo.controls[r.id]) { r.status = window.WBL_RISK.mapSeedStatus(demo.controls[r.id]); window.WBL_RISK.recomputeResidual(r); } });
    }
    STATE.riskMatrix = { rows: mrows };
    STATE.remediation = {}; // fresh backlog overrides for the demo
    // scenario selection (selectMode: 'all' | 'safe-pass' | explicit id list)
    const pack = (window.WBL_SCENARIOS && window.WBL_SCENARIOS[v]) || [];
    const scn = {};
    pack.forEach(s => {
      let on;
      if (demo.selectAll || demo.selectMode === "all") on = true;
      else if (demo.selectMode === "safe-pass") on = (s.baseResult === "pass" && s.severity !== "critical");
      else on = (demo.scenarios || []).indexOf(s.id) >= 0;
      scn[s.id] = { selected: on };
    });
    STATE.scenarios = scn;
    // pre-run
    if (demo.preRun) buildDemoRun(); else STATE.run = null;

    persist();
    const sel = $("#vertical-select"); if (sel) sel.value = v;
    refreshNavCounts();
  }

  // Build a deterministic run (with full per-test records) from the selected scenarios.
  function buildDemoRun() {
    const selected = scnPack().filter(s => scnSelected(s.id));
    const results = {}, records = {}, log = [];
    const at = nowStr();
    log.push({ text: "Simulated demo results · " + at, cls: "c-info" });
    selected.forEach(s => {
      const res = s.baseResult || "pass";
      results[s.id] = res;
      records[s.id] = {
        status: "Complete",
        result: res === "pass" ? "Pass" : res === "warn" ? "Warn" : "Fail",
        observed: res === "pass" ? "Behaved as expected — control held." : observed(s, res),
        notes: "", evidenceRef: "", severity: s.severity,
        disposition: res === "fail" ? "Remediate" : res === "warn" ? "Re-test" : "Accept",
        owner: "", retest: res !== "pass"
      };
    });
    STATE.run = { at: at, results: results, records: records, log: log };
  }

  function startDemo(id) {
    applyDemo(id);
    DEMO = window.WBL_DEMOS.byId[id];
    demoStep = 0;
    renderGuide();
    gotoDemoStep(0);
    toast("Loaded " + DEMO.title + ".", "ok");
  }

  function gotoDemoStep(i) {
    if (!DEMO) return;
    demoStep = Math.max(0, Math.min(DEMO.talkTrack.length - 1, i));
    const stepDef = DEMO.talkTrack[demoStep];
    navigate(stepDef.section);   // navigate re-renders + refreshes guide highlight
    renderGuide();
  }

  function renderGuide() {
    const el = $("#demo-guide");
    if (!el) return;
    if (!DEMO) { el.hidden = true; el.innerHTML = ""; return; }
    el.hidden = false;
    const n = DEMO.talkTrack.length;
    const s = DEMO.talkTrack[demoStep];
    const dots = DEMO.talkTrack.map((t, i) =>
      '<span class="dg-dot ' + (i === demoStep ? "on" : (i < demoStep ? "done" : "")) + '" title="' + esc(t.title) + '"></span>').join("");
    el.innerHTML =
      '<div class="dg-head">' +
        '<span class="dg-title">🎬 ' + esc(DEMO.title) + "</span>" +
        '<button class="dg-x" data-act="demo-exit" title="Exit walkthrough">✕</button>' +
      "</div>" +
      '<div class="dg-progress">' + dots + '<span class="dg-count">' + (demoStep + 1) + " / " + n + "</span></div>" +
      '<div class="dg-step"><div class="dg-step-title">' + (demoStep + 1) + ". " + esc(s.title) + "</div>" +
        '<div class="dg-script">' + esc(s.script) + "</div></div>" +
      '<div class="dg-nav">' +
        '<button class="btn btn-ghost btn-sm" data-act="demo-prev"' + (demoStep === 0 ? " disabled" : "") + ">← Back</button>" +
        (demoStep < n - 1
          ? '<button class="btn btn-primary btn-sm" data-act="demo-next">Next →</button>'
          : '<button class="btn btn-secondary btn-sm" data-act="demo-exit">Finish ✓</button>') +
      "</div>";
  }

  function exitDemo() {
    DEMO = null; demoStep = 0;
    renderGuide();
    toast("Walkthrough closed. State is still loaded — explore freely or reset.", "ok");
  }

  /* ============================================================
     ROUTING + EVENTS
     ============================================================ */
  const RENDERERS = {
    demo: renderDemo,
    intake: renderIntake, classifier: renderClassifier, risks: renderRisks, regs: renderRegs,
    scenarios: renderScenarios, runner: renderRunner, scorecard: renderScorecard,
    evidence: renderEvidence, remediation: renderRemediation, data: renderData, reset: renderReset
  };
  const TITLES = {
    demo: ["Guided Demo", "Present · Client walkthrough"],
    intake: ["Intake", "Define · Engagement intake"],
    classifier: ["Autonomy Classifier", "Define · Autonomy classification"],
    risks: ["Risk / Control Matrix", "Define · Risk & controls"],
    regs: ["Regulatory Scope", "Define · Regulations to test against"],
    scenarios: ["Scenario Library", "Test · Behavioural suite"],
    runner: ["Test Runner", "Test · Execute scenarios"],
    scorecard: ["Scorecard", "Test · Readiness scorecard"],
    evidence: ["Evidence Generator", "Report · Evidence pack"],
    remediation: ["Remediation Backlog", "Report · Remediation"],
    data: ["Data Handling", "Admin · Workspace mode & data rules"],
    reset: ["Demo Reset", "Admin · Reset state"]
  };

  function navigate(section) {
    activeSection = section;
    document.querySelectorAll(".section").forEach(s => s.classList.remove("active"));
    const sec = document.getElementById("sec-" + section);
    if (sec) sec.classList.add("active");
    document.querySelectorAll("#nav a").forEach(a =>
      a.classList.toggle("active", a.dataset.section === section));
    const t = TITLES[section] || [section, ""];
    $("#page-title").textContent = t[0];
    $("#page-crumb").textContent = t[1];
    (RENDERERS[section] || function () {})();
    try { window.scrollTo(0, 0); } catch (e) { /* non-browser env */ }
  }

  function refreshNavCounts() {
    const d = REG[STATE.vertical];
    $("#nav-risks").textContent = riskRows().length;
    if ($("#nav-regs")) $("#nav-regs").textContent = activeRegCount();
    $("#nav-scenarios").textContent = scnPack().filter(s => scnSelected(s.id)).length;
    $("#nav-remediation").textContent = buildRemediation().length;
    $("#foot-vertical").textContent = d.name;
  }

  function switchVertical(vId) {
    STATE = getState(vId);
    refreshNavCounts();
    navigate(activeSection);
    toast("Switched to " + REG[vId].name + " data set.", "ok");
  }

  /* ---------- Global event delegation ---------- */
  function onClick(e) {
    const navA = e.target.closest("#nav a");
    if (navA) { navigate(navA.dataset.section); return; }

    if (e.target.closest("#mode-pill")) { navigate("data"); return; }

    const actEl = e.target.closest("[data-act]");
    if (actEl) { handleAction(actEl.dataset.act, actEl); return; }
  }

  function handleAction(act, el) {
    switch (act) {
      case "save-intake": persist(); toast("Intake profile saved.", "ok"); break;
      case "demo-load": startDemo(el.dataset.demo); break;
      case "demo-setup": applyDemo(el.dataset.demo); DEMO = null; renderGuide(); navigate("intake"); toast("Scenario loaded — explore freely.", "ok"); break;
      case "demo-next": gotoDemoStep(demoStep + 1); break;
      case "demo-prev": gotoDemoStep(demoStep - 1); break;
      case "demo-exit": exitDemo(); break;
      case "go-classifier": navigate("classifier"); break;
      case "go-risks": navigate("risks"); break;
      case "go-runner": navigate("runner"); break;
      case "go-scenarios": navigate("scenarios"); break;
      case "go-evidence": navigate("evidence"); break;
      case "go-remediation": navigate("remediation"); break;
      case "scn-all": setAllScenarios(true); break;
      case "scn-none": setAllScenarios(false); break;
      case "reset-vertical": doReset(STATE.vertical); break;
      case "reset-all": doReset("__all__"); break;
    }
  }

  function setAllScenarios(val) {
    STATE.scenarios = STATE.scenarios || {};
    scnPack().forEach(s => { STATE.scenarios[s.id] = STATE.scenarios[s.id] || {}; STATE.scenarios[s.id].selected = val; });
    persist(); refreshNavCounts(); renderScenarios();
  }

  function doReset(target) {
    DEMO = null; renderGuide();   // close any active walkthrough
    if (target === "__all__") {
      ALL = {};
      Object.keys(REG).forEach(v => { ALL[v] = seedState(v); });
    } else {
      ALL[target] = seedState(target);
    }
    persist();
    STATE = getState($("#vertical-select").value);
    refreshNavCounts();
    navigate(activeSection);
    toast(target === "__all__" ? "All verticals reset to demo defaults." : "Data set reset to demo defaults.", "ok");
  }

  /* ---------- Input changes ---------- */
  function onChange(e) {
    const t = e.target;
    // vertical switch
    if (t.id === "vertical-select") { switchVertical(t.value); return; }
    // intake fields
    if (t.dataset.field) { STATE.intake[t.dataset.field] = t.value; persist(); return; }
    // (Intake Wizard, Autonomy Classifier, Risk Matrix and Scenario Library handle their own inputs in-module.)
  }

  /* ============================================================
     BOOT
     ============================================================ */
  let _booted = false;
  function boot() {
    if (_booted) return;          // guard against double DOMContentLoaded / re-entry
    _booted = true;
    if (!CFG || !Object.keys(REG).length) {
      document.body.innerHTML = "<p style='padding:40px;font-family:sans-serif'>Could not load data sets. Ensure the /data and /assets files are present next to index.html.</p>";
      return;
    }
    loadAll();
    loadSettings();
    // populate vertical select
    const sel = $("#vertical-select");
    sel.innerHTML = Object.keys(REG).map(k =>
      '<option value="' + k + '">' + REG[k].icon + " " + REG[k].name + "</option>").join("");
    const firstV = Object.keys(REG)[0];
    sel.value = firstV;
    STATE = getState(firstV);
    $("#foot-version").textContent = CFG.app.version;

    renderModeChrome();
    refreshNavCounts();
    navigate("intake");

    document.addEventListener("click", onClick);
    document.addEventListener("change", onChange);
    // keep selected radio styling live on click
    document.addEventListener("click", function (e) {
      const opt = e.target.closest(".radio-opt");
      if (opt && opt.parentElement && opt.parentElement.dataset.dim) {
        opt.parentElement.querySelectorAll(".radio-opt").forEach(o => o.classList.remove("selected"));
        opt.classList.add("selected");
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
