/** Token names shown on /styleguide. Values live in tokens.css only. */
export const colorTokens = [
  { name: "--color-navy", label: "Primær navy", use: "Sidenavigation, overskrifter, primære knapper" },
  { name: "--color-navy-deep", label: "Dyb navy", use: "Hover og aktive flader" },
  { name: "--color-navy-tint", label: "Lys navy", use: "Klasse B-badge, valgte rækker" },
  { name: "--color-cream", label: "Cream", use: "Baggrund bag indhold" },
  { name: "--color-white", label: "Hvid", use: "Kort og tabeller" },
  { name: "--color-line", label: "Kantlinje", use: "Rammer og skillelinjer" },
  { name: "--color-accent", label: "Accent orange", use: "Kun dekoration: accentbjælker, kant på Vigtig info" },
  { name: "--color-accent-text", label: "Orange tekst", use: "Tekst i orange" },
  { name: "--color-ink", label: "Brødtekst", use: "Tekst på lys baggrund" },
  { name: "--color-ink-muted", label: "Sekundær tekst", use: "Hjælpetekst, labels, neutral status" },
  { name: "--color-status-overdue", label: "Forfalden", use: "Status" },
  { name: "--color-status-soon", label: "Snart", use: "Status" },
  { name: "--color-status-ok", label: "I orden", use: "Status" },
  { name: "--color-status-neutral", label: "Neutral", use: "Status" },
] as const;
