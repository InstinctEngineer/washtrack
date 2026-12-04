# Auto-create work types for unmatched import jobs (one shared work type table)

## Goal
When an hours import has a job name that doesn't match any existing work type, the import creates a new work type with that name. The work type table stays the single shared list for invoicing and payroll. Finance then sets the E-code on the Work Type Codes sheet. Import flags show what still needs an E-code.

## Effect on invoicing
- Invoices and wash logging run through rate setups (client + location + work type + rate). A new work type has no rate setup, so nobody can log washes against it or invoice it until someone adds a rate on purpose. Invoice totals and exports don't change.
- The only side effect is clutter: the new names appear in work type pickers and filters (Work Types page, Work Items/Rate Card pickers, Edit Service, report filters, Finance This Week filter).
- The mobile app reads from this same database, so I can't confirm from here whether it lists work types that have no rate. It most likely uses rate setups, the same way the web app does.

## How it works
1. **On Confirm import:** each job name is matched to an existing work type, ignoring capital letters and extra spaces. If there's no match, an hourly work type is created, once per name.
2. **Resolving the E-code:** saved job mapping → the work type's E-code → the employee's pay line.
3. **Flags:**
   - **"New work type – needs E-code"**: the import created this work type.
   - **"Needs E-code"**: the work type already existed but has no E-code yet.
   - Other flags stay as they are.
   - The preview summary says: "X new work types will be created".
4. **After mapping:** once a work type gets an E-code, hours already imported pick it up automatically. The Unmatched jobs panel links to the Work Type Codes sheet, filtered to "Needs E-code".
5. **Completing the week** stays blocked while any hours have no E-code.

## Technical details
- Insert into `work_types` (`rate_type 'hourly'`, `is_active true`, `is_service false`) after a case-insensitive duplicate check, in a batch before inserting `payroll_hours_imports`.
- Extend the matching helper: job name → work_type_id → `payroll_work_type_map.pay_code_id` → the employee's pay line with that code. Unit tests: existing work type matched, new work type created once per name, unmapped work type flagged, mapped work type resolves.
- Re-resolve matches when the import tab loads.
- Add a "Needs E-code" filter to the Work Type Codes sheet (query param).
- No schema change.

## Optional ideas
- Add a "Payroll import" tag on auto-created work types so they're easy to find or hide in the work type dashboards.
