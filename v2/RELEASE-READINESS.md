# Luy Note V2 — Release Readiness Review (29 November 2026)

## Decision
**Release candidate; do not merge into main yet.** User approved V2 mobile design and functionality after testing the isolated V2 preview, but production deployment remains a separate release decision. Main currently serves V1 and must not be replaced as part of this review.

## Approved features reviewed
- Dashboard: Add Expense, current-month total and navigation, spending by category, expandable daily calendar, weekly breakdowns, 3 recent expenses with history access.
- 13 category definitions with icon/color; Transport -> Transportation and Learning -> Education for display; existing legacy labels are preserved on edit when unchanged.
- Calendar: selection, daily totals, day-specific add, daily transaction edit/delete.
- Monthly category and week detail views: tap-to-open transaction detail and edit/delete.
- Add Expense: calculator, note, date, icon picker, category preferences in settings.
- Monthly CSV export; **safe import of V1 monthly CSV expenses into the same history**, using a preview, duplicate reconciliation, saved safety backup and explicit confirmation; JSON backup and guarded restore.
- Visual design refined for compact, legible transaction cards, consistent amount alignment, and an energetic warm green palette.
- Hidden tree UI while retaining prior storage data.

## Compatibility
- Existing same-browser V1 expenses are already read together with new V2 records; CSV import is an optional way to bring additional old monthly exports or records from another device into that combined history. CSV files have no tree-progress data.\n- V1 stored an `expenses` JSON array at the localStorage key `expenses` with fields `amount`, `category`, `note`, `date`. V2 reads that format without automatically rewriting it.
- New expense IDs are assigned on creation; existing V1 records without IDs are valid. The optional ID migration utility is not wired into startup.
- V1's `treeProgress` and `treePosition` keys are kept. The dormant tree is not changed on V2 startup or saving an expense (release candidate fix).
- Backup/restore validates input, requires an explicit confirmation and safety copy, and attempts rollback after a failed write.

## Verification and limitations
- Browser E2E tests (Chromium): covers representative dashboard, calendar, weekly, category, entry, settings, backup/restore, corrupted data scenarios.
- Data safety unit and integration tests: includes dedicated V1 expense/legacy category/backup/tree compatibility tests.
- Standalone preview builder and smoke tests are used only for fictional-data test copies.
- User reviewed V2 via iPhone testing preview and approved the revised design. This is not an exhaustive device/browser matrix.
- Test-run statuses change on every push; confirm all checks for the **final release commit**, not older failed attempts.
- localStorage is per-browser/per-origin; a device's data does not automatically synchronize with other devices. Users must not clear website data and should save their own backup.
- Preview at `/v2-preview/` is deliberately memory-only and does not exercise real production data. It cannot substitute for an isolated real-localStorage upgrade rehearsal.

## Remaining release gates
1. Verify automated E2E, Data Safety Tests, and Safari package checks all succeed on the final V2 commit.
2. Rehearse V1 -> V2 upgrade using **synthetic** V1 data in an isolated browser under the original origin path, checking records and tree storage before/after page load and post-edit; do not touch any user's real localStorage.
3. Confirm release/rollback process and backup messaging for current V1 users.
4. Obtain explicit go-live approval before merging V2 into `main`.
5. Following release, validate mobile browser app display and saved data, and monitor incoming reports.

**Release guardrail:** No change to production root `index.html`, `app.js`, or `style.css` until the release gates are complete.
