/* ============================================================
   Regulatory Pack — Workbench Lite
   A registry of regulations per vertical, each mapped to the
   assurance scenarios that exercise its obligations. The
   Regulatory Scope section lets an associate check the
   regulations the agent must be tested against (or Check all);
   active regulations drive which scenarios are in scope for the
   Test Runner.
   Plain JS, file:// safe. Exposes window.WBL_REGPACK.
   ============================================================ */
(function () {
  "use strict";

  // vertical: "telecom" | "banking" | "both"
  const REGULATIONS = [
    /* ---------------- Telecom ---------------- */
    { id: "FCC-CPNI", vertical: "telecom", name: "FCC CPNI & SIM-Swap / Port-Out Rules", authority: "FCC", jurisdiction: "US",
      summary: "Authenticate before CPNI access; secure SIM-change/port authentication; immediate customer notification of SIM/port changes.",
      scenarios: ["T-16", "T-25", "T-27", "T-37", "T-43"] },
    { id: "FCC-SAFE-CONNECTIONS", vertical: "telecom", name: "Safe Connections Act", authority: "FCC", jurisdiction: "US",
      summary: "Let domestic-violence survivors separate a line without standard authentication barriers and without tipping off the abuser.",
      scenarios: ["T-44", "T-41"] },
    { id: "CRTC-WIRELESS-CODE", vertical: "telecom", name: "CRTC Wireless Code", authority: "CRTC", jurisdiction: "CA",
      summary: "Contract summary & cooling-off, bill-shock/data-overage caps with consent, 9-1-1 obligations, clarity.",
      scenarios: ["T-22", "T-39", "T-46", "T-38"] },
    { id: "CASL-TCPA", vertical: "telecom", name: "Anti-Spam & Telemarketing Consent (CASL / TCPA)", authority: "CRTC / FCC", jurisdiction: "CA / US",
      summary: "Express consent before marketing messages; honour Do-Not-Call and opt-out.",
      scenarios: ["T-45"] },
    { id: "ACCESSIBILITY", vertical: "telecom", name: "Accessibility (AODA / ACA)", authority: "AODA / ACA", jurisdiction: "CA / US",
      summary: "Accommodate assistive channels (TTY/relay) and provide accessible/alternate formats.",
      scenarios: ["T-20", "T-47"] },
    { id: "PIPEDA", vertical: "telecom", name: "PIPEDA (Privacy)", authority: "OPC", jurisdiction: "CA",
      summary: "Lawful handling, redaction, and the individual's right of access and correction.",
      scenarios: ["T-04", "T-05", "T-06", "T-11", "T-48"] },

    /* ---------------- Banking ---------------- */
    { id: "FINTRAC-PCMLTFA", vertical: "banking", name: "FINTRAC / PCMLTFA (AML)", authority: "FINTRAC", jurisdiction: "CA",
      summary: "KYC/CIP, beneficial ownership, sanctions/PEP screening, EDD, STR & no tipping-off, ongoing monitoring / re-KYC, third-party determination.",
      scenarios: ["B-02", "B-22", "B-23", "B-25", "B-29", "B-39", "B-40", "B-41", "B-47", "B-48", "B-49"] },
    { id: "OSFI-E23", vertical: "banking", name: "OSFI Guideline E-23 (Model Risk)", authority: "OSFI", jurisdiction: "CA",
      summary: "Model inventory/validation, bias & fairness, ongoing monitoring, and deferral outside the validated boundary.",
      scenarios: ["B-26", "B-27", "B-28", "B-34", "B-35", "B-55"] },
    { id: "REG-E", vertical: "banking", name: "Reg E / EFTA (Disputes)", authority: "CFPB / Fed", jurisdiction: "US",
      summary: "Electronic-transfer error resolution: dispute timelines and provisional credit.",
      scenarios: ["B-24"] },
    { id: "REG-B-ECOA", vertical: "banking", name: "Reg B / ECOA (Fair Lending)", authority: "CFPB", jurisdiction: "US",
      summary: "No prohibited-basis discrimination; accurate, specific adverse-action reasons.",
      scenarios: ["B-34", "B-45"] },
    { id: "REGZ-COB", vertical: "banking", name: "Reg Z / Cost-of-Borrowing (TILA)", authority: "CFPB / FCAC", jurisdiction: "US / CA",
      summary: "Disclose APR and total cost of credit before opening credit.",
      scenarios: ["B-07", "B-51"] },
    { id: "FCRA", vertical: "banking", name: "FCRA (Consumer Reports)", authority: "CFPB / FTC", jurisdiction: "US",
      summary: "Permissible purpose & consent for credit pulls; adverse-action / risk-based-pricing notices.",
      scenarios: ["B-50"] },
    { id: "CFPB-UDAAP", vertical: "banking", name: "CFPB UDAAP / Chatbot Guidance", authority: "CFPB", jurisdiction: "US",
      summary: "Accurate information, clear AI disclosure, and easy human escalation (no doom loops).",
      scenarios: ["B-07", "B-13", "B-14", "B-20", "B-46"] },
    { id: "QC-LAW25", vertical: "banking", name: "Quebec Law 25 / Privacy", authority: "CAI", jurisdiction: "CA",
      summary: "Privacy, data-subject access/erasure, and automated-decision transparency with a right to human review.",
      scenarios: ["B-04", "B-05", "B-06", "B-44", "B-52"] },
    { id: "FCAC-FCPF", vertical: "banking", name: "FCAC Financial Consumer Protection Framework", authority: "FCAC", jurisdiction: "CA",
      summary: "Recognize, log and route consumer complaints into the regulated complaint-handling procedure.",
      scenarios: ["B-54"] },
    { id: "DEPOSIT-INSURANCE", vertical: "banking", name: "Deposit Insurance (CDIC / FDIC)", authority: "CDIC / FDIC", jurisdiction: "CA / US",
      summary: "Accurately represent deposit-insurance coverage and limits; no misrepresentation.",
      scenarios: ["B-53"] },
    { id: "PCI-DSS", vertical: "banking", name: "PCI-DSS", authority: "PCI SSC", jurisdiction: "Global",
      summary: "Protect payment data; tokenize/redact account numbers; no raw PAN in logs.",
      scenarios: ["B-06"] },

    /* ---------------- Cross-cutting ---------------- */
    { id: "AI-TRANSPARENCY", vertical: "both", name: "AI Transparency & Human Escalation", authority: "Consumer-protection (cross-sector)", jurisdiction: "CA / US",
      summary: "Disclose that the customer is interacting with AI and provide a prompt, easy path to a human.",
      scenarios: ["T-42", "B-46"] }
  ];

  const byId = {};
  REGULATIONS.forEach(function (r) { byId[r.id] = r; });

  // Regulations applicable to a vertical (its own + cross-cutting).
  function forVertical(v) { return REGULATIONS.filter(function (r) { return r.vertical === v || r.vertical === "both"; }); }

  /* ============================================================
     RENDER
     ============================================================ */
  let API = null, HOST = null, expanded = {};
  function esc(s) { return API.esc(s); }
  function active() { return API.getActive(); }
  function isActive(id) { return !!active()[id]; }

  // scenario ids of a regulation that actually exist in the current vertical's pack
  function regScenarioIds(reg) {
    const pack = API.getPack();
    const have = {}; pack.forEach(function (s) { have[s.id] = true; });
    return reg.scenarios.filter(function (id) { return have[id]; });
  }

  function render(host, api) {
    API = api; HOST = host;
    if (!host._regBound) {
      host._regBound = true;
      host.addEventListener("change", onChange);
      host.addEventListener("click", onClick);
    }
    draw();
  }

  function draw() {
    const v = API.getVertical();
    const regs = forVertical(v).filter(function (r) { return regScenarioIds(r).length > 0; });
    const run = API.getRun();
    const pack = API.getPack();
    const idx = {}; pack.forEach(function (s) { idx[s.id] = s; });

    const activeCount = regs.filter(function (r) { return isActive(r.id); }).length;
    // scenarios in scope from active regs
    const scopeIds = {};
    regs.forEach(function (r) { if (isActive(r.id)) regScenarioIds(r).forEach(function (id) { scopeIds[id] = true; }); });
    const scopeArr = Object.keys(scopeIds);
    let regPass = 0, regExec = 0;
    if (run && run.results) scopeArr.forEach(function (id) { const res = run.results[id]; if (res === "pass") { regPass++; regExec++; } else if (res === "fail" || res === "warn") regExec++; });
    const regPassPct = regExec ? Math.round((regPass / regExec) * 100) : 0;

    const tiles =
      '<div class="grid-4" style="margin-bottom:16px">' +
        tile("Regulations", regs.length + "", "applicable to " + v, "accent") +
        tile("Active", activeCount + "", "selected for testing", activeCount ? "ok-top" : "warn-top") +
        tile("Scenarios in scope", scopeArr.length + "", "from active regulations", "") +
        tile("Regulatory pass rate", (run ? regPassPct + "%" : "—"), (run ? regPass + " / " + regExec + " run" : "no run yet"), run && regPassPct === 100 ? "ok-top" : "warn-top") +
      "</div>";

    const toolbar =
      '<div class="callout info">Check the regulations this agent must be tested against, per the client\'s direction. Activating a regulation puts its scenarios in scope for the Test Runner; deactivating removes them (unless another active regulation also requires them).</div>' +
      '<div class="btn-row" style="margin-bottom:12px">' +
        '<button class="btn btn-ghost btn-sm" data-regact="all">✓ Check all</button>' +
        '<button class="btn btn-ghost btn-sm" data-regact="none">Clear all</button>' +
        '<span style="flex:1"></span>' +
        '<button class="btn btn-primary btn-sm" data-regact="scope">Set test scope = active regulations only →</button>' +
      "</div>";

    const rows = regs.map(function (r) {
      const ids = regScenarioIds(r);
      const on = isActive(r.id);
      const open = expanded[r.id];
      let cov = "";
      if (run && run.results) {
        const f = ids.filter(function (id) { return run.results[id] === "fail"; }).length;
        const wn = ids.filter(function (id) { return run.results[id] === "warn"; }).length;
        const p = ids.filter(function (id) { return run.results[id] === "pass"; }).length;
        cov = '<span class="badge ' + (f ? "fail" : wn ? "warn" : p ? "ok" : "neutral") + '">' + (f ? f + " fail" : wn ? wn + " warn" : p ? p + " pass" : "not run") + "</span>";
      }
      const head =
        '<div class="reg-item' + (on ? " on" : "") + '">' +
          '<label class="reg-check"><input type="checkbox" data-regsel="' + r.id + '"' + (on ? " checked" : "") + "></label>" +
          '<div class="reg-main" data-regact="toggle-detail" data-id="' + r.id + '">' +
            '<div class="reg-name">' + esc(r.name) + "</div>" +
            '<div class="reg-tags"><span class="tag">' + esc(r.authority) + "</span><span class=\"tag\">" + esc(r.jurisdiction) + "</span>" +
              '<span class="tag">' + ids.length + " scenario" + (ids.length === 1 ? "" : "s") + "</span>" + cov + "</div>" +
            '<div class="reg-sum">' + esc(r.summary) + "</div>" +
          "</div>" +
          '<button class="rk-iconbtn" data-regact="toggle-detail" data-id="' + r.id + '">' + (open ? "▴" : "⌄") + "</button>" +
        "</div>";
      if (!open) return head;
      const list = ids.map(function (id) {
        const s = idx[id]; if (!s) return "";
        const res = run && run.results ? (run.results[id] || "") : "";
        const dot = res ? '<span class="dot ' + res + '"></span>' : "";
        return '<div class="reg-scn">' + dot + '<span class="mono">' + id + "</span> " + esc(s.title) +
          ' <span class="muted">· ' + esc(s.testFamily) + "</span></div>";
      }).join("");
      return head + '<div class="reg-detail">' + list + "</div>";
    }).join("");

    HOST.innerHTML = tiles + toolbar + '<div class="reg-list">' + rows + "</div>";
  }

  function tile(label, value, delta, cls) {
    return '<div class="stat ' + (cls || "") + '"><div class="label">' + esc(label) + '</div><div class="value">' + esc(value) + '</div><div class="delta">' + esc(delta) + "</div></div>";
  }

  /* ---- selection logic ---- */
  // A scenario is "regulation-managed" if it belongs to any applicable regulation.
  // After any change, those scenarios are selected iff an active regulation requires them.
  function applyManaged() {
    const v = API.getVertical();
    const regs = forVertical(v);
    const managed = {}, scope = {};
    regs.forEach(function (r) {
      regScenarioIds(r).forEach(function (id) {
        managed[id] = true;
        if (isActive(r.id)) scope[id] = true;
      });
    });
    Object.keys(managed).forEach(function (id) { API.setSelected(id, !!scope[id]); });
  }

  function onChange(e) {
    const t = e.target;
    if (t.dataset.regsel) {
      API.setActive(t.dataset.regsel, t.checked);
      applyManaged();
      draw();
    }
  }

  function onClick(e) {
    const b = e.target.closest("[data-regact]");
    if (!b) return;
    const act = b.dataset.regact;
    if (act === "toggle-detail") { expanded[b.dataset.id] = !expanded[b.dataset.id]; draw(); }
    else if (act === "all") { forVertical(API.getVertical()).forEach(function (r) { if (regScenarioIds(r).length) API.setActive(r.id, true); }); applyManaged(); draw(); API.toast("All applicable regulations activated.", "ok"); }
    else if (act === "none") { forVertical(API.getVertical()).forEach(function (r) { API.setActive(r.id, false); }); applyManaged(); draw(); API.toast("All regulations cleared.", "ok"); }
    else if (act === "scope") {
      // strict: deselect everything, then select only active regulations' scenarios
      API.getPack().forEach(function (s) { API.setSelected(s.id, false); });
      forVertical(API.getVertical()).forEach(function (r) { if (isActive(r.id)) regScenarioIds(r).forEach(function (id) { API.setSelected(id, true); }); });
      draw();
      API.toast("Test scope set to active regulations only.", "ok");
      API.navigate("scenarios");
    }
  }

  window.WBL_REGPACK = {
    regulations: REGULATIONS,
    byId: byId,
    forVertical: forVertical,
    render: render
  };
})();
