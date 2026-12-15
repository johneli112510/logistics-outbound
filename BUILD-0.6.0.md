# Logistics Desk 0.6.0 • Central Logistics Dashboard

## Installation over 0.5.0

1. Confirm the latest backup has been verified and retain the previous Git commit.
2. Extract and merge the update into the 0.5.0 repository. Keep your existing corrected wrangler.jsonc with DB, POD, BACKUPS, ASSETS, the daily trigger and any recovery bindings. This update deliberately omits that file. No migration, new secret or mail configuration is needed.
3. Run npm ci and npm run dry with Node 24 or review the configured GitHub checks. Push to the connected staging branch, confirm the Worker bindings and test with staff before promoting. Keep MAIL_AUTOMATION and CUSTOMS_EMAIL disabled.
4. Sign in again or open /dashboard.html directly. Existing root bookmarks still open Outbound. For rollback, redeploy the previous code with its existing bindings.

## Working with the dashboard

The normal login opens Dashboard. The existing modules remain accessible in the same window. Click any count or tab and select a reference to open the source record. Outbound still opens Project first. Use the Dashboard header link to return. Save changes before navigating.

- Open deliveries counts undelivered delivery records, including drafts. The smaller count groups linked deliveries under the main project. One delivery can have several trucks.
- Main trucks includes mixed loads. Sample trucks are counted separately. Both totals count undelivered assignments including planning drafts, not unique vehicle plates. Completed trucks leave these lists.
- Open inbound includes expected and partially received shipments. Independent imported tracker rows remain in Reports to avoid double counting.
- Quote reviews counts submitted comparisons. All quotations excludes provider directory entries.
- Customs alerts counts individual reminders. A case may have several. Archived cases are excluded. Customs cases shows one row per active case.
- Priorities combines open dispatches and arrivals due through the next seven days, overdue or undated shipments, detained loads, submitted quotations and all active customs reminders. The list mixes record types. Do not use its length as a shipment count.
- Search changes the counts and results. Status and date filters apply only to the chosen list. Next 7 days starts tomorrow in Dubai. Planned outbound deliveries use the earliest outstanding dispatch. In-transit deliveries use expected arrival. Quotations use the last update. Customs case dates describe movement while reminders use deadlines.
- Excel includes all matching rows across pages. Reports still contains the full 13-sheet workbook.
- Click Refresh after other users save changes. The screen reads saved data on opening and on demand. It does not auto-refresh or send messages. If any module fails, the previous results remain labelled with their timestamp. Refresh again after resolving the problem. Data is paged into browser memory and may reflect concurrent edits.

## Staff acceptance checklist

- Confirm Dashboard opens after sign-in. Open one record per module. Confirm Project is first in Outbound.
- Check a mixed-load truck and a sample-only truck. Mark a test truck delivered and verify it leaves the active count after refresh.
- Check one partially received inbound shipment and one completed receipt.
- Compare quote review totals with Submitted comparisons, and task reminders with Customs.
- Search a project number, filter by status and date, download Excel and compare row counts.
- Move a test record to the Recycle Bin, refresh, restore and refresh again.
- Check Admin → Production checks for the existing backup and disabled mail flags.

Develop by eligioardales.app
