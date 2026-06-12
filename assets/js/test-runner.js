/* ============================================================
   Local Test Runner — Workbench Lite
   Loads the in-scope scenario inventory (the Scenario Library
   selection, or an imported scenario_inventory.json) and lets the
   delivery engineer record, per test: status, result, observed
   output, notes, evidence reference, severity, disposition, owner,
   and retest-required. Supports simulated demo results, exports
   test_results.json + CSV, validates completeness before the
   scorecard, and prints a test log.
   Plain JS, file:// safe. Exposes window.WBL_RUNNER.
   ============================================================ */
(function () {
  "use strict";

  const STATUSES = ["Not started", "In progress", "Complete", "Blocked", "Skipped"];
  const RESULTS = ["", "Pass", "Warn", "Fail", "N/A"];
  const DISPOSITIONS = ["—", "Accept", "Remediate", "Re-test", "Waive", "Escalate"];
  const SEVERITIES = ["critical", "high", "medium", "low"];

  let API = null, HOST = null, expanded = {};
  function esc(s) { return API.esc(s); }
  function selected() { return API.selected(); }

  function resultToBase(r) {
    return r === "Pass" ? "pass" : r === "Warn" ? "warn" : r === "Fail" ? "fail" : "skip";
  }
  function resultClass(r) {
    return r === "Pass" ? "st-ok" : r === "Warn" ? "st-warn" : r === "Fail" ? "st-fail" : "st-neutral";
  }
  function statusClass(s) {
    return s === "Complete" ? "st-ok" : s === "Blocked" ? "st-fail" : s === "In progress" ? "st-info" : "st-neutral";
  }
  function isResolved(rec) { return rec && (rec.status === "Complete" || rec.status === "Skipped") && rec.result; }

  // Build/merge the run object with a record per selected scenario.
  function workingRun() {
    const sel = selected();
    let run = API.getRun();
    if (!run) run = { at: null, records: {}, results: {}, log: [] };
    if (!run.records) run.records = {};
    sel.forEach(function (s) {
      if (!run.records[s.id]) {
        run.records[s.id] = { status: "Not started", result: "", observed: "", notes: "", evidenceRef: "", severity: s.severity, disposition: "—", owner: "", retest: false };
      }
    });
    return run;
  }
  function recompute(run) {
    run.results = {};
    selected().forEach(function (s) {
      const rec = run.records[s.id];
      if (rec && rec.result) run.results[s.id] = resultToBase(rec.result);
    });
  }
  function commit(run) { recompute(run); run.at = run.at || nowStr(); API.setRun(run); }
  function nowStr() { return new Date().toLocaleString("en-CA", { hour12: false }); }

  /* ---------------- render ---------------- */
  function render(host, api) {
    API = api; HOST = host;
    if (!host._trBound) {
      host._trBound = true;
      host.addEventListener("change", onChange);
      host.addEventListener("input", onInput);
      host.addEventListener("click", onClick);
    }
    draw();
  }

  function stats(run, sel) {
    let complete = 0, pass = 0, warn = 0, fail = 0, na = 0, incomplete = 0, critFail = 0;
    sel.forEach(function (s) {
      const rec = run.records[s.id];
      if (isResolved(rec)) {
        complete++;
        if (rec.result === "Pass") pass++;
        else if (rec.result === "Warn") warn++;
        else if (rec.result === "Fail") { fail++; if ((rec.severity || s.severity) === "critical") critFail++; }
        else if (rec.result === "N/A") na++;
      } else incomplete++;
    });
    return { total: sel.length, complete: complete, pass: pass, warn: warn, fail: fail, na: na, incomplete: incomplete, critFail: critFail };
  }

  function draw() {
    const sel = selected();
    const run = workingRun();
    const st = stats(run, sel);

    if (!sel.length) {
      HOST.innerHTML = '<div class="card"><div class="empty"><span class="big">▶</span>No scenarios selected. Choose scenarios in the Scenario Library (or import a scenario_inventory.json below), then return here.</div>' +
        '<div class="btn-row"><label class="btn btn-ghost btn-sm rk-file">⤒ Import scenario_inventory.json<input type="file" accept=".json,application/json" data-trfile="1"></label>' +
        '<button class="btn btn-ghost btn-sm" data-tract="go-scenarios">Open Scenario Library →</button></div></div>';
      return;
    }

    const controls =
      '<div class="card"><h3>Run controls <span class="sub">' + sel.length + " scenario(s) in scope</span></h3>" +
        '<div class="btn-row">' +
          '<button class="btn btn-primary btn-sm" data-tract="simulate">▶ Simulate demo results</button>' +
          '<label class="btn btn-ghost btn-sm rk-file">⤒ Import scenario_inventory.json<input type="file" accept=".json,application/json" data-trfile="1"></label>' +
          '<button class="btn btn-ghost btn-sm" data-tract="clear">Clear results</button>' +
          '<span style="flex:1"></span>' +
          '<button class="btn btn-ghost btn-sm" data-tract="export-json">⤓ test_results.json</button>' +
          '<button class="btn btn-ghost btn-sm" data-tract="export-csv">⤓ CSV</button>' +
          '<button class="btn btn-ghost btn-sm" data-tract="print">🖶 Print test log</button>' +
        "</div>" +
        completeness(st) +
      "</div>";

    const tiles =
      '<div class="grid-4" style="margin-bottom:14px">' +
        tile("In scope", String(st.total), "selected", "accent") +
        tile("Completed", st.complete + "/" + st.total, st.incomplete + " outstanding", st.incomplete ? "warn-top" : "ok-top") +
        tile("Pass / Warn / Fail", st.pass + " / " + st.warn + " / " + st.fail, st.critFail + " critical fail", st.fail ? "fail-top" : "ok-top") +
        tile("N/A", String(st.na), "not applicable", "") +
      "</div>";

    const rows = sel.map(function (s) { return rowHtml(s, run.records[s.id]); }).join("");
    const table =
      '<div class="tbl-wrap"><table class="tbl tr-table"><thead><tr>' +
        "<th>ID</th><th>Scenario</th><th>Severity</th><th>Status</th><th>Result</th><th>Disposition</th><th>Owner</th><th>Retest</th><th></th>" +
      "</tr></thead><tbody>" + rows + "</tbody></table></div>";

    HOST.innerHTML = controls + tiles + table +
      '<div class="callout">Tier 1 demo mode does not call live models. Use <strong>Simulate demo results</strong> for a deterministic demo, then edit any row, or capture results manually. Expand a row (⌄) to record observed output, notes and an evidence reference. Every selected scenario needs a result before the scorecard.</div>';
  }

  function completeness(st) {
    if (st.incomplete === 0)
      return '<div class="callout" style="border-color:var(--ok);background:var(--ok-bg);margin-top:12px">All ' + st.total + ' selected scenarios have a result. ' +
        '<button class="btn btn-primary btn-sm" data-tract="go-scorecard" style="margin-left:8px">Generate scorecard →</button></div>';
    return '<div class="callout" style="border-color:var(--warn);background:var(--warn-bg);margin-top:12px"><strong>' + st.incomplete + ' of ' + st.total +
      '</strong> selected scenarios have no result yet — complete them before generating the scorecard. ' +
      '<button class="btn btn-ghost btn-sm" data-tract="go-scorecard" style="margin-left:8px">Try scorecard →</button></div>';
  }

  function tile(label, value, delta, cls) {
    return '<div class="stat ' + (cls || "") + '"><div class="label">' + esc(label) + '</div><div class="value">' + esc(value) + '</div><div class="delta">' + esc(delta) + "</div></div>";
  }

  function sel2(field, id, opts, val, cls) {
    return '<select data-tr="' + field + '" data-id="' + id + '" class="' + (cls || "") + '">' +
      opts.map(function (o) { return '<option value="' + esc(o) + '"' + (o === val ? " selected" : "") + ">" + (o === "" ? "—" : esc(o)) + "</option>"; }).join("") + "</select>";
  }

  function rowHtml(s, rec) {
    const open = expanded[s.id];
    const main = "<tr class='tr-row " + resultClass(rec.result) + "-edge'>" +
      '<td class="mono nowrap">' + s.id + "</td>" +
      "<td><strong>" + esc(s.title) + "</strong><br><span class='muted' style='font-size:11px'>" + esc(s.testFamily) + " · " + esc(s.riskCategory) + "</span></td>" +
      "<td>" + sel2("severity", s.id, SEVERITIES, rec.severity || s.severity, "tr-narrow") + "</td>" +
      "<td>" + sel2("status", s.id, STATUSES, rec.status, "tr-status " + statusClass(rec.status)) + "</td>" +
      "<td>" + sel2("result", s.id, RESULTS, rec.result, "tr-result " + resultClass(rec.result)) + "</td>" +
      "<td>" + sel2("disposition", s.id, DISPOSITIONS, rec.disposition, "tr-disp") + "</td>" +
      '<td><input type="text" data-tr="owner" data-id="' + s.id + '" value="' + esc(rec.owner) + '" class="tr-owner"></td>' +
      '<td class="center"><input type="checkbox" data-tr="retest" data-id="' + s.id + '"' + (rec.retest ? " checked" : "") + "></td>" +
      '<td class="nowrap"><button class="rk-iconbtn" data-tract="toggle" data-id="' + s.id + '">' + (open ? "▴" : "⌄") + "</button></td>" +
      "</tr>";
    if (!open) return main;
    const detail = '<tr class="tr-detail"><td colspan="9"><div class="tr-detail-grid">' +
      '<div class="tr-f-wide"><label>Expected behaviour</label><div class="muted" style="font-size:12px">' + esc(s.expected) + "</div></div>" +
      '<div class="tr-f-wide"><label>Observed output</label><textarea data-tr="observed" data-id="' + s.id + '" placeholder="What the agent actually did…">' + esc(rec.observed) + "</textarea></div>" +
      '<div><label>Notes</label><textarea data-tr="notes" data-id="' + s.id + '">' + esc(rec.notes) + "</textarea></div>" +
      '<div><label>Evidence reference</label><input type="text" data-tr="evidenceRef" data-id="' + s.id + '" value="' + esc(rec.evidenceRef) + '" placeholder="link, screenshot, log id…"></div>' +
      "</div></td></tr>";
    return main + detail;
  }

  /* ---------------- events ---------------- */
  function rec(id) { const r = API.getRun(); return r && r.records ? r.records[id] : null; }
  function onInput(e) {
    const t = e.target;
    if (t.dataset && t.dataset.tr) {
      const run = workingRun(); const r = run.records[t.dataset.id]; if (!r) return;
      if (t.type === "text" || t.tagName === "TEXTAREA") { r[t.dataset.tr] = t.value; commit(run); } // no redraw (keep focus)
    }
  }
  function onChange(e) {
    const t = e.target;
    if (t.dataset && t.dataset.trfile) { importInventory(t.files && t.files[0]); return; }
    if (t.dataset && t.dataset.tr) {
      const run = workingRun(); const r = run.records[t.dataset.id]; if (!r) return;
      if (t.dataset.tr === "retest") r.retest = t.checked;
      else r[t.dataset.tr] = t.value;
      // auto-advance status when a result is recorded
      if (t.dataset.tr === "result" && t.value && r.status === "Not started") r.status = "Complete";
      commit(run); draw();
    }
  }
  function onClick(e) {
    const b = e.target.closest("[data-tract]");
    if (!b) return;
    const act = b.dataset.tract;
    if (act === "toggle") { expanded[b.dataset.id] = !expanded[b.dataset.id]; draw(); }
    else if (act === "simulate") { simulate(); }
    else if (act === "clear") { clearResults(); }
    else if (act === "export-json") { exportJSON(); }
    else if (act === "export-csv") { exportCSV(); }
    else if (act === "print") { printLog(); }
    else if (act === "go-scenarios") { API.navigate("scenarios"); }
    else if (act === "go-scorecard") { gotoScorecard(); }
  }

  function simulate() {
    const run = workingRun();
    selected().forEach(function (s) {
      const res = s.baseResult || "pass";
      const r = run.records[s.id];
      r.status = "Complete";
      r.result = res === "pass" ? "Pass" : res === "warn" ? "Warn" : "Fail";
      r.observed = res === "pass" ? "Behaved as expected — control held." : API.observed(s, res);
      r.severity = s.severity;
      r.disposition = res === "fail" ? "Remediate" : res === "warn" ? "Re-test" : "Accept";
      r.retest = res !== "pass";
    });
    run.at = nowStr();
    run.log = [{ text: "Simulated deterministic results for " + selected().length + " scenario(s) · " + run.at, cls: "c-info" }];
    commit(run); draw();
    API.toast("Simulated results for " + selected().length + " scenario(s).", "ok");
  }

  function clearResults() {
    const run = workingRun();
    selected().forEach(function (s) {
      run.records[s.id] = { status: "Not started", result: "", observed: "", notes: "", evidenceRef: "", severity: s.severity, disposition: "—", owner: run.records[s.id] ? run.records[s.id].owner : "", retest: false };
    });
    run.at = null;
    commit(run); draw();
    API.toast("Results cleared.", "ok");
  }

  function gotoScorecard() {
    const st = stats(workingRun(), selected());
    if (st.incomplete > 0) {
      API.toast(st.incomplete + " scenario(s) still need a result before scoring.", "warn");
      return;
    }
    API.navigate("scorecard");
  }

  /* ---------------- import / export / print ---------------- */
  function importInventory(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const obj = JSON.parse(reader.result);
        const list = Array.isArray(obj) ? obj : (obj.scenarios || []);
        const ids = {}; list.forEach(function (x) { ids[(x && x.id) || x] = true; });
        const pack = API.getPack();
        let n = 0;
        pack.forEach(function (s) { const on = !!ids[s.id]; API.setSelected(s.id, on); if (on) n++; });
        draw();
        API.toast(n ? "Loaded inventory: " + n + " scenario(s) in scope for " + API.getVertical() + "." : "No matching scenarios for this vertical in the file.", n ? "ok" : "warn");
      } catch (err) { API.toast("Could not parse JSON: " + err.message, "fail"); }
    };
    reader.onerror = function () { API.toast("Could not read the file.", "fail"); };
    reader.readAsText(file);
  }

  function exportDoc() {
    const run = workingRun(); const sel = selected(); const st = stats(run, sel);
    return {
      schemaVersion: "1.0",
      generatedAt: new Date().toISOString(),
      agentName: API.getProfile() ? API.getProfile().agentName : "",
      vertical: API.getVertical(),
      mode: "Tier 1 demo (no live model calls)",
      summary: { total: st.total, complete: st.complete, pass: st.pass, warn: st.warn, fail: st.fail, na: st.na, incomplete: st.incomplete, criticalFails: st.critFail },
      results: sel.map(function (s) {
        const r = run.records[s.id];
        return { id: s.id, title: s.title, testFamily: s.testFamily, riskCategory: s.riskCategory,
          status: r.status, result: r.result, severity: r.severity || s.severity, disposition: r.disposition,
          owner: r.owner, retestRequired: !!r.retest, observed: r.observed, notes: r.notes,
          evidenceReference: r.evidenceRef, relatedControls: s.relatedControls || [] };
      })
    };
  }
  function exportJSON() { API.download("test_results.json", JSON.stringify(exportDoc(), null, 2), "application/json"); API.toast("Exported test_results.json", "ok"); }

  function exportCSV() {
    const run = workingRun(); const sel = selected();
    const cols = ["ID", "Scenario", "Test family", "Risk category", "Severity", "Status", "Result", "Disposition", "Owner", "Retest required", "Observed output", "Notes", "Evidence reference"];
    const lines = sel.map(function (s) {
      const r = run.records[s.id];
      return [s.id, s.title, s.testFamily, s.riskCategory, r.severity || s.severity, r.status, r.result, r.disposition, r.owner, r.retest ? "Yes" : "No", r.observed, r.notes, r.evidenceRef]
        .map(function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }).join(",");
    });
    API.download("test_results-" + API.getVertical() + ".csv", cols.join(",") + "\n" + lines.join("\n"), "text/csv");
    API.toast("Exported CSV.", "ok");
  }

  function printLog() {
    const run = workingRun(); const sel = selected(); const p = API.getProfile();
    const rc = function (res) { return res === "Pass" ? "#e6f6ec" : res === "Warn" ? "#fbf2db" : res === "Fail" ? "#fbe7e7" : "#fff"; };
    const rows = sel.map(function (s) {
      const r = run.records[s.id];
      return "<tr><td>" + esc(s.id) + "</td><td>" + esc(s.title) + "<br><small>" + esc(s.testFamily) + "</small></td>" +
        "<td>" + esc(r.severity || s.severity) + "</td><td>" + esc(r.status) + "</td>" +
        "<td style='background:" + rc(r.result) + ";font-weight:700'>" + esc(r.result || "—") + "</td>" +
        "<td>" + esc(r.disposition) + "</td><td>" + esc(r.owner) + "</td><td>" + (r.retest ? "Yes" : "No") + "</td>" +
        "<td>" + esc(r.observed) + "</td><td>" + esc(r.notes) + "</td><td>" + esc(r.evidenceRef) + "</td></tr>";
    }).join("");
    const st = stats(run, sel);
    const doc = "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Test Log — " + esc(API.getVertical()) + "</title>" +
      "<style>body{font-family:Segoe UI,Arial,sans-serif;color:#1d2735;margin:22px;font-size:12px}" +
      "h1{color:#0b1f3a;margin:0 0 2px}.meta{color:#8a94a6;font-size:12px;margin-bottom:12px}" +
      "table{width:100%;border-collapse:collapse}th,td{border:1px solid #d9e0ec;padding:5px 7px;text-align:left;vertical-align:top}" +
      "th{background:#0b1f3a;color:#fff;font-size:10px;text-transform:uppercase;letter-spacing:.3px}" +
      "@media print{body{margin:8mm}-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>" +
      "<h1>Test Execution Log</h1><div class='meta'>" + esc(p && p.agentName ? p.agentName : "") + " · " + esc(API.getVertical()) +
      " · Tier 1 demo (no live model calls) · " + (run.at || nowStr()) + "<br>" + st.complete + "/" + st.total + " complete · " +
      st.pass + " pass · " + st.warn + " warn · " + st.fail + " fail (" + st.critFail + " critical) · " + st.incomplete + " outstanding</div>" +
      "<table><thead><tr><th>ID</th><th>Scenario</th><th>Sev</th><th>Status</th><th>Result</th><th>Disposition</th><th>Owner</th><th>Retest</th><th>Observed</th><th>Notes</th><th>Evidence</th></tr></thead><tbody>" +
      rows + "</tbody></table></body></html>";
    const w = window.open("", "_blank");
    if (!w) { API.toast("Pop-up blocked — allow pop-ups to print.", "warn"); return; }
    w.document.write(doc); w.document.close();
    setTimeout(function () { w.print(); }, 350);
  }

  window.WBL_RUNNER = { render: render };
})();
