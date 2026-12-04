# Import the Time Card Summary file, broken down by job

## What changes for you
- On **Import Hours**, you can upload the Time Card Summary file exactly as your timekeeping system exports it. No editing needed first.
- WashTrack skips the title rows at the top (company name, report name, date range) and finds the real column headings (Employee, Job, Team, Paid Hrs).
- For each employee, every job underneath them comes in as its own line of hours. The employee's total row is used only as a check and never adds hours.
- Each job's hours go to that employee's matching hourly pay line (for example, their Move Vehicle line gets only their Move Vehicle hours, not their total).
- Before saving, you see a short preview: employee, job, team and hours. Any job that doesn't match a pay line is flagged so you can see it before you confirm.
- If an employee's job hours don't add up to their total row, the preview warns you.
- The old simple layout (one row per employee) still works.

## How a job is matched to a pay line
For the same employee, in this order:
1. The job name matches the pay line's task / location label.
2. The job name matches the name of the work type mapped to the pay line's E code.
3. The job name matches the E code's description.

Matching ignores capital letters and extra spaces. A job that matches nothing stays on the import, but it is flagged unmatched and adds no hours to any line. It is never spread across lines.

## Mapping unmatched jobs after the import
- Import Hours gets an **Unmatched jobs** list for the selected week, showing employee, job, team and hours.
- Each row has a picker listing that employee's pay lines (E code, task and type). Picking one assigns those hours to that line right away. If the right line doesn't exist yet, a **Add pay line** shortcut creates it with that E code and then assigns the hours.
- A **Remember for future imports** box (on by default) saves "this job name → this E code". Next time, that job matches on its own for any employee who has a pay line with that E code.
- Saved job mappings can be viewed and removed in a small list on the Import Hours tab.
- After you assign jobs, click **Generate Run** again to pull the hours into the payroll lines. A reminder appears after any change.
- All of this works only while the week is open. Completed weeks are read-only.

## Technical details
- New `src/lib/timeCardParser.ts`: `parseTimeCardRows(rows: unknown[][])` reads the sheet with `sheet_to_json({ header: 1 })`, finds the header row (the first row containing "Employee" plus "Paid Hrs" or "Hours"), carries the current employee down through the job sub-rows below it, and returns `{ raw_name, task_label (job), department (team), hours, ot_hours }` per job, along with per-employee totals for the check. It falls back to the current header-based parser for flat files.
- New `matchJobToLine(job, employeeLines, workTypeNameByCode, payCodes)` in the same module, which returns `employee_line_id | null`.
- `PayrollDashboard.tsx`: `parseHoursFile` uses the new parser, and a preview dialog (`max-h-[90vh] overflow-y-auto`) shows matched and unmatched rows before insert. Rows are inserted into `payroll_hours_imports` with `employee_line_id`, `task_label` and `department` filled in.
- `generateRun`: when an import row has an `employee_line_id`, it counts only toward that line. The broad name/number matching stays only for flat files without job rows, so a single total is no longer added to every hourly line an employee has.
- Tests: `src/lib/timeCardParser.test.ts` covers title-row skip, job breakdown per employee, total row not double-counted, job→line matching order, unmatched job flagged, and the flat-file fallback.
- Migration: new table `payroll_job_aliases` (`id`, `job_name_normalized` unique, `pay_code_id` → `payroll_pay_codes`, `created_by`, `created_at`). It has RLS and grants, with Finance and above allowed to read and write, matching the other payroll tables. Aliases are checked first in `matchJobToLine`, before the three rules above.
- Unmatched list: rows in `payroll_hours_imports` for the period where `employee_line_id is null`. Assigning a row updates `employee_line_id` and, when remembered, upserts the alias (with a case-insensitive duplicate check). Each assignment is logged as `payroll_job_mapped` in the activity log.
- If needed, a migration adds `task_label`/`department` columns to `payroll_hours_imports` (checked first).
- I'll verify it live by uploading a Time Card Summary file to an open test week, then remove that test week.
