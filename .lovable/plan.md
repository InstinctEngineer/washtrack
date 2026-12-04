# Auto-create work types for unmatched import jobs

## Goal
When an hours import contains a job name that matches no existing work type, the import creates a new work type with that name. Finance then maps it to an E-code on the Work Type Codes sheet. The import flags stay so it's clear what still needs an E-code.

## How it works
1. **During the import (on Confirm):** for each job name in the file, look for a work type with the same name (ignoring case and extra spaces).
   - Found: use it.
   - Not found: create a new hourly work type with that job name. Each name is created only once, even if many employees worked it.
2. **Matching hours to E-codes:** a job row resolves in this order: saved job mapping → the work type's E-code (from the Work Type Codes sheet) → the employee's pay line. If the work type has no E-code yet, the row stays flagged.
3. **Flags in the preview and the saved rows:**
   - New flag **"New work type – needs E-code"** (amber) for jobs that will be or were just created.
   - **"Needs E-code"** for existing work types that have no E-code yet.
   - Current flags (Unknown employee #, Matched by name, Employee total) stay unchanged.
   - Preview summary shows: "X new work types will be created".
4. **After mapping:** once the work type gets an E-code on the Work Type Codes sheet, the import rows pick it up automatically (no need to re-upload). The "Unmatched jobs" panel links straight to the Work Type Codes sheet, filtered to the work types that need an E-code.
5. **Completing the week** stays blocked while any imported hours still lack an E-code.

## Technical details
- Insert into `work_types` (`name`, `rate_type = 'hourly'`, `is_active = true`, `is_service = false`) with a case-insensitive duplicate check before insert (project rule). Done in a batch before inserting `payroll_hours_imports`.
- Resolution helper extended in the import matching lib: job name → work_type_id → `payroll_work_type_map.pay_code_id` (location-less mapping) → pay line with that pay code for the employee. Unit tests for: existing match, new work type created once per name, work type without E-code stays flagged, mapped work type resolves.
- Recompute matches on load of the import tab so newly mapped E-codes apply to already-imported rows.
- Work Type Codes sheet: add a "Needs E-code" filter, reachable via link with query param.
- No schema change needed.

## Note
New work types will also appear in invoicing work-type lists (same table). They have no rate, so they can't be invoiced until someone sets one up.
