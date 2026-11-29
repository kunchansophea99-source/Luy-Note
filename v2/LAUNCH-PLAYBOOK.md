# Luy Note V2 — Controlled Launch Playbook
Prepared: 29 November 2026

## Release boundary
- The existing public root at `https://kunchansophea99-source.github.io/Luy-Note/` serves V1 from `main`.
- V2 is developed on `v2-development`; the isolated `/v2-preview/` page is for **fictional data only**.
- Do **not** deploy until explicit approval to launch is given. A draft pull request is a review surface, not a deployment.

## Pre-launch
1. Verify the final development commit passes **V2 Browser End-to-End Tests**, **V2 Data Safety Tests**, and **V2 Safari Test Package**. Check matching commit SHA, not older historical runs.
2. Preserve GitHub's `v1.0.0` tag and note the actual current `main` SHA immediately before merge so application code can be reverted if needed.
3. Review the V1-to-V2 upgrade rehearsal: real browser localStorage is simulated with fictional V1-format records on the same test origin. It must verify that opening, editing legacy labels, and adding expenses do not silently delete old records or change tree progress.
4. Confirm published user guidance about backups and browser-specific storage. V1's **CSV export** is supported by the separate V2 **Import V1 CSV** merge tool in Settings; it is not a JSON backup and must never be fed into JSON Restore. Users should keep the original CSV as a reference.
5. Ensure backup/restore works after upgrade and the user can download the V2 JSON backup before any destructive action.

## Release action, only after authorization
1. Merge the reviewed `v2-development` pull request into `main` with all final checks green.
2. Confirm the GitHub Pages deployment completed successfully.
3. Validate the live URL from a clean private browser window, including Add Expense, category picker, calendar, weekly details, and settings with **fictional** records only in that private browser.
4. Verify that the page does not perform automatic migration/overwrites of `expenses`, `treeProgress`, or `treePosition` on initial load.
5. Tag the exact deployed commit `v2.0.0` after verification, if tagging is available.

## Protect real records
- Browser localStorage belongs to the website origin and each browser/device separately. **There are no server accounts or automatic cross-device backups**.
- Users must not clear Safari/Chrome website data when troubleshooting. Clearing site data may delete expense history.
- Users with important V1 data should export their existing CSV before updating. After opening V2 successfully, they should download and keep a V2 JSON backup. Older CSV exports may be merged through Settings → Import V1 CSV, which requires a safety backup and confirmation; CSV is **not** a JSON Restore input.
- A Git code rollback restores the previous app source, **not localStorage contents**. After a user has entered a V2-only category, the reverted V1 report may not show it correctly, even if the record remains in storage.
- If an incident affects stored data, stop further writes and investigate before considering rollback, restore, or deletion. Never access or replace users' personal expense records from a development environment.

## Rollback / incident response
1. Stop merges and suspend further releases.
2. Investigate the deployed app/browser behavior using a separate synthetic test browser.
3. If necessary, restore the saved pre-merge `main` source code and let GitHub Pages redeploy.
4. Clearly communicate the compatibility limitation above; do not present source-code rollback as guaranteed recovery of user data.
5. Restore a user's data only from their own verified backup with explicit consent.

## Rollout monitoring
- Check GitHub Pages deployment status and browser console errors in test environments.
- Collect user feedback about missing records, mobile layout, category totals, and JSON backups.
- Treat reports of lost or inaccessible data as a release blocker until investigated.
