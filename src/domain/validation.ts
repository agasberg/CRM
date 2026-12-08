/**
 * Validation messages in the zod schemas are keys, not text: "maxChars:200",
 * "invalidDate". `issueText` turns a key into words in the user's language
 * (the texts are under `validation` in src/i18n/da and src/i18n/en).
 * This keeps the schemas the same for every language.
 */
import type { Messages } from "@/i18n/messages";

export type ValidationKey = keyof Messages["validation"];

/** The message to put in a zod rule, e.g. `.max(200, vm("maxChars", 200))`. */
export function vm(key: ValidationKey, arg?: string | number): string {
  return arg === undefined ? key : `${key}:${arg}`;
}

/** The words for a message key. Text that is not a key (e.g. zod's own) is returned as it is. */
export function issueText(m: Messages, message: string): string {
  const i = message.indexOf(":");
  const key = (i === -1 ? message : message.slice(0, i)) as ValidationKey;
  const entry = (m.validation as Record<string, string | ((arg: string) => string)>)[key];
  if (entry === undefined) return message;
  return typeof entry === "function" ? entry(i === -1 ? "" : message.slice(i + 1)) : entry;
}
