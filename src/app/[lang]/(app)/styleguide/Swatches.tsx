"use client";
import { useSyncExternalStore } from "react";
import { colorTokens } from "@/theme/token-names";

const subscribe = () => () => {};
function readTokens() {
  const style = getComputedStyle(document.documentElement);
  return JSON.stringify(Object.fromEntries(colorTokens.map((t) => [t.name, style.getPropertyValue(t.name).trim()])));
}

/** Shows each colour token with its current value, read live from tokens.css. */
export function Swatches() {
  const json = useSyncExternalStore(subscribe, readTokens, () => "{}");
  const values = JSON.parse(json) as Record<string, string>;
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {colorTokens.map((t) => (
        <li key={t.name} className="overflow-hidden rounded-card border border-line bg-white">
          <div className="h-16 border-b border-line" style={{ background: `var(${t.name})` }} />
          <div className="p-3">
            <p className="font-semibold">{t.label}</p>
            <p className="text-sm text-ink-muted"><code>{t.name}</code> · <span className="uppercase tabular">{values[t.name]}</span></p>
            <p className="mt-1 text-sm">{t.use}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
