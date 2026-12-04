# Auto-add unmatched import jobs to a payroll-only job list

## Goal
When an hours import has a job name that doesn't match anything, it gets added automatically to a **payroll-only job list**. Finance then sets the E-code on it. The import flags still show what needs an E-code. **The invoicing work types aren't changed at all.**

## Why not the invoicing work types
Work types are shared with invoicing, rates, the employee app and reports. Adding timekeeping job names there would fill those lists with entries that have no rates. So the new jobs go in the existing payroll "Saved job mappings" list. Today that list only accepts jobs that already have an E-code. With this change, it can also hold jobs that don't have one yet.

## How it works
1. **On Confirm import:** every job name that doesn't match a saved mapping or one of the employee's pay lines is added to the job list once, with no E-code. Matching ignores capital letters and extra spaces.
2. **Flags:**
   - **"New job – needs E-code"** (amber): the job was added by this import.
   - **"Needs E-code"**: the job was already in the list but still has no E-code.
   - Unknown employee #, Matched by name and Employee total stay as they are.
   - The preview summary says: "X new jobs will be added to the job list".
3. **Mapping:** the job list (renamed "Payroll jobs") gets a "Needs E-code" filter and an E-code picker on each row. Once you set an E-code, it applies to hours you already imported and to future imports, with no re-upload.
4. **Completing the week** stays blocked while any imported hours still have no E-code.

## Technical details
- Migration: make `payroll_job_aliases.pay_code_id` nullable (comment: null = job awaiting E-code). This loosens a rule and doesn't remove data. RLS (Finance+) stays the same.
- Import: batch upsert new job names on `job_name_normalized` (ignore conflicts) before inserting `payroll_hours_imports`.
- Matching: aliases with a null pay code are treated as "needs E-code", never as a match. Pay-line totals ignore them, so hours stay at 0 until mapped.
- Re-resolve imported rows when an alias's E-code is set.
- Unit tests: a new job is created once per name; a null-code job stays flagged; a mapped job resolves; existing matches are unchanged.
- No changes to `work_types`, `rate_configs` or any invoicing code.
