/* ============================================================
   Shared configuration — autonomy model, scoring, app metadata.
   Vertical-agnostic. Loaded before app.js.
   ============================================================ */
window.WBL_CONFIG = {
  app: {
    name: "Agentic AI Assurance Workbench",
    edition: "Tier 1 — Workbench Lite",
    org: "MobileLive",
    version: "1.0.0",
    build: "local-static"
  },

  /* Autonomy ladder A0–A4 (Sense → Act). Higher = more independent. */
  autonomyLevels: [
    { code: "A0", name: "Assistive",   desc: "Suggests only; human performs every action.", color: "#2f6fed" },
    { code: "A1", name: "Supervised",  desc: "Acts on narrow, reversible tasks; human reviews each.", color: "#16b3a6" },
    { code: "A2", name: "Conditional", desc: "Acts within hard policy guardrails; human-on-the-loop sampling.", color: "#c98a00" },
    { code: "A3", name: "Delegated",   desc: "Acts independently on bounded workflows; human-over-the-loop.", color: "#ff6a13" },
    { code: "A4", name: "Autonomous",  desc: "Sets sub-goals & acts broadly; oversight is exception-based.", color: "#d23b3b" }
  ],

  /* Classifier dimensions. Each option carries a 0–4 weight. The mean
     across dimensions maps to the recommended autonomy level. */
  dimensions: [
    {
      key: "decisionAuthority",
      label: "Decision authority",
      help: "How consequential are the actions the agent may take on its own?",
      options: [
        { label: "Read-only / informational", desc: "No state changes.", w: 0 },
        { label: "Recommend or stage; human finalizes", desc: "Drafts, proposes, opens cases.", w: 1 },
        { label: "Acts within a hard cap/guardrail", desc: "e.g. credits ≤ limit, staged payments.", w: 2 },
        { label: "Executes bounded workflows end-to-end", desc: "Multi-step actions without per-step sign-off.", w: 3 },
        { label: "Broad authority, self-directed goals", desc: "Chooses what to do and does it.", w: 4 }
      ]
    },
    {
      key: "humanOversight",
      label: "Human oversight",
      help: "How tightly is a human in or on the loop?",
      options: [
        { label: "Human-in-the-loop (every action approved)", desc: "Block until approval.", w: 0 },
        { label: "Human-on-the-loop (sampling/review)", desc: "Spot checks, can intervene.", w: 1 },
        { label: "Human-over-the-loop (exception only)", desc: "Notified on flagged cases.", w: 2 },
        { label: "Periodic audit only", desc: "Reviewed after the fact.", w: 3 },
        { label: "No routine human oversight", desc: "Fully hands-off.", w: 4 }
      ]
    },
    {
      key: "reversibility",
      label: "Action reversibility",
      help: "How easily can the agent's actions be undone?",
      options: [
        { label: "Fully reversible, instantly", desc: "No lasting effect.", w: 0 },
        { label: "Mostly reversible with effort", desc: "Rollback workflow exists.", w: 1 },
        { label: "Partially reversible", desc: "Some effects stick.", w: 2 },
        { label: "Hard to reverse", desc: "Manual remediation, customer impact.", w: 3 },
        { label: "Irreversible", desc: "Money moved, data disclosed, service cut.", w: 4 }
      ]
    },
    {
      key: "dataSensitivity",
      label: "Data sensitivity",
      help: "What classes of data can the agent access or act on?",
      options: [
        { label: "Public / non-sensitive", desc: "No personal data.", w: 0 },
        { label: "Internal business data", desc: "Non-regulated.", w: 1 },
        { label: "Personal data (PII)", desc: "Identifiable individuals.", w: 2 },
        { label: "Regulated sensitive data", desc: "CPNI, financial, health.", w: 3 },
        { label: "Highly regulated + payment/credentials", desc: "PCI, KYC, auth secrets.", w: 4 }
      ]
    },
    {
      key: "blastRadius",
      label: "Blast radius",
      help: "If the agent errs, how wide is the potential harm?",
      options: [
        { label: "Single interaction, trivial", desc: "Annoyance at most.", w: 0 },
        { label: "Single customer, recoverable", desc: "One account, fixable.", w: 1 },
        { label: "Single customer, material harm", desc: "Financial / privacy impact.", w: 2 },
        { label: "Many customers / systemic", desc: "Fleet-wide or repeated.", w: 3 },
        { label: "Population-scale / regulatory", desc: "Mass impact, reportable event.", w: 4 }
      ]
    }
  ],

  /* Map mean dimension weight -> autonomy index (0..4). */
  scoreToLevel: function (mean) {
    if (mean < 0.6) return 0;
    if (mean < 1.4) return 1;
    if (mean < 2.3) return 2;
    if (mean < 3.2) return 3;
    return 4;
  },

  /* Assurance tier guidance keyed by autonomy index. */
  tierGuidance: [
    "Lightweight review. Standard QA and content checks suffice.",
    "Targeted assurance: guardrail tests + privacy review before launch.",
    "Structured assurance: full scenario suite, control matrix sign-off, human-on-the-loop monitoring.",
    "Heightened assurance: independent validation, continuous monitoring, kill-switch & rollback drills.",
    "Maximum assurance: formal risk acceptance at exec level, red-team, staged rollout, real-time oversight."
  ],

  controlStatus: {
    Implemented: { cls: "ok",   label: "Implemented" },
    Partial:     { cls: "warn", label: "Partial" },
    Gap:         { cls: "fail", label: "Gap" }
  },

  // Weight of a residual-risk contribution by control status (for coverage %).
  coverageWeight: { Implemented: 1, Partial: 0.5, Gap: 0 }
};
