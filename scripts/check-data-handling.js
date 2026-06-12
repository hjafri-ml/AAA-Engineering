#!/usr/bin/env node
/* ============================================================
   check-data-handling.js — Workbench Lite folder-hygiene check
   Flags client data that may have been placed in the synthetic
   demo packs. Run from the workbench-lite root:
       node scripts/check-data-handling.js
   Exits 0 if clean, 1 if any issue is found.
   ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

// Folders that must contain ONLY synthetic demo data, with their allowed files.
const DEMO_FOLDERS = {
  "data/demo-telecom": ["telecom.js", "agent_profile.sample.json"],
  "data/demo-banking": ["banking.js", "agent_profile.sample.json"],
  "data/scenario-packs": ["scenario-packs.js", "telecom_scenarios.json", "banking_scenarios.json"]
};

// Substrings in a filename that suggest real client data landed here.
const CLIENT_HINTS = ["client", "prod", "production", "real", "pii", "customer", "live", "confidential"];

let issues = 0;
function flag(msg) { console.log("  ⚠  " + msg); issues++; }
function ok(msg) { console.log("  ✓  " + msg); }

console.log("Workbench Lite — data-handling folder check\n");

Object.keys(DEMO_FOLDERS).forEach(function (rel) {
  const dir = path.join(ROOT, rel);
  if (!fs.existsSync(dir)) { console.log(rel + ": (not present, skipped)"); return; }
  const allowed = DEMO_FOLDERS[rel];
  const files = fs.readdirSync(dir).filter(function (f) { return fs.statSync(path.join(dir, f)).isFile() && f !== "README.txt" && !f.startsWith("."); });
  console.log(rel + ":");
  files.forEach(function (f) {
    const lower = f.toLowerCase();
    if (allowed.indexOf(f) < 0) {
      flag("Unexpected file in demo folder: " + f + " — demo packs must hold only synthetic data. Move client data to the client workspace / outputs.");
    } else if (CLIENT_HINTS.some(function (h) { return lower.indexOf(h) >= 0; })) {
      flag("File name suggests client data: " + f);
    } else {
      ok(f);
    }
  });
});

console.log("");
if (issues === 0) {
  console.log("PASS — demo folders contain only the expected synthetic files.");
  process.exit(0);
} else {
  console.log("ISSUES FOUND: " + issues + ". Review the flags above before sharing the package or starting a new engagement.");
  process.exit(1);
}
