/** Validation for logging an interaction or a note on the timeline. */
import { z } from "zod";
import { isoDate, optionalText } from "@/domain/shared";
import { vm } from "@/domain/validation";

export const INTERACTION_TYPES = ["physical_visit", "virtual_meeting", "phone", "email", "other", "note"] as const;

export const interactionSchema = z
  .object({
    type: z.enum(INTERACTION_TYPES, { message: vm("chooseType") }),
    occurred_on: isoDate,
    subject: optionalText(300),
    summary: optionalText(50000),
    contact_ids: z
      .union([z.string(), z.array(z.string())])
      .nullable()
      .optional()
      .transform((v) => (v === null || v === undefined ? [] : Array.isArray(v) ? v : [v]))
      .pipe(z.array(z.uuid())),
    /** Planned visit to mark completed when a physical visit is logged. */
    complete_planned_visit_id: z
      .union([z.uuid(), z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v ? v : null)),
  })
  .superRefine((v, ctx) => {
    if (v.type === "note" && !v.summary) {
      ctx.addIssue({ code: "custom", path: ["summary"], message: vm("writeNote") });
    }
  });

export type InteractionInput = z.infer<typeof interactionSchema>;
