// Generates PWA icons (PNG) from public/brand/icon.svg.
// Run after changing the icon:  node scripts/generate-icons.mjs
// Requires Playwright's Chromium (npx playwright install chromium).
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";

const svg = await readFile(new URL("../public/brand/icon.svg", import.meta.url), "utf8");
const font = (await readFile(new URL("../src/app/fonts/work-sans-latin-700-normal.woff2", import.meta.url))).toString("base64");
const targets = [
  ["public/icons/icon-192.png", 192, false],
  ["public/icons/icon-512.png", 512, false],
  ["public/icons/icon-maskable-512.png", 512, true],
  ["public/icons/apple-touch-icon.png", 180, false],
  ["public/icons/favicon-32.png", 32, false],
];
const browser = await chromium.launch();
for (const [file, size, maskable] of targets) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const inner = maskable ? `<div style="transform:scale(0.8);transform-origin:center;width:100%;height:100%">${svg}</div>` : svg;
  await page.setContent(`<style>@font-face{font-family:'Work Sans';font-weight:700;src:url(data:font/woff2;base64,${font})}
    html,body{margin:0;background:#00385d;width:${size}px;height:${size}px;overflow:hidden} svg{width:100%;height:100%;display:block}</style>${inner}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, omitBackground: false });
  await page.close();
  console.log("wrote", file);
}
await browser.close();
