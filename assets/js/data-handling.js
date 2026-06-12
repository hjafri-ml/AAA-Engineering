/* ============================================================
   Data Handling — Workbench Lite
   Demo vs Client workspace modes, a local data-handling checklist
   that flags client data sitting in demo state, and a wipe action.
   Plain JS, file:// safe. Exposes window.WBL_DATAHANDLING.
   ============================================================ */
(function () {
  "use strict";

  // Known synthetic sample agent names (used to detect demo data).
  const SAMPLE_AGENTS = [
    "CareAssist — Tier-1 Resolution Agent",
    "TellerAssist — Retail Servicing Agent",
    "BillExplain — Self-Serve Billing Explainer",
    "RateLookup — Product & Rates Assistant"
  ];

  let API = null, HOST = null, armed = false, checklist = {};

  function esc(s) { return API.esc(s); }
  function isSampleProfile() {
    const p = API.getProfile();
    return !!(p && p.agentName && SAMPLE_AGENTS.indexOf(p.agentName) >= 0);
  }

  function render(host, api) {
    API = api; HOST = host;
    if (!host._dhBound) {
      host._dhBound = true;
      host.addEventListener("click", onClick);
      host.addEventListener("change", onChange);
      host.addEventListener("input", onInput);
    }
    draw();
  }

  /* ---- automated checks the browser CAN run ---- */
  function checks() {
    const mode = API.getMode();
    const sample = isSampleProfile();
    const ls = API.storageOk();
    const out = [];
    out.push({ ok: true, label: "Workspace mode", value: mode === "client" ? "CLIENT — confidential" : "DEMO — synthetic data", info: mode === "client" ? "Treat all local data as client-confidential." : "Synthetic data only; safe to demonstrate." });
    if (mode === "demo") {
      out.push({ ok: sample, label: "Demo data is synthetic", value: sample ? "Yes — loaded sample profile" : "⚠ Non-sample profile in DEMO mode", info: sample ? "" : "The current profile is not a built-in sample. If this is real client data, switch to Client workspace — demo mode must hold synthetic data only." });
    } else {
      out.push({ ok: !sample, label: "Client profile loaded", value: sample ? "⚠ Still a synthetic sample" : "Client-specific profile", info: sample ? "You are in Client mode but the profile is still a demo sample — replace it with the client's intake before capturing evidence." : "" });
    }
    out.push({ ok: ls, label: "Local persistence", value: ls ? "localStorage available" : "Not persisted (in-memory only)", info: ls ? "State is stored locally in this browser only; nothing is transmitted." : "This browser blocks localStorage; data lives only for this session." });
    return out;
  }

  /* ---- manual attestation checklist ---- */
  const MANUAL = [
    "No real client PII is stored in the /data/demo-* folders — those hold synthetic packs only.",
    "Client artifacts (intake, results, evidence) are saved to the client workspace / outputs, never into the demo packs.",
    "Exports were saved to /outputs and will be moved to approved storage and removed from the laptop per policy.",
    "Demo Reset or Wipe will be run before returning to demo mode or sharing the package."
  ];

  function draw() {
    const mode = API.getMode();
    const cn = API.getClientName();
    const cks = checks();
    const flags = cks.filter(function (c) { return !c.ok; }).length;

    const modeCards =
      '<div class="card"><h3>Workspace mode</h3>' +
        '<div class="dh-modes">' +
          modeCard("demo", mode, "📊 Demo workspace", "Synthetic telecom/banking data for demonstrations and training. Safe to present. No client data permitted.") +
          modeCard("client", mode, "🔒 Client workspace", "Marks the workbench as holding confidential client data. Adds a persistent confidential banner and removes the simulated-data label from evidence.") +
        "</div>" +
        (mode === "client"
          ? '<div class="field" style="margin-top:12px"><label>Client / engagement name (label only — appears on screen and in evidence)</label><input type="text" data-dh="clientName" value="' + esc(cn) + '" placeholder="e.g. Acme Bank — Servicing Agent"></div>'
          : "") +
      "</div>";

    const checksHtml =
      '<div class="card"><h3>Automated checks <span class="sub">' + (flags ? flags + " flag(s)" : "all clear") + '</span></h3>' +
        '<div class="dh-checks">' + cks.map(function (c) {
          return '<div class="dh-check ' + (c.ok ? "ok" : "flag") + '"><span class="dh-ic">' + (c.ok ? "✓" : "⚠") + "</span>" +
            "<div><div class='dh-k'>" + esc(c.label) + ": <strong>" + esc(c.value) + "</strong></div>" +
            (c.info ? "<div class='dh-info muted'>" + esc(c.info) + "</div>" : "") + "</div></div>";
        }).join("") + "</div></div>";

    const manualHtml =
      '<div class="card"><h3>Pre-engagement checklist <span class="sub">confirm before client work</span></h3>' +
        MANUAL.map(function (t, i) {
          return '<label class="wf-check" style="margin-bottom:8px"><input type="checkbox" data-dhchk="' + i + '"' + (checklist[i] ? " checked" : "") + "> " + esc(t) + "</label>";
        }).join("") +
        '<div class="muted" style="font-size:12px;margin-top:6px">This is an attestation aid. The static script <span class="mono">scripts/check-data-handling.js</span> verifies the demo folders contain only the expected synthetic files.</div>' +
      "</div>";

    const guidance =
      '<div class="card"><h3>What can &amp; cannot be stored locally</h3>' +
        '<table class="tbl"><tr><th>Allowed locally</th><td>Synthetic demo data; the engineer-entered profile/risk/test working state (browser localStorage); generated outputs in <span class="mono">/outputs</span>.</td></tr>' +
        '<tr><th>Client data</th><td>Only in Client mode, only in the client workspace / outputs, and only for the engagement duration. Move to approved storage and delete from the laptop at closeout.</td></tr>' +
        '<tr><th>Never</th><td>Real client PII inside the <span class="mono">/data/demo-*</span> packs; credentials/secrets; data sent off-device (the app makes no network calls).</td></tr></table>' +
        '<p class="muted" style="font-size:12.5px">Full procedure: see <span class="mono">docs/DATA-HANDLING.md</span> (delete client data, package outputs, reset &amp; wipe).</p>' +
      "</div>";

    const wipe =
      '<div class="card"><h3>Reset &amp; wipe</h3>' +
        '<p class="mt0 muted">Demo Reset restores the current vertical to clean synthetic defaults. <strong>Wipe</strong> clears all local working state and settings from this browser.</p>' +
        '<div class="btn-row">' +
          '<button class="btn btn-ghost" data-dhact="reset">♻️ Go to Demo Reset</button>' +
          (armed
            ? '<button class="btn btn-danger" data-dhact="wipe-confirm">⚠ Confirm wipe — delete all local data</button><button class="btn btn-ghost" data-dhact="wipe-cancel">Cancel</button>'
            : '<button class="btn btn-danger" data-dhact="wipe">🗑 Wipe all local data</button>') +
        "</div>" +
        '<div class="callout info">Wiping removes the saved workbench state and resets to a clean Demo workspace. Nothing leaves your machine at any point.</div>' +
      "</div>";

    HOST.innerHTML = modeCards + checksHtml + manualHtml + guidance + wipe;
  }

  function modeCard(val, cur, title, desc) {
    return '<label class="dh-mode ' + (cur === val ? "on " + val : "") + '">' +
      '<input type="radio" name="dh-mode" data-dhmode="' + val + '"' + (cur === val ? " checked" : "") + ">" +
      "<div><div class='dh-mode-t'>" + esc(title) + "</div><div class='dh-mode-d muted'>" + esc(desc) + "</div></div></label>";
  }

  /* ---- events ---- */
  function onChange(e) {
    const t = e.target;
    if (t.dataset.dhmode) {
      if (t.dataset.dhmode === "client") API.setMode("client", API.getClientName());
      else API.setMode("demo", "");
      armed = false; draw();
    } else if (t.dataset.dhchk !== undefined) {
      checklist[t.dataset.dhchk] = t.checked;
    }
  }
  function onInput(e) {
    if (e.target.dataset.dh === "clientName") { API.setClientName(e.target.value); /* no redraw, keep focus */ }
  }
  function onClick(e) {
    const b = e.target.closest("[data-dhact]");
    if (!b) return;
    const act = b.dataset.dhact;
    if (act === "reset") { API.navigate("reset"); }
    else if (act === "wipe") { armed = true; draw(); }
    else if (act === "wipe-cancel") { armed = false; draw(); }
    else if (act === "wipe-confirm") { armed = false; API.wipe(); }
  }

  window.WBL_DATAHANDLING = { render: render, SAMPLE_AGENTS: SAMPLE_AGENTS };
})();
