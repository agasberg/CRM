/** Validation for Indstillinger (same limits as the database CHECK constraints). */
import { z } from "zod";
import { vm } from "@/domain/validation";

const int = (min: number, max: number) =>
  z.coerce.number({ message: vm("notNumber") }).int(vm("wholeNumber")).min(min, vm("min", min)).max(max, vm("max", max));

export const settingsSchema = z.object({
  visit_interval_a_months: int(1, 60),
  visit_interval_b_months: int(1, 60),
  visit_interval_c_months: int(1, 60),
  due_soon_days: int(0, 365),
  max_file_size_mb: int(1, 50),
  audit_retention_months: int(1, 120),
  deleted_retention_days: int(1, 3650),
});

