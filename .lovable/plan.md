# Match Time Card imports by employee number

## What changes
- The time card file puts the employee number at the end of the name line, e.g. `Anthony Holloway 10025`. The import splits that line into the name (`Anthony Holloway`) and the number (`10025`).
- The number is the source of truth for matching. `10025` is Anthony's Future Systems number on his Pay Rates lines. His WashTrack Employee ID is different (`2603002`). Matching checks the Pay Rates line's Future Systems # first, then the WashTrack Employee ID.
- When a row has a number, only the number is used. A name that matches a different person never wins over the number.
- When a number matches nobody, the row is flagged **Unknown employee #** in the preview and in Unmatched jobs. Its hours count toward no one until you assign it.
- Rows without a number (like the other names in today's file) still match by name for now. The preview tags them **Matched by name (no employee #)** so you can see which ones still need a number in the file.
- Each job sub-row inherits the number from its employee's name line.
- The preview gets an **Employee #** column.

## What happens to a job you don't map
- Its hours stay saved on the import for that week. Nothing is lost.
- It adds **0 hours** to every payroll line. It is never spread across lines or guessed. In practice, that person is underpaid for those hours on the run until the job is mapped.
- It stays listed under **Unmatched jobs** on Import Hours. Mapping it later and clicking **Generate Run** again adds the hours in.
- Marking the week completed is blocked while unmapped jobs remain. Exports still work.

## Technical details
- `src/lib/timeCardParser.ts`: new `splitNameAndNumber(text)` that splits off a trailing run of 3–10 digits (an optional `#` or `-` before it is allowed). It runs on summary and flat name cells when there is no separate number column, and job rows inherit the number. `lineBelongsToRow`: if the row has a number, match only on `provider_employee_number` (trimmed, leading zeros ignored), with no name fallback.
- `PayrollHoursImportTab.tsx`: `resolveEmployeeId` tries number → pay line `employee_id`, then number → `users.employee_id`, and only then the name when there's no number. Add a `match_basis` field (`number` | `name` | `unknown_number`) shown as badges. Unknown-number rows are saved with `employee_id` null and listed in Unmatched with an employee picker.
- `PayrollDashboard.tsx`: disable Mark completed when the open week has imports with a task but no `employee_line_id`, and show a tooltip with the count.
- Tests in `timeCardParser.test.ts`: the name+number split, number-beats-name, unknown number stays unmatched, and job rows inherit the number. A second test file covers the completion guard.
- No database changes.
