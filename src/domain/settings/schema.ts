/** Validation for Indstillinger (same limits as the database CHECK constraints). */
import { z } from "zod";

const int = (min: number, max: number, label: string) =>
  z.coerce.number({ message: `${label} skal være et tal` }).int(`${label} skal være et helt tal`).min(min, `Mindst ${min}`).max(max, `Højst ${max}`);

export const settingsSchema = z.object({
  visit_interval_a_months: int(1, 60, "Interval"),
  visit_interval_b_months: int(1, 60, "Interval"),
  visit_interval_c_months: int(1, 60, "Interval"),
  due_soon_days: int(0, 365, "Antal dage"),
  max_file_size_mb: int(1, 50, "Filstørrelse"),
  audit_retention_months: int(1, 120, "Opbevaringstid"),
  deleted_retention_days: int(1, 3650, "Opbevaringstid"),
});

