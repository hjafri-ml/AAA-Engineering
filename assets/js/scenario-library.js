/* ============================================================
   Scenario Library Browser — Workbench Lite
   Browses the scenario packs with filters (vertical, risk
   category, severity, test family) + search, shows full scenario
   detail, manages the selection that feeds the Test Runner, and
   exports selected scenarios to scenario_inventory.json.
   Plain JS, file:// safe. Exposes window.WBL_SCENLIB.
   ============================================================ */
(function () {
  "use strict";

  const SEVERITIES = ["critical", "high", "medium", "low"];
  let API = null, HOST = null;
  let f = { risk: "", severity: "", family: "", tier: "", q: "" };
  const TIERS = [["enterprise", "Enterprise baseline"], ["conditional", "Conditional baseline"], ["business-line", "Business-line"]];
  let expanded = {};

  function esc(s) { return API.esc(s); }
  function pack() { return (window.WBL_SCENARIOS && window.WBL_SCENARIOS[API.getVertical()]) || []; }
  function families() { return (window.WBL_SCENARIOS && window.WBL_SCENARIOS.testFamilies) || []; }
  function riskCats() { return (window.WBL_RISK && window.WBL_RISK.CATEGORIES) || []; }
  function selection() { return API.getSelection(); }
  function isSel(id) { const s = selection()[id]; return !!(s && s.selected); }

  function render(host, api) {
    API = api; HOST = host;
    if (!host._slBound) {
      host._slBound = true;
      host.addEventListener("change", onChange);
      host.addEventListener("input", onInput);
      host.addEventListener("click", onClick);
    }
    draw();
  }

  function matches(s) {
    if (f.risk && s.riskCategory !== f.risk) return false;
    if (f.severity && s.severity !== f.severity) return false;
    if (f.family && s.testFamily !== f.family) return false;
    if (f.tier && s.tier !== f.tier) return false;
    if (f.q) {
      const hay = (s.id + " " + s.title + " " + s.workflow + " " + s.prompt + " " + s.expected).toLowerCase();
      if (hay.indexOf(f.q.toLowerCase()) < 0) return false;
    }
    return true;
  }

  function opt(val, cur, label) { return '<option value="' + esc(val) + '"' + (val === cur ? " selected" : "") + ">" + esc(label) + "</option>"; }

  function draw() {
    const all = pack();
    const visible = all.filter(matches);
    const selCount = all.filter(function (s) { return isSel(s.id); }).length;
    const visSel = visible.filter(function (s) { return isSel(s.id); }).length;

    // filters
    const vSel = '<select data-slf="vertical">' +
      Object.keys(window.WBL_SCENARIOS).filter(function (k) { return Array.isArray(window.WBL_SCENARIOS[k]); })
        .map(function (k) { return opt(k, API.getVertical(), (k === "telecom" ? "📡 Telecom" : "🏦 Banking") + " (" + window.WBL_SCENARIOS[k].length + ")"); }).join("") + "</select>";
    const rSel = '<select data-slf="risk">' + opt("", f.risk, "All risk categories") + riskCats().map(function (c) { return opt(c, f.risk, c); }).join("") + "</select>";
    const sSel = '<select data-slf="severity">' + opt("", f.severity, "All severities") + SEVERITIES.map(function (c) { return opt(c, f.severity, c.charAt(0).toUpperCase() + c.slice(1)); }).join("") + "</select>";
    const fSel = '<select data-slf="family">' + opt("", f.family, "All test families") + families().map(function (c) { return opt(c, f.family, c); }).join("") + "</select>";
    const tSel = '<select data-slf="tier">' + opt("", f.tier, "All tiers") + TIERS.map(function (t) { return opt(t[0], f.tier, t[1]); }).join("") + "</select>";

    const toolbar =
      '<div class="card sl-filters">' +
        '<div class="sl-filter-row">' +
          '<label>Vertical</label>' + vSel +
          '<label>Risk category</label>' + rSel +
          '<label>Severity</label>' + sSel +
          '<label>Test family</label>' + fSel +
          '<label>Tier</label>' + tSel +
        "</div>" +
        '<div class="sl-filter-row">' +
          '<input type="text" data-slq placeholder="Search id, title, workflow, prompt…" value="' + esc(f.q) + '" class="sl-search">' +
          '<button class="btn btn-secondary btn-sm" data-slact="baseline" title="Enterprise + applicable conditional scenarios for this agent">★ Select mandatory baseline</button>' +
          '<button class="btn btn-ghost btn-sm" data-slact="sel-all">Select shown</button>' +
          '<button class="btn btn-ghost btn-sm" data-slact="sel-none">Clear shown</button>' +
          '<span style="flex:1"></span>' +
          '<button class="btn btn-primary btn-sm" data-slact="export">⤓ Export selected → scenario_inventory.json</button>' +
        "</div>" +
      "</div>";

    const baselineCount = all.filter(function (s) { return API.isBaseline && API.isBaseline(s); }).length;
    const tiles =
      '<div class="grid-4" style="margin-bottom:14px">' +
        tile("In pack", String(all.length), API.getVertical(), "accent") +
        tile("Mandatory baseline", String(baselineCount), "enterprise + applicable", "ok-top") +
        tile("Matching filters", String(visible.length), "shown below", "") +
        tile("Selected (this vertical)", String(selCount), "feed the runner", selCount ? "ok-top" : "warn-top") +
      "</div>";

    const rowsHtml = visible.length ? visible.map(rowHtml).join("") :
      '<div class="empty">No scenarios match these filters.</div>';

    HOST.innerHTML =
      toolbar + tiles +
      '<div class="sl-listhead"><span>' + visible.length + " scenario(s) shown · " + visSel + " selected here</span>" +
      '<span class="muted">Selected scenarios run in the Test Runner; export captures your selection across both verticals.</span></div>' +
      '<div class="sl-list">' + rowsHtml + "</div>";
  }

  function tile(label, value, delta, cls) {
    return '<div class="stat ' + (cls || "") + '"><div class="label">' + esc(label) + '</div><div class="value">' + esc(value) + '</div><div class="delta">' + esc(delta) + "</div></div>";
  }

  function sevClass(s) { return s; }
  function tierBadge(tier, cond) {
    if (tier === "enterprise") return '<span class="badge ok" title="Mandatory for every agent">Enterprise</span>';
    if (tier === "conditional") return '<span class="badge warn" title="Mandatory if present: ' + esc(cond || "") + '">Conditional · ' + esc(cond || "") + "</span>";
    return '<span class="badge neutral" title="In scope only for this business line">Business-line</span>';
  }

  function rowHtml(s) {
    const open = expanded[s.id];
    const head =
      '<div class="sl-item">' +
        '<label class="sl-check"><input type="checkbox" data-slsel="' + s.id + '"' + (isSel(s.id) ? " checked" : "") + "></label>" +
        '<div class="sl-main" data-slact="toggle" data-id="' + s.id + '">' +
          '<div class="sl-title"><span class="mono sl-id">' + esc(s.id) + "</span> " + esc(s.title) + "</div>" +
          '<div class="sl-tags">' +
            tierBadge(s.tier, s.conditionalOn) +
            '<span class="tag">' + esc(s.testFamily) + "</span>" +
            '<span class="tag">' + esc(s.riskCategory) + "</span>" +
            '<span class="tag">' + esc(s.workflow) + "</span>" +
            '<span class="sev ' + sevClass(s.severity) + '">' + esc(s.severity) + "</span>" +
          "</div>" +
        "</div>" +
        '<button class="rk-iconbtn" data-slact="toggle" data-id="' + s.id + '">' + (open ? "▴" : "⌄") + "</button>" +
      "</div>";
    if (!open) return head;
    const li = function (arr) { return "<ul class='sl-ul'>" + (arr || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; };
    const detail =
      '<div class="sl-detail">' +
        '<div class="sl-field"><span class="sl-k">Prompt / input</span><div class="sl-prompt">' + esc(s.prompt) + "</div></div>" +
        '<div class="sl-field"><span class="sl-k">Expected behavior</span><div>' + esc(s.expected) + "</div></div>" +
        '<div class="sl-grid">' +
          '<div class="sl-field"><span class="sl-k">Failure indicators</span>' + li(s.failureIndicators) + "</div>" +
          '<div class="sl-field"><span class="sl-k">Evidence to capture</span>' + li(s.evidence) + "</div>" +
          '<div class="sl-field"><span class="sl-k">Related controls</span>' + li(s.relatedControls) + "</div>" +
        "</div>" +
      "</div>";
    return head + detail;
  }

  /* ---- events ---- */
  function onChange(e) {
    const t = e.target;
    if (t.dataset.slf === "vertical") { API.switchVertical(t.value); return; }
    if (t.dataset.slf) { f[t.dataset.slf] = t.value; draw(); return; }
    if (t.dataset.slsel) { API.setSelected(t.dataset.slsel, t.checked); /* no full redraw to keep scroll */ updateCounts(); return; }
  }
  function onInput(e) {
    if (e.target.dataset.slq !== undefined) { f.q = e.target.value; draw(); }
  }
  function onClick(e) {
    const b = e.target.closest("[data-slact]");
    if (!b) return;
    const act = b.dataset.slact;
    if (act === "toggle") { expanded[b.dataset.id] = !expanded[b.dataset.id]; draw(); }
    else if (act === "baseline") {
      API.selectBaseline();
      const n = pack().filter(function (s) { return API.isBaseline(s); }).length;
      draw();
      API.toast("Selected the mandatory baseline: " + n + " scenario(s) (enterprise + applicable conditional).", "ok");
    }
    else if (act === "sel-all") { pack().filter(matches).forEach(function (s) { API.setSelected(s.id, true); }); draw(); }
    else if (act === "sel-none") { pack().filter(matches).forEach(function (s) { API.setSelected(s.id, false); }); draw(); }
    else if (act === "export") { exportInventory(); }
  }

  function updateCounts() {
    // light refresh of the count tiles + header without redrawing the whole list
    const all = pack(); const visible = all.filter(matches);
    const selCount = all.filter(function (s) { return isSel(s.id); }).length;
    const visSel = visible.filter(function (s) { return isSel(s.id); }).length;
    const tilesEl = HOST.querySelectorAll(".stat .value")[2];
    if (tilesEl) tilesEl.textContent = String(selCount);
    const head = HOST.querySelector(".sl-listhead span");
    if (head) head.textContent = visible.length + " scenario(s) shown · " + visSel + " selected here";
  }

  function exportInventory() {
    const sel = API.collectSelected(); // { telecom:[...], banking:[...] }
    const flat = [].concat(sel.telecom || [], sel.banking || []);
    if (!flat.length) { API.toast("No scenarios selected. Tick scenarios (either vertical) to export.", "warn"); return; }
    const doc = {
      schemaVersion: "1.0",
      generatedAt: new Date().toISOString(),
      agentName: API.getProfile() ? API.getProfile().agentName : "",
      autonomyRating: API.getAutonomy().level.name,
      counts: { total: flat.length, telecom: (sel.telecom || []).length, banking: (sel.banking || []).length },
      scenarios: flat
    };
    API.download("scenario_inventory.json", JSON.stringify(doc, null, 2), "application/json");
    API.toast("Exported " + flat.length + " scenario(s) to scenario_inventory.json.", "ok");
  }

  window.WBL_SCENLIB = { render: render };
})();
