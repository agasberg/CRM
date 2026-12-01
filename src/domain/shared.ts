import { z } from "zod";

/** Empty text → null, otherwise trimmed text with a max length. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Højst ${max} tegn`)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ugyldig dato");

/** Checkbox value from a form: "on"/"true" → true. */
export const checkbox = z
  .union([z.string(), z.boolean()])
  .nullable()
  .optional()
  .transform((v) => v === true || v === "on" || v === "true");
