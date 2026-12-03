# Weekly Run: show only open weeks, and remove test drafts

## What changes
1. **Weeks list shows only open (draft) weeks.** Completed weeks drop out of the list on the Weekly Run page as soon as they are marked completed.
2. **Getting back to a completed week.** A small "Show completed (N)" toggle under the list reveals completed weeks so Finance can still open, export or Reopen one. It starts off every time the page loads.
3. **Marking the open week completed** keeps it on screen (so the Reopen button stays reachable) until you open another week or leave the page; it is just no longer in the list.
4. **Import Hours week picker** lists only open weeks too, since completed weeks can't take uploads.

## Test data cleanup
Delete all 5 draft weeks (2026-08-17, 09-07, 09-14, 10-26, 11-02) together with their generated payroll lines (76 rows) and imported hours (61 rows, on 10-26). Wash records, pay rates and E codes are not touched. The one completed week (2026-08-10, empty) stays; tell me if it should go too.

## Technical details
- `src/pages/payroll/PayrollDashboard.tsx`: derive `openPeriods = periods.filter(p => isPeriodEditable(p.status))` and a `showCompleted` state (default false); the table, "Show all weeks (N)" count and Import Hours Select use `openPeriods` unless `showCompleted`.
- Data cleanup via delete statements on `payroll_run_lines`, `payroll_hours_imports`, then `payroll_periods` where status = 'draft'.
- Verify live: mark a week completed and confirm it leaves the list; toggle shows it.
