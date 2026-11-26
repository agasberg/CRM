/**
 * WCAG AA contrast check for every text/background pair used in the theme.
 * Colours are read from src/theme/tokens.css, so changing a colour there
 * automatically re-runs this check (npm test).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve(__dirname, "../../src/theme/tokens.css"), "utf8");
const root = css.slice(css.indexOf(":root"), css.indexOf("}", css.indexOf(":root")));
const tokens: Record<string, string> = {};
for (const m of root.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})/g)) tokens[m[1]] = m[2].toLowerCase();

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

// [text token, background token] pairs that occur in the UI.
const pairs: [string, string][] = [
  ["--color-ink", "--color-white"],
  ["--color-ink", "--color-cream"],
  ["--color-ink", "--color-row-hover"],
  ["--color-ink-muted", "--color-white"],
  ["--color-ink-muted", "--color-cream"],
  ["--color-navy", "--color-white"],
  ["--color-navy", "--color-cream"],
  ["--color-navy", "--color-navy-tint"],
  ["--color-on-navy", "--color-navy"],
  ["--color-on-navy", "--color-navy-deep"],
  ["--color-on-navy-muted", "--color-navy"],
  ["--color-on-navy-muted", "--color-navy-deep"],
  ["--color-accent-text", "--color-white"],
  ["--color-accent-text", "--color-cream"],
  ["--color-status-overdue", "--color-white"],
  ["--color-status-overdue", "--color-status-overdue-bg"],
  ["--color-status-soon", "--color-white"],
  ["--color-status-soon", "--color-status-soon-bg"],
  ["--color-status-ok", "--color-white"],
  ["--color-status-ok", "--color-status-ok-bg"],
  ["--color-status-neutral", "--color-white"],
  ["--color-status-neutral", "--color-status-neutral-bg"],
  ["--color-status-neutral", "--color-cream"],
];

describe("theme contrast (WCAG AA, 4.5:1 for text)", () => {
  it("finds the colours in tokens.css", () => {
    expect(Object.keys(tokens).length).toBeGreaterThan(15);
  });

  it.each(pairs)("%s on %s", (fg, bg) => {
    expect(tokens[fg], `${fg} missing in tokens.css`).toBeDefined();
    expect(tokens[bg], `${bg} missing in tokens.css`).toBeDefined();
    const ratio = contrast(tokens[fg], tokens[bg]);
    expect(ratio, `${fg} (${tokens[fg]}) on ${bg} (${tokens[bg]}) = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
  });

  it("the focus ring is visible against white and cream (3:1 for UI components)", () => {
    expect(contrast(tokens["--color-focus"], tokens["--color-white"])).toBeGreaterThanOrEqual(3);
    expect(contrast(tokens["--color-focus"], tokens["--color-cream"])).toBeGreaterThanOrEqual(3);
  });
});
